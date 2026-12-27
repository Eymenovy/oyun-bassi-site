import * as THREE from 'three';
import type { CourierTexturePack } from './textures';

export interface CourierVehicleRig {
  root: THREE.Group;
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  podBodyMat: THREE.MeshPhysicalMaterial;
  podLightMat: THREE.MeshStandardMaterial;
  wheels: THREE.Group[];
  frontPivots: THREE.Group[];
  flameGroup: THREE.Group;
  flameMaterials: THREE.ShaderMaterial[];
  nitroLight: THREE.PointLight;
  podLight: THREE.PointLight;
  brakeLightMat: THREE.MeshStandardMaterial;
  setPaint: (color: number, sheenColor: number) => void;
  setCarrying: (carrying: boolean) => void;
  dispose: () => void;
}

const NITRO_FLAME_VERT = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBoost;
  void main() {
    vUv = uv;
    vec3 p = position;
    float along = clamp(p.z * 0.5, 0.0, 1.0);
    p.x += sin(uTime * 52.0 + p.z * 11.0) * 0.025 * along * uBoost;
    p.y += cos(uTime * 41.0 + p.y * 10.0) * 0.02 * along * uBoost;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const NITRO_FLAME_FRAG = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBoost;
  uniform float uCore;
  void main() {
    float tipFade = pow(1.0 - smoothstep(0.0, 1.0, vUv.y), 1.45);
    float flicker = 0.8 + 0.2 * sin(vUv.y * 26.0 - uTime * 72.0 + vUv.x * 10.0);
    float alpha = tipFade * flicker * uBoost;

    // White-hot center & warm amber-orange outer plasma (eye-friendly calibrated radiance)
    vec3 whiteHot = vec3(1.85, 1.72, 1.48);
    vec3 amber = vec3(1.42, 0.72, 0.14);
    vec3 deepOrange = vec3(0.95, 0.24, 0.04);

    vec3 col;
    if (uCore > 0.5) {
      col = mix(amber, whiteHot, pow(1.0 - vUv.y, 0.65));
      alpha *= 0.88;
    } else {
      col = mix(deepOrange, amber, pow(1.0 - vUv.y, 1.05));
      alpha *= 0.64;
    }

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function sampleBodyCrossSection(z: number, u: number): { x: number; y: number } {
  const t = (z + 2.32) / 4.56;
  const noseTaper = smoothstep(0.0, 0.16, t);
  const tailTaper = 1.0 - smoothstep(0.86, 1.0, t) * 0.14;
  const frontFlare = Math.exp(-Math.pow((z + 1.32) / 0.56, 2)) * 0.13;
  const waistPinch = -Math.exp(-Math.pow((z + 0.08) / 0.68, 2)) * 0.12;
  const rearFlare = Math.exp(-Math.pow((z - 1.24) / 0.66, 2)) * 0.19;
  const halfW = (0.78 + 0.19 * noseTaper + frontFlare + waistPinch + rearFlare) * tailTaper;

  const frontSlope = smoothstep(0.0, 0.24, t);
  const rearRise = smoothstep(0.45, 0.84, t) * 0.18;
  const frontArchCrest = Math.exp(-Math.pow((z + 1.32) / 0.52, 2)) * 0.12;
  const rearArchCrest = Math.exp(-Math.pow((z - 1.24) / 0.58, 2)) * 0.15;
  const shoulderY = 0.36 + frontSlope * 0.42 + rearRise + frontArchCrest + rearArchCrest;

  const hoodValley = -Math.exp(-Math.pow((z + 1.15) / 0.72, 2)) * 0.12;
  const rearDeck = smoothstep(0.55, 0.96, t) * 0.05;
  const centerTopY = Math.min(shoulderY + 0.04, 0.42 + frontSlope * 0.40 + hoodValley + rearDeck + rearRise * 0.6);

  const fDist = Math.abs(z + 1.32);
  const rDist = Math.abs(z - 1.24);
  const frontCut = fDist < 0.43 ? Math.sqrt(Math.max(0, 0.43 * 0.43 - fDist * fDist)) * 0.92 : 0;
  const rearCut = rDist < 0.46 ? Math.sqrt(Math.max(0, 0.46 * 0.46 - rDist * rDist)) * 0.94 : 0;
  const archCut = Math.max(frontCut, rearCut);
  const baseRocker = 0.16 + smoothstep(0.88, 1.0, t) * 0.16 + (1.0 - smoothstep(0.0, 0.12, t)) * 0.06;
  const bottomY = baseRocker + archCut * 0.65;

  let x = 0;
  let y = 0;
  if (u <= 0.18) {
    const k = u / 0.18;
    x = halfW * 0.92 * k;
    y = baseRocker;
  } else if (u <= 0.52) {
    const k = (u - 0.18) / 0.34;
    const flankBulge = Math.sin(k * Math.PI) * (0.06 + rearFlare * 0.28);
    const scoop = Math.exp(-Math.pow((z - 0.32) / 0.48, 2)) * Math.sin(k * Math.PI) * 0.13;
    x = halfW * (0.92 + 0.08 * Math.sin(k * Math.PI * 0.7)) + flankBulge - scoop;
    y = bottomY + (shoulderY - bottomY) * Math.pow(k, 0.85);
  } else if (u <= 0.74) {
    const k = (u - 0.52) / 0.22;
    const a = k * (Math.PI * 0.5);
    x = halfW * (0.96 - 0.24 * Math.sin(a));
    y = shoulderY + Math.sin(a) * 0.07;
  } else {
    const k = (u - 0.74) / 0.26;
    x = halfW * 0.72 * (1.0 - k);
    y = (shoulderY + 0.07) * (1.0 - k * k) + centerTopY * (k * k);
  }
  return { x, y };
}

function buildLoftedBodyGeometry(): THREE.BufferGeometry {
  const zStations = 38;
  const uSamples = 18;
  const stride = uSamples * 2 - 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let zi = 0; zi <= zStations; zi++) {
    const t = zi / zStations;
    const z = -2.32 + t * 4.56;
    for (let ui = 0; ui < uSamples; ui++) {
      const u = ui / (uSamples - 1);
      const pt = sampleBodyCrossSection(z, u);
      positions.push(pt.x, pt.y, z);
      uvs.push(u * 0.5, t);
    }
    for (let ui = uSamples - 2; ui >= 0; ui--) {
      const u = ui / (uSamples - 1);
      const pt = sampleBodyCrossSection(z, u);
      positions.push(-pt.x, pt.y, z);
      uvs.push(1.0 - u * 0.5, t);
    }
  }

  for (let zi = 0; zi < zStations; zi++) {
    for (let ri = 0; ri < stride - 1; ri++) {
      const a = zi * stride + ri;
      const b = zi * stride + ri + 1;
      const c = (zi + 1) * stride + ri + 1;
      const d = (zi + 1) * stride + ri;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildCanopyGeometry(): THREE.BufferGeometry {
  const zStations = 18;
  const uSamples = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let zi = 0; zi <= zStations; zi++) {
    const t = zi / zStations;
    const z = -1.16 + t * 2.15;
    const wProfile = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const halfW = 0.08 + 0.67 * Math.pow(Math.max(0, wProfile), 0.75);
    const hProfile = Math.sin(Math.pow(t, 0.62) * Math.PI);
    const topY = 0.78 + 0.44 * Math.pow(Math.max(0, hProfile), 0.88);
    const baseY = 0.79 + t * 0.07;

    for (let ui = 0; ui < uSamples; ui++) {
      const ang = (ui / (uSamples - 1)) * Math.PI;
      positions.push(Math.cos(ang) * halfW, baseY + Math.sin(ang) * (topY - baseY), z);
      uvs.push(ui / (uSamples - 1), t);
    }
  }
  for (let zi = 0; zi < zStations; zi++) {
    for (let ui = 0; ui < uSamples - 1; ui++) {
      const a = zi * uSamples + ui;
      const b = zi * uSamples + ui + 1;
      const c = (zi + 1) * uSamples + ui + 1;
      const d = (zi + 1) * uSamples + ui;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createForgedWheel(
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  darkBarrelMat: THREE.Material,
  rotorMat: THREE.Material,
  caliperMat: THREE.Material,
  isRear: boolean,
  isLeft: boolean
): THREE.Group {
  const wheel = new THREE.Group();
  const radius = isRear ? 0.368 : 0.345;
  const halfW = isRear ? 0.175 : 0.14;
  const rimR = radius * 0.72;

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rimR * 0.96, -halfW),
    new THREE.Vector2(radius * 0.94, -halfW),
    new THREE.Vector2(radius, -halfW * 0.76),
    new THREE.Vector2(radius, halfW * 0.76),
    new THREE.Vector2(radius * 0.94, halfW),
    new THREE.Vector2(rimR * 0.96, halfW),
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  const barrelGeo = new THREE.CylinderGeometry(rimR * 0.96, rimR * 0.96, halfW * 1.9, 28, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(barrelGeo, darkBarrelMat));

  const faceSign = isLeft ? -1 : 1;
  const lipGeo = new THREE.TorusGeometry(rimR * 0.96, 0.022, 10, 32);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, rimMat);
  lip.position.x = faceSign * (halfW * 0.86);
  wheel.add(lip);

  const spokeGeo = new THREE.BoxGeometry(0.028, rimR * 0.92, 0.03);
  for (let i = 0; i < 5; i++) {
    const baseAng = (i / 5) * Math.PI * 2;
    for (const offset of [-0.18, 0.18]) {
      const a = baseAng + offset * 0.65;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(faceSign * (halfW * 0.66), Math.cos(a) * (rimR * 0.45), Math.sin(a) * (rimR * 0.45));
      spoke.rotation.x = -(a + offset * 0.55);
      spoke.rotation.z = faceSign * -0.18;
      wheel.add(spoke);
    }
  }

  const hubGeo = new THREE.CylinderGeometry(0.068, 0.078, 0.07, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  hub.position.x = faceSign * (halfW * 0.58);
  wheel.add(hub);

  const rotorGeo = new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.04, 24);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  rotor.position.x = faceSign * (halfW * 0.12);
  wheel.add(rotor);

  const calGeo = new THREE.BoxGeometry(0.095, 0.21, 0.12);
  const caliper = new THREE.Mesh(calGeo, caliperMat);
  caliper.position.set(faceSign * (halfW * 0.18), 0.12, isRear ? -0.16 : 0.16);
  wheel.add(caliper);

  return wheel;
}

export interface CourierVehicleOptions {
  texPack: CourierTexturePack;
  paintColor: number;
  sheenColor: number;
  isTraffic?: boolean;
}

export function createCourierVehicle(opts: CourierVehicleOptions): CourierVehicleRig {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // Deep iridescent metallic automotive paint with vernik (clearcoat)
  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: opts.paintColor,
    metalness: 0.86,
    roughness: 0.19,
    clearcoat: 1.0,
    clearcoatRoughness: 0.045,
    sheen: 0.65,
    sheenColor: new THREE.Color(opts.sheenColor),
    sheenRoughness: 0.35,
    reflectivity: 1.0,
    envMapIntensity: 1.55,
    side: THREE.DoubleSide,
  });

  const podBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xd6741e,
    metalness: 0.45,
    roughness: 0.26,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
  });

  const podLightMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    toneMapped: true,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: opts.texPack.carbonTexture,
    color: 0xffffff,
    metalness: 0.35,
    roughness: 0.42,
    envMapIntensity: 0.9,
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    map: opts.texPack.grilleTexture,
    roughness: 0.72,
    metalness: 0.45,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a131f,
    metalness: 0.22,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.85,
  });

  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.9, metalness: 0.05 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x101216, metalness: 0.04, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d7e2, metalness: 0.94, roughness: 0.2, envMapIntensity: 1.45 });
  const darkBarrelMat = new THREE.MeshStandardMaterial({ color: 0x16191f, metalness: 0.55, roughness: 0.5 });
  const rotorMat = new THREE.MeshStandardMaterial({ map: opts.texPack.rotorTexture, metalness: 0.82, roughness: 0.34 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: opts.isTraffic ? 0xef4444 : 0xf59e0b, metalness: 0.45, roughness: 0.32 });
  const titaniumMat = new THREE.MeshStandardMaterial({ color: 0x8f9aa8, metalness: 0.96, roughness: 0.18 });
  const heatRingMat = new THREE.MeshStandardMaterial({ color: 0x4f74b8, metalness: 0.95, roughness: 0.2, emissive: 0x264488, emissiveIntensity: 0.28 });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xd92630,
    emissive: 0xc91620,
    emissiveIntensity: 1.15,
    roughness: 0.22,
    toneMapped: true,
  });

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xf5ebd6,
    emissive: 0xebd09a,
    emissiveIntensity: 0.85,
    roughness: 0.18,
    toneMapped: true,
  });

  disposables.push(
    bodyPaintMat, podBodyMat, podLightMat, carbonMat, grilleMat, glassMat, interiorMat,
    tireMat, rimMat, darkBarrelMat, rotorMat, caliperMat, titaniumMat, heatRingMat, brakeLightMat, headLightMat
  );

  // 1. High-poly parametric lofted bodywork
  const bodyGeo = buildLoftedBodyGeometry();
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyPaintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);
  disposables.push(bodyGeo);

  const tubGeo = new THREE.BoxGeometry(1.56, 0.38, 4.18);
  const tubMesh = new THREE.Mesh(tubGeo, interiorMat);
  tubMesh.position.set(0, 0.36, -0.02);
  root.add(tubMesh);
  disposables.push(tubGeo);

  // 2. Carbon front splitter & wide side skirts
  const splitterGeo = new THREE.BoxGeometry(1.88, 0.055, 0.65);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.17, -2.14);
  root.add(splitter);
  disposables.push(splitterGeo);

  const skirtGeo = new THREE.BoxGeometry(0.18, 0.06, 2.02);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, carbonMat);
    skirt.position.set(side * 0.94, 0.17, -0.04);
    root.add(skirt);
  }
  disposables.push(skirtGeo);

  // 3. Teardrop glass canopy + flying buttresses
  const canopyGeo = buildCanopyGeometry();
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.castShadow = true;
  root.add(canopy);
  disposables.push(canopyGeo);

  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.42, 1.16, -0.15),
      new THREE.Vector3(side * 0.56, 1.07, 0.65),
      new THREE.Vector3(side * 0.68, 0.94, 1.48),
      new THREE.Vector3(side * 0.64, 0.89, 2.05),
    ]);
    const buttressGeo = new THREE.TubeGeometry(curve, 16, 0.068, 10, false);
    const buttress = new THREE.Mesh(buttressGeo, bodyPaintMat);
    buttress.castShadow = true;
    root.add(buttress);
    disposables.push(buttressGeo);
  }

  // 4. Signature Illuminated Courier Delivery Cargo Pod (player vehicle only!)
  const podLight = new THREE.PointLight(0xf59e0b, 0, 7, 2.0);
  if (!opts.isTraffic) {
    const podGroup = new THREE.Group();
    podGroup.position.set(0, 1.13, 1.38);

    // Carbon deck cradle rack
    const strutGeo = new THREE.BoxGeometry(0.06, 0.22, 0.16);
    for (const sx of [-0.38, 0.38]) {
      for (const sz of [-0.26, 0.26]) {
        const strut = new THREE.Mesh(strutGeo, carbonMat);
        strut.position.set(sx, -0.16, sz);
        podGroup.add(strut);
      }
    }
    disposables.push(strutGeo);

    // Sculpted beveled insulated cargo pod shell
    const podShape = new THREE.Shape();
    const hw = 0.52;
    const hh = 0.24;
    const r = 0.07;
    podShape.moveTo(-hw + r, -hh);
    podShape.lineTo(hw - r, -hh);
    podShape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    podShape.lineTo(hw, hh - r);
    podShape.quadraticCurveTo(hw, hh, hw - r, hh);
    podShape.lineTo(-hw + r, hh);
    podShape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    podShape.lineTo(-hw, -hh + r);
    podShape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

    const podGeo = new THREE.ExtrudeGeometry(podShape, {
      depth: 0.78,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.035,
      bevelSegments: 3,
    });
    podGeo.center();
    const podMesh = new THREE.Mesh(podGeo, podBodyMat);
    podMesh.castShadow = true;
    podGroup.add(podMesh);
    disposables.push(podGeo);

    // Top dark brushed seal lid & aluminum corner latches
    const lidGeo = new THREE.BoxGeometry(1.06, 0.045, 0.80);
    const lid = new THREE.Mesh(lidGeo, carbonMat);
    lid.position.y = 0.26;
    podGroup.add(lid);
    disposables.push(lidGeo);

    const latchGeo = new THREE.BoxGeometry(0.11, 0.06, 0.04);
    for (const lx of [-0.34, 0.34]) {
      const latch = new THREE.Mesh(latchGeo, rimMat);
      latch.position.set(lx, 0.21, 0.44);
      podGroup.add(latch);
    }
    disposables.push(latchGeo);

    // Rear illuminated EKSPRES badge plate
    const badgeGeo = new THREE.PlaneGeometry(0.92, 0.34);
    const badgeMat = new THREE.MeshStandardMaterial({
      map: opts.texPack.podBadgeTexture,
      roughness: 0.32,
      metalness: 0.15,
      emissive: 0x7c3409,
      emissiveIntensity: 0.35,
    });
    const badge = new THREE.Mesh(badgeGeo, badgeMat);
    badge.position.set(0, 0.01, 0.438);
    podGroup.add(badge);
    disposables.push(badgeGeo, badgeMat);

    // Glowing LED status rim strip around rear/sides (brightens when carrying an order!)
    const stripBackGeo = new THREE.BoxGeometry(1.02, 0.032, 0.03);
    const stripBack = new THREE.Mesh(stripBackGeo, podLightMat);
    stripBack.position.set(0, -0.2, 0.432);
    podGroup.add(stripBack);
    disposables.push(stripBackGeo);

    const stripSideGeo = new THREE.BoxGeometry(0.03, 0.032, 0.78);
    for (const side of [-1, 1]) {
      const s = new THREE.Mesh(stripSideGeo, podLightMat);
      s.position.set(side * 0.55, -0.2, 0);
      podGroup.add(s);
    }
    disposables.push(stripSideGeo);

    podLight.position.set(0, 1.05, 2.0);
    root.add(podGroup, podLight);
  } else {
    // Clean subtle trunk lip spoiler for traffic cars
    const lipGeo = new THREE.BoxGeometry(1.62, 0.06, 0.18);
    const lip = new THREE.Mesh(lipGeo, carbonMat);
    lip.position.set(0, 0.94, 2.08);
    root.add(lip);
    disposables.push(lipGeo);
  }

  // 5. Rear Honeycomb Fascia & Carbon Diffuser with 6 strakes
  const rearPanelGeo = new THREE.PlaneGeometry(1.72, 0.44);
  const rearPanel = new THREE.Mesh(rearPanelGeo, grilleMat);
  rearPanel.position.set(0, 0.62, 2.24);
  root.add(rearPanel);
  disposables.push(rearPanelGeo);

  const rearFrameGeo = new THREE.BoxGeometry(1.88, 0.14, 0.14);
  const rearUpperTrim = new THREE.Mesh(rearFrameGeo, bodyPaintMat);
  rearUpperTrim.position.set(0, 0.87, 2.18);
  root.add(rearUpperTrim);
  disposables.push(rearFrameGeo);

  const diffGeo = new THREE.BoxGeometry(1.66, 0.24, 0.32);
  const diff = new THREE.Mesh(diffGeo, carbonMat);
  diff.position.set(0, 0.28, 2.12);
  root.add(diff);
  disposables.push(diffGeo);

  const finGeo = new THREE.BoxGeometry(0.026, 0.2, 0.34);
  for (const fx of [-0.66, -0.4, -0.14, 0.14, 0.4, 0.66]) {
    const fin = new THREE.Mesh(finGeo, carbonMat);
    fin.position.set(fx, 0.27, 2.14);
    fin.rotation.x = 0.12;
    root.add(fin);
  }
  disposables.push(finGeo);

  // 6. Signature Curved Wraparound Crimson LED Taillight Blade
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.92, 0.78, 2.08),
    new THREE.Vector3(-0.54, 0.79, 2.23),
    new THREE.Vector3(0, 0.78, 2.26),
    new THREE.Vector3(0.54, 0.79, 2.23),
    new THREE.Vector3(0.92, 0.78, 2.08),
  ]);
  const tailTubeGeo = new THREE.TubeGeometry(tailCurve, 26, 0.028, 8, false);
  root.add(new THREE.Mesh(tailTubeGeo, brakeLightMat));
  disposables.push(tailTubeGeo);

  // Front LED headlights
  const headGeo = new THREE.BoxGeometry(0.38, 0.045, 0.12);
  for (const side of [-1, 1]) {
    const h = new THREE.Mesh(headGeo, headLightMat);
    h.position.set(side * 0.68, 0.5, -2.22);
    h.rotation.y = side * -0.25;
    root.add(h);
  }
  disposables.push(headGeo);

  // Side mirrors
  const stalkGeo = new THREE.BoxGeometry(0.24, 0.028, 0.05);
  const capGeo = new THREE.SphereGeometry(0.088, 16, 12);
  capGeo.scale(1.35, 0.56, 0.82);
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(stalkGeo, carbonMat);
    stalk.position.set(side * 0.84, 0.86, -0.58);
    stalk.rotation.z = side * 0.34;
    const cap = new THREE.Mesh(capGeo, bodyPaintMat);
    cap.position.set(side * 0.97, 0.91, -0.56);
    root.add(stalk, cap);
  }
  disposables.push(stalkGeo, capGeo);

  // License Plate ("34 KRY 07")
  if (!opts.isTraffic) {
    const plateBackGeo = new THREE.BoxGeometry(0.58, 0.155, 0.03);
    const plateBack = new THREE.Mesh(plateBackGeo, carbonMat);
    plateBack.position.set(0, 0.50, 2.24);
    const plateGeo = new THREE.PlaneGeometry(0.54, 0.13);
    const plateMat = new THREE.MeshStandardMaterial({ map: opts.texPack.plateTexture, roughness: 0.38, metalness: 0.1 });
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.set(0, 0.50, 2.26);
    root.add(plateBack, plate);
    disposables.push(plateBackGeo, plateGeo, plateMat);
  }

  // Twin Titanium Exhausts
  const pipeOuterGeo = new THREE.CylinderGeometry(0.098, 0.112, 0.24, 22, 1, true);
  pipeOuterGeo.rotateX(Math.PI / 2);
  const pipeInnerGeo = new THREE.TorusGeometry(0.092, 0.014, 10, 22);
  for (const ex of [-0.52, 0.52]) {
    const pipe = new THREE.Mesh(pipeOuterGeo, titaniumMat);
    pipe.position.set(ex, 0.36, 2.20);
    const ring = new THREE.Mesh(pipeInnerGeo, heatRingMat);
    ring.position.set(ex, 0.36, 2.31);
    root.add(pipe, ring);
  }
  disposables.push(pipeOuterGeo, pipeInnerGeo);

  // 7. Four Forged Wheels
  const wheelCoords = [
    { x: -0.92, z: -1.32, rear: false },
    { x: 0.92, z: -1.32, rear: false },
    { x: -0.98, z: 1.24, rear: true },
    { x: 0.98, z: 1.24, rear: true },
  ];
  const wheels: THREE.Group[] = [];
  const frontPivots: THREE.Group[] = [];
  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.rear ? 0.368 : 0.345, wc.z);
    const wheel = createForgedWheel(tireMat, rimMat, darkBarrelMat, rotorMat, caliperMat, wc.rear, wc.x < 0);
    pivot.add(wheel);
    root.add(pivot);
    wheels.push(wheel);
    if (!wc.rear) frontPivots.push(pivot);
  }

  // 8. Soft AO Contact Shadow
  const aoMat = new THREE.MeshBasicMaterial({
    map: opts.texPack.contactShadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.8,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const chassisShadowGeo = new THREE.PlaneGeometry(2.65, 5.15);
  chassisShadowGeo.rotateX(-Math.PI / 2);
  const chassisAo = new THREE.Mesh(chassisShadowGeo, aoMat);
  chassisAo.position.set(0, 0.024, 0);
  chassisAo.name = 'ao_contact_shadow';
  root.add(chassisAo);
  disposables.push(aoMat, chassisShadowGeo);

  // 9. Twin White-Core / Warm-Orange Nitro Flames
  const flameGroup = new THREE.Group();
  flameGroup.visible = false;
  const flameMaterials: THREE.ShaderMaterial[] = [];

  if (!opts.isTraffic) {
    const outerConeGeo = new THREE.ConeGeometry(0.2, 1.85, 18, 8, true);
    outerConeGeo.rotateX(-Math.PI / 2);
    outerConeGeo.translate(0, 0, 0.92);
    const coreConeGeo = new THREE.ConeGeometry(0.095, 1.32, 16, 6, true);
    coreConeGeo.rotateX(-Math.PI / 2);
    coreConeGeo.translate(0, 0, 0.66);

    for (const ex of [-0.52, 0.52]) {
      const outerMat = new THREE.ShaderMaterial({
        vertexShader: NITRO_FLAME_VERT,
        fragmentShader: NITRO_FLAME_FRAG,
        uniforms: { uTime: { value: 0 }, uBoost: { value: 0 }, uCore: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: true,
      });
      const coreMat = outerMat.clone();
      coreMat.uniforms = { uTime: { value: 0 }, uBoost: { value: 0 }, uCore: { value: 1 } };

      const oMesh = new THREE.Mesh(outerConeGeo, outerMat);
      oMesh.position.set(ex, 0.36, 2.30);
      const cMesh = new THREE.Mesh(coreConeGeo, coreMat);
      cMesh.position.set(ex, 0.36, 2.29);
      flameGroup.add(oMesh, cMesh);
      flameMaterials.push(outerMat, coreMat);
    }
    disposables.push(outerConeGeo, coreConeGeo, ...flameMaterials);
  }
  root.add(flameGroup);

  const nitroLight = new THREE.PointLight(0xe67a2c, 0, 10, 2.0);
  nitroLight.position.set(0, 0.52, 3.0);
  root.add(nitroLight);

  return {
    root,
    bodyPaintMat,
    podBodyMat,
    podLightMat,
    wheels,
    frontPivots,
    flameGroup,
    flameMaterials,
    nitroLight,
    podLight,
    brakeLightMat,
    setPaint: (color: number, sheenColor: number) => {
      bodyPaintMat.color.setHex(color);
      bodyPaintMat.sheenColor.setHex(sheenColor);
    },
    setCarrying: (carrying: boolean) => {
      podLightMat.color.setHex(carrying ? 0x6ee7b7 : 0xfde68a);
      podLightMat.emissive.setHex(carrying ? 0x10b981 : 0xf59e0b);
      podLightMat.emissiveIntensity = carrying ? 1.15 : 0.65;
      podLight.color.setHex(carrying ? 0x10b981 : 0xf59e0b);
      podLight.intensity = carrying ? 1.6 : 0.5;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
