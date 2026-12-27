import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  ArrowLeft,
  Volume2,
  VolumeX,
  SlidersHorizontal,
  Play,
  Maximize2,
  Minimize2,
  Flame,
  ChevronLeft,
  ChevronRight,
  X,
  Wrench,
  MapPin,
  Package,
  Gauge,
  Check,
  Palette,
  Zap,
  Shield,
  Box,
} from 'lucide-react';
import { createCourierTexturePack } from './textures';
import { createCourierBike, type CourierBikeRig } from './courierBike';
import { createNeighborhoodWorld, isTownPuddle } from './neighborhood';
import { HEAT_HAZE_SHADER, MOTION_BLUR_SHADER } from './shaders';
import { CourierAudio } from './audio';
import {
  BIKE_PAINTS,
  COURIER_FX_LABELS,
  DEFAULT_GARAGE_SAVE,
  DEFAULT_GRAPHICS_TOGGLES,
  RIM_COLORS,
  type CourierHudSnapshot,
  type GarageSaveData,
  type GraphicsPreset,
  type GraphicsToggles,
} from './types';

const SAVE_KEY = 'oyun_bassi_ekspres_kurye_save_v2';

function loadSave(): GarageSaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_GARAGE_SAVE };
    const parsed = JSON.parse(raw) as Partial<GarageSaveData>;
    return {
      cash: typeof parsed.cash === 'number' && Number.isFinite(parsed.cash) ? Math.max(0, Math.floor(parsed.cash)) : DEFAULT_GARAGE_SAVE.cash,
      bestScore: typeof parsed.bestScore === 'number' ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      totalDeliveries: typeof parsed.totalDeliveries === 'number' ? Math.max(0, Math.floor(parsed.totalDeliveries)) : 0,
      ownedPaints: Array.isArray(parsed.ownedPaints) && parsed.ownedPaints.length > 0 ? parsed.ownedPaints : ['emerald'],
      selectedPaint: typeof parsed.selectedPaint === 'string' ? parsed.selectedPaint : 'emerald',
      ownedRims: Array.isArray(parsed.ownedRims) && parsed.ownedRims.length > 0 ? parsed.ownedRims : ['silver'],
      selectedRim: typeof parsed.selectedRim === 'string' ? parsed.selectedRim : 'silver',
      engineLevel: Math.min(4, Math.max(1, Number(parsed.engineLevel) || 1)),
      nitroLevel: Math.min(4, Math.max(1, Number(parsed.nitroLevel) || 1)),
      handlingLevel: Math.min(4, Math.max(1, Number(parsed.handlingLevel) || 1)),
      boxLevel: Math.min(3, Math.max(1, Number(parsed.boxLevel) || 1)),
    };
  } catch {
    return { ...DEFAULT_GARAGE_SAVE };
  }
}

function persistSave(data: GarageSaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function getUpgradeCost(level: number, base = 180): number {
  return Math.round(base * Math.pow(1.65, level - 1));
}

interface SmokeParticle {
  sprite: THREE.Sprite;
  active: boolean;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
}

interface EkspresKuryeGameProps {
  onClose: () => void;
}

export function EkspresKuryeGame({ onClose }: EkspresKuryeGameProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<CourierAudio | null>(null);
  const bikeRef = useRef<CourierBikeRig | null>(null);

  const [save, setSave] = useState<GarageSaveData>(() => loadSave());
  const saveRef = useRef<GarageSaveData>(save);

  const [hud, setHud] = useState<CourierHudSnapshot>(() => ({
    phase: 'title',
    speedKmh: 0,
    nitro: 100,
    isBoosting: false,
    cash: save.cash,
    score: 0,
    bestScore: save.bestScore,
    deliveries: save.totalDeliveries,
    combo: 0,
    activeHouse: null,
    nearGarage: true,
    inPuddle: false,
  }));

  const [radarState, setRadarState] = useState({ bx: -8, bz: -18, heading: Math.PI, hx: 0, hz: 18 });
  const [garageTab, setGarageTab] = useState<'paint' | 'upgrade'>('paint');
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFxPanel, setShowFxPanel] = useState(false);
  const [preset, setPreset] = useState<GraphicsPreset>('high');
  const [toggles, setToggles] = useState<GraphicsToggles>(DEFAULT_GRAPHICS_TOGGLES);
  const [banner, setBanner] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const phaseRef = useRef<CourierHudSnapshot['phase']>('title');
  const togglesRef = useRef<GraphicsToggles>(toggles);
  const presetRef = useRef<GraphicsPreset>(preset);
  const inputRef = useRef({ left: false, right: false, up: false, down: false, nitro: false });
  const garageOrbitRef = useRef({ yaw: 0.65, dragging: false, lastX: 0 });
  const bannerTimerRef = useRef<number | null>(null);
  const actionsRef = useRef<{
    enterPlay: () => void;
    enterGarage: () => void;
  }>({
    enterPlay: () => {},
    enterGarage: () => {},
  });

  const flashBanner = (msg: string) => {
    setBanner(msg);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setBanner(null), 1650);
  };

  useEffect(() => {
    saveRef.current = save;
    persistSave(save);
    if (bikeRef.current) {
      const p = BIKE_PAINTS.find((x) => x.id === save.selectedPaint) ?? BIKE_PAINTS[0];
      const r = RIM_COLORS.find((x) => x.id === save.selectedRim) ?? RIM_COLORS[0];
      bikeRef.current.setPaint(p.color, p.sheenColor);
      bikeRef.current.setRimColor(r.color);
      bikeRef.current.setBoxLevel(save.boxLevel);
    }
  }, [save]);

  useEffect(() => {
    togglesRef.current = toggles;
  }, [toggles]);

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const handleKey = (e: KeyboardEvent, down: boolean) => {
      const code = e.code;
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }
      if (code === 'ArrowLeft' || code === 'KeyA') inputRef.current.left = down;
      if (code === 'ArrowRight' || code === 'KeyD') inputRef.current.right = down;
      if (code === 'ArrowUp' || code === 'KeyW') inputRef.current.up = down;
      if (code === 'ArrowDown' || code === 'KeyS') inputRef.current.down = down;
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space') {
        inputRef.current.nitro = down;
      }
      if (down && code === 'KeyH') setShowFxPanel((p) => !p);
      if (down && code === 'KeyG') {
        if (phaseRef.current === 'playing') actionsRef.current.enterGarage();
        else if (phaseRef.current === 'garage') actionsRef.current.enterPlay();
      }
      if (down && code === 'Enter' && phaseRef.current === 'title') {
        actionsRef.current.enterPlay();
      }
    };
    const kd = (e: KeyboardEvent) => handleKey(e, true);
    const ku = (e: KeyboardEvent) => handleKey(e, false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, []);

  // Main Three.js Engine
  useEffect(() => {
    const mount = canvasHostRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(probe.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL başlatılamadı. Donanım hızlandırmalı bir tarayıcı deneyin.');
      return;
    }

    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.84;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Grafik bağlamı kesildi. Oyunu yeniden açın.');
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9b6b4c);
    const horizonFog = new THREE.FogExp2(0x9b6b4c, 0.0042);
    scene.fog = horizonFog;

    const camera = new THREE.PerspectiveCamera(58, width / height, 0.2, 520);
    const refCamera = camera.clone();

    const refRT = !isSoftwareGl
      ? new THREE.WebGLRenderTarget(Math.floor(width * 0.5), Math.floor(height * 0.5), {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
        })
      : null;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    // Balanced low-horizon sunset lighting rig (warm sun + cool sky fill + soft shadows)
    const sunDir = new THREE.Vector3(0.38, 0.21, -0.9).normalize();
    const sunLight = new THREE.DirectionalLight(0xf6ab68, 1.5);
    sunLight.position.copy(sunDir).multiplyScalar(95);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 220;
    sunLight.shadow.camera.left = -45;
    sunLight.shadow.camera.right = 45;
    sunLight.shadow.camera.top = 45;
    sunLight.shadow.camera.bottom = -45;
    sunLight.shadow.radius = 4;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
    scene.add(sunLight);
    scene.add(sunLight.target);

    const hemiLight = new THREE.HemisphereLight(0xba96b0, 0x2f2522, 1.0);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xe59058, 0.55);
    rimLight.position.set(-18, 14, 24);
    scene.add(rimLight);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const texPack = createCourierTexturePack(maxAniso);
    const world = createNeighborhoodWorld(texPack, sunDir);
    scene.add(world.root);

    // High-Poly Metallic Courier Motorcycle
    const initSave = saveRef.current;
    const initPaint = BIKE_PAINTS.find((x) => x.id === initSave.selectedPaint) ?? BIKE_PAINTS[0];
    const initRim = RIM_COLORS.find((x) => x.id === initSave.selectedRim) ?? RIM_COLORS[0];
    const bike = createCourierBike({
      texPack,
      paintColor: initPaint.color,
      sheenColor: initPaint.sheenColor,
      rimColor: initRim.color,
    });
    bike.setBoxLevel(initSave.boxLevel);
    bike.setCarrying(true);
    bikeRef.current = bike;
    scene.add(bike.root);

    // 3D Floating Directional Navigation Arrow above the motorcycle pointing to active house!
    const navArrowGroup = new THREE.Group();
    const shaftGeo = new THREE.BoxGeometry(0.18, 0.08, 0.65);
    const headGeo = new THREE.ConeGeometry(0.28, 0.45, 4);
    headGeo.rotateX(-Math.PI / 2);
    const navMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      toneMapped: true,
    });
    const shaft = new THREE.Mesh(shaftGeo, navMat);
    shaft.position.z = 0.15;
    const head = new THREE.Mesh(headGeo, navMat);
    head.position.z = -0.35;
    navArrowGroup.add(shaft, head);
    scene.add(navArrowGroup);

    // Volumetric Smoke & Tire Water Spray Pool
    const smokePool: SmokeParticle[] = [];
    const smokeGroup = new THREE.Group();
    for (let i = 0; i < 42; i++) {
      const sMat = new THREE.SpriteMaterial({
        map: texPack.smokePuffTexture,
        color: 0xe2d8cc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(sMat);
      sprite.visible = false;
      smokeGroup.add(sprite);
      smokePool.push({
        sprite,
        active: false,
        age: 0,
        maxAge: 0.8,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.25,
        endScale: 1.2,
      });
    }
    scene.add(smokeGroup);

    let smokeCursor = 0;
    const spawnSmoke = (
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      startScale: number,
      endScale: number,
      maxAge: number,
      hexColor: number
    ) => {
      const p = smokePool[smokeCursor];
      smokeCursor = (smokeCursor + 1) % smokePool.length;
      p.active = true;
      p.age = 0;
      p.maxAge = maxAge;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.startScale = startScale;
      p.endScale = endScale;
      p.sprite.position.set(x, y, z);
      p.sprite.scale.setScalar(startScale);
      (p.sprite.material as THREE.SpriteMaterial).color.setHex(hexColor);
      (p.sprite.material as THREE.SpriteMaterial).opacity = 0.5;
      p.sprite.visible = true;
    };

    // Post-processing pipeline (Bloom -> Heat Haze -> Radial Motion Blur -> ACES Output)
    const composer = !isSoftwareGl ? new EffectComposer(renderer) : null;
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.14, 0.26, 1.55);
    const heatHazePass = new ShaderPass(HEAT_HAZE_SHADER);
    heatHazePass.uniforms.uOrigin.value = new THREE.Vector2(0.5, 0.34);
    const motionBlurPass = new ShaderPass(MOTION_BLUR_SHADER);
    motionBlurPass.uniforms.uCenter.value = new THREE.Vector2(0.5, 0.34);
    const outputPass = new OutputPass();

    if (composer) {
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(heatHazePass);
      composer.addPass(motionBlurPass);
      composer.addPass(outputPass);
    }
    if (!isSoftwareGl) renderer.compile(scene, camera);

    const _bikePos = new THREE.Vector3();
    const _camGoal = new THREE.Vector3();
    const _lookGoal = new THREE.Vector3();
    const _refTarget = new THREE.Vector3();
    const _proj = new THREE.Vector3();

    // Free-roaming neighborhood motorcycle state
    const state = {
      x: world.garageDropPos.x + 2.5,
      z: world.garageDropPos.z,
      y: 0,
      heading: Math.PI, // facing South down main avenue (where houses are!)
      speed: 0,
      lean: 0,
      steerVisual: 0,
      nitro: 100,
      boostLevel: 0,
      score: 0,
      combo: 0,
      comboTimer: 0,
      activeHouseIdx: 0,
      smokeTimer: 0,
      shake: 0,
      hudTimer: 0,
      timeSec: 0,
      inPuddle: false,
      savedStreetPos: new THREE.Vector3(world.garageDropPos.x + 2.5, 0, world.garageDropPos.z),
      savedStreetHeading: Math.PI,
    };

    const audio = new CourierAudio();
    audioRef.current = audio;

    const pickNextHouse = (excludeIdx = -1) => {
      let next = Math.floor(Math.random() * world.houses.length);
      if (world.houses.length > 1 && next === excludeIdx) {
        next = (next + 1) % world.houses.length;
      }
      state.activeHouseIdx = next;
      world.setActiveHouse(world.houses[next].id);
      bike.setCarrying(true);
    };
    pickNextHouse(-1);

    const syncHud = () => {
      const h = world.houses[state.activeHouseIdx];
      const distM = h ? Math.round(Math.hypot(h.dropX - state.x, h.dropZ - state.z)) : 0;
      const gDist = Math.hypot(world.garageDropPos.x - state.x, world.garageDropPos.z - state.z);
      const s = saveRef.current;
      const boxBonus = 1 + (s.boxLevel - 1) * 0.35;
      setHud({
        phase: phaseRef.current,
        speedKmh: Math.round(Math.abs(state.speed) * 3.6),
        nitro: Math.round(state.nitro),
        isBoosting: state.boostLevel > 0.25,
        cash: s.cash,
        score: Math.floor(state.score),
        bestScore: s.bestScore,
        deliveries: s.totalDeliveries,
        combo: state.combo,
        activeHouse: h
          ? {
              id: h.id,
              address: h.address,
              orderLabel: h.orderLabel,
              reward: Math.round(h.reward * boxBonus),
              distanceM: distM,
            }
          : null,
        nearGarage: gDist < 10.5,
        inPuddle: state.inPuddle,
      });
      if (h) {
        setRadarState({
          bx: state.x,
          bz: state.z,
          heading: state.heading,
          hx: h.dropX,
          hz: h.dropZ,
        });
      }
    };

    actionsRef.current = {
      enterPlay: () => {
        if (phaseRef.current === 'garage') {
          state.x = state.savedStreetPos.x;
          state.z = state.savedStreetPos.z;
          state.y = 0;
          state.heading = state.savedStreetHeading;
          state.speed = 0;
        }
        phaseRef.current = 'playing';
        audio.start();
        const h = world.houses[state.activeHouseIdx];
        if (h) flashBanner(`Hedef: ${h.address} (${h.orderLabel})`);
        syncHud();
      },
      enterGarage: () => {
        if (phaseRef.current === 'playing') {
          state.savedStreetPos.set(state.x, 0, state.z);
          state.savedStreetHeading = state.heading;
        }
        state.speed = 0;
        state.boostLevel = 0;
        phaseRef.current = 'garage';
        syncHud();
      },
    };

    const onResize = () => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      refCamera.aspect = w / h;
      refCamera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
      if (refRT) refRT.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let lastTime = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const done = !sync || gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.UNSIGNALED;
        if (!done) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      state.timeSec += dt;

      const fx = togglesRef.current;
      const pName = presetRef.current;
      const phase = phaseRef.current;
      const s = saveRef.current;

      const maxSpeed = 24 + (s.engineLevel - 1) * 5.2;
      const nitroMaxSpeed = maxSpeed + 13 + (s.nitroLevel - 1) * 3;
      const accelLambda = 1.65 + (s.engineLevel - 1) * 0.3;
      const turnRate = 2.05 + (s.handlingLevel - 1) * 0.25;
      const nitroRecharge = 7 + (s.nitroLevel - 1) * 3;
      const nitroDrain = Math.max(14, 28 - (s.nitroLevel - 1) * 3.5);

      let isBoosting = false;
      let steer = 0;

      if (phase === 'playing') {
        const inp = inputRef.current;
        steer = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);

        const wantsBoost = inp.nitro && state.nitro > 4 && inp.up;
        if (wantsBoost || (inp.nitro && state.nitro > 8)) {
          isBoosting = true;
          state.nitro = Math.max(0, state.nitro - nitroDrain * dt);
        } else {
          state.nitro = Math.min(100, state.nitro + nitroRecharge * dt);
        }
        state.boostLevel = THREE.MathUtils.damp(state.boostLevel, isBoosting ? 1 : 0, 8.5, dt);

        // Manual throttle & brake + gentle reverse at low speed (NO auto-gas!)
        const targetSpd = isBoosting ? nitroMaxSpeed : inp.up ? maxSpeed : inp.down ? (state.speed > 1.5 ? 0 : -6.5) : 0;
        const dampRate = isBoosting ? 2.9 : inp.down ? 4.4 : inp.up ? accelLambda : 1.15;
        state.speed = THREE.MathUtils.damp(state.speed, targetSpd, dampRate, dt);
        if (!isBoosting && !inp.up && !inp.down && Math.abs(state.speed) < 0.12) state.speed = 0;

        // Smooth motorcycle steering & natural lean angle into corners
        const speedFactor = Math.min(1, Math.abs(state.speed) / 4.5);
        const dirSign = state.speed >= -0.2 ? 1 : -1;
        state.heading += steer * turnRate * speedFactor * dirSign * dt;

        const targetLean = steer * Math.min(0.46, Math.abs(state.speed) * 0.022);
        state.lean = THREE.MathUtils.damp(state.lean, targetLean, 9.5, dt);
        state.steerVisual = THREE.MathUtils.damp(state.steerVisual, steer * 0.34, 12, dt);

        // Forward vector in Three.js bike coordinates (nose points along -Z)
        const nx = state.x - Math.sin(state.heading) * state.speed * dt;
        const nz = state.z - Math.cos(state.heading) * state.speed * dt;

        // Clamp within town avenues & collide softly against house / garage walls
        let blocked = false;
        const clampedX = Math.max(-56, Math.min(56, nx));
        const clampedZ = Math.max(-56, Math.min(56, nz));
        if (clampedX !== nx || clampedZ !== nz) blocked = true;

        for (const c of world.colliders) {
          const pad = 0.85;
          if (
            clampedX > c.minX - pad &&
            clampedX < c.maxX + pad &&
            clampedZ > c.minZ - pad &&
            clampedZ < c.maxZ + pad
          ) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          state.x = clampedX;
          state.z = clampedZ;
        } else {
          state.speed *= -0.25;
          state.shake = Math.max(state.shake, 0.14);
        }

        // Delivery combo decay
        if (state.comboTimer > 0) {
          state.comboTimer -= dt;
          if (state.comboTimer <= 0) state.combo = 0;
        }

        // Check active house delivery completion!
        const activeHouse = world.houses[state.activeHouseIdx];
        if (activeHouse) {
          const dHouse = Math.hypot(activeHouse.dropX - state.x, activeHouse.dropZ - state.z);
          if (dHouse < 3.6) {
            state.combo += 1;
            state.comboTimer = 32;
            const boxMult = 1 + (s.boxLevel - 1) * 0.35;
            const cashEarned = Math.round((activeHouse.reward + (state.combo - 1) * 50) * boxMult);
            const nextScore = Math.floor(state.score + cashEarned * 1.5);
            state.score = nextScore;
            state.nitro = Math.min(100, state.nitro + 35);

            const updated: GarageSaveData = {
              ...s,
              cash: s.cash + cashEarned,
              totalDeliveries: s.totalDeliveries + 1,
              bestScore: Math.max(s.bestScore, nextScore),
            };
            saveRef.current = updated;
            setSave(updated);
            audio.playDelivery();

            // Celebratory emerald volumetric burst at porch!
            for (let k = 0; k < 10; k++) {
              spawnSmoke(
                activeHouse.dropX + (Math.random() - 0.5) * 1.8,
                0.7,
                activeHouse.dropZ + (Math.random() - 0.5) * 1.8,
                (Math.random() - 0.5) * 2.5,
                1.4 + Math.random() * 1.8,
                (Math.random() - 0.5) * 2.5,
                0.4,
                1.9,
                0.95,
                0x34d399
              );
            }

            pickNextHouse(state.activeHouseIdx);
            const nh = world.houses[state.activeHouseIdx];
            flashBanner(`Teslim edildi! +${cashEarned}₺ · Yeni: ${nh.address}`);
            syncHud();
          }
        }
      } else if (phase === 'garage') {
        // Park gleaming motorcycle on the rotating showroom turntable inside the lit Garage!
        state.x = world.garageBayPos.x;
        state.z = world.garageBayPos.z;
        state.y = world.garageBayPos.y;
        state.lean = THREE.MathUtils.damp(state.lean, 0.08, 6, dt); // subtle parked kickstand lean
        state.steerVisual = THREE.MathUtils.damp(state.steerVisual, 0.16, 6, dt);
        state.boostLevel = 0;
        if (!garageOrbitRef.current.dragging) {
          garageOrbitRef.current.yaw += dt * 0.28;
        }
        state.heading = Math.PI * 0.72;
      } else {
        // Title screen: parked hero showcase right outside the open Garage
        state.x = world.garageDropPos.x + 1.2;
        state.z = world.garageDropPos.z + 1.5;
        state.y = 0;
        state.heading = Math.PI * 0.78;
        state.lean = 0.07;
        state.steerVisual = 0.14;
        state.boostLevel = 0;
      }

      // Sync motorcycle transforms
      _bikePos.set(state.x, state.y, state.z);
      bike.root.position.copy(_bikePos);
      bike.root.rotation.y = state.heading;
      bike.leanGroup.rotation.z = state.lean;
      bike.frontForkPivot.rotation.y = state.steerVisual;
      for (const w of bike.wheels) w.rotation.x -= (state.speed * dt) / 0.35;

      // Navigation arrow above bike pointing toward active delivery house
      const activeHouse = world.houses[state.activeHouseIdx];
      navArrowGroup.visible = phase === 'playing' && Boolean(activeHouse);
      if (activeHouse && navArrowGroup.visible) {
        const dx = activeHouse.dropX - state.x;
        const dz = activeHouse.dropZ - state.z;
        const targetYaw = Math.atan2(-dx, -dz);
        navArrowGroup.position.set(state.x, 2.35 + Math.sin(state.timeSec * 4) * 0.08, state.z);
        navArrowGroup.rotation.y = targetYaw;
      }

      // Lights, Flames & Materials
      bike.flameGroup.visible = state.boostLevel > 0.02;
      for (const fm of bike.flameMaterials) {
        fm.uniforms.uTime.value = state.timeSec;
        fm.uniforms.uBoost.value = state.boostLevel;
      }
      bike.flameGroup.scale.set(
        0.9 + state.boostLevel * 0.22,
        0.9 + state.boostLevel * 0.22,
        0.65 + state.boostLevel * (0.85 + Math.sin(state.timeSec * 46) * 0.12)
      );
      bike.nitroLight.intensity = state.boostLevel * (fx.emissiveBloom ? 4.4 : 2.2);
      bike.brakeLightMat.emissiveIntensity = phase === 'playing' && inputRef.current.down ? 1.9 : 1.1;
      bike.bodyPaintMat.clearcoat = fx.clearcoat ? 1.0 : 0.0;
      bike.bodyPaintMat.roughness = fx.clearcoat ? 0.18 : 0.45;
      bike.aoShadow.visible = fx.ambientOcclusion && phase !== 'garage';

      // Apply live toggles to town shaders & renderer
      world.roadMaterial.uniforms.uEnableNoise.value = fx.proceduralNoise ? 1 : 0;
      world.roadMaterial.uniforms.uEnableRoughness.value = fx.roughnessMap ? 1 : 0;
      world.roadMaterial.uniforms.uEnableAO.value = fx.ambientOcclusion ? 1 : 0;
      world.roadMaterial.uniforms.uEnableReflection.value = fx.planarReflection ? 1 : 0;
      world.roadMaterial.uniforms.uEnableShadows.value = fx.softShadows ? 1 : 0;
      world.roadMaterial.uniforms.uEnableCascaded.value = fx.cascadedShadows ? 1 : 0;
      world.roadMaterial.uniforms.uEnableFog.value = fx.volumetricFog ? 1 : 0;
      world.roadMaterial.uniforms.uEnableBloom.value = fx.emissiveBloom ? 1 : 0;
      world.fogLayersGroup.visible = fx.volumetricFog;
      world.rainPoints.visible = fx.waterSim && phase !== 'garage';
      horizonFog.density = fx.volumetricFog ? 0.0042 : 0.0005;
      sunLight.castShadow = !isSoftwareGl && fx.softShadows && pName !== 'low';
      sunLight.target.position.set(state.x, 0, state.z);
      sunLight.position.set(state.x + sunDir.x * 85, sunDir.y * 85, state.z + sunDir.z * 85);
      renderer.toneMapping = fx.acesToneMapping ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;

      // Volumetric exhaust smoke & puddle tire spray
      state.inPuddle = phase === 'playing' && fx.waterSim && fx.roughnessMap && isTownPuddle(state.x, state.z);
      smokeGroup.visible = fx.volumetricSmoke;
      if (fx.volumetricSmoke && phase === 'playing' && (Math.abs(state.speed) > 3.5 || isBoosting)) {
        state.smokeTimer -= dt;
        if (state.smokeTimer <= 0) {
          state.smokeTimer = isBoosting ? 0.04 : state.inPuddle ? 0.05 : 0.11;
          const backX = state.x + Math.sin(state.heading) * 1.25;
          const backZ = state.z + Math.cos(state.heading) * 1.25;
          spawnSmoke(
            backX,
            0.48,
            backZ,
            (Math.random() - 0.5) * 0.5,
            0.45 + Math.random() * 0.35,
            (Math.random() - 0.5) * 0.5,
            0.22,
            isBoosting ? 1.35 : 0.85,
            isBoosting ? 0.55 : 0.78,
            isBoosting ? 0xe6b891 : 0xcbd5e1
          );
          if (state.inPuddle && Math.abs(state.speed) > 8) {
            spawnSmoke(
              backX,
              0.2,
              backZ,
              (Math.random() - 0.5) * 1.8,
              0.8 + Math.random() * 0.5,
              (Math.random() - 0.5) * 1.8,
              0.24,
              1.1,
              0.42,
              0xdbeafe
            );
          }
        }
      }

      for (const p of smokePool) {
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.active = false;
          p.sprite.visible = false;
          continue;
        }
        const tn = p.age / p.maxAge;
        p.sprite.position.x += p.vx * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;
        p.sprite.scale.setScalar(THREE.MathUtils.lerp(p.startScale, p.endScale, tn));
        (p.sprite.material as THREE.SpriteMaterial).opacity = (1 - tn) * 0.44;
      }

      world.update(state.timeSec, _bikePos, state.boostLevel, fx.waterSim);

      // Camera choreography per mode (smooth exponential damping!)
      state.shake = Math.max(0, state.shake - dt * 1.4);
      if (phase === 'garage') {
        const yaw = garageOrbitRef.current.yaw;
        const r = 4.65;
        _camGoal.set(
          world.garageBayPos.x + Math.sin(yaw) * r,
          2.05,
          world.garageBayPos.z + Math.cos(yaw) * r
        );
        _lookGoal.set(world.garageBayPos.x, 1.05, world.garageBayPos.z);
        camera.fov = THREE.MathUtils.damp(camera.fov, 46, 5, dt);
      } else if (phase === 'title') {
        const orbit = state.timeSec * 0.16 + 0.5;
        _camGoal.set(state.x + Math.sin(orbit) * 6.8, 2.75, state.z + Math.cos(orbit) * 6.8);
        _lookGoal.set(state.x - 1.5, 1.15, state.z - 0.5);
        camera.fov = THREE.MathUtils.damp(camera.fov, 54, 4, dt);
      } else {
        const camDist = 6.2 + state.boostLevel * 0.65;
        const sx = (Math.random() - 0.5) * (state.shake + state.boostLevel * 0.03);
        _camGoal.set(
          state.x + Math.sin(state.heading) * camDist + sx,
          2.85 + state.boostLevel * -0.1,
          state.z + Math.cos(state.heading) * camDist
        );
        _lookGoal.set(
          state.x - Math.sin(state.heading) * 6.5,
          1.15,
          state.z - Math.cos(state.heading) * 6.5
        );
        const fTarget = 58 + Math.min(12, Math.abs(state.speed) * 0.25) + state.boostLevel * 7;
        camera.fov = THREE.MathUtils.damp(camera.fov, fTarget, 5.5, dt);
      }
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, 6.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, 6.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, 6.5, dt);
      camera.lookAt(_lookGoal);
      camera.updateProjectionMatrix();

      // Planar Reflection pass on street puddles
      const useRealRef = Boolean(refRT && fx.planarReflection && pName !== 'low' && phase !== 'garage');
      if (useRealRef && refRT) {
        refCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
        _refTarget.set(_lookGoal.x, -_lookGoal.y, _lookGoal.z);
        refCamera.lookAt(_refTarget);
        refCamera.updateMatrixWorld();

        world.roadMesh.visible = false;
        renderer.setRenderTarget(refRT);
        renderer.render(scene, refCamera);
        renderer.setRenderTarget(null);
        world.roadMesh.visible = true;
        world.setReflectionTexture(refRT.texture);
      } else {
        world.setReflectionTexture(null);
      }

      // Exhaust screen projection for Heat Haze refraction
      _proj
        .set(state.x + Math.sin(state.heading) * 1.25, 0.55, state.z + Math.cos(state.heading) * 1.25)
        .project(camera);
      heatHazePass.uniforms.uOrigin.value.set(_proj.x * 0.5 + 0.5, _proj.y * 0.5 + 0.5);

      if (composer) {
        bloomPass.enabled = fx.emissiveBloom && pName !== 'low';
        bloomPass.strength = 0.13 + state.boostLevel * 0.09;
        heatHazePass.enabled = fx.heatHaze && pName !== 'low' && phase === 'playing';
        heatHazePass.uniforms.uTime.value = state.timeSec;
        heatHazePass.uniforms.uIntensity.value = state.boostLevel * 1.1 + Math.min(0.4, Math.abs(state.speed) / 60);
        motionBlurPass.enabled = fx.motionBlur && pName !== 'low' && phase === 'playing';
        motionBlurPass.uniforms.uStrength.value =
          Math.max(0, (Math.abs(state.speed) - 16) / 45) * 0.018 + state.boostLevel * 0.026;
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      audio.update(Math.abs(state.speed) / 28, isBoosting && phase === 'playing', state.inPuddle, phase === 'playing', fx.waterSim);

      state.hudTimer += dt;
      if (state.hudTimer >= 0.12) {
        state.hudTimer = 0;
        if (phase === 'playing') syncHud();
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      audio.dispose();
      texPack.dispose();
      world.dispose();
      bike.dispose();
      bikeRef.current = null;
      shaftGeo.dispose();
      headGeo.dispose();
      navMat.dispose();
      envRT.dispose();
      refRT?.dispose();
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  // Garage purchase/equip actions
  const selectOrBuyPaint = (id: string) => {
    const sw = BIKE_PAINTS.find((x) => x.id === id);
    if (!sw) return;
    if (save.ownedPaints.includes(id)) {
      setSave((prev) => ({ ...prev, selectedPaint: id }));
    } else if (save.cash >= sw.price) {
      setSave((prev) => ({
        ...prev,
        cash: prev.cash - sw.price,
        ownedPaints: [...prev.ownedPaints, id],
        selectedPaint: id,
      }));
      audioRef.current?.playPickup();
      flashBanner(`${sw.label} boya uygulandı!`);
    } else {
      flashBanner(`Yetersiz bakiye (${sw.price}₺ gerekli)`);
    }
  };

  const selectOrBuyRim = (id: string) => {
    const sw = RIM_COLORS.find((x) => x.id === id);
    if (!sw) return;
    if (save.ownedRims.includes(id)) {
      setSave((prev) => ({ ...prev, selectedRim: id }));
    } else if (save.cash >= sw.price) {
      setSave((prev) => ({
        ...prev,
        cash: prev.cash - sw.price,
        ownedRims: [...prev.ownedRims, id],
        selectedRim: id,
      }));
      audioRef.current?.playPickup();
      flashBanner(`${sw.label} jant takıldı!`);
    } else {
      flashBanner(`Yetersiz bakiye (${sw.price}₺ gerekli)`);
    }
  };

  const upgradeStat = (key: 'engineLevel' | 'nitroLevel' | 'handlingLevel' | 'boxLevel', maxLv: number, baseCost: number, label: string) => {
    const cur = save[key];
    if (cur >= maxLv) return;
    const cost = getUpgradeCost(cur, baseCost);
    if (save.cash < cost) {
      flashBanner(`Yetersiz bakiye (${cost}₺ gerekli)`);
      return;
    }
    setSave((prev) => ({ ...prev, cash: prev.cash - cost, [key]: cur + 1 }));
    audioRef.current?.playDelivery();
    flashBanner(`${label} Seviye ${cur + 1}!`);
  };

  const applyPreset = (nextPreset: GraphicsPreset) => {
    setPreset(nextPreset);
    if (nextPreset === 'low') {
      setToggles({
        proceduralNoise: true,
        normalMapping: false,
        roughnessMap: true,
        ambientOcclusion: false,
        softShadows: false,
        clearcoat: true,
        planarReflection: false,
        volumetricFog: false,
        motionBlur: false,
        emissiveBloom: false,
        acesToneMapping: true,
        cascadedShadows: false,
        waterSim: false,
        volumetricSmoke: false,
        heatHaze: false,
      });
    } else if (nextPreset === 'medium') {
      setToggles({
        ...DEFAULT_GRAPHICS_TOGGLES,
        planarReflection: false,
        motionBlur: false,
        heatHaze: false,
      });
    } else {
      setToggles(DEFAULT_GRAPHICS_TOGGLES);
    }
  };

  const toggleAudio = () => {
    const next = !muted;
    setMuted(next);
    audioRef.current?.setMuted(next);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current) await rootRef.current.requestFullscreen();
      else if (document.fullscreenElement) await document.exitFullscreen();
    } catch {
      // ignore iframe restriction
    }
  };

  const [pressedTouch, setPressedTouch] = useState({
    left: false,
    right: false,
    up: false,
    down: false,
    nitro: false,
  });

  const setTouchFlag = (key: keyof typeof inputRef.current, value: boolean) => {
    inputRef.current[key] = value;
    setPressedTouch((prev) => (prev[key] === value ? prev : { ...prev, [key]: value }));
  };

  const touchBtnHandlers = (key: keyof typeof inputRef.current) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore unsupported pointer capture
      }
      setTouchFlag(key, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      setTouchFlag(key, false);
    },
    onPointerCancel: () => setTouchFlag(key, false),
    onLostPointerCapture: () => setTouchFlag(key, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const enabledCount = Object.values(toggles).filter(Boolean).length;

  // Mini-map dot helper (-58..58 -> 0..100%)
  const toPct = (v: number) => `${Math.max(4, Math.min(96, ((v + 58) / 116) * 100))}%`;

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-50 bg-[#080a0d] text-[#f2f4f7] overflow-hidden select-none touch-none"
      role="dialog"
      aria-modal="true"
      aria-label="Ekspres Kurye 3D Motosiklet ve Garaj"
      onPointerDown={(e) => {
        if (hud.phase === 'garage' && e.target === canvasHostRef.current?.firstChild) {
          garageOrbitRef.current.dragging = true;
          garageOrbitRef.current.lastX = e.clientX;
        }
      }}
      onPointerMove={(e) => {
        if (hud.phase === 'garage' && garageOrbitRef.current.dragging) {
          const dx = e.clientX - garageOrbitRef.current.lastX;
          garageOrbitRef.current.lastX = e.clientX;
          garageOrbitRef.current.yaw -= dx * 0.008;
        }
      }}
      onPointerUp={() => {
        garageOrbitRef.current.dragging = false;
      }}
      onPointerCancel={() => {
        garageOrbitRef.current.dragging = false;
      }}
    >
      <div ref={canvasHostRef} className="absolute inset-0 w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0b0d10]/95 p-6 text-center">
          <div className="max-w-sm space-y-3">
            <h2 className="font-display text-xl font-bold">3D Ekran Açılamadı</h2>
            <p className="text-sm text-[#9aa4b2]">{webglError}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-[#0f766e] text-white text-sm font-semibold cursor-pointer"
            >
              Geri Dön
            </button>
          </div>
        </div>
      )}

      {/* Top HUD Bar */}
      <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 px-3 sm:px-5 pt-3 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3 rounded-xl bg-[rgba(11,13,16,0.78)] hover:bg-[rgba(22,26,33,0.94)] border border-white/15 text-xs sm:text-sm font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Geri Dön</span>
          </button>

          <div className="h-10 px-3 rounded-xl bg-[rgba(11,13,16,0.78)] border border-amber-400/30 text-xs sm:text-sm font-mono font-bold text-[#fcd34d] flex items-center gap-1.5 tabular-nums">
            <span>{save.cash.toLocaleString('tr-TR')} ₺</span>
            <span className="text-white/25 hidden sm:inline">·</span>
            <span className="hidden sm:inline text-emerald-300 font-semibold">
              {save.totalDeliveries} teslimat
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
          {hud.phase === 'playing' && (
            <button
              type="button"
              onClick={() => actionsRef.current.enterGarage()}
              className="min-h-[40px] px-3 rounded-xl bg-[rgba(180,83,9,0.9)] hover:bg-[#d97706] border border-amber-300/40 text-xs sm:text-sm font-bold text-white flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Wrench className="w-4 h-4" />
              <span>Garaj</span>
            </button>
          )}

          {hud.phase === 'garage' && (
            <button
              type="button"
              onClick={() => actionsRef.current.enterPlay()}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#14b8a6] border border-teal-200/40 text-xs sm:text-sm font-bold text-white flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" fill="currentColor" />
              <span>Sürüşe Dön</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowFxPanel((p) => !p)}
            aria-label="Grafik ayarları"
            className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              showFxPanel
                ? 'bg-[#0f766e] border-[#2dd4bf] text-white'
                : 'bg-[rgba(11,13,16,0.78)] hover:bg-[rgba(22,26,33,0.94)] border-white/15 text-[#f2f4f7]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden md:inline">{enabledCount + 1}/16 Efekt</span>
          </button>

          <button
            type="button"
            onClick={toggleAudio}
            aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[rgba(11,13,16,0.78)] hover:bg-[rgba(22,26,33,0.94)] border border-white/15 flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#f87171]" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label="Tam ekran"
            className="hidden sm:flex min-w-[40px] min-h-[40px] rounded-xl bg-[rgba(11,13,16,0.78)] hover:bg-[rgba(22,26,33,0.94)] border border-white/15 items-center justify-center cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Active Target House Banner & Mini Radar during Driving */}
      {hud.phase === 'playing' && hud.activeHouse && (
        <>
          <div className="absolute top-15 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
            <div className="px-3.5 py-1.5 rounded-xl bg-[rgba(6,78,59,0.9)] border border-emerald-400/50 text-emerald-50 text-xs font-semibold flex items-center gap-2 whitespace-nowrap shadow-lg">
              <MapPin className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>
                {hud.activeHouse.address} · {hud.activeHouse.distanceM} m ·{' '}
                <span className="text-amber-200 font-mono">+{hud.activeHouse.reward}₺</span>
              </span>
            </div>
          </div>

          {/* Crisp Mini Town Map (upper right below bar) */}
          <div
            className="hidden sm:block absolute top-16 right-5 z-20 w-24 h-24 rounded-2xl bg-[rgba(11,13,16,0.82)] border border-white/15 overflow-hidden pointer-events-none"
            aria-hidden="true"
          >
            {/* 3x3 street grid lines */}
            {[10, 50, 90].map((p) => (
              <div key={`v${p}`} className="absolute top-0 bottom-0 w-1 bg-white/15 -translate-x-1/2" style={{ left: `${p}%` }} />
            ))}
            {[10, 50, 90].map((p) => (
              <div key={`h${p}`} className="absolute left-0 right-0 h-1 bg-white/15 -translate-y-1/2" style={{ top: `${p}%` }} />
            ))}
            {/* Garage square (amber) */}
            <span
              className="absolute w-2.5 h-2.5 bg-amber-400 rounded-xs -translate-x-1/2 -translate-y-1/2"
              style={{ left: toPct(-17.5), top: toPct(-18) }}
            />
            {/* Target House dot (emerald) */}
            <span
              className="absolute w-3 h-3 bg-emerald-400 rounded-full border border-white -translate-x-1/2 -translate-y-1/2"
              style={{ left: toPct(radarState.hx), top: toPct(radarState.hz) }}
            />
            {/* Player bike marker */}
            <span
              className="absolute w-2.5 h-2.5 bg-white rounded-full border border-black -translate-x-1/2 -translate-y-1/2"
              style={{ left: toPct(radarState.bx), top: toPct(radarState.bz) }}
            />
          </div>
        </>
      )}

      {banner && (
        <div className="absolute top-26 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-xl bg-[rgba(15,118,110,0.92)] border border-teal-300/40 text-white text-xs font-bold whitespace-nowrap pointer-events-none">
          {banner}
        </div>
      )}

      {/* Title Screen */}
      {hud.phase === 'title' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-between py-20 px-4 pointer-events-none">
          <div className="text-center space-y-2 mt-4">
            <p className="text-xs sm:text-sm font-medium text-[#fde68a] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
              Oyun Bassı · 3D Motorlu Kurye & Garaj
            </p>
            <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.75)]">
              Ekspres Kurye 3D
            </h1>
            <p className="text-xs sm:text-sm text-[#f3e8d8] max-w-lg mx-auto drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
              16+ evlik yağmurlu sahil mahallesinde motorunla kargo dağıt, kazandığın parayla garajda motorunu geliştir!
            </p>
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 mb-4">
            <button
              type="button"
              onClick={() => actionsRef.current.enterPlay()}
              className="min-h-[52px] px-9 py-3 rounded-2xl bg-[#0f766e] hover:bg-[#14b8a6] text-white font-display text-lg font-bold flex items-center gap-2.5 shadow-[0_12px_36px_rgba(15,118,110,0.45)] cursor-pointer transition-transform active:scale-95"
            >
              <Play className="w-5 h-5" fill="currentColor" />
              Sürüşe Başla
            </button>
            <button
              type="button"
              onClick={() => actionsRef.current.enterGarage()}
              className="min-h-[52px] px-7 py-3 rounded-2xl bg-[rgba(180,83,9,0.92)] hover:bg-[#d97706] border border-amber-300/40 text-white font-display text-lg font-bold flex items-center gap-2 cursor-pointer transition-transform active:scale-95"
            >
              <Wrench className="w-5 h-5" />
              Garaj
            </button>
          </div>
        </div>
      )}

      {/* High-Quality Interactive 3D Garage Bottom Dock (leaves bike completely unobstructed!) */}
      {hud.phase === 'garage' && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(95vw,680px)] rounded-2xl bg-[rgba(14,17,23,0.92)] border border-[#2a3342] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[#222936]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setGarageTab('paint')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  garageTab === 'paint' ? 'bg-[#0f766e] text-white' : 'text-[#9aa4b2] hover:text-white'
                }`}
              >
                <Palette className="w-3.5 h-3.5" /> Boya & Jant
              </button>
              <button
                type="button"
                onClick={() => setGarageTab('upgrade')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  garageTab === 'upgrade' ? 'bg-[#d97706] text-white' : 'text-[#9aa4b2] hover:text-white'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" /> Yükseltmeler
              </button>
            </div>
            <span className="text-[11px] text-[#9aa4b2] hidden sm:inline">
              Motoru döndürmek için sürükle
            </span>
          </div>

          <div className="p-3.5">
            {garageTab === 'paint' ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-[#9aa4b2] w-14">BOYA:</span>
                  {BIKE_PAINTS.map((sw) => {
                    const owned = save.ownedPaints.includes(sw.id);
                    const active = save.selectedPaint === sw.id;
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => selectOrBuyPaint(sw.id)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1a222d] border-white text-white'
                            : 'bg-[#12161d] border-[#263040] text-[#cbd5e1] hover:border-white/40'
                        }`}
                      >
                        <span className="w-3.5 h-3.5 rounded-full border border-white/30" style={{ backgroundColor: sw.hex }} />
                        <span>{sw.label}</span>
                        {active ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : !owned ? (
                          <span className="text-[10px] font-mono text-amber-300">{sw.price}₺</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-[#9aa4b2] w-14">JANT:</span>
                  {RIM_COLORS.map((sw) => {
                    const owned = save.ownedRims.includes(sw.id);
                    const active = save.selectedRim === sw.id;
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => selectOrBuyRim(sw.id)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1a222d] border-white text-white'
                            : 'bg-[#12161d] border-[#263040] text-[#cbd5e1] hover:border-white/40'
                        }`}
                      >
                        <span className="w-3.5 h-3.5 rounded-full border border-white/30" style={{ backgroundColor: sw.hex }} />
                        <span>{sw.label}</span>
                        {active ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : !owned ? (
                          <span className="text-[10px] font-mono text-amber-300">{sw.price}₺</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { key: 'engineLevel' as const, label: 'Motor', max: 4, base: 180, icon: Gauge },
                  { key: 'nitroLevel' as const, label: 'Nitro', max: 4, base: 160, icon: Zap },
                  { key: 'handlingLevel' as const, label: 'Yol Tutuş', max: 4, base: 150, icon: Shield },
                  { key: 'boxLevel' as const, label: 'Kargo Kutusu', max: 3, base: 240, icon: Box },
                ].map((u) => {
                  const Icon = u.icon;
                  const lv = save[u.key];
                  const isMax = lv >= u.max;
                  const cost = getUpgradeCost(lv, u.base);
                  return (
                    <button
                      key={u.key}
                      type="button"
                      disabled={isMax}
                      onClick={() => upgradeStat(u.key, u.max, u.base, u.label)}
                      className={`p-2.5 rounded-xl border text-left flex flex-col gap-1 transition-colors ${
                        isMax
                          ? 'bg-[#112224] border-emerald-500/40 cursor-default'
                          : 'bg-[#151a22] border-[#293446] hover:border-amber-400/60 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Icon className="w-4 h-4 text-amber-400" />
                        <span className="text-[11px] font-mono font-bold text-white">Sv.{lv}/{u.max}</span>
                      </div>
                      <span className="text-xs font-bold text-[#f2f4f7]">{u.label}</span>
                      <span className={`text-[11px] font-mono font-semibold ${isMax ? 'text-emerald-300' : 'text-amber-300'}`}>
                        {isMax ? 'MAKSİMUM' : `${cost} ₺`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active Driving Controls (Always-visible SOL / SAĞ arrows + Manual FREN / NİTRO / GAZ) */}
      {hud.phase === 'playing' && (
        <div className="absolute bottom-0 left-0 right-0 z-20 px-2.5 sm:px-5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-5 flex items-end justify-between gap-2 sm:gap-3 pointer-events-none">
          <div className="flex flex-col gap-2 pointer-events-auto">
            <div className="px-3 py-1.5 sm:px-4 sm:py-2.5 rounded-2xl bg-[rgba(11,13,16,0.78)] border border-white/15 flex items-baseline gap-1.5 self-start">
              <span className="font-mono text-2xl sm:text-4xl font-bold leading-none text-white tabular-nums">
                {hud.speedKmh}
              </span>
              <span className="text-[10px] sm:text-xs font-medium text-[#cbd5e1]">KM/S</span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2" role="group" aria-label="Yön tuşları">
              <button
                type="button"
                aria-label="Sola dön"
                aria-pressed={pressedTouch.left}
                {...touchBtnHandlers('left')}
                className={`w-[50px] h-[52px] sm:w-[62px] sm:h-[60px] rounded-2xl border flex flex-col items-center justify-center text-white cursor-pointer touch-none select-none transition-colors ${
                  pressedTouch.left
                    ? 'bg-[#0f766e] border-teal-200/70'
                    : 'bg-[rgba(15,19,25,0.86)] border-white/25 hover:bg-[rgba(30,41,59,0.92)]'
                }`}
              >
                <ChevronLeft className="w-6 h-6 sm:w-7 sm:h-7" />
                <span className="text-[9px] font-bold tracking-wide leading-none -mt-0.5 text-white/85">SOL</span>
              </button>
              <button
                type="button"
                aria-label="Sağa dön"
                aria-pressed={pressedTouch.right}
                {...touchBtnHandlers('right')}
                className={`w-[50px] h-[52px] sm:w-[62px] sm:h-[60px] rounded-2xl border flex flex-col items-center justify-center text-white cursor-pointer touch-none select-none transition-colors ${
                  pressedTouch.right
                    ? 'bg-[#0f766e] border-teal-200/70'
                    : 'bg-[rgba(15,19,25,0.86)] border-white/25 hover:bg-[rgba(30,41,59,0.92)]'
                }`}
              >
                <ChevronRight className="w-6 h-6 sm:w-7 sm:h-7" />
                <span className="text-[9px] font-bold tracking-wide leading-none -mt-0.5 text-white/85">SAĞ</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2 pointer-events-auto">
            {hud.combo > 1 && (
              <div className="px-2.5 py-1 rounded-lg bg-[rgba(180,83,9,0.9)] border border-amber-300/40 text-[11px] font-bold text-amber-50">
                <Package className="w-3 h-3 inline mr-1" />
                {hud.combo}x Seri Teslimat!
              </div>
            )}

            <div className="w-36 sm:w-48 px-3 py-1.5 sm:px-3.5 sm:py-2.5 rounded-2xl bg-[rgba(11,13,16,0.78)] border border-white/15 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] sm:text-xs font-semibold">
                <span className={hud.isBoosting ? 'text-[#fde68a]' : 'text-[#f2f4f7]'}>NİTRO</span>
                <span className="font-mono text-[#cbd5e1] tabular-nums">{hud.nitro}%</span>
              </div>
              <div className="h-2 sm:h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-75"
                  style={{
                    width: `${hud.nitro}%`,
                    background: hud.isBoosting
                      ? 'linear-gradient(90deg, #ea580c, #fde68a)'
                      : 'linear-gradient(90deg, #0d9488, #2dd4bf)',
                  }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                aria-label="Fren"
                aria-pressed={pressedTouch.down}
                {...touchBtnHandlers('down')}
                className={`min-h-[52px] sm:min-h-[60px] px-2.5 sm:px-4 rounded-2xl border font-display text-[11px] sm:text-sm font-bold text-red-50 transition-colors cursor-pointer touch-none select-none ${
                  pressedTouch.down
                    ? 'bg-[#dc2626] border-red-200/70'
                    : 'bg-[rgba(127,29,29,0.88)] hover:bg-[rgba(185,28,28,0.92)] border-red-300/30'
                }`}
              >
                FREN
              </button>
              <button
                type="button"
                aria-label="Nitro"
                aria-pressed={pressedTouch.nitro}
                {...touchBtnHandlers('nitro')}
                className={`min-h-[52px] sm:min-h-[60px] px-2.5 sm:px-4 rounded-2xl border font-display text-[11px] sm:text-sm font-bold flex items-center gap-1 transition-colors cursor-pointer touch-none select-none ${
                  hud.isBoosting || pressedTouch.nitro
                    ? 'bg-[#d97706] border-[#fef3c7] text-white'
                    : 'bg-[rgba(217,119,6,0.9)] border-white/25 text-white hover:bg-[#f59e0b]'
                }`}
              >
                <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="currentColor" />
                <span>NİTRO</span>
              </button>
              <button
                type="button"
                aria-label="Gaz"
                aria-pressed={pressedTouch.up}
                {...touchBtnHandlers('up')}
                className={`min-h-[52px] sm:min-h-[60px] px-3 sm:px-5 rounded-2xl border font-display text-[11px] sm:text-sm font-bold text-white transition-colors cursor-pointer touch-none select-none ${
                  pressedTouch.up
                    ? 'bg-[#14b8a6] border-teal-100/80'
                    : 'bg-[rgba(15,118,110,0.92)] hover:bg-[rgba(13,148,136,0.95)] border-teal-200/35'
                }`}
              >
                GAZ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible 16-Effect Realism Drawer */}
      {showFxPanel && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(94vw,700px)] max-h-[68dvh] flex flex-col rounded-2xl bg-[rgba(14,17,23,0.95)] border border-[#2a3342] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#222936]">
            <div>
              <h3 className="font-display text-base font-bold text-[#f2f4f7]">
                Grafik & Gerçekçilik Efektleri ({enabledCount + 1}/16)
              </h3>
              <p className="text-[11px] text-[#9aa4b2]">06 High Poly Motosiklet modeli daima aktiftir.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowFxPanel(false)}
              aria-label="Paneli kapat"
              className="min-w-[36px] min-h-[36px] rounded-xl text-[#9aa4b2] hover:text-white hover:bg-[#1f2632] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 space-y-3 overflow-y-auto">
            <div className="flex items-center gap-1.5">
              {(['low', 'medium', 'high', 'ultra'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`flex-1 min-h-[36px] rounded-xl text-xs font-semibold cursor-pointer ${
                    preset === p ? 'bg-[#0f766e] text-white' : 'bg-[#1a212c] text-[#cbd5e1] hover:bg-[#232c3a]'
                  }`}
                >
                  {p === 'low' ? 'Düşük' : p === 'medium' ? 'Orta' : p === 'high' ? 'Yüksek' : 'Ultra'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {COURIER_FX_LABELS.map((item) => {
                const enabled = toggles[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setToggles((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                    className={`flex items-start justify-between gap-2.5 p-2.5 rounded-xl border text-left cursor-pointer ${
                      enabled ? 'bg-[#112224] border-[#14b8a6]/55' : 'bg-[#12161d] border-[#222936] opacity-70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#f2f4f7]">
                        <span className="font-mono text-[#2dd4bf] mr-1.5">{item.num}</span>
                        {item.label}
                      </div>
                      <div className="text-[11px] text-[#9aa4b2] truncate">{item.detail}</div>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        enabled ? 'bg-[#0f766e] text-white' : 'bg-[#222936] text-[#9aa4b2]'
                      }`}
                    >
                      {enabled ? 'AÇIK' : 'KAPALI'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
