import * as THREE from 'three';

export interface HypercarRig {
  root: THREE.Group;
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  wheels: THREE.Group[];
  frontPivots: THREE.Group[];
  flameGroup: THREE.Group;
  flameMaterials: THREE.ShaderMaterial[];
  nitroLight: THREE.PointLight;
  brakeLightMat: THREE.MeshStandardMaterial;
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
    p.x += sin(uTime * 54.0 + p.z * 11.0) * 0.028 * along * uBoost;
    p.y += cos(uTime * 43.0 + p.y * 10.0) * 0.022 * along * uBoost;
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

    vec3 whiteHot = vec3(1.65, 1.5, 1.25);
    vec3 gold = vec3(1.25, 0.65, 0.12);
    vec3 deepOrange = vec3(0.9, 0.22, 0.03);

    vec3 col;
    if (uCore > 0.5) {
      col = mix(gold, whiteHot, pow(1.0 - vUv.y, 0.65));
      alpha *= 0.85;
    } else {
      col = mix(deepOrange, gold, pow(1.0 - vUv.y, 1.05));
      alpha *= 0.62;
    }

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Generates seamless honeycomb grille texture + subtle panel/metallic flake texture for car realism.
 */
function createCarDetailTextures() {
  // 1. Rear engine vent & bumper honeycomb grille
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 256;
  gCanvas.height = 128;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.fillStyle = '#090b0e';
  gCtx.fillRect(0, 0, 256, 128);
  gCtx.strokeStyle = '#1f252e';
  gCtx.lineWidth = 2.2;
  const stepX = 16;
  const stepY = 14;
  for (let row = -1; row < 12; row++) {
    for (let col = -1; col < 18; col++) {
      const cx = col * stepX + (row % 2 === 0 ? 0 : stepX * 0.5);
      const cy = row * stepY;
      gCtx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const px = cx + Math.cos(a) * 6.5;
        const py = cy + Math.sin(a) * 6.5;
        if (k === 0) gCtx.moveTo(px, py);
        else gCtx.lineTo(px, py);
      }
      gCtx.closePath();
      gCtx.stroke();
    }
  }
  const grilleTex = new THREE.CanvasTexture(gCanvas);
  grilleTex.wrapS = THREE.RepeatWrapping;
  grilleTex.wrapT = THREE.RepeatWrapping;
  grilleTex.repeat.set(3, 1);
  grilleTex.colorSpace = THREE.SRGBColorSpace;

  // 2. Carbon fiber weave texture for splitter, diffuser, wing & rear deck
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 128;
  cCanvas.height = 128;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = '#12151a';
  cCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const alt = ((x / 8) + (y / 8)) % 2 === 0;
      cCtx.fillStyle = alt ? '#1f242d' : '#101318';
      cCtx.fillRect(x, y, 7, 4);
      cCtx.fillStyle = alt ? '#101318' : '#232934';
      cCtx.fillRect(x, y + 4, 7, 4);
    }
  }
  const carbonTex = new THREE.CanvasTexture(cCanvas);
  carbonTex.wrapS = THREE.RepeatWrapping;
  carbonTex.wrapT = THREE.RepeatWrapping;
  carbonTex.repeat.set(4, 4);
  carbonTex.colorSpace = THREE.SRGBColorSpace;

  // 3. Cross-drilled brake rotor disc texture
  const dCanvas = document.createElement('canvas');
  dCanvas.width = 256;
  dCanvas.height = 256;
  const dCtx = dCanvas.getContext('2d')!;
  const rad = dCtx.createRadialGradient(128, 128, 28, 128, 128, 124);
  rad.addColorStop(0, '#2a2f38');
  rad.addColorStop(0.45, '#7e8794');
  rad.addColorStop(0.75, '#a8b0bc');
  rad.addColorStop(1, '#58606c');
  dCtx.fillStyle = rad;
  dCtx.fillRect(0, 0, 256, 256);
  dCtx.fillStyle = '#1c2026';
  for (let i = 0; i < 12; i++) {
    const baseAngle = (i / 12) * Math.PI * 2;
    for (let r = 68; r <= 108; r += 16) {
      const a = baseAngle + (r - 68) * 0.008;
      dCtx.beginPath();
      dCtx.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 3.2, 0, Math.PI * 2);
      dCtx.fill();
    }
  }
  const rotorTex = new THREE.CanvasTexture(dCanvas);
  rotorTex.colorSpace = THREE.SRGBColorSpace;

  return {
    grilleTex,
    carbonTex,
    rotorTex,
    dispose: () => {
      grilleTex.dispose();
      carbonTex.dispose();
      rotorTex.dispose();
    },
  };
}

/**
 * Parametric longitudinal loft evaluating realistic hypercar body width, fender crests,
 * center hood drop, hourglass waist pinches, and sculpted wheel arch cutouts at any Z.
 * Nose is at z = -2.32, tail is at z = +2.24.
 */
function sampleBodyCrossSection(z: number, u: number): { x: number; y: number } {
  // Normalized longitudinal coordinate t: 0 = front nose (-2.32), 1 = rear tail (+2.24)
  const t = (z + 2.32) / 4.56;

  // Planform half-width: pointed nose -> flared front fender -> pinched waist -> muscular rear haunch -> tapered tail
  const noseTaper = smoothstep(0.0, 0.16, t);
  const tailTaper = 1.0 - smoothstep(0.86, 1.0, t) * 0.14;
  const frontFlare = Math.exp(-Math.pow((z + 1.32) / 0.56, 2)) * 0.12;
  const waistPinch = -Math.exp(-Math.pow((z + 0.08) / 0.68, 2)) * 0.12;
  const rearFlare = Math.exp(-Math.pow((z - 1.24) / 0.66, 2)) * 0.18;
  const halfW = (0.78 + 0.19 * noseTaper + frontFlare + waistPinch + rearFlare) * tailTaper;

  // Shoulder beltline height
  const frontSlope = smoothstep(0.0, 0.24, t);
  const rearRise = smoothstep(0.45, 0.84, t) * 0.18;
  const frontArchCrest = Math.exp(-Math.pow((z + 1.32) / 0.52, 2)) * 0.12;
  const rearArchCrest = Math.exp(-Math.pow((z - 1.24) / 0.58, 2)) * 0.15;
  const shoulderY = 0.36 + frontSlope * 0.42 + rearRise + frontArchCrest + rearArchCrest;

  // Centerline deck height (recessed hood valley, slightly lower than sculpted fenders)
  const hoodValley = -Math.exp(-Math.pow((z + 1.15) / 0.72, 2)) * 0.12;
  const rearDeck = smoothstep(0.55, 0.96, t) * 0.05;
  const centerTopY = Math.min(shoulderY + 0.04, 0.42 + frontSlope * 0.40 + hoodValley + rearDeck + rearRise * 0.6);

  // Underbody rocker line with real carved wheel arch cutouts!
  const fDist = Math.abs(z + 1.32);
  const rDist = Math.abs(z - 1.24);
  const frontCut = fDist < 0.43 ? Math.sqrt(Math.max(0, 0.43 * 0.43 - fDist * fDist)) * 0.92 : 0;
  const rearCut = rDist < 0.46 ? Math.sqrt(Math.max(0, 0.46 * 0.46 - rDist * rDist)) * 0.94 : 0;
  const archCut = Math.max(frontCut, rearCut);
  const baseRocker = 0.16 + smoothstep(0.88, 1.0, t) * 0.16 + (1.0 - smoothstep(0.0, 0.12, t)) * 0.06;
  const bottomY = baseRocker + archCut * 0.65;

  // Parameter u runs around half cross-section (0 = bottom-center -> 0.25 = rocker -> 0.55 = fender crest -> 1 = top-center)
  let x = 0;
  let y = 0;
  if (u <= 0.18) {
    // Underbody flat floor to rocker edge
    const k = u / 0.18;
    x = halfW * 0.92 * k;
    y = baseRocker;
  } else if (u <= 0.52) {
    // Sculpted side flank with slight tumblehome and side intake tuck
    const k = (u - 0.18) / 0.34;
    const flankBulge = Math.sin(k * Math.PI) * (0.06 + rearFlare * 0.28);
    // Recessed air intake scoop ahead of rear wheels
    const scoop =
      Math.exp(-Math.pow((z - 0.32) / 0.48, 2)) *
      Math.sin(k * Math.PI) *
      0.13;
    x = halfW * (0.92 + 0.08 * Math.sin(k * Math.PI * 0.7)) + flankBulge - scoop;
    y = bottomY + (shoulderY - bottomY) * Math.pow(k, 0.85);
  } else if (u <= 0.74) {
    // Rounded sculpted fender shoulder roll
    const k = (u - 0.52) / 0.22;
    const a = k * (Math.PI * 0.5);
    x = halfW * (0.96 - 0.24 * Math.sin(a));
    y = shoulderY + Math.sin(a) * 0.07;
  } else {
    // Smooth hood / rear deck curving smoothly inward to centerline
    const k = (u - 0.74) / 0.26;
    x = halfW * 0.72 * (1.0 - k);
    y = (shoulderY + 0.07) * (1.0 - k * k) + centerTopY * (k * k);
  }

  return { x, y };
}

function buildLoftedBodyGeometry(): THREE.BufferGeometry {
  const zStations = 36;
  const uSamples = 18;
  const ringCount = uSamples * 2 - 1; // symmetric left + right

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let zi = 0; zi <= zStations; zi++) {
    const t = zi / zStations;
    const z = -2.32 + t * 4.56;

    // Right side (u: 0 -> 1)
    for (let ui = 0; ui < uSamples; ui++) {
      const u = ui / (uSamples - 1);
      const pt = sampleBodyCrossSection(z, u);
      positions.push(pt.x, pt.y, z);
      uvs.push(u * 0.5, t);
    }
    // Left side mirrored back down (u: 1 -> 0, skip center duplicate)
    for (let ui = uSamples - 2; ui >= 0; ui--) {
      const u = ui / (uSamples - 1);
      const pt = sampleBodyCrossSection(z, u);
      positions.push(-pt.x, pt.y, z);
      uvs.push(1.0 - u * 0.5, t);
    }
  }

  const stride = ringCount;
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

/**
 * Builds a sleek teardrop fastback glass canopy lofted directly onto the beltline.
 */
function buildCanopyGeometry(): THREE.BufferGeometry {
  const zStations = 18;
  const uSamples = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let zi = 0; zi <= zStations; zi++) {
    const t = zi / zStations;
    const z = -1.16 + t * 2.15; // Windshield base -> sloping fastback rear window

    // Smooth teardrop width profile
    const wProfile = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const halfW = 0.08 + 0.67 * Math.pow(Math.max(0, wProfile), 0.75);

    // Classic low supercar dome height
    const hProfile = Math.sin(Math.pow(t, 0.62) * Math.PI);
    const topY = 0.78 + 0.44 * Math.pow(Math.max(0, hProfile), 0.88);
    const baseY = 0.79 + t * 0.07;

    for (let ui = 0; ui < uSamples; ui++) {
      const ang = (ui / (uSamples - 1)) * Math.PI; // +X -> top -> -X
      const x = Math.cos(ang) * halfW;
      const y = baseY + Math.sin(ang) * (topY - baseY);
      positions.push(x, y, z);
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

/**
 * Realistic multi-part wheel with LatheGeometry rounded tire shoulders,
 * concave 5-twin-spoke forged alloy rim, ventilated brake rotor & painted caliper.
 */
function createRealisticWheel(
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

  // Rounded shoulder tire profile via LatheGeometry (axis Y -> rotated to X)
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

  // Inner dark wheel barrel
  const barrelGeo = new THREE.CylinderGeometry(rimR * 0.96, rimR * 0.96, halfW * 1.9, 28, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, darkBarrelMat);
  wheel.add(barrel);

  const faceSign = isLeft ? -1 : 1;

  // Outer machined alloy lip
  const lipGeo = new THREE.TorusGeometry(rimR * 0.96, 0.022, 10, 32);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, rimMat);
  lip.position.x = faceSign * (halfW * 0.86);
  wheel.add(lip);

  // 5 concave Y-twin-spokes
  const spokeGeo = new THREE.BoxGeometry(0.028, rimR * 0.92, 0.03);
  for (let i = 0; i < 5; i++) {
    const baseAng = (i / 5) * Math.PI * 2;
    for (const offset of [-0.18, 0.18]) {
      const a = baseAng + offset * 0.65;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(
        faceSign * (halfW * 0.66),
        Math.cos(a) * (rimR * 0.45),
        Math.sin(a) * (rimR * 0.45)
      );
      spoke.rotation.x = -(a + offset * 0.55);
      // Slight concave dish angle toward center lock
      spoke.rotation.z = faceSign * -0.18;
      wheel.add(spoke);
    }
  }

  // Center lock hub cap
  const hubGeo = new THREE.CylinderGeometry(0.068, 0.078, 0.07, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  hub.position.x = faceSign * (halfW * 0.58);
  wheel.add(hub);

  // Cross-drilled brake rotor disc behind spokes
  const rotorGeo = new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.04, 24);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  rotor.position.x = faceSign * (halfW * 0.12);
  wheel.add(rotor);

  // Performance caliper mounted toward rear-top
  const calGeo = new THREE.BoxGeometry(0.095, 0.21, 0.12);
  const caliper = new THREE.Mesh(calGeo, caliperMat);
  caliper.position.set(faceSign * (halfW * 0.18), 0.12, isRear ? -0.16 : 0.16);
  wheel.add(caliper);

  return wheel;
}

export interface HypercarOptions {
  paintColor: number;
  plateTexture?: THREE.Texture;
  contactShadowTexture?: THREE.Texture;
  includeNitroFlames?: boolean;
  isRival?: boolean;
}

export function createHypercar(opts: HypercarOptions): HypercarRig {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const detailTex = createCarDetailTextures();
  disposables.push(detailTex);

  // Deep 3D volumetric iridescent metallic clearcoat paint
  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: opts.paintColor,
    metalness: 0.88,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.5,
    iridescenceIOR: 1.46,
    iridescenceThicknessRange: [180, 420],
    reflectivity: 1.0,
    envMapIntensity: 1.8,
    side: THREE.DoubleSide,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: detailTex.carbonTex,
    color: 0xffffff,
    metalness: 0.35,
    roughness: 0.42,
    envMapIntensity: 0.9,
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    map: detailTex.grilleTex,
    roughness: 0.72,
    metalness: 0.45,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x09101c,
    metalness: 0.2,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.0,
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x101318,
    roughness: 0.9,
    metalness: 0.05,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x101216,
    metalness: 0.04,
    roughness: 0.88,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd0d7e2,
    metalness: 0.94,
    roughness: 0.2,
    envMapIntensity: 1.5,
  });

  const darkBarrelMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    metalness: 0.55,
    roughness: 0.5,
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    map: detailTex.rotorTex,
    metalness: 0.82,
    roughness: 0.34,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: opts.isRival ? 0xdc2626 : 0xf59e0b, // racing gold calipers on hero cobalt car
    metalness: 0.45,
    roughness: 0.32,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x8f9aa8,
    metalness: 0.96,
    roughness: 0.18,
  });

  const heatRingMat = new THREE.MeshStandardMaterial({
    color: 0x4f74b8,
    metalness: 0.95,
    roughness: 0.2,
    emissive: 0x264488,
    emissiveIntensity: 0.3,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xd92630,
    emissive: 0xcc1822,
    emissiveIntensity: 1.25,
    roughness: 0.22,
    toneMapped: true,
  });

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xf5ebd6,
    emissive: 0xebd09a,
    emissiveIntensity: 0.9,
    roughness: 0.18,
    toneMapped: true,
  });

  disposables.push(
    bodyPaintMat,
    carbonMat,
    grilleMat,
    glassMat,
    interiorMat,
    tireMat,
    rimMat,
    darkBarrelMat,
    rotorMat,
    caliperMat,
    titaniumMat,
    heatRingMat,
    brakeLightMat,
    headLightMat
  );

  // 1. Sculpted parametric lofted bodywork (smooth pinched waist + flared fenders + wheel arches!)
  const bodyGeo = buildLoftedBodyGeometry();
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyPaintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);
  disposables.push(bodyGeo);

  // Solid dark underbody tub / inner wheel-well liners so you never see through the chassis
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

  // 3. Teardrop glass canopy + painted flying-buttress C-pillars!
  const canopyGeo = buildCanopyGeometry();
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.castShadow = true;
  root.add(canopy);
  disposables.push(canopyGeo);

  // Sweeping twin flying buttresses flowing from roof shoulders down to rear haunches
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

  // Painted roof centerline spine
  const roofCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.19, -0.25),
    new THREE.Vector3(0, 1.22, 0.15),
    new THREE.Vector3(0, 1.07, 0.82),
    new THREE.Vector3(0, 0.95, 1.35),
  ]);
  const spineGeo = new THREE.TubeGeometry(roofCurve, 12, 0.085, 8, false);
  spineGeo.scale(1.65, 0.42, 1.0);
  const spine = new THREE.Mesh(spineGeo, bodyPaintMat);
  root.add(spine);
  disposables.push(spineGeo);

  // Dark louvered rear engine deck between flying buttresses
  const deckGeo = new THREE.BoxGeometry(0.96, 0.06, 0.92);
  const deck = new THREE.Mesh(deckGeo, grilleMat);
  deck.position.set(0, 0.94, 1.35);
  deck.rotation.x = -0.14;
  root.add(deck);
  disposables.push(deckGeo);

  // 4. Sculpted Swan-Neck Carbon GT Rear Wing (curved airfoil camber + CNC uprights)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(0.14, 0.055, 0.34, 0.025);
  wingShape.lineTo(0.34, 0.008);
  wingShape.quadraticCurveTo(0.14, 0.022, 0, -0.008);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: opts.isRival ? 1.56 : 1.92,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  wingGeo.center();
  wingGeo.rotateY(Math.PI / 2);
  const wing = new THREE.Mesh(wingGeo, carbonMat);
  wing.position.set(0, opts.isRival ? 1.06 : 1.15, 2.02);
  wing.rotation.x = 0.14;
  wing.castShadow = true;
  root.add(wing);
  disposables.push(wingGeo);

  // Wing twin swan-neck pylons
  const pylonGeo = new THREE.BoxGeometry(0.045, 0.28, 0.22);
  for (const px of [-0.46, 0.46]) {
    const pylon = new THREE.Mesh(pylonGeo, carbonMat);
    pylon.position.set(px, opts.isRival ? 0.96 : 1.01, 1.94);
    pylon.rotation.x = -0.26;
    root.add(pylon);
  }
  disposables.push(pylonGeo);

  // Sculpted painted endplates
  const epGeo = new THREE.BoxGeometry(0.032, 0.18, 0.38);
  const epHalf = opts.isRival ? 0.79 : 0.97;
  for (const side of [-1, 1]) {
    const ep = new THREE.Mesh(epGeo, bodyPaintMat);
    ep.position.set(side * epHalf, opts.isRival ? 1.05 : 1.14, 2.02);
    ep.rotation.x = 0.12;
    root.add(ep);
  }
  disposables.push(epGeo);

  // 5. Recessed Rear Honeycomb Fascia + Curved Carbon Aero Diffuser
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

  // Lower diffuser housing & 6 curved vertical aero strakes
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

  // 6. Signature Curved Wraparound Crimson LED Taillight Blade (like P1 / hypercar light bar!)
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.92, 0.78, 2.08),
    new THREE.Vector3(-0.54, 0.79, 2.23),
    new THREE.Vector3(0, 0.78, 2.26),
    new THREE.Vector3(0.54, 0.79, 2.23),
    new THREE.Vector3(0.92, 0.78, 2.08),
  ]);
  const tailTubeGeo = new THREE.TubeGeometry(tailCurve, 26, 0.026, 8, false);
  const tailTube = new THREE.Mesh(tailTubeGeo, brakeLightMat);
  root.add(tailTube);
  disposables.push(tailTubeGeo);

  // Lower corner boomerang LED signatures
  for (const side of [-1, 1]) {
    const sideCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.92, 0.78, 2.08),
      new THREE.Vector3(side * 0.88, 0.64, 2.18),
      new THREE.Vector3(side * 0.56, 0.59, 2.24),
    ]);
    const stGeo = new THREE.TubeGeometry(sideCurve, 12, 0.018, 8, false);
    root.add(new THREE.Mesh(stGeo, brakeLightMat));
    disposables.push(stGeo);
  }

  // Front LED blade headlights
  const headGeo = new THREE.BoxGeometry(0.38, 0.045, 0.12);
  for (const side of [-1, 1]) {
    const h = new THREE.Mesh(headGeo, headLightMat);
    h.position.set(side * 0.68, 0.5, -2.22);
    h.rotation.y = side * -0.25;
    root.add(h);
  }
  disposables.push(headGeo);

  // 7. Aerodynamic stalked side mirrors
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

  // 8. Recessed License Plate ("07 OB 012")
  if (opts.plateTexture) {
    const plateBackGeo = new THREE.BoxGeometry(0.58, 0.155, 0.03);
    const plateBack = new THREE.Mesh(plateBackGeo, carbonMat);
    plateBack.position.set(0, 0.50, 2.24);
    const plateGeo = new THREE.PlaneGeometry(0.54, 0.13);
    const plateMat = new THREE.MeshStandardMaterial({
      map: opts.plateTexture,
      roughness: 0.38,
      metalness: 0.1,
    });
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.set(0, 0.50, 2.26);
    root.add(plateBack, plate);
    disposables.push(plateBackGeo, plateGeo, plateMat);
  }

  // 9. Twin Titanium Exhausts with blue heat-treated inner rings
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

  // 10. Four realistic multi-part forged wheels seated cleanly inside sculpted wheel wells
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
    const wheel = createRealisticWheel(
      tireMat,
      rimMat,
      darkBarrelMat,
      rotorMat,
      caliperMat,
      wc.rear,
      wc.x < 0
    );
    pivot.add(wheel);
    root.add(pivot);
    wheels.push(wheel);
    if (!wc.rear) frontPivots.push(pivot);
  }

  // 11. Ambient Occlusion underbody + individual tire contact shadows
  if (opts.contactShadowTexture) {
    const aoMat = new THREE.MeshBasicMaterial({
      map: opts.contactShadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const chassisShadowGeo = new THREE.PlaneGeometry(2.65, 5.15);
    chassisShadowGeo.rotateX(-Math.PI / 2);
    const chassisAo = new THREE.Mesh(chassisShadowGeo, aoMat);
    chassisAo.position.set(0, 0.025, 0);
    chassisAo.name = 'ao_contact_shadow';
    root.add(chassisAo);
    disposables.push(aoMat, chassisShadowGeo);
  }

  // 12. Twin Blazing Nitro Exhaust Flames (White-hot core + warm amber-orange outer plasma)
  const flameGroup = new THREE.Group();
  flameGroup.visible = false;
  const flameMaterials: THREE.ShaderMaterial[] = [];

  if (opts.includeNitroFlames !== false) {
    const outerConeGeo = new THREE.ConeGeometry(0.21, 1.95, 18, 8, true);
    outerConeGeo.rotateX(-Math.PI / 2);
    outerConeGeo.translate(0, 0, 0.96);

    const coreConeGeo = new THREE.ConeGeometry(0.10, 1.38, 16, 6, true);
    coreConeGeo.rotateX(-Math.PI / 2);
    coreConeGeo.translate(0, 0, 0.69);

    for (const ex of [-0.52, 0.52]) {
      const outerMat = new THREE.ShaderMaterial({
        vertexShader: NITRO_FLAME_VERT,
        fragmentShader: NITRO_FLAME_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uBoost: { value: 0 },
          uCore: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: true,
      });
      const coreMat = outerMat.clone();
      coreMat.uniforms = {
        uTime: { value: 0 },
        uBoost: { value: 0 },
        uCore: { value: 1 },
      };

      const outerMesh = new THREE.Mesh(outerConeGeo, outerMat);
      outerMesh.position.set(ex, 0.36, 2.30);
      const coreMesh = new THREE.Mesh(coreConeGeo, coreMat);
      coreMesh.position.set(ex, 0.36, 2.29);

      flameGroup.add(outerMesh, coreMesh);
      flameMaterials.push(outerMat, coreMat);
    }

    disposables.push(outerConeGeo, coreConeGeo, ...flameMaterials);
  }
  root.add(flameGroup);

  // Soft warm exhaust bounce light onto wet asphalt
  const nitroLight = new THREE.PointLight(0xe5752a, 0, 10, 2.0);
  nitroLight.position.set(0, 0.52, 3.0);
  root.add(nitroLight);

  return {
    root,
    bodyPaintMat,
    wheels,
    frontPivots,
    flameGroup,
    flameMaterials,
    nitroLight,
    brakeLightMat,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

