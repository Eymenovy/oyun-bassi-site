import * as THREE from 'three';
import { OCEAN_FRAG, OCEAN_VERT, ROAD_FRAG, ROAD_VERT, SKY_FRAG, SKY_VERT } from './shaders';
import type { CourierTexturePack } from './textures';

export interface CourierEnvironment {
  root: THREE.Group;
  roadMesh: THREE.Mesh;
  roadMaterial: THREE.ShaderMaterial;
  cliffMaterial: THREE.MeshStandardMaterial;
  oceanMaterial: THREE.ShaderMaterial;
  fogLayersGroup: THREE.Group;
  rainPoints: THREE.Points;
  setReflectionTexture: (tex: THREE.Texture | null) => void;
  setResolution: (w: number, h: number) => void;
  update: (
    travel: number,
    curve: number,
    timeSec: number,
    carPos: THREE.Vector3,
    boost: number,
    waterSimOn: boolean
  ) => void;
  dispose: () => void;
}

export function createCourierEnvironment(
  texPack: CourierTexturePack,
  sunDir: THREE.Vector3
): CourierEnvironment {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // 1. Balanced Twilight-Sunset Sky Dome
  const skyGeo = new THREE.SphereGeometry(420, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: {
      uSunDir: { value: sunDir.clone() },
      uTime: { value: 0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
  });
  root.add(new THREE.Mesh(skyGeo, skyMat));
  disposables.push(skyGeo, skyMat);

  // 2. Curved Coastal Rain-Slicked Highway Road
  const roadGeo = new THREE.PlaneGeometry(13.2, 240, 28, 72);
  roadGeo.rotateX(-Math.PI / 2);
  const roadMaterial = new THREE.ShaderMaterial({
    vertexShader: ROAD_VERT,
    fragmentShader: ROAD_FRAG,
    uniforms: {
      uTravel: { value: 0 },
      uCurve: { value: 0 },
      uTime: { value: 0 },
      uCarPos: { value: new THREE.Vector3() },
      uSunDir: { value: sunDir.clone() },
      uBoost: { value: 0 },
      uResolution: { value: new THREE.Vector2(1280, 720) },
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
  roadMesh.position.set(0, 0, -104);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);
  disposables.push(roadGeo, roadMaterial);

  // 3. Normal-Mapped Cracked Coastal Cliffs (Left) + Distant Headland Silhouettes
  const cliffMaterial = new THREE.MeshStandardMaterial({
    map: texPack.cliffColor,
    normalMap: texPack.cliffNormal,
    normalScale: new THREE.Vector2(2.2, 2.2),
    roughness: 0.9,
    metalness: 0.05,
  });
  disposables.push(cliffMaterial);

  const cliffChunks: { mesh: THREE.Mesh; baseZ: number; side: number; baseX: number }[] = [];
  const baseCliffGeo = new THREE.DodecahedronGeometry(8.5, 2);
  const cPos = baseCliffGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const px = cPos.getX(i);
    const py = cPos.getY(i);
    const pz = cPos.getZ(i);
    const ridge = Math.sin(px * 0.6) * Math.cos(pz * 0.45) * 1.45;
    cPos.setXYZ(i, px * 1.15 + ridge, Math.max(-2, py * 1.45), pz * 1.6);
  }
  baseCliffGeo.computeVertexNormals();
  disposables.push(baseCliffGeo);

  for (let i = 0; i < 12; i++) {
    const baseZ = -i * 22;
    const cliffL = new THREE.Mesh(baseCliffGeo, cliffMaterial);
    const xL = -16.5 - (i % 3) * 3.0;
    cliffL.position.set(xL, 5.2 + (i % 2) * 2.5, baseZ);
    cliffL.rotation.y = i * 0.7;
    cliffL.scale.set(1.0 + (i % 3) * 0.14, 1.0 + (i % 4) * 0.18, 1.0 + (i % 2) * 0.15);
    root.add(cliffL);
    cliffChunks.push({ mesh: cliffL, baseZ, side: -1, baseX: xL });
  }

  // Far mountain ridge silhouette behind ocean
  const mtnGeo = new THREE.ConeGeometry(42, 34, 7);
  const mtnMat = new THREE.MeshStandardMaterial({ color: 0x3b353c, roughness: 1.0, metalness: 0.0 });
  disposables.push(mtnGeo, mtnMat);
  for (let i = 0; i < 6; i++) {
    const mtn = new THREE.Mesh(mtnGeo, mtnMat);
    mtn.position.set(55 + i * 24 - 50, 12 + (i % 2) * 7, -195 - (i % 3) * 28);
    mtn.scale.set(1.6, 0.9 + (i % 3) * 0.25, 0.85);
    root.add(mtn);
  }

  // 4. Steel Guardrails + AO Base Skirt + Warm Side Marker Posts
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.78, roughness: 0.34 });
  const aoSkirtMat = new THREE.MeshBasicMaterial({ color: 0x050608, transparent: true, opacity: 0.56, depthWrite: false });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.5 });
  const markerMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.65, roughness: 0.3, toneMapped: true });
  disposables.push(railMat, aoSkirtMat, postMat, markerMat);

  const railGeo = new THREE.BoxGeometry(0.18, 0.24, 240);
  const skirtGeo = new THREE.PlaneGeometry(0.95, 240);
  skirtGeo.rotateX(-Math.PI / 2);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(side * 6.55, 0.68, -104);
    root.add(rail);
    const skirt = new THREE.Mesh(skirtGeo, aoSkirtMat);
    skirt.position.set(side * 6.28, 0.015, -104);
    root.add(skirt);
  }
  disposables.push(railGeo, skirtGeo);

  const postCount = 34;
  const postGeo = new THREE.BoxGeometry(0.14, 0.82, 0.14);
  const markerGeo = new THREE.BoxGeometry(0.08, 0.16, 0.18);
  const postsInst = new THREE.InstancedMesh(postGeo, postMat, postCount * 2);
  const markersInst = new THREE.InstancedMesh(markerGeo, markerMat, postCount * 2);
  postsInst.frustumCulled = false;
  markersInst.frustumCulled = false;
  root.add(postsInst, markersInst);
  disposables.push(postGeo, markerGeo);

  // 5. Coastal Ocean Water Simulation (Right Side)
  const oceanGeo = new THREE.PlaneGeometry(220, 320, 48, 48);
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
  oceanMesh.position.set(112, -2.4, -135);
  root.add(oceanMesh);
  disposables.push(oceanGeo, oceanMaterial);

  // 6. Multi-layered Volumetric Fog sheets between coastal mountains
  const fogLayersGroup = new THREE.Group();
  const fogPlaneGeo = new THREE.PlaneGeometry(180, 32);
  const fogConfigs = [
    { x: -18, y: 12, z: -86, color: 0xb6866a, opacity: 0.16 },
    { x: 24, y: 9, z: -125, color: 0x9c7b7e, opacity: 0.14 },
    { x: 0, y: 14, z: -168, color: 0x8d6c64, opacity: 0.17 },
  ];
  for (const fc of fogConfigs) {
    const fMat = new THREE.MeshBasicMaterial({
      map: texPack.smokePuffTexture,
      color: fc.color,
      transparent: true,
      opacity: fc.opacity,
      depthWrite: false,
    });
    const m = new THREE.Mesh(fogPlaneGeo, fMat);
    m.position.set(fc.x, fc.y, fc.z);
    fogLayersGroup.add(m);
    disposables.push(fMat);
  }
  root.add(fogLayersGroup);
  disposables.push(fogPlaneGeo);

  // 7. Ambient Soft Falling Coastal Rain Streaks
  const rainCount = 420;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 26;
    rainPositions[i * 3 + 1] = Math.random() * 14;
    rainPositions[i * 3 + 2] = -Math.random() * 75 + 8;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xcbd5e1,
    size: 0.14,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  root.add(rainPoints);
  disposables.push(rainGeo, rainMat);

  const _dummy = new THREE.Object3D();

  return {
    root,
    roadMesh,
    roadMaterial,
    cliffMaterial,
    oceanMaterial,
    fogLayersGroup,
    rainPoints,
    setReflectionTexture: (tex: THREE.Texture | null) => {
      roadMaterial.uniforms.tReflection.value = tex;
      roadMaterial.uniforms.uHasReflectionTex.value = tex ? 1 : 0;
    },
    setResolution: (w: number, h: number) => {
      roadMaterial.uniforms.uResolution.value.set(w, h);
    },
    update: (travel, curve, timeSec, carPos, boost, waterSimOn) => {
      skyMat.uniforms.uTime.value = timeSec;
      roadMaterial.uniforms.uTravel.value = travel;
      roadMaterial.uniforms.uCurve.value = curve;
      roadMaterial.uniforms.uTime.value = timeSec;
      roadMaterial.uniforms.uCarPos.value.copy(carPos);
      roadMaterial.uniforms.uBoost.value = boost;
      roadMaterial.uniforms.uEnableWaterSim.value = waterSimOn ? 1 : 0;
      oceanMaterial.uniforms.uTime.value = timeSec;
      oceanMaterial.uniforms.uWaterSim.value = waterSimOn ? 1 : 0;

      // Scroll cliffs continuously along road curve
      const span = 12 * 22;
      for (const c of cliffChunks) {
        let z = ((c.baseZ + travel) % span);
        if (z > 22) z -= span;
        const dist = Math.max(0, -z);
        const bend = curve * dist * dist * 0.00042;
        c.mesh.position.z = z;
        c.mesh.position.x = c.baseX + bend;
      }

      // Scroll guardrail posts + side amber markers
      const postSpacing = 7.0;
      const totalLen = postCount * postSpacing;
      let idx = 0;
      for (let i = 0; i < postCount; i++) {
        let z = (( -i * postSpacing + travel ) % totalLen);
        if (z > 8) z -= totalLen;
        const dist = Math.max(0, -z);
        const bend = curve * dist * dist * 0.00042;
        for (const side of [-1, 1]) {
          _dummy.position.set(side * 6.55 + bend, 0.41, z);
          _dummy.rotation.set(0, 0, 0);
          _dummy.updateMatrix();
          postsInst.setMatrixAt(idx, _dummy.matrix);

          _dummy.position.set(side * 6.42 + bend, 0.72, z);
          _dummy.updateMatrix();
          markersInst.setMatrixAt(idx, _dummy.matrix);
          idx++;
        }
      }
      postsInst.instanceMatrix.needsUpdate = true;
      markersInst.instanceMatrix.needsUpdate = true;

      // Animate falling rain particles
      if (rainPoints.visible) {
        const pos = rainGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          let y = pos.getY(i) - 0.55;
          let z = pos.getZ(i) + 0.65;
          if (y < 0) y = 13 + Math.random() * 2;
          if (z > 10) z = -68 - Math.random() * 12;
          pos.setY(i, y);
          pos.setZ(i, z);
        }
        pos.needsUpdate = true;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
