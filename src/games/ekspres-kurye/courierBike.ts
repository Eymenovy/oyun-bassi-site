import * as THREE from 'three';
import type { CourierTexturePack } from './textures';

export interface CourierBikeRig {
  root: THREE.Group;
  leanGroup: THREE.Group;
  frontForkPivot: THREE.Group;
  wheels: THREE.Group[];
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  rimMat: THREE.MeshStandardMaterial;
  boxMat: THREE.MeshPhysicalMaterial;
  boxLightMat: THREE.MeshStandardMaterial;
  boxGroup: THREE.Group;
  boxTrimMesh: THREE.Mesh;
  brakeLightMat: THREE.MeshStandardMaterial;
  flameGroup: THREE.Group;
  flameMaterials: THREE.ShaderMaterial[];
  nitroLight: THREE.PointLight;
  headLight: THREE.SpotLight;
  aoShadow: THREE.Mesh;
  setPaint: (color: number, sheenColor: number) => void;
  setRimColor: (color: number) => void;
  setBoxLevel: (level: number) => void;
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
    float along = clamp(p.z * 0.65, 0.0, 1.0);
    p.x += sin(uTime * 54.0 + p.z * 12.0) * 0.02 * along * uBoost;
    p.y += cos(uTime * 42.0 + p.y * 10.0) * 0.016 * along * uBoost;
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
    vec3 whiteHot = vec3(1.8, 1.65, 1.4);
    vec3 amber = vec3(1.38, 0.72, 0.14);
    vec3 deepOrange = vec3(0.92, 0.24, 0.04);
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

function createMotoWheel(
  radius: number,
  halfW: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  rotorMat: THREE.Material,
  caliperMat: THREE.Material,
  darkMat: THREE.Material
): THREE.Group {
  const wheel = new THREE.Group();
  const rimR = radius * 0.68;

  // Rounded sport motorcycle tire via LatheGeometry
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rimR * 0.94, -halfW * 0.82),
    new THREE.Vector2(radius * 0.86, -halfW),
    new THREE.Vector2(radius * 0.97, -halfW * 0.62),
    new THREE.Vector2(radius, 0),
    new THREE.Vector2(radius * 0.97, halfW * 0.62),
    new THREE.Vector2(radius * 0.86, halfW),
    new THREE.Vector2(rimR * 0.94, halfW * 0.82),
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  // Inner rim barrel + side machined lips
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, halfW * 1.4, 24, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(barrelGeo, rimMat));

  const lipGeo = new THREE.TorusGeometry(rimR, 0.02, 10, 28);
  lipGeo.rotateY(Math.PI / 2);
  for (const s of [-1, 1]) {
    const lip = new THREE.Mesh(lipGeo, rimMat);
    lip.position.x = s * halfW * 0.68;
    wheel.add(lip);
  }

  // 5 Y-twin-spokes
  const spokeGeo = new THREE.BoxGeometry(0.028, rimR * 1.85, 0.026);
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Mesh(spokeGeo, rimMat);
    sp.rotation.x = (i / 5) * Math.PI;
    wheel.add(sp);
  }

  // Hub axle
  const hubGeo = new THREE.CylinderGeometry(0.06, 0.06, halfW * 1.75, 16);
  hubGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(hubGeo, darkMat));

  // Cross-drilled brake rotor disc & caliper
  const rotorGeo = new THREE.CylinderGeometry(rimR * 0.78, rimR * 0.78, 0.022, 24);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  rotor.position.x = halfW * 0.78;
  wheel.add(rotor);

  const calGeo = new THREE.BoxGeometry(0.06, 0.14, 0.09);
  const cal = new THREE.Mesh(calGeo, caliperMat);
  cal.position.set(halfW * 0.8, 0.12, 0.14);
  wheel.add(cal);

  return wheel;
}

export interface CourierBikeOptions {
  texPack: CourierTexturePack;
  paintColor: number;
  sheenColor: number;
  rimColor: number;
}

export function createCourierBike(opts: CourierBikeOptions): CourierBikeRig {
  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);

  const disposables: { dispose: () => void }[] = [];

  // Deep 3D volumetric iridescent metallic clearcoat paint
  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: opts.paintColor,
    metalness: 0.88,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.52,
    iridescenceIOR: 1.48,
    iridescenceThicknessRange: [180, 420],
    sheen: 0.65,
    sheenColor: new THREE.Color(opts.sheenColor),
    sheenRoughness: 0.3,
    reflectivity: 1.0,
    envMapIntensity: 1.75,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: opts.rimColor,
    metalness: 0.92,
    roughness: 0.22,
    envMapIntensity: 1.5,
  });

  const boxMat = new THREE.MeshPhysicalMaterial({
    color: 0xd97706,
    metalness: 0.38,
    roughness: 0.28,
    clearcoat: 0.88,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.25,
  });

  const boxLightMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.75,
    roughness: 0.2,
    toneMapped: true,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: opts.texPack.carbonTexture,
    metalness: 0.35,
    roughness: 0.42,
  });

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e242e,
    metalness: 0.72,
    roughness: 0.38,
  });

  const goldForkMat = new THREE.MeshStandardMaterial({
    color: 0xc99c3c,
    metalness: 0.94,
    roughness: 0.2,
    envMapIntensity: 1.5,
  });

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x101216, metalness: 0.04, roughness: 0.88 });
  const rotorMat = new THREE.MeshStandardMaterial({ map: opts.texPack.rotorTexture, metalness: 0.85, roughness: 0.3 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.5, roughness: 0.3 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.92, metalness: 0.02 });
  const titaniumMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.95, roughness: 0.18 });
  const heatTipMat = new THREE.MeshStandardMaterial({
    color: 0x4f74b8,
    metalness: 0.95,
    roughness: 0.2,
    emissive: 0x264488,
    emissiveIntensity: 0.26,
  });

  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c1420,
    metalness: 0.18,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.72,
    envMapIntensity: 2.0,
  });

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.78, metalness: 0.08 });
  const vestStripeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    metalness: 0.3,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.5,
  });

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 1.0,
    toneMapped: true,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xc81620,
    emissiveIntensity: 1.15,
    toneMapped: true,
  });

  disposables.push(
    bodyPaintMat, rimMat, boxMat, boxLightMat, carbonMat, frameMat, goldForkMat,
    tireMat, rotorMat, caliperMat, seatMat, titaniumMat, heatTipMat, visorMat,
    jacketMat, vestStripeMat, helmetMat, headLightMat, brakeLightMat
  );

  const wheels: THREE.Group[] = [];

  // 1. Rear Wheel + Swingarm + Monoshock
  const rearWheel = createMotoWheel(0.36, 0.12, tireMat, rimMat, rotorMat, caliperMat, frameMat);
  rearWheel.position.set(0, 0.36, 0.86);
  leanGroup.add(rearWheel);
  wheels.push(rearWheel);

  const swingGeo = new THREE.BoxGeometry(0.06, 0.085, 0.72);
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(swingGeo, frameMat);
    sw.position.set(s * 0.16, 0.39, 0.56);
    sw.rotation.x = 0.14;
    leanGroup.add(sw);
  }
  const shockGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.34, 12);
  const shock = new THREE.Mesh(shockGeo, caliperMat);
  shock.position.set(0, 0.56, 0.44);
  shock.rotation.x = 0.65;
  leanGroup.add(shock);
  disposables.push(swingGeo, shockGeo);

  // 2. Front Steering Fork Pivot + USD Gold Forks + Front Wheel + Fender + Headlight + Handlebars
  const frontForkPivot = new THREE.Group();
  frontForkPivot.position.set(0, 0.76, -0.58);
  leanGroup.add(frontForkPivot);

  const forkLegGeo = new THREE.CylinderGeometry(0.032, 0.028, 0.74, 12);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(forkLegGeo, goldForkMat);
    leg.position.set(s * 0.135, -0.18, -0.18);
    leg.rotation.x = -0.38;
    leg.castShadow = true;
    frontForkPivot.add(leg);
  }

  const frontWheel = createMotoWheel(0.34, 0.095, tireMat, rimMat, rotorMat, caliperMat, frameMat);
  frontWheel.position.set(0, -0.42, -0.32);
  frontForkPivot.add(frontWheel);
  wheels.push(frontWheel);

  const fFenderGeo = new THREE.TorusGeometry(0.37, 0.065, 8, 16, Math.PI * 0.62);
  fFenderGeo.rotateY(Math.PI / 2);
  fFenderGeo.rotateX(0.35);
  const fFender = new THREE.Mesh(fFenderGeo, bodyPaintMat);
  fFender.position.set(0, -0.41, -0.32);
  frontForkPivot.add(fFender);

  // Handlebars, grips & side mirrors
  const barGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.72, 10);
  barGeo.rotateZ(Math.PI / 2);
  const bar = new THREE.Mesh(barGeo, frameMat);
  bar.position.set(0, 0.25, 0.04);
  frontForkPivot.add(bar);

  const gripGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.14, 10);
  gripGeo.rotateZ(Math.PI / 2);
  for (const s of [-1, 1]) {
    const grip = new THREE.Mesh(gripGeo, seatMat);
    grip.position.set(s * 0.34, 0.25, 0.06);
    frontForkPivot.add(grip);

    const mStalkGeo = new THREE.BoxGeometry(0.02, 0.16, 0.02);
    const stalk = new THREE.Mesh(mStalkGeo, frameMat);
    stalk.position.set(s * 0.27, 0.34, 0.03);
    stalk.rotation.z = s * -0.45;
    const capGeo = new THREE.BoxGeometry(0.11, 0.055, 0.035);
    const cap = new THREE.Mesh(capGeo, bodyPaintMat);
    cap.position.set(s * 0.35, 0.41, 0.04);
    frontForkPivot.add(stalk, cap);
    disposables.push(mStalkGeo, capGeo);
  }
  disposables.push(forkLegGeo, fFenderGeo, barGeo, gripGeo);

  // 3. Sculpted Curved Sport-Touring Fairing, Engine Block & Fuel Tank
  const engineGeo = new THREE.BoxGeometry(0.38, 0.34, 0.58);
  const engine = new THREE.Mesh(engineGeo, frameMat);
  engine.position.set(0, 0.46, 0.06);
  engine.castShadow = true;
  leanGroup.add(engine);

  // Sculpted side fairings via ExtrudeGeometry with bevels
  const fairingShape = new THREE.Shape();
  fairingShape.moveTo(-0.55, 0.24);
  fairingShape.quadraticCurveTo(-0.78, 0.62, -0.52, 0.88);
  fairingShape.quadraticCurveTo(-0.08, 0.94, 0.26, 0.66);
  fairingShape.lineTo(0.22, 0.28);
  fairingShape.closePath();

  const fairingGeo = new THREE.ExtrudeGeometry(fairingShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  fairingGeo.center();
  fairingGeo.rotateY(-Math.PI / 2);
  const fairing = new THREE.Mesh(fairingGeo, bodyPaintMat);
  fairing.position.set(0, 0.66, -0.26);
  fairing.castShadow = true;
  leanGroup.add(fairing);

  // Rounded Metallic Fuel Tank
  const tankGeo = new THREE.SphereGeometry(0.26, 20, 16);
  tankGeo.scale(0.88, 0.72, 1.48);
  const tank = new THREE.Mesh(tankGeo, bodyPaintMat);
  tank.position.set(0, 0.88, -0.14);
  tank.castShadow = true;
  leanGroup.add(tank);

  // Aerodynamic Front Clear Windshield Visor
  const shieldGeo = new THREE.CylinderGeometry(0.19, 0.24, 0.42, 16, 1, true, -Math.PI * 0.42, Math.PI * 0.84);
  const shield = new THREE.Mesh(shieldGeo, visorMat);
  shield.position.set(0, 1.05, -0.62);
  shield.rotation.x = -0.68;
  shield.rotation.y = Math.PI;
  leanGroup.add(shield);

  // Front LED Headlight Blade
  const hLightGeo = new THREE.BoxGeometry(0.32, 0.075, 0.08);
  const hLight = new THREE.Mesh(hLightGeo, headLightMat);
  hLight.position.set(0, 0.82, -0.82);
  leanGroup.add(hLight);

  // Rear Sculpted Tail Cowl + Crimson Wraparound LED Taillight
  const tailCowlGeo = new THREE.BoxGeometry(0.36, 0.16, 0.68);
  const tailCowl = new THREE.Mesh(tailCowlGeo, bodyPaintMat);
  tailCowl.position.set(0, 0.82, 0.72);
  tailCowl.rotation.x = 0.22;
  tailCowl.castShadow = true;
  leanGroup.add(tailCowl);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.88, 0.99),
    new THREE.Vector3(0, 0.90, 1.05),
    new THREE.Vector3(0.18, 0.88, 0.99),
  ]);
  const tailLightGeo = new THREE.TubeGeometry(tailCurve, 12, 0.024, 8, false);
  leanGroup.add(new THREE.Mesh(tailLightGeo, brakeLightMat));

  // Seat
  const seatGeo = new THREE.BoxGeometry(0.32, 0.12, 0.56);
  const seat = new THREE.Mesh(seatGeo, seatMat);
  seat.position.set(0, 0.78, 0.26);
  leanGroup.add(seat);

  // License Plate ("34 KRY 07")
  const plateGeo = new THREE.PlaneGeometry(0.28, 0.09);
  const plateMat = new THREE.MeshStandardMaterial({ map: opts.texPack.plateTexture, roughness: 0.4 });
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.set(0, 0.68, 1.08);
  plate.rotation.x = -0.25;
  leanGroup.add(plate);

  disposables.push(engineGeo, fairingGeo, tankGeo, shieldGeo, hLightGeo, tailCowlGeo, tailLightGeo, seatGeo, plateGeo, plateMat);

  // 4. Twin Titanium Exhaust Pipes
  const exGeo = new THREE.CylinderGeometry(0.052, 0.042, 0.78, 14);
  exGeo.rotateX(Math.PI / 2 + 0.16);
  const tipGeo = new THREE.TorusGeometry(0.048, 0.008, 8, 16);
  for (const s of [-1, 1]) {
    const ex = new THREE.Mesh(exGeo, titaniumMat);
    ex.position.set(s * 0.24, 0.44, 0.74);
    ex.castShadow = true;
    const tip = new THREE.Mesh(tipGeo, heatTipMat);
    tip.position.set(s * 0.24, 0.50, 1.12);
    leanGroup.add(ex, tip);
  }
  disposables.push(exGeo, tipGeo);

  // 5. Rear Insulated EKSPRES Courier Cargo Box (Upgradable in Garage!)
  const boxGroup = new THREE.Group();
  boxGroup.position.set(0, 1.08, 0.92);
  leanGroup.add(boxGroup);

  const rackGeo = new THREE.BoxGeometry(0.36, 0.04, 0.44);
  const rack = new THREE.Mesh(rackGeo, carbonMat);
  rack.position.y = -0.22;
  boxGroup.add(rack);

  const bShape = new THREE.Shape();
  const hw = 0.30;
  const hh = 0.23;
  const r = 0.055;
  bShape.moveTo(-hw + r, -hh);
  bShape.lineTo(hw - r, -hh);
  bShape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  bShape.lineTo(hw, hh - r);
  bShape.quadraticCurveTo(hw, hh, hw - r, hh);
  bShape.lineTo(-hw + r, hh);
  bShape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  bShape.lineTo(-hw, -hh + r);
  bShape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  const boxGeo = new THREE.ExtrudeGeometry(bShape, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.024,
    bevelSegments: 3,
  });
  boxGeo.center();
  const boxMesh = new THREE.Mesh(boxGeo, boxMat);
  boxMesh.castShadow = true;
  boxGroup.add(boxMesh);

  const boxLidGeo = new THREE.BoxGeometry(0.62, 0.04, 0.50);
  const boxTrimMesh = new THREE.Mesh(boxLidGeo, carbonMat);
  boxTrimMesh.position.y = 0.24;
  boxGroup.add(boxTrimMesh);

  const badgeGeo = new THREE.PlaneGeometry(0.52, 0.21);
  const badgeMat = new THREE.MeshStandardMaterial({
    map: opts.texPack.podBadgeTexture,
    emissive: 0x7c3409,
    emissiveIntensity: 0.32,
    roughness: 0.32,
  });
  const badge = new THREE.Mesh(badgeGeo, badgeMat);
  badge.position.set(0, 0.02, 0.265);
  boxGroup.add(badge);

  const stripGeo = new THREE.BoxGeometry(0.58, 0.032, 0.028);
  const strip = new THREE.Mesh(stripGeo, boxLightMat);
  strip.position.set(0, -0.17, 0.262);
  boxGroup.add(strip);
  disposables.push(rackGeo, boxGeo, boxLidGeo, badgeGeo, badgeMat, stripGeo);

  // 6. Sculpted Leaning Courier Rider Figure (jacket, reflective vest stripe, glossy visor helmet, arms, legs)
  const riderGroup = new THREE.Group();
  riderGroup.position.set(0, 0.92, 0.14);
  leanGroup.add(riderGroup);

  const torsoGeo = new THREE.CapsuleGeometry(0.18, 0.34, 8, 14);
  const torso = new THREE.Mesh(torsoGeo, jacketMat);
  torso.position.set(0, 0.28, -0.02);
  torso.rotation.x = 0.42;
  torso.castShadow = true;
  riderGroup.add(torso);

  const stripeGeo = new THREE.BoxGeometry(0.32, 0.06, 0.06);
  const stripe = new THREE.Mesh(stripeGeo, vestStripeMat);
  stripe.position.set(0, 0.30, 0.16);
  riderGroup.add(stripe);

  const headGeo = new THREE.SphereGeometry(0.165, 20, 16);
  const helmet = new THREE.Mesh(headGeo, helmetMat);
  helmet.position.set(0, 0.60, -0.14);
  helmet.scale.set(0.95, 1.0, 1.08);
  helmet.castShadow = true;
  riderGroup.add(helmet);

  const hVisorGeo = new THREE.SphereGeometry(0.155, 16, 12, Math.PI * 0.62, Math.PI * 0.76, 0.85, 0.8);
  const hVisor = new THREE.Mesh(hVisorGeo, visorMat);
  hVisor.position.set(0, 0.60, -0.16);
  riderGroup.add(hVisor);

  const armGeo = new THREE.CapsuleGeometry(0.055, 0.36, 6, 10);
  const legGeo = new THREE.CapsuleGeometry(0.072, 0.34, 6, 10);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, jacketMat);
    arm.position.set(s * 0.24, 0.28, -0.34);
    arm.rotation.x = 1.08;
    arm.rotation.z = s * -0.18;
    riderGroup.add(arm);

    const leg = new THREE.Mesh(legGeo, frameMat);
    leg.position.set(s * 0.22, -0.22, 0.06);
    leg.rotation.x = -0.35;
    riderGroup.add(leg);
  }
  disposables.push(torsoGeo, stripeGeo, headGeo, hVisorGeo, armGeo, legGeo);

  // 7. AO Contact Shadow beneath bike
  const aoMat = new THREE.MeshBasicMaterial({
    map: opts.texPack.contactShadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const aoGeo = new THREE.PlaneGeometry(1.5, 3.0);
  aoGeo.rotateX(-Math.PI / 2);
  const aoShadow = new THREE.Mesh(aoGeo, aoMat);
  aoShadow.position.set(0, 0.025, 0.05);
  root.add(aoShadow);
  disposables.push(aoMat, aoGeo);

  // 8. Twin White-Core / Warm-Orange Nitro Flames
  const flameGroup = new THREE.Group();
  flameGroup.visible = false;
  const flameMaterials: THREE.ShaderMaterial[] = [];
  const outerGeo = new THREE.ConeGeometry(0.11, 1.35, 14, 6, true);
  outerGeo.rotateX(-Math.PI / 2);
  outerGeo.translate(0, 0, 0.67);
  const coreGeo = new THREE.ConeGeometry(0.055, 0.92, 12, 4, true);
  coreGeo.rotateX(-Math.PI / 2);
  coreGeo.translate(0, 0, 0.46);
  for (const s of [-1, 1]) {
    const oMat = new THREE.ShaderMaterial({
      vertexShader: NITRO_FLAME_VERT,
      fragmentShader: NITRO_FLAME_FRAG,
      uniforms: { uTime: { value: 0 }, uBoost: { value: 0 }, uCore: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: true,
    });
    const cMat = oMat.clone();
    cMat.uniforms = { uTime: { value: 0 }, uBoost: { value: 0 }, uCore: { value: 1 } };
    const om = new THREE.Mesh(outerGeo, oMat);
    om.position.set(s * 0.24, 0.50, 1.12);
    const cm = new THREE.Mesh(coreGeo, cMat);
    cm.position.set(s * 0.24, 0.50, 1.11);
    flameGroup.add(om, cm);
    flameMaterials.push(oMat, cMat);
  }
  leanGroup.add(flameGroup);
  disposables.push(outerGeo, coreGeo, ...flameMaterials);

  const nitroLight = new THREE.PointLight(0xe67a2c, 0, 8, 2.0);
  nitroLight.position.set(0, 0.52, 1.65);
  leanGroup.add(nitroLight);

  const headLight = new THREE.SpotLight(0xfde68a, 1.8, 22, 0.45, 0.65, 1.6);
  headLight.position.set(0, 0.85, -0.95);
  headLight.target.position.set(0, 0.1, -14);
  leanGroup.add(headLight, headLight.target);

  return {
    root,
    leanGroup,
    frontForkPivot,
    wheels,
    bodyPaintMat,
    rimMat,
    boxMat,
    boxLightMat,
    boxGroup,
    boxTrimMesh,
    brakeLightMat,
    flameGroup,
    flameMaterials,
    nitroLight,
    headLight,
    aoShadow,
    setPaint: (color, sheenColor) => {
      bodyPaintMat.color.setHex(color);
      bodyPaintMat.sheenColor.setHex(sheenColor);
    },
    setRimColor: (color) => {
      rimMat.color.setHex(color);
    },
    setBoxLevel: (level) => {
      if (level === 1) {
        boxMat.color.setHex(0xd97706);
        boxMat.metalness = 0.35;
        boxGroup.scale.set(1, 1, 1);
      } else if (level === 2) {
        boxMat.color.setHex(0x0f766e);
        boxMat.metalness = 0.58;
        boxGroup.scale.set(1.12, 1.08, 1.1);
      } else {
        boxMat.color.setHex(0x1f2937);
        boxMat.metalness = 0.85;
        boxGroup.scale.set(1.22, 1.14, 1.18);
      }
    },
    setCarrying: (carrying) => {
      boxLightMat.color.setHex(carrying ? 0x6ee7b7 : 0xfde68a);
      boxLightMat.emissive.setHex(carrying ? 0x10b981 : 0xf59e0b);
      boxLightMat.emissiveIntensity = carrying ? 1.15 : 0.65;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
