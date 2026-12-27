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
  RotateCw,
  Maximize2,
  Minimize2,
  Flame,
  ChevronLeft,
  ChevronRight,
  X,
  Smartphone,
} from 'lucide-react';
import { createProceduralTexturePack } from './textures';
import { createHypercar, type HypercarRig } from './carMesh';
import { createHighwayEnvironment } from './environment';
import { MOTION_BLUR_SHADER } from './shaders';
import { EngineAudio } from './audio';
import {
  DEFAULT_GRAPHICS_TOGGLES,
  GRAPHICS_FEATURE_LABELS,
  type GraphicsPreset,
  type GraphicsToggles,
  type HudSnapshot,
} from './types';

const BEST_SCORE_KEY = 'oyun_bassi_nitro_best_v1';
const LANE_XS = [-4.2, -1.65, 1.65, 4.2];
const RIVAL_COLORS = [0xb91c1c, 0xcbd5e1, 0x059669, 0xd97706];

interface RivalCar {
  rig: HypercarRig;
  laneX: number;
  targetLaneX: number;
  z: number;
  speedMs: number;
  nearMissed: boolean;
  overtaken: boolean;
}

interface NitroGecidiGameProps {
  onClose: () => void;
}

function loadBestScore(): number {
  try {
    const val = Number(localStorage.getItem(BEST_SCORE_KEY) || '0');
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): void {
  try {
    localStorage.setItem(BEST_SCORE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage quota errors
  }
}

export function NitroGecidiGame({ onClose }: NitroGecidiGameProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<EngineAudio | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    phase: 'title',
    speedKmh: 162,
    nitro: 100,
    isBoosting: false,
    distanceM: 0,
    score: 0,
    bestScore: loadBestScore(),
    overtakes: 0,
    nearMisses: 0,
    position: 4,
    elapsedSec: 0,
  }));

  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFxPanel, setShowFxPanel] = useState(false);
  const [preset, setPreset] = useState<GraphicsPreset>('high');
  const [toggles, setToggles] = useState<GraphicsToggles>(DEFAULT_GRAPHICS_TOGGLES);
  const [showRotateHint, setShowRotateHint] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [nearMissFlash, setNearMissFlash] = useState(false);

  // Refs synced cleanly into the WebGL animation loop without re-creating the renderer
  const phaseRef = useRef<HudSnapshot['phase']>('title');
  const togglesRef = useRef<GraphicsToggles>(toggles);
  const presetRef = useRef<GraphicsPreset>(preset);
  const inputRef = useRef({
    left: false,
    right: false,
    up: false,
    down: false,
    nitro: false,
  });
  const gameActionsRef = useRef<{ start: () => void; restart: () => void }>({
    start: () => {},
    restart: () => {},
  });

  useEffect(() => {
    togglesRef.current = toggles;
  }, [toggles]);

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  useEffect(() => {
    const checkOrient = () => {
      setShowRotateHint(window.innerWidth < 768 && window.innerHeight > window.innerWidth);
    };
    checkOrient();
    window.addEventListener('resize', checkOrient);
    window.addEventListener('orientationchange', checkOrient);
    return () => {
      window.removeEventListener('resize', checkOrient);
      window.removeEventListener('orientationchange', checkOrient);
    };
  }, []);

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
      if (down && code === 'KeyH') {
        setShowFxPanel((p) => !p);
      }
      if (down && code === 'Enter' && (phaseRef.current === 'title' || phaseRef.current === 'crashed')) {
        gameActionsRef.current.start();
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

  // Core Three.js WebGL Engine lifecycle (mounted once!)
  useEffect(() => {
    const mount = canvasHostRef.current;
    if (!mount) return;

    // Detect software WebGL (SwiftShader/llvmpipe) to pace rendering cost safely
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
    renderer.toneMappingExposure = 0.76;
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
    scene.background = new THREE.Color(0x9c6b4d);
    const horizonFog = new THREE.FogExp2(0x9c6b4d, 0.0029);
    scene.fog = horizonFog;

    // Main chase camera & mirrored planar reflection camera
    const camera = new THREE.PerspectiveCamera(58, width / height, 0.2, 650);
    camera.position.set(0, 2.55, 6.2);
    const refCamera = camera.clone();

    // Offscreen planar reflection render target (skipped on software WebGL for smooth pacing)
    const refRT = !isSoftwareGl
      ? new THREE.WebGLRenderTarget(Math.floor(width * 0.5), Math.floor(height * 0.5), {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
        })
      : null;

    // Environment reflection map (gives clearcoat hypercar rich glossy sunset sheen!)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    // Warm low-horizon sun lighting rig positioned slightly off-center so road & traffic stay crystal clear
    const sunDir = new THREE.Vector3(0.24, 0.21, -1).normalize();
    const sunLight = new THREE.DirectionalLight(0xf5a664, 1.35);
    sunLight.position.copy(sunDir).multiplyScalar(120);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 260;
    sunLight.shadow.camera.left = -22;
    sunLight.shadow.camera.right = 22;
    sunLight.shadow.camera.top = 24;
    sunLight.shadow.camera.bottom = -14;
    sunLight.shadow.radius = 5;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0xc28a9e, 0x2f2322, 0.95);
    scene.add(hemiLight);

    // Subtle rim light from behind-left to carve the cobalt fenders
    const rimLight = new THREE.DirectionalLight(0xe58a54, 0.55);
    rimLight.position.set(-14, 10, 18);
    scene.add(rimLight);

    // Procedural textures & world-locked sunset highway
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const texPack = createProceduralTexturePack(maxAniso);
    const env = createHighwayEnvironment(texPack, sunDir);
    scene.add(env.root);

    // Hero sculpted cobalt hypercar
    const playerCar = createHypercar({
      paintColor: 0x1e40af, // electric cobalt metallic blue matching reference image
      plateTexture: texPack.plateTexture,
      contactShadowTexture: texPack.contactShadowTexture,
      includeNitroFlames: true,
    });
    scene.add(playerCar.root);

    // 4 AI Rival sports cars sharing lanes
    const rivals: RivalCar[] = [];
    for (let i = 0; i < 4; i++) {
      const rig = createHypercar({
        paintColor: RIVAL_COLORS[i % RIVAL_COLORS.length],
        contactShadowTexture: texPack.contactShadowTexture,
        includeNitroFlames: false,
        isRival: true,
      });
      const laneX = LANE_XS[i % LANE_XS.length];
      const startZ = -34 - i * 44;
      rig.root.position.set(laneX, 0, startZ);
      scene.add(rig.root);
      rivals.push({
        rig,
        laneX,
        targetLaneX: laneX,
        z: startZ,
        speedMs: 28 + i * 3.8,
        nearMissed: false,
        overtaken: false,
      });
    }

    // Post-processing composer (GPU only: Bloom + Radial Speed Motion Blur + ACES Filmic Output)
    const composer = !isSoftwareGl ? new EffectComposer(renderer) : null;
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.16, // subtle focused glow strictly on bright nitro core & taillights
      0.26,
      1.65  // high HDR threshold so sunset sky and road stay soft on the eyes
    );
    const motionBlurPass = new ShaderPass(MOTION_BLUR_SHADER);
    motionBlurPass.uniforms.uCenter.value = new THREE.Vector2(0.5, 0.28);
    const outputPass = new OutputPass();

    if (composer) {
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(motionBlurPass);
      composer.addPass(outputPass);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pre-allocate reusable math objects outside render loop
    const _carPos = new THREE.Vector3();
    const _camTarget = new THREE.Vector3();
    const _refTarget = new THREE.Vector3();

    // Game physics state
    const state = {
      travel: 0,
      speedMs: 45, // ~162 km/h showcase cruise on title screen
      carX: 0,
      carVx: 0,
      curve: 0,
      curveTarget: 0,
      curveTimer: 4,
      nitro: 100,
      boostLevel: 0, // smoothed 0..1 for flames, bloom & road bounce light
      distanceM: 0,
      score: 0,
      bestScore: loadBestScore(),
      overtakes: 0,
      nearMisses: 0,
      elapsedSec: 0,
      shake: 0,
      hudTimer: 0,
      timeSec: 0,
    };

    const audio = new EngineAudio();
    audioRef.current = audio;

    const resetRace = (newPhase: HudSnapshot['phase']) => {
      phaseRef.current = newPhase;
      state.speedMs = newPhase === 'playing' ? 0 : 45;
      state.carX = 0;
      state.carVx = 0;
      state.curve = 0;
      state.curveTarget = 0;
      state.nitro = 100;
      state.boostLevel = newPhase === 'title' ? 0.92 : 0;
      state.distanceM = 0;
      state.score = 0;
      state.overtakes = 0;
      state.nearMisses = 0;
      state.elapsedSec = 0;
      state.shake = 0;

      for (let i = 0; i < rivals.length; i++) {
        const r = rivals[i];
        const laneIdx = i % LANE_XS.length;
        r.laneX = LANE_XS[laneIdx];
        r.targetLaneX = r.laneX;
        r.z = -38 - i * 48;
        r.speedMs = 26 + i * 3.4;
        r.nearMissed = false;
        r.overtaken = false;
      }

      if (newPhase === 'playing') {
        audio.start();
      }
      setHud({
        phase: newPhase,
        speedKmh: Math.round(state.speedMs * 3.6),
        nitro: Math.round(state.nitro),
        isBoosting: false,
        distanceM: 0,
        score: 0,
        bestScore: state.bestScore,
        overtakes: 0,
        nearMisses: 0,
        position: 4,
        elapsedSec: 0,
      });
    };

    gameActionsRef.current = {
      start: () => resetRace('playing'),
      restart: () => resetRace('playing'),
    };

    const onResize = () => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      refCamera.aspect = w / h;
      refCamera.updateProjectionMatrix();
      renderer.setSize(w, h);
      env.setResolution(w, h);
      if (composer) composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
      if (refRT) refRT.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
    };
    window.addEventListener('resize', onResize);

    // Main simulation & rendering loop (software-WebGL safe pacing)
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
        if (!done) {
          frameId = window.setTimeout(poll, 5);
        } else {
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
      const isPlaying = phaseRef.current === 'playing';
      const isTitle = phaseRef.current === 'title';

      // Smooth dynamic mountain road curve evolution
      state.curveTimer -= dt;
      if (state.curveTimer <= 0) {
        state.curveTimer = 4.2 + Math.random() * 4.5;
        state.curveTarget = (Math.random() - 0.5) * 1.45;
      }
      state.curve = THREE.MathUtils.damp(state.curve, state.curveTarget, 0.55, dt);

      let isBoosting = false;
      let steerInput = 0;

      if (isTitle) {
        // Cinematic showcase cruise matching reference shot with live twin nitro flames!
        state.speedMs = THREE.MathUtils.damp(state.speedMs, 58, 1.5, dt);
        state.carX = Math.sin(state.timeSec * 0.42) * 1.35;
        state.carVx = Math.cos(state.timeSec * 0.42) * 0.8;
        isBoosting = true;
        state.boostLevel = THREE.MathUtils.damp(state.boostLevel, 0.95, 4.5, dt);
      } else if (isPlaying) {
        state.elapsedSec += dt;
        const inp = inputRef.current;
        steerInput = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);

        const wantsBoost = inp.nitro && state.nitro > 4;
        if (wantsBoost) {
          isBoosting = true;
          state.nitro = Math.max(0, state.nitro - 28 * dt);
        } else {
          state.nitro = Math.min(100, state.nitro + 7.5 * dt);
        }
        state.boostLevel = THREE.MathUtils.damp(state.boostLevel, isBoosting ? 1.0 : 0.0, 9.0, dt);

        // Manual throttle & brake physics (no auto-gas!)
        const topSpeed = isBoosting ? 98 : inp.down ? 0 : inp.up ? 72 : 0;
        const accelRate = isBoosting ? 2.8 : inp.down ? 3.8 : inp.up ? 1.65 : 0.55;
        state.speedMs = THREE.MathUtils.damp(state.speedMs, topSpeed, accelRate, dt);
        if (!isBoosting && !inp.up && state.speedMs < 0.15) state.speedMs = 0;

        // Lateral steering physics + gentle road curve centrifugal pull when moving
        const steeringScale = Math.min(1, state.speedMs / 10);
        const targetVx = steerInput * 10.5 * steeringScale - state.curve * (state.speedMs * 0.025);
        state.carVx = THREE.MathUtils.damp(state.carVx, targetVx, 8.5, dt);
        state.carX += state.carVx * dt;

        // Keep car inside guardrail / cliff walls
        const maxSide = 5.45;
        if (state.carX < -maxSide) {
          state.carX = -maxSide;
          state.carVx = Math.max(0, state.carVx * -0.35);
          state.shake = Math.max(state.shake, 0.14);
        } else if (state.carX > maxSide) {
          state.carX = maxSide;
          state.carVx = Math.min(0, state.carVx * -0.35);
          state.shake = Math.max(state.shake, 0.14);
        }

        const stepDist = state.speedMs * dt;
        state.distanceM += stepDist;
        state.score += stepDist * (isBoosting ? 1.65 : 1.0);
        if (state.score > state.bestScore) {
          state.bestScore = Math.floor(state.score);
        }
      } else {
        // Crashed state: roll smoothly to stop
        state.speedMs = THREE.MathUtils.damp(state.speedMs, 0, 2.2, dt);
        state.boostLevel = THREE.MathUtils.damp(state.boostLevel, 0, 6.0, dt);
      }

      state.travel += state.speedMs * dt;
      state.shake = Math.max(0, state.shake - dt * 1.4);

      // Update player car transform, roll, pitch, wheel spin & steering
      _carPos.set(state.carX, 0, 0);
      playerCar.root.position.copy(_carPos);
      playerCar.root.rotation.y = THREE.MathUtils.damp(
        playerCar.root.rotation.y,
        -state.carVx * 0.028 + state.curve * 0.025,
        8,
        dt
      );
      playerCar.root.rotation.z = THREE.MathUtils.damp(
        playerCar.root.rotation.z,
        -state.carVx * 0.011,
        10,
        dt
      );
      // Slight squat under nitro acceleration
      playerCar.root.rotation.x = THREE.MathUtils.damp(
        playerCar.root.rotation.x,
        isBoosting ? 0.022 : 0,
        8,
        dt
      );

      for (const w of playerCar.wheels) {
        w.rotation.x -= (state.speedMs * dt) / 0.355;
      }
      for (const piv of playerCar.frontPivots) {
        piv.rotation.y = THREE.MathUtils.damp(piv.rotation.y, -steerInput * 0.28, 12, dt);
      }

      // Apply Nitro flame shaders + blazing orange dynamic road light
      playerCar.flameGroup.visible = state.boostLevel > 0.02;
      for (const fm of playerCar.flameMaterials) {
        fm.uniforms.uTime.value = state.timeSec;
        fm.uniforms.uBoost.value = state.boostLevel;
      }
      playerCar.flameGroup.scale.set(
        0.92 + state.boostLevel * 0.28,
        0.92 + state.boostLevel * 0.28,
        0.65 + state.boostLevel * (0.9 + Math.sin(state.timeSec * 46) * 0.14)
      );
      playerCar.nitroLight.intensity = state.boostLevel * (fx.emissiveBloom ? 4.5 : 2.5);
      playerCar.brakeLightMat.emissiveIntensity = isPlaying && inputRef.current.down ? 1.85 : 1.05;

      // Update live toggles on car & environment materials
      playerCar.bodyPaintMat.clearcoat = fx.clearcoat ? 1.0 : 0.0;
      playerCar.bodyPaintMat.roughness = fx.clearcoat ? 0.22 : 0.48;
      const aoChild = playerCar.root.getObjectByName('ao_contact_shadow');
      if (aoChild) aoChild.visible = fx.ambientOcclusion;

      env.cliffMaterial.normalScale.set(fx.normalMapping ? 2.1 : 0, fx.normalMapping ? 2.1 : 0);
      env.roadMaterial.uniforms.uEnableNoise.value = fx.proceduralNoise ? 1 : 0;
      env.roadMaterial.uniforms.uEnableRoughness.value = fx.roughnessMap ? 1 : 0;
      env.roadMaterial.uniforms.uEnableAO.value = fx.ambientOcclusion ? 1 : 0;
      env.roadMaterial.uniforms.uEnableReflection.value = fx.planarReflection ? 1 : 0;
      env.roadMaterial.uniforms.uEnableShadows.value = fx.softShadows ? 1 : 0;
      env.roadMaterial.uniforms.uEnableFog.value = fx.volumetricFog ? 1 : 0;
      env.roadMaterial.uniforms.uEnableBloom.value = fx.emissiveBloom ? 1 : 0;
      env.fogLayersGroup.visible = fx.volumetricFog;
      horizonFog.density = fx.volumetricFog ? 0.0029 : 0.0004;
      sunLight.castShadow = !isSoftwareGl && fx.softShadows && pName !== 'low';
      renderer.toneMapping = fx.acesToneMapping
        ? THREE.ACESFilmicToneMapping
        : THREE.NoToneMapping;

      // Update AI Rival traffic / racers
      let aheadCount = 0;
      for (let i = 0; i < rivals.length; i++) {
        const r = rivals[i];
        const relZSpeed = state.speedMs - r.speedMs;
        r.z += relZSpeed * dt;

        // Smooth lane drift along bend
        r.laneX = THREE.MathUtils.damp(r.laneX, r.targetLaneX, 2.2, dt);
        const distZ = Math.max(0, -r.z);
        const bendX = state.curve * distZ * distZ * 0.00042;
        r.rig.root.position.set(r.laneX + bendX, 0, r.z);
        r.rig.root.rotation.y = state.curve * distZ * 0.0008;
        for (const w of r.rig.wheels) {
          w.rotation.x -= (r.speedMs * dt) / 0.355;
        }
        const rAo = r.rig.root.getObjectByName('ao_contact_shadow');
        if (rAo) rAo.visible = fx.ambientOcclusion;

        if (r.z < 0) aheadCount++;

        // Collision & Near-miss detection while playing
        if (isPlaying && Math.abs(r.z) < 4.15 && !isTitle) {
          const dx = Math.abs(state.carX - r.laneX);
          if (dx < 1.92) {
            if (isBoosting) {
              // Slight brush forgiveness / knock rival off-lane slightly when boosting
              r.targetLaneX = r.laneX > state.carX ? Math.min(4.8, r.laneX + 1.8) : Math.max(-4.8, r.laneX - 1.8);
              state.shake = 0.25;
              audio.playCrash();
            } else {
              phaseRef.current = 'crashed';
              state.shake = 0.42;
              audio.playCrash();
              saveBestScore(state.bestScore);
            }
          } else if (dx < 3.1 && !r.nearMissed && r.z > -1.5) {
            r.nearMissed = true;
            state.nearMisses += 1;
            state.nitro = Math.min(100, state.nitro + 18);
            state.score += 120;
            audio.playNearMiss();
            setNearMissFlash(true);
            window.setTimeout(() => setNearMissFlash(false), 650);
          }
        }

        if (isPlaying && r.z > 2.5 && !r.overtaken) {
          r.overtaken = true;
          state.overtakes += 1;
          state.score += 60;
        }

        // Recycle passed rivals far down the highway
        if (r.z > 18) {
          r.z = -140 - Math.random() * 65;
          r.laneX = LANE_XS[Math.floor(Math.random() * LANE_XS.length)];
          r.targetLaneX = r.laneX;
          r.speedMs = 26 + Math.random() * 14;
          r.nearMissed = false;
          r.overtaken = false;
        }
      }

      env.update(state.travel, state.curve, state.timeSec, _carPos, state.boostLevel);

      // Dynamic chase camera with speed FOV kick & subtle shake
      const targetFov = 58 + Math.min(16, (state.speedMs - 30) * 0.14) + state.boostLevel * 9;
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5.5, dt);
      camera.updateProjectionMatrix();

      const shakeX = (Math.random() - 0.5) * (state.shake + state.boostLevel * 0.045);
      const shakeY = (Math.random() - 0.5) * (state.shake + state.boostLevel * 0.03);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, state.carX * 0.72 + shakeX, 6.0, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, 2.38 + state.boostLevel * -0.1 + shakeY, 6.0, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, 5.95 + state.boostLevel * 0.65, 5.0, dt);
      _camTarget.set(state.carX * 0.45 + state.curve * 4.5, 1.05, -26);
      camera.lookAt(_camTarget);

      // Secondary real Planar Reflection pass (GPU only when enabled)
      const useRealRef = Boolean(refRT && fx.planarReflection && pName !== 'low');
      if (useRealRef && refRT) {
        refCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
        _refTarget.set(_camTarget.x, -_camTarget.y, _camTarget.z);
        refCamera.lookAt(_refTarget);
        refCamera.updateMatrixWorld();

        env.roadMesh.visible = false;
        renderer.setRenderTarget(refRT);
        renderer.render(scene, refCamera);
        renderer.setRenderTarget(null);
        env.roadMesh.visible = true;
        env.setReflectionTexture(refRT.texture);
      } else {
        env.setReflectionTexture(null);
      }

      // Update post-processing passes & render frame
      if (composer) {
        bloomPass.enabled = fx.emissiveBloom && pName !== 'low';
        bloomPass.strength = 0.11 + state.boostLevel * 0.09;
        const speedBlur = Math.max(0, (state.speedMs - 38) / 90) * 0.022 + state.boostLevel * 0.038;
        motionBlurPass.enabled = fx.motionBlur && pName !== 'low';
        motionBlurPass.uniforms.uStrength.value = speedBlur;
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      // Engine & nitro Web Audio feedback
      audio.update(state.speedMs / 65, isBoosting && isPlaying, isPlaying);

      // Throttle React HUD updates (~12 Hz) so React never fights WebGL frame pacing
      state.hudTimer += dt;
      if (state.hudTimer >= 0.08) {
        state.hudTimer = 0;
        setHud({
          phase: phaseRef.current,
          speedKmh: Math.round(state.speedMs * 3.6),
          nitro: Math.round(state.nitro),
          isBoosting,
          distanceM: Math.floor(state.distanceM),
          score: Math.floor(state.score),
          bestScore: state.bestScore,
          overtakes: state.overtakes,
          nearMisses: state.nearMisses,
          position: Math.max(1, Math.min(4, aheadCount + 1)),
          elapsedSec: state.elapsedSec,
        });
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
      env.dispose();
      playerCar.dispose();
      for (const r of rivals) r.rig.dispose();
      envRT.dispose();
      refRT?.dispose();
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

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
      });
    } else if (nextPreset === 'medium') {
      setToggles({
        ...DEFAULT_GRAPHICS_TOGGLES,
        planarReflection: false,
        motionBlur: false,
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
      if (!document.fullscreenElement && rootRef.current) {
        await rootRef.current.requestFullscreen();
        if ('orientation' in screen) {
          const orient = screen.orientation as ScreenOrientation & {
            lock?: (o: string) => Promise<void>;
          };
          orient.lock?.('landscape').catch(() => {});
        }
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted inside nested iframes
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

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-50 bg-[#080a0d] text-[#f2f4f7] overflow-hidden select-none touch-none"
      role="dialog"
      aria-modal="true"
      aria-label="Nitro Geçidi 3D Yarış Oyunu"
    >
      {/* Dedicated WebGL canvas host */}
      <div ref={canvasHostRef} className="absolute inset-0 w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0b0d10]/95 p-6 text-center">
          <div className="max-w-sm space-y-3">
            <h2 className="font-display text-xl font-bold">3D Ekran Açılamadı</h2>
            <p className="text-sm text-[#9aa4b2]">{webglError}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-[#ff5c28] text-white text-sm font-semibold cursor-pointer"
            >
              Geri Dön
            </button>
          </div>
        </div>
      )}

      {/* Minimal Top HUD Bar (solid translucent rgba — no backdrop-blur over WebGL!) */}
      <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 px-3 sm:px-5 pt-3 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3 rounded-xl bg-[rgba(11,13,16,0.78)] hover:bg-[rgba(22,26,33,0.94)] border border-white/15 text-xs sm:text-sm font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Geri Dön</span>
          </button>

          {hud.phase === 'playing' && (
            <div className="hidden sm:flex items-center gap-3 px-3.5 h-10 rounded-xl bg-[rgba(11,13,16,0.72)] border border-white/12 text-xs tabular-nums">
              <span className="font-mono text-[#ff9b75] font-semibold">
                {hud.score.toLocaleString('tr-TR')} puan
              </span>
              <span className="text-white/30">·</span>
              <span className="text-[#d8dee9]">{hud.distanceM} m</span>
              <span className="text-white/30">·</span>
              <span className="text-[#d8dee9]">Sıra {hud.position}/4</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => setShowFxPanel((p) => !p)}
            aria-label="Grafik ayarları"
            className={`min-h-[40px] px-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              showFxPanel
                ? 'bg-[#ff5c28] border-[#ff5c28] text-white'
                : 'bg-[rgba(11,13,16,0.78)] hover:bg-[rgba(22,26,33,0.94)] border-white/15 text-[#f2f4f7]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">12 Efekt</span>
          </button>

          <button
            type="button"
            onClick={toggleAudio}
            aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[rgba(11,13,16,0.78)] hover:bg-[rgba(22,26,33,0.94)] border border-white/15 flex items-center justify-center cursor-pointer transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#f87171]" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[rgba(11,13,16,0.78)] hover:bg-[rgba(22,26,33,0.94)] border border-white/15 flex items-center justify-center cursor-pointer transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Landscape tip on narrow portrait phones */}
      {showRotateHint && (
        <div className="absolute top-16 left-3 right-3 z-20 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[rgba(28,18,12,0.88)] border border-[#ff7a47]/40 text-xs text-[#ffd2be]">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 rotate-90 shrink-0 text-[#ff7a47]" />
            <span>Daha geniş görüş için telefonu yatay çevirebilirsin.</span>
          </div>
          <button type="button" onClick={() => setShowRotateHint(false)} className="underline cursor-pointer">
            Kapat
          </button>
        </div>
      )}

      {/* Subtle near-miss flash feedback */}
      {nearMissFlash && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-xl bg-[rgba(255,92,40,0.92)] text-white text-xs font-bold tracking-wide pointer-events-none">
          YAKIN GEÇİŞ · +120 PUAN · +NİTRO
        </div>
      )}

      {/* Title Overlay — floats cleanly with zero dark backdrop wall so the live sunset 3D road shines! */}
      {hud.phase === 'title' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-between py-20 px-4 pointer-events-none">
          <div className="text-center space-y-2 mt-4">
            <p className="text-xs sm:text-sm font-medium text-[#ffe2c7] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
              Oyun Bassı · 3D WebGL
            </p>
            <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.75)]">
              Nitro Geçidi
            </h1>
            <p className="text-xs sm:text-sm text-[#f7e3d4] max-w-md mx-auto drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
              W/S veya GAZ/FREN ile hızlan · A/D ile dön · Shift / Boşluk ile nitro
            </p>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-3 mb-4">
            <button
              type="button"
              onClick={() => gameActionsRef.current.start()}
              className="min-h-[52px] px-10 py-3 rounded-2xl bg-[#ff5c28] hover:bg-[#ff7347] text-white font-display text-lg font-bold flex items-center gap-2.5 shadow-[0_12px_36px_rgba(255,92,40,0.45)] cursor-pointer transition-transform active:scale-95"
            >
              <Play className="w-5 h-5" fill="currentColor" />
              Yarışı Başlat
            </button>
            {hud.bestScore > 0 && (
              <span className="text-xs font-mono text-[#f7e3d4] drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] tabular-nums">
                En yüksek puan: {hud.bestScore.toLocaleString('tr-TR')}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Crashed / Game Over Overlay */}
      {hud.phase === 'crashed' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[rgba(8,10,13,0.68)] p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#11151b] border border-[#2b3444] p-7 text-center space-y-5 shadow-2xl">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-[#f2f4f7]">Çarpışma</h2>
              <p className="text-sm text-[#9aa4b2]">Tekerlekler kaydı, tekrar dene!</p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-left bg-[#161b23] border border-[#232b38] rounded-2xl p-4">
              <div>
                <div className="text-xs text-[#9aa4b2]">Puan</div>
                <div className="font-mono text-lg font-bold text-[#ff7a47] tabular-nums">
                  {hud.score.toLocaleString('tr-TR')}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9aa4b2]">En Yüksek</div>
                <div className="font-mono text-lg font-bold text-[#f2f4f7] tabular-nums">
                  {hud.bestScore.toLocaleString('tr-TR')}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9aa4b2]">Mesafe</div>
                <div className="font-mono text-sm font-semibold text-[#d8dee9] tabular-nums">
                  {hud.distanceM} m
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9aa4b2]">Yakın Geçiş</div>
                <div className="font-mono text-sm font-semibold text-[#d8dee9] tabular-nums">
                  {hud.nearMisses}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] rounded-xl bg-[#1c232e] hover:bg-[#263040] text-sm font-medium text-[#f2f4f7] cursor-pointer"
              >
                Geri Dön
              </button>
              <button
                type="button"
                onClick={() => gameActionsRef.current.restart()}
                className="flex-1 min-h-[44px] rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] text-sm font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
                Tekrar Oyna
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Driving HUD + Touch Controls (Always-visible SOL / SAĞ arrows + FREN / NİTRO / GAZ) */}
      {hud.phase === 'playing' && (
        <div className="absolute bottom-0 left-0 right-0 z-20 px-2.5 sm:px-5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-5 flex items-end justify-between gap-2 sm:gap-3 pointer-events-none">
          {/* Left: Speedometer + Always-visible directional arrow pads */}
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
                    ? 'bg-[#ff5c28] border-orange-200/80'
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
                    ? 'bg-[#ff5c28] border-orange-200/80'
                    : 'bg-[rgba(15,19,25,0.86)] border-white/25 hover:bg-[rgba(30,41,59,0.92)]'
                }`}
              >
                <ChevronRight className="w-6 h-6 sm:w-7 sm:h-7" />
                <span className="text-[9px] font-bold tracking-wide leading-none -mt-0.5 text-white/85">SAĞ</span>
              </button>
            </div>
          </div>

          {/* Right: Nitro Gauge + Brake / Nitro / Gas Touch Pedals */}
          <div className="flex flex-col items-end gap-2 pointer-events-auto">
            <div className="w-36 sm:w-48 px-3 py-1.5 sm:px-3.5 sm:py-2.5 rounded-2xl bg-[rgba(11,13,16,0.78)] border border-white/15 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] sm:text-xs font-semibold">
                <span className={hud.isBoosting ? 'text-[#ffd08a]' : 'text-[#f2f4f7]'}>NİTRO</span>
                <span className="font-mono text-[#cbd5e1] tabular-nums">{hud.nitro}%</span>
              </div>
              <div className="h-2 sm:h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-75"
                  style={{
                    width: `${hud.nitro}%`,
                    background: hud.isBoosting
                      ? 'linear-gradient(90deg, #ff5c28, #ffd99a)'
                      : 'linear-gradient(90deg, #ff5c28, #e0863a)',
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
                    ? 'bg-[#e06a1e] border-[#ffd99a] text-white'
                    : 'bg-[rgba(230,82,34,0.9)] border-white/25 text-white hover:bg-[#ff6d3d]'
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
                    ? 'bg-[#16a34a] border-emerald-100/80'
                    : 'bg-[rgba(21,128,61,0.92)] hover:bg-[rgba(22,163,74,0.95)] border-emerald-200/35'
                }`}
              >
                GAZ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible 12-Feature Realistic Graphics Inspector Drawer */}
      {showFxPanel && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(94vw,680px)] max-h-[68dvh] flex flex-col rounded-2xl bg-[rgba(14,17,23,0.95)] border border-[#2a3342] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#222936]">
            <div>
              <h3 className="font-display text-base font-bold text-[#f2f4f7]">
                Grafik Efektleri (12/12)
              </h3>
              <p className="text-[11px] text-[#9aa4b2]">
                Yüksek poligonlu spor araç modeli daima aktiftir.
              </p>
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
            {/* Quality Presets */}
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'low', label: 'Düşük' },
                  { id: 'medium', label: 'Orta' },
                  { id: 'high', label: 'Yüksek' },
                  { id: 'ultra', label: 'Ultra' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`flex-1 min-h-[36px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    preset === p.id
                      ? 'bg-[#ff5c28] text-white'
                      : 'bg-[#1a212c] text-[#cbd5e1] hover:bg-[#232c3a]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Individual 12-feature toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {GRAPHICS_FEATURE_LABELS.map((item) => {
                const enabled = toggles[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setToggles((prev) => ({
                        ...prev,
                        [item.key]: !prev[item.key],
                      }))
                    }
                    className={`flex items-start justify-between gap-2.5 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      enabled
                        ? 'bg-[#1a222d] border-[#ff5c28]/55'
                        : 'bg-[#12161d] border-[#222936] opacity-70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#f2f4f7]">
                        <span className="font-mono text-[#ff8b60] mr-1.5">{item.num}</span>
                        {item.label}
                      </div>
                      <div className="text-[11px] text-[#9aa4b2] leading-snug mt-0.5">
                        {item.detail}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-medium ${
                        enabled ? 'text-[#5cd6a0]' : 'text-[#9aa4b2]'
                      }`}
                    >
                      {enabled ? 'Açık' : 'Kapalı'}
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
