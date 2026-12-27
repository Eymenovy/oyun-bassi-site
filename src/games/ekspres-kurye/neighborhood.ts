import * as THREE from 'three';
import { OCEAN_FRAG, OCEAN_VERT, SKY_FRAG, SKY_VERT } from './shaders';
import type { CourierTexturePack } from './textures';

export interface HouseSpot {
  id: number;
  address: string;
  orderLabel: string;
  reward: number;
  dropX: number;
  dropZ: number;
  houseX: number;
  houseZ: number;
  halfW: number;
  halfD: number;
  beaconGroup: THREE.Group;
  padMat: THREE.MeshBasicMaterial;
  beamMat: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface NeighborhoodWorld {
  root: THREE.Group;
  houses: HouseSpot[];
  colliders: ColliderBox[];
  garageDropPos: THREE.Vector3;
  garageBayPos: THREE.Vector3;
  garageTurntable: THREE.Mesh;
  roadMesh: THREE.Mesh;
  roadMaterial: THREE.ShaderMaterial;
  oceanMaterial: THREE.ShaderMaterial;
  fogLayersGroup: THREE.Group;
  rainPoints: THREE.Points;
  setReflectionTexture: (tex: THREE.Texture | null) => void;
  setActiveHouse: (houseId: number | null) => void;
  update: (
    timeSec: number,
    bikePos: THREE.Vector3,
    boost: number,
    waterSimOn: boolean
  ) => void;
  dispose: () => void;
}

const TOWN_GROUND_VERT = `
  varying vec3 vWorldPos;
  varying vec4 vScreenPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 clip = projectionMatrix * viewMatrix * wp;
    vScreenPos = clip;
    gl_Position = clip;
  }
`;

const TOWN_GROUND_FRAG = `
  uniform float uTime;
  uniform vec3 uBikePos;
  uniform vec3 uSunDir;
  uniform float uBoost;
  uniform sampler2D tReflection;
  uniform float uHasReflectionTex;

  uniform float uEnableNoise;
  uniform float uEnableRoughness;
  uniform float uEnableAO;
  uniform float uEnableReflection;
  uniform float uEnableShadows;
  uniform float uEnableCascaded;
  uniform float uEnableWaterSim;
  uniform float uEnableFog;
  uniform float uEnableBloom;

  varying vec3 vWorldPos;
  varying vec4 vScreenPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  vec2 computeRainRipples(vec2 wp, float t) {
    vec2 grad = vec2(0.0);
    for (int k = 0; k < 2; k++) {
      float scale = k == 0 ? 0.55 : 0.95;
      vec2 gv = fract(wp * scale) - 0.5;
      vec2 id = floor(wp * scale);
      float seed = hash21(id + float(k) * 19.3);
      float phase = fract(t * (0.95 + seed * 0.45) + seed);
      vec2 offset = (vec2(hash21(id + 3.1), hash21(id + 7.4)) - 0.5) * 0.45;
      vec2 dVec = gv - offset;
      float dist = length(dVec) + 0.0001;
      float ring = sin((dist - phase * 0.48) * 36.0) * exp(-dist * 7.5) * (1.0 - phase);
      float mask = smoothstep(0.0, 0.06, dist) * smoothstep(0.46, 0.14, dist);
      grad += (dVec / dist) * ring * mask * 0.055;
    }
    return grad;
  }

  void main() {
    vec2 xz = vWorldPos.xz;

    // Town street grid: roads centered at x in {-46, 0, 46} and z in {-46, 0, 46} (half-width 6.2m)
    float dx = min(abs(xz.x), min(abs(xz.x - 46.0), abs(xz.x + 46.0)));
    float dz = min(abs(xz.y), min(abs(xz.y - 46.0), abs(xz.y + 46.0)));
    float isRoadX = step(dx, 6.2);
    float isRoadZ = step(dz, 6.2);
    float isRoad = max(isRoadX, isRoadZ);
    float isCross = isRoadX * isRoadZ;

    // Procedural asphalt grain, micro-cracks & grass/stone block noise
    float gFine = vnoise(xz * 18.0);
    float gMicro = vnoise(xz * 48.0);
    float gMed  = vnoise(xz * 3.8);
    float wear  = fbm(xz * 0.14);
    float crackField = abs(fbm(xz * 0.95) - 0.5);
    float roadCrack = smoothstep(0.024, 0.004, crackField);

    // Asphalt base
    vec3 asphalt = vec3(0.112, 0.116, 0.126);
    if (uEnableNoise > 0.5) {
      asphalt *= (0.74 + gFine * 0.34 + gMicro * 0.16 + gMed * 0.12);
      asphalt += (wear - 0.5) * 0.04;
      asphalt *= (1.0 - roadCrack * 0.34);
    }

    // Crisp lane center dashed lines (avoid intersections)
    float dashX = smoothstep(0.0, 0.08, sin(xz.x * 0.55));
    float dashZ = smoothstep(0.0, 0.08, sin(xz.y * 0.55));
    float lineNS = smoothstep(0.11, 0.03, dx) * dashZ * isRoadX * (1.0 - isCross);
    float lineEW = smoothstep(0.11, 0.03, dz) * dashX * isRoadZ * (1.0 - isCross);
    float paintWear = uEnableNoise > 0.5 ? (0.78 + 0.22 * gFine) : 1.0;
    asphalt = mix(asphalt, vec3(0.86, 0.65, 0.22) * paintWear, clamp(lineNS + lineEW, 0.0, 1.0));

    // Sidewalk border stripe right outside roads
    float edgeLine = (smoothstep(0.14, 0.04, abs(dx - 5.95)) * isRoadX * (1.0 - isCross)) +
                     (smoothstep(0.14, 0.04, abs(dz - 5.95)) * isRoadZ * (1.0 - isCross));
    asphalt = mix(asphalt, vec3(0.78, 0.8, 0.82) * paintWear, clamp(edgeLine, 0.0, 1.0));

    // Sidewalk / Grass / Courtyard base outside roads
    float isSidewalk = max(step(dx, 9.0), step(dz, 9.0)) * (1.0 - isRoad);
    vec3 grassCol = vec3(0.15, 0.22, 0.13) * (0.76 + gMed * 0.42);
    vec3 stoneCol = vec3(0.32, 0.31, 0.29) * (0.80 + gFine * 0.28);
    vec3 nonRoadCol = mix(grassCol, stoneCol, isSidewalk);

    // Subtle tile grid on sidewalks
    if (isSidewalk > 0.5) {
      float tile = step(0.94, fract(xz.x * 0.65)) + step(0.94, fract(xz.y * 0.65));
      nonRoadCol *= (1.0 - clamp(tile, 0.0, 1.0) * 0.22);
    }

    vec3 dryAlbedo = mix(nonRoadCol, asphalt, isRoad);

    // 03. Roughness Map: mirror-smooth rain puddles on asphalt, coarse dry road matte
    float puddleNoise = fbm(xz * 0.14 + vec2(3.2, -1.7));
    float puddle = 0.0;
    float puddleEdge = 0.0;
    float roughness = mix(0.94, 0.88, isRoad);
    if (uEnableRoughness > 0.5 && isRoad > 0.5) {
      puddle = smoothstep(0.47, 0.65, puddleNoise);
      puddleEdge = smoothstep(0.42, 0.55, puddleNoise) * (1.0 - smoothstep(0.65, 0.80, puddleNoise));
      roughness = mix(0.88, 0.04, puddle);
    }

    vec3 albedo = mix(dryAlbedo, dryAlbedo * 0.44, puddle * 0.84);

    // 04. Ambient Occlusion along road curbs & beneath motorcycle
    if (uEnableAO > 0.5) {
      float curbAO = smoothstep(1.15, 0.0, min(abs(dx - 6.2), abs(dz - 6.2))) * 0.44;
      albedo *= (1.0 - curbAO * max(isRoad, isSidewalk));
      vec2 rel = xz - uBikePos.xz;
      float underBike = exp(-dot(rel, rel) * 0.9);
      albedo *= (1.0 - underBike * 0.64);
    }

    // 05 & 13. Soft Directional + Cascaded dual-tier motorcycle shadow
    if (uEnableShadows > 0.5) {
      vec2 rel = xz - uBikePos.xz;
      vec2 sunOff = normalize(uSunDir.xz);
      vec2 sNear = rel + sunOff * 0.8;
      float nearMask = exp(-dot(sNear, sNear) * 0.95) * 0.48;
      float farMask = 0.0;
      if (uEnableCascaded > 0.5) {
        vec2 sFar = rel + sunOff * 3.2;
        farMask = exp(-dot(sFar, sFar) * 0.22) * 0.34;
      }
      albedo *= (1.0 - clamp(nearMask + farMask, 0.0, 0.64));
    }

    // 14. Water simulation ripples in puddles
    vec2 ripple = vec2(0.0);
    if (uEnableWaterSim > 0.5 && puddle > 0.05) {
      ripple = computeRainRipples(xz, uTime) * puddle;
    }

    vec3 N = normalize(vec3(
      (uEnableNoise > 0.5 ? (gFine - 0.5) * 0.13 * (1.0 - puddle) : 0.0) + ripple.x,
      1.0,
      (uEnableNoise > 0.5 ? (gMed - 0.5) * 0.13 * (1.0 - puddle) : 0.0) + ripple.y
    ));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);
    float specPower = mix(10.0, 160.0, 1.0 - roughness);
    float sunSpec = pow(max(0.0, dot(N, H)), specPower) * mix(0.04, 0.62, puddle);
    vec3 col = albedo * vec3(1.06, 0.92, 0.80) + vec3(0.96, 0.60, 0.36) * min(0.35, sunSpec);

    // 08. Planar Reflection scattered cleanly along puddle edges
    if (uEnableReflection > 0.5 && uHasReflectionTex > 0.5 && isRoad > 0.5) {
      vec2 screenUv = (vScreenPos.xy / vScreenPos.w) * 0.5 + 0.5;
      float edgeScatter = puddleEdge * (fbm(xz * 2.6) - 0.5) * 0.042;
      vec2 refUv = vec2(screenUv.x, 1.0 - screenUv.y) + ripple * 0.58 + vec2(edgeScatter, 0.0);
      vec3 refCol = texture2D(tReflection, clamp(refUv, 0.002, 0.998)).rgb;
      float fresnel = pow(1.0 - max(0.0, dot(N, V)), 2.9);
      float refStrength = mix(0.05, 0.78, puddle) * clamp(0.36 + fresnel * 0.72, 0.0, 1.0);
      col = mix(col, min(refCol * 0.88, vec3(0.86)), refStrength);
    } else if (uEnableReflection > 0.5 && isRoad > 0.5) {
      float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.0);
      vec3 skyRef = mix(vec3(0.24, 0.24, 0.32), vec3(0.68, 0.44, 0.29), clamp(fresnel * 1.4, 0.0, 1.0));
      col = mix(col, skyRef, puddle * 0.48);
    }

    // Crimson taillight wet-puddle reflection pool behind motorcycle
    float dBike = length(xz - uBikePos.xz);
    col += vec3(0.75, 0.12, 0.08) * exp(-dBike * dBike * 0.28) * (0.08 + puddle * 0.26);

    // Balanced nitro glow bounce onto wet street
    if (uBoost > 0.01) {
      float bloomBoost = uEnableBloom > 0.5 ? 1.0 : 0.45;
      float bounce = exp(-dBike * dBike * 0.15) * uBoost * bloomBoost;
      col += vec3(0.96, 0.46, 0.10) * bounce * (0.24 + puddle * 0.42);
    }

    // 09. Distance volumetric fog
    if (uEnableFog > 0.5) {
      float dist = length(vWorldPos.xz - cameraPosition.xz);
      float fogAmt = 1.0 - exp(-dist * 0.0062);
      col = mix(col, vec3(0.50, 0.35, 0.26), clamp(fogAmt, 0.0, 1.0));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function isTownPuddle(x: number, z: number): boolean {
  const dx = Math.min(Math.abs(x), Math.abs(x - 46), Math.abs(x + 46));
  const dz = Math.min(Math.abs(z), Math.abs(z - 46), Math.abs(z + 46));
  if (dx > 6.2 && dz > 6.2) return false;
  const v = Math.sin(x * 0.34 + 1.5) * Math.cos(z * 0.28 - 0.8) + Math.sin((x + z) * 0.18) * 0.45;
  return v > 0.48;
}

const HOUSE_PALETTES = [
  { wall: 0xd9c2a3, roof: 0x9a3412 }, // warm cream / terracotta
  { wall: 0xcbd5c0, roof: 0x7c2d12 }, // sage / clay
  { wall: 0xe3b888, roof: 0x854d0e }, // ochre / bronze tile
  { wall: 0xcfc4be, roof: 0x475569 }, // stone / slate
  { wall: 0xd4a38a, roof: 0x6b2714 }, // peach plaster / deep red tile
  { wall: 0xdce3e6, roof: 0x334155 }, // coastal white / charcoal
];

const ORDER_LABELS = [
  'Sıcak Yemek',
  'Kırılgan Kargo',
  'Acil Evrak',
  'Pastane Paketi',
  'Market Siparişi',
  'Elektronik Kutu',
];

function buildHouseMesh(
  w: number,
  h: number,
  d: number,
  wallColor: number,
  roofColor: number,
  winMat: THREE.Material,
  woodMat: THREE.Material,
  darkMat: THREE.Material,
  hasBalcony: boolean
): THREE.Group {
  const g = new THREE.Group();

  // Foundation plinth with subtle darker AO tone
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x47413c, roughness: 0.95 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.35, d + 0.35), plinthMat);
  plinth.position.y = 0.175;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Main stucco wall
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.88, metalness: 0.02 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  wall.position.y = 0.35 + h / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  // Pitched gabled roof with overhang
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.78, metalness: 0.06 });
  const roofH = 1.9 + (h > 5 ? 0.6 : 0);
  const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.78, roofH, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.scale.set(w / Math.max(w, d) * 1.12, 1, d / Math.max(w, d) * 1.12);
  roof.position.y = 0.35 + h + roofH / 2 - 0.1;
  roof.castShadow = true;
  g.add(roof);

  // Chimney
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.4, 0.65), plinthMat);
  chim.position.set(w * 0.28, 0.35 + h + roofH * 0.55, -d * 0.2);
  chim.castShadow = true;
  g.add(chim);

  // Front wooden door & awning facing +Z (we rotate the group toward its street!)
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.0, 0.16), woodMat);
  door.position.set(0, 1.35, d / 2 + 0.05);
  g.add(door);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 0.85), roofMat);
  awning.position.set(0, 2.52, d / 2 + 0.42);
  awning.rotation.x = 0.18;
  g.add(awning);

  // Glowing warm evening windows across front & sides
  const winGeo = new THREE.BoxGeometry(1.05, 1.1, 0.12);
  const sideWinGeo = new THREE.BoxGeometry(0.12, 1.1, 1.05);
  const floors = h > 5.0 ? [2.1, 4.4] : [2.1];
  for (const fy of floors) {
    for (const wx of [-w * 0.28, w * 0.28]) {
      if (fy < 3 && Math.abs(wx) < 0.8) continue;
      const win = new THREE.Mesh(winGeo, winMat);
      win.position.set(wx, fy, d / 2 + 0.04);
      g.add(win);
      const winBack = new THREE.Mesh(winGeo, winMat);
      winBack.position.set(wx, fy, -d / 2 - 0.04);
      g.add(winBack);
    }
    const winL = new THREE.Mesh(sideWinGeo, winMat);
    winL.position.set(-w / 2 - 0.04, fy, 0);
    const winR = new THREE.Mesh(sideWinGeo, winMat);
    winR.position.set(w / 2 + 0.04, fy, 0);
    g.add(winL, winR);
  }

  // Optional 2nd floor balcony
  if (hasBalcony && h > 5.0) {
    const bFloor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 1.2), plinthMat);
    bFloor.position.set(0, 3.65, d / 2 + 0.55);
    const bRail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 0.08), darkMat);
    bRail.position.set(0, 4.1, d / 2 + 1.1);
    g.add(bFloor, bRail);
  }

  // Mailbox post by front porch
  const mbPost = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), darkMat);
  mbPost.position.set(1.65, 0.55, d / 2 + 1.25);
  const mbBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.42), woodMat);
  mbBox.position.set(1.65, 1.12, d / 2 + 1.25);
  g.add(mbPost, mbBox);

  return g;
}

export function createNeighborhoodWorld(
  texPack: CourierTexturePack,
  sunDir: THREE.Vector3
): NeighborhoodWorld {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const colliders: ColliderBox[] = [];
  const houses: HouseSpot[] = [];

  // 1. Balanced Twilight-Sunset Sky Dome
  const skyGeo = new THREE.SphereGeometry(340, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: { uSunDir: { value: sunDir.clone() }, uTime: { value: 0 } },
    side: THREE.BackSide,
    depthWrite: false,
  });
  root.add(new THREE.Mesh(skyGeo, skyMat));
  disposables.push(skyGeo, skyMat);

  // 2. Town Ground & Rain-Slicked Asphalt Street Grid
  const roadGeo = new THREE.PlaneGeometry(168, 168, 1, 1);
  roadGeo.rotateX(-Math.PI / 2);
  const roadMaterial = new THREE.ShaderMaterial({
    vertexShader: TOWN_GROUND_VERT,
    fragmentShader: TOWN_GROUND_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uBikePos: { value: new THREE.Vector3() },
      uSunDir: { value: sunDir.clone() },
      uBoost: { value: 0 },
      tReflection: { value: null },
      uHasReflectionTex: { value: 0 },
      uEnableNoise: { value: 1 },
      uEnableRoughness: { value: 1 },
      uEnableAO: { value: 1 },
      uEnableReflection: { value: 1 },
      uEnableShadows: { value: 1 },
      uEnableCascaded: { value: 1 },
      uEnableWaterSim: { value: 1 },
      uEnableFog: { value: 1 },
      uEnableBloom: { value: 1 },
    },
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMaterial);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);
  disposables.push(roadGeo, roadMaterial);

  // 3. Coastal Ocean Water Simulation wrapping town perimeter
  const oceanGeo = new THREE.PlaneGeometry(520, 520, 48, 48);
  const oceanMaterial = new THREE.ShaderMaterial({
    vertexShader: OCEAN_VERT,
    fragmentShader: OCEAN_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone() },
      uWaterSim: { value: 1 },
    },
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMaterial);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(0, -1.8, -120);
  root.add(oceanMesh);
  disposables.push(oceanGeo, oceanMaterial);

  // 4. Shared materials for houses, trees, garage
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xd97706,
    emissiveIntensity: 0.72,
    roughness: 0.25,
    toneMapped: true,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6c4223, roughness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.65, metalness: 0.4 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3626, roughness: 0.94 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x264428, roughness: 0.9 });
  disposables.push(winMat, woodMat, darkMat, trunkMat, foliageMat);

  // 5. High-Quality Openable 3D Express Courier Garage Workshop!
  // Positioned prominently on the NW inner block facing East (+X) straight onto x=0 main street
  const garageX = -17.5;
  const garageZ = -18.0;
  const garageGroup = new THREE.Group();
  garageGroup.position.set(garageX, 0, garageZ);
  garageGroup.rotation.y = Math.PI / 2; // front door opens toward +X street!
  root.add(garageGroup);

  const gWallMat = new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.72, metalness: 0.2 });
  const gAccentMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.35 });
  const gFloorMat = new THREE.MeshPhysicalMaterial({
    color: 0x1f252e,
    roughness: 0.22,
    metalness: 0.32,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const gLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 1.0,
    toneMapped: true,
  });
  const toolRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.65, roughness: 0.32 });
  disposables.push(gWallMat, gAccentMat, gFloorMat, gLightMat, toolRedMat);

  // Workshop epoxy floor slab + back/left/right walls + roof
  const gFloor = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.18, 9.6), gFloorMat);
  gFloor.position.set(0, 0.09, 0);
  gFloor.receiveShadow = true;
  garageGroup.add(gFloor);

  const gBack = new THREE.Mesh(new THREE.BoxGeometry(11.6, 5.2, 0.45), gWallMat);
  gBack.position.set(0, 2.6, -4.6);
  gBack.castShadow = true;
  garageGroup.add(gBack);

  const gLeft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 9.6), gWallMat);
  gLeft.position.set(-5.6, 2.6, 0);
  gLeft.castShadow = true;
  garageGroup.add(gLeft);

  const gRight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 9.6), gWallMat);
  gRight.position.set(5.6, 2.6, 0);
  gRight.castShadow = true;
  garageGroup.add(gRight);

  const gRoof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.5, 10.6), gWallMat);
  gRoof.position.set(0, 5.3, 0.2);
  gRoof.castShadow = true;
  garageGroup.add(gRoof);

  // Front fascia stripe + rolled-up door shutter
  const gFascia = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.85, 0.4), gAccentMat);
  gFascia.position.set(0, 4.95, 5.05);
  garageGroup.add(gFascia);

  const gShutter = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.55, 0.28), darkMat);
  gShutter.position.set(0, 4.3, 4.75);
  garageGroup.add(gShutter);

  // Overhead warm studio LED light bars inside workshop
  for (const lx of [-2.8, 0, 2.8]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 6.2), gLightMat);
    strip.position.set(lx, 4.92, -0.4);
    garageGroup.add(strip);
  }
  const garagePointLight = new THREE.PointLight(0xffe4ad, 3.2, 18, 1.4);
  garagePointLight.position.set(0, 4.1, 0.5);
  garageGroup.add(garagePointLight);

  // Interior workshop props: Red rolling tool chest, workbench, stacked delivery boxes, spare tire rack
  const toolChest = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.35, 0.78), toolRedMat);
  toolChest.position.set(-3.8, 0.85, -3.7);
  garageGroup.add(toolChest);

  const bench = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.95, 0.85), woodMat);
  bench.position.set(0.4, 0.65, -3.75);
  garageGroup.add(bench);

  const parcelMat = new THREE.MeshStandardMaterial({ map: texPack.parcelTexture, roughness: 0.6 });
  disposables.push(parcelMat);
  for (const [bx, by, bz] of [[3.9, 0.62, -3.5], [4.55, 0.62, -3.5], [4.2, 1.45, -3.5]]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.75), parcelMat);
    box.position.set(bx, by, bz);
    garageGroup.add(box);
  }

  // Polished circular rotating turntable inside garage bay!
  const garageTurntable = new THREE.Mesh(
    new THREE.CylinderGeometry(2.35, 2.48, 0.16, 40),
    new THREE.MeshPhysicalMaterial({ color: 0x2a313d, metalness: 0.65, roughness: 0.18, clearcoat: 1.0 })
  );
  garageTurntable.position.set(0, 0.24, 0.2);
  garageTurntable.receiveShadow = true;
  garageGroup.add(garageTurntable);

  // Glowing driveway pad right in front of garage on the street edge
  const gPad = new THREE.Mesh(
    new THREE.RingGeometry(2.0, 2.45, 32),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
  );
  gPad.rotation.x = -Math.PI / 2;
  gPad.position.set(garageX + 9.2, 0.05, garageZ);
  root.add(gPad);

  // Garage bay & drop-off world coordinates
  const garageBayPos = new THREE.Vector3(garageX + 0.2, 0.32, garageZ);
  const garageDropPos = new THREE.Vector3(garageX + 9.2, 0, garageZ);

  // Only collide with back/sides of garage (not driveway front!)
  colliders.push({
    minX: garageX - 5.2,
    maxX: garageX + 3.2,
    minZ: garageZ - 6.0,
    maxZ: garageZ + 6.0,
  });

  // 6. Populate 16 Distinct Neighborhood Houses lining the 4 central & outer blocks!
  const houseSpecs: {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    dropX: number;
    dropZ: number;
    addr: string;
  }[] = [
    // Inner SW block (facing E onto x=0 or N onto z=0)
    { x: -18, z: 18, w: 9.2, h: 5.4, d: 8.2, rotY: Math.PI / 2, dropX: -7.5, dropZ: 18, addr: 'Çınar Cad. No:1' },
    { x: -18, z: 32, w: 8.6, h: 3.8, d: 7.8, rotY: Math.PI / 2, dropX: -7.5, dropZ: 32, addr: 'Çınar Cad. No:2' },
    { x: -32, z: 18, w: 8.8, h: 5.8, d: 8.0, rotY: Math.PI, dropX: -32, dropZ: 7.5, addr: 'Lale Sk. No:3' },
    { x: -32, z: 32, w: 9.0, h: 4.0, d: 8.2, rotY: -Math.PI / 2, dropX: -40.5, dropZ: 32, addr: 'Sahil Blv. No:4' },
    // Inner SE block
    { x: 18, z: 18, w: 9.4, h: 5.6, d: 8.0, rotY: -Math.PI / 2, dropX: 7.5, dropZ: 18, addr: 'Çınar Cad. No:5' },
    { x: 18, z: 32, w: 8.4, h: 3.9, d: 7.8, rotY: -Math.PI / 2, dropX: 7.5, dropZ: 32, addr: 'Çınar Cad. No:6' },
    { x: 32, z: 18, w: 9.0, h: 5.5, d: 8.2, rotY: Math.PI, dropX: 32, dropZ: 7.5, addr: 'Gül Sk. No:7' },
    { x: 32, z: 32, w: 8.8, h: 4.2, d: 8.0, rotY: 0, dropX: 32, dropZ: 40.5, addr: 'Liman Yolu No:8' },
    // Inner NE block
    { x: 18, z: -18, w: 9.2, h: 5.8, d: 8.2, rotY: -Math.PI / 2, dropX: 7.5, dropZ: -18, addr: 'Fener Cad. No:9' },
    { x: 18, z: -32, w: 8.5, h: 4.0, d: 7.8, rotY: -Math.PI / 2, dropX: 7.5, dropZ: -32, addr: 'Fener Cad. No:10' },
    { x: 32, z: -18, w: 8.8, h: 5.4, d: 8.0, rotY: 0, dropX: 32, dropZ: -7.5, addr: 'Zeytin Sk. No:11' },
    { x: 32, z: -32, w: 9.2, h: 4.4, d: 8.2, rotY: Math.PI, dropX: 32, dropZ: -40.5, addr: 'Tepe Yolu No:12' },
    // Inner NW block (beside our Garage!)
    { x: -18, z: -32, w: 8.8, h: 4.2, d: 8.0, rotY: Math.PI / 2, dropX: -7.5, dropZ: -32, addr: 'Garaj Sk. No:13' },
    { x: -32, z: -18, w: 9.0, h: 5.6, d: 8.2, rotY: -Math.PI / 2, dropX: -40.5, dropZ: -18, addr: 'Deniz Sk. No:14' },
    { x: -32, z: -32, w: 8.6, h: 5.2, d: 7.8, rotY: Math.PI, dropX: -32, dropZ: -40.5, addr: 'Tepe Yolu No:15' },
    // Outer ring landmark villa
    { x: 0, z: 60, w: 10.6, h: 6.0, d: 8.6, rotY: Math.PI, dropX: 0, dropZ: 49.5, addr: 'Panorama Villa No:16' },
  ];

  // Outer perimeter decorative houses around the avenues so the neighborhood feels huge!
  const decoPositions = [
    [-62, -32, Math.PI / 2], [-62, -16, Math.PI / 2], [-62, 16, Math.PI / 2], [-62, 32, Math.PI / 2],
    [62, -32, -Math.PI / 2], [62, -16, -Math.PI / 2], [62, 16, -Math.PI / 2], [62, 32, -Math.PI / 2],
    [-32, -62, 0], [-16, -62, 0], [16, -62, 0], [32, -62, 0],
    [-32, 62, Math.PI], [32, 62, Math.PI],
  ];

  const padGeo = new THREE.RingGeometry(1.7, 2.35, 28);
  padGeo.rotateX(-Math.PI / 2);
  const beamGeo = new THREE.CylinderGeometry(0.42, 1.35, 16, 16, 1, true);
  disposables.push(padGeo, beamGeo);

  houseSpecs.forEach((sp, idx) => {
    const pal = HOUSE_PALETTES[idx % HOUSE_PALETTES.length];
    const hMesh = buildHouseMesh(sp.w, sp.h, sp.d, pal.wall, pal.roof, winMat, woodMat, darkMat, idx % 2 === 0);
    hMesh.position.set(sp.x, 0, sp.z);
    hMesh.rotation.y = sp.rotY;
    root.add(hMesh);

    const rot90 = Math.abs(Math.sin(sp.rotY)) > 0.5;
    const hw = (rot90 ? sp.d : sp.w) * 0.5 + 0.5;
    const hd = (rot90 ? sp.w : sp.d) * 0.5 + 0.5;
    colliders.push({
      minX: sp.x - hw,
      maxX: sp.x + hw,
      minZ: sp.z - hd,
      maxZ: sp.z + hd,
    });

    // Subtle delivery target beacon (only visible when active!)
    const beaconGroup = new THREE.Group();
    beaconGroup.position.set(sp.dropX, 0.06, sp.dropZ);
    const padMat = new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide, transparent: true, opacity: 0.78 });
    const ringMesh = new THREE.Mesh(padGeo, padMat);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 8;
    beaconGroup.add(ringMesh, beam);
    beaconGroup.visible = false;
    root.add(beaconGroup);

    houses.push({
      id: idx + 1,
      address: sp.addr,
      orderLabel: ORDER_LABELS[idx % ORDER_LABELS.length],
      reward: 180 + (idx % 4) * 45,
      dropX: sp.dropX,
      dropZ: sp.dropZ,
      houseX: sp.x,
      houseZ: sp.z,
      halfW: hw,
      halfD: hd,
      beaconGroup,
      padMat,
      beamMat,
      ringMesh,
    });
  });

  // Outer ring decorative homes for rich skyline horizon
  decoPositions.forEach(([x, z, rotY], idx) => {
    const pal = HOUSE_PALETTES[(idx + 2) % HOUSE_PALETTES.length];
    const hMesh = buildHouseMesh(8.4, 4.4 + (idx % 2) * 1.4, 7.8, pal.wall, pal.roof, winMat, woodMat, darkMat, false);
    hMesh.position.set(x, 0, z);
    hMesh.rotation.y = rotY;
    root.add(hMesh);
  });

  // 7. Street Lamps lining avenues & Cypress / Pine Trees
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 5.2, 8);
  const bulbGeo = new THREE.SphereGeometry(0.24, 10, 8);
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    toneMapped: true,
  });
  disposables.push(poleGeo, bulbGeo, lampBulbMat);

  const lampCoords: [number, number][] = [
    [-7.4, -7.4], [7.4, -7.4], [-7.4, 7.4], [7.4, 7.4],
    [-7.4, 38.6], [7.4, 38.6], [-7.4, -38.6], [7.4, -38.6],
    [-38.6, -7.4], [-38.6, 7.4], [38.6, -7.4], [38.6, 7.4],
  ];
  for (const [lx, lz] of lampCoords) {
    const pole = new THREE.Mesh(poleGeo, darkMat);
    pole.position.set(lx, 2.6, lz);
    const bulb = new THREE.Mesh(bulbGeo, lampBulbMat);
    bulb.position.set(lx, 5.25, lz);
    root.add(pole, bulb);
  }

  // Stylized Mediterranean cypress/pine trees in yards
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 2.0, 8);
  const coneGeo = new THREE.ConeGeometry(1.45, 4.4, 9);
  disposables.push(trunkGeo, coneGeo);
  const treeSpots: [number, number, number][] = [
    [-11.5, 11.5, 1.0], [11.5, 11.5, 1.15], [11.5, -11.5, 0.95], [-11.5, -10.5, 0.85],
    [-25, 25, 1.2], [25, 25, 1.1], [25, -25, 1.15], [-25, -25, 1.05],
    [-40, 12, 1.2], [40, -12, 1.0], [12, 40, 1.15], [-12, -40, 0.95],
  ];
  for (const [tx, tz, sc] of treeSpots) {
    const tr = new THREE.Mesh(trunkGeo, trunkMat);
    tr.position.set(tx, 1.0, tz);
    const top = new THREE.Mesh(coneGeo, foliageMat);
    top.position.set(tx, 3.8 * sc, tz);
    top.scale.setScalar(sc);
    top.castShadow = true;
    root.add(tr, top);
  }

  // 8. Normal-Mapped Coastal Hills behind town horizon
  const hillGeo = new THREE.DodecahedronGeometry(26, 2);
  const hillMat = new THREE.MeshStandardMaterial({
    map: texPack.cliffColor,
    normalMap: texPack.cliffNormal,
    normalScale: new THREE.Vector2(2.6, 2.6),
    roughness: 0.94,
  });
  disposables.push(hillGeo, hillMat);
  const hillCoords: [number, number, number, number][] = [
    [-115, -95, 1.5, 1.2], [-45, -125, 1.8, 1.1], [45, -128, 1.7, 1.3], [118, -90, 1.6, 1.15],
    [-125, 10, 1.4, 0.9], [128, 15, 1.5, 1.0],
  ];
  for (const [hx, hz, sx, sy] of hillCoords) {
    const h = new THREE.Mesh(hillGeo, hillMat);
    h.position.set(hx, 6, hz);
    h.scale.set(sx, sy, 1.1);
    root.add(h);
  }

  // 9. Layered Volumetric Fog sheets between hills
  const fogLayersGroup = new THREE.Group();
  const fogGeo = new THREE.PlaneGeometry(180, 28);
  for (const [fx, fy, fz, col, op] of [
    [-35, 12, -98, 0xb8896d, 0.16],
    [40, 10, -108, 0x9c7b7e, 0.14],
    [0, 14, -125, 0x8d6d66, 0.16],
  ] as [number, number, number, number, number][]) {
    const fm = new THREE.MeshBasicMaterial({ map: texPack.smokePuffTexture, color: col, transparent: true, opacity: op, depthWrite: false });
    const fmMesh = new THREE.Mesh(fogGeo, fm);
    fmMesh.position.set(fx, fy, fz);
    fogLayersGroup.add(fmMesh);
    disposables.push(fm);
  }
  root.add(fogLayersGroup);
  disposables.push(fogGeo);

  // 10. Soft Falling Coastal Rain Streaks
  const rainCount = 420;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 32;
    rainPos[i * 3 + 1] = Math.random() * 16;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 32;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({ color: 0xcbd5e1, size: 0.13, transparent: true, opacity: 0.38, depthWrite: false });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  root.add(rainPoints);
  disposables.push(rainGeo, rainMat);

  return {
    root,
    houses,
    colliders,
    garageDropPos,
    garageBayPos,
    garageTurntable,
    roadMesh,
    roadMaterial,
    oceanMaterial,
    fogLayersGroup,
    rainPoints,
    setReflectionTexture: (tex) => {
      roadMaterial.uniforms.tReflection.value = tex;
      roadMaterial.uniforms.uHasReflectionTex.value = tex ? 1 : 0;
    },
    setActiveHouse: (houseId) => {
      for (const h of houses) {
        h.beaconGroup.visible = h.id === houseId;
      }
    },
    update: (timeSec, bikePos, boost, waterSimOn) => {
      skyMat.uniforms.uTime.value = timeSec;
      roadMaterial.uniforms.uTime.value = timeSec;
      roadMaterial.uniforms.uBikePos.value.copy(bikePos);
      roadMaterial.uniforms.uBoost.value = boost;
      roadMaterial.uniforms.uEnableWaterSim.value = waterSimOn ? 1 : 0;
      oceanMaterial.uniforms.uTime.value = timeSec;
      oceanMaterial.uniforms.uWaterSim.value = waterSimOn ? 1 : 0;

      // Gentle horizontal drift for volumetric mountain fog layers
      if (fogLayersGroup.visible) {
        const baseX = [-35, 40, 0];
        fogLayersGroup.children.forEach((child, i) => {
          child.position.x = (baseX[i] ?? 0) + Math.sin(timeSec * (0.14 + i * 0.04) + i * 2.1) * 14.0;
        });
      }

      // Pulse active target house ring gently
      for (const h of houses) {
        if (h.beaconGroup.visible) {
          const s = 0.94 + Math.sin(timeSec * 4.5) * 0.08;
          h.ringMesh.scale.setScalar(s);
        }
      }

      // Keep rain centered around the motorcycle
      if (rainPoints.visible) {
        rainPoints.position.set(bikePos.x, 0, bikePos.z);
        const attr = rainGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          let y = attr.getY(i) - 0.52;
          if (y < 0) y = 15 + Math.random() * 2;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
