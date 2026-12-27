import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';
import {
  SKY_VERT,
  SKY_FRAG,
  ROAD_VERT,
  ROAD_FRAG,
  VOLUMETRIC_FOG_VERT,
  VOLUMETRIC_FOG_FRAG,
} from './shaders';

export interface HighwayEnvironment {
  root: THREE.Group;
  roadMesh: THREE.Mesh;
  roadMaterial: THREE.ShaderMaterial;
  cliffMaterial: THREE.MeshStandardMaterial;
  fogLayersGroup: THREE.Group;
  fogMaterials: THREE.ShaderMaterial[];
  aoGroup: THREE.Group;
  skyMesh: THREE.Mesh;
  update: (travel: number, curve: number, timeSec: number, carPos: THREE.Vector3, boost: number) => void;
  setReflectionTexture: (tex: THREE.Texture | null) => void;
  setResolution: (w: number, h: number) => void;
  dispose: () => void;
}

const ROAD_HALF_WIDTH = 7.4;
const ROAD_LENGTH = 340;
const SEGMENT_COUNT = 26;
const SEGMENT_STEP = 12;

export function createHighwayEnvironment(
  texPack: ProceduralTexturePack,
  sunDir: THREE.Vector3
): HighwayEnvironment {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // 1. Sunset Sky Dome
  const skyGeo = new THREE.SphereGeometry(520, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyMesh);
  disposables.push(skyGeo, skyMat);

  // 2. Main Curved Wet Highway Plane with custom planar-reflection + procedural-noise shader
  const roadGeo = new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, ROAD_LENGTH, 28, 120);
  roadGeo.rotateX(-Math.PI / 2);
  roadGeo.translate(0, 0, -ROAD_LENGTH * 0.42);

  const roadMaterial = new THREE.ShaderMaterial({
    vertexShader: ROAD_VERT,
    fragmentShader: ROAD_FRAG,
    uniforms: {
      uTravel: { value: 0 },
      uCurve: { value: 0 },
      uSunDir: { value: sunDir.clone().normalize() },
      uCarPos: { value: new THREE.Vector3(0, 0, 0) },
      uBoost: { value: 0 },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      tReflection: { value: null },
      uHasReflectionTex: { value: 0 },
      uEnableNoise: { value: 1 },
      uEnableRoughness: { value: 1 },
      uEnableAO: { value: 1 },
      uEnableReflection: { value: 1 },
      uEnableShadows: { value: 1 },
      uEnableFog: { value: 1 },
      uEnableBloom: { value: 1 },
    },
  });

  const roadMesh = new THREE.Mesh(roadGeo, roadMaterial);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);
  disposables.push(roadGeo, roadMaterial);

  // 3. Calm Golden Coastal Bay / Sea on the right side
  const seaGeo = new THREE.PlaneGeometry(460, 560);
  seaGeo.rotateX(-Math.PI / 2);
  const seaMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b2c32,
    metalness: 0.45,
    roughness: 0.14,
    clearcoat: 0.75,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.82,
  });
  const seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.set(220, -6.5, -180);
  root.add(seaMesh);
  disposables.push(seaGeo, seaMat);

  // 4. Layered Distant Mountain Silhouettes framing the horizon sunset valley
  const mountainGroup = new THREE.Group();
  const makeRidge = (z: number, color: number, points: [number, number][]) => {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], -20);
    for (const [x, y] of points) {
      shape.lineTo(x, y);
    }
    shape.lineTo(points[points.length - 1][0], -20);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    const mat = new THREE.MeshBasicMaterial({ color, fog: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, -4, z);
    mountainGroup.add(mesh);
    disposables.push(geo, mat);
  };

  makeRidge(-360, 0x7a5159, [
    [-340, 48], [-250, 96], [-150, 68], [-70, 54], [0, 32],
    [60, 48], [135, 76], [230, 52], [350, 42],
  ]);
  makeRidge(-290, 0x5c3c45, [
    [-310, 62], [-210, 74], [-115, 42], [-30, 26], [35, 22],
    [110, 52], [205, 38], [320, 28],
  ]);
  makeRidge(-230, 0x452d34, [
    [-260, 54], [-170, 62], [-80, 30], [-25, 14], [45, 12],
    [115, 24], [190, 12], [260, 8],
  ]);
  root.add(mountainGroup);

  // 5. Volumetric Fog / Sun-Scattering Mist Sheets between the mountain peaks
  const fogLayersGroup = new THREE.Group();
  const fogMaterials: THREE.ShaderMaterial[] = [];
  const fogGeo = new THREE.PlaneGeometry(280, 54);
  const fogDefs = [
    { x: -12, y: 20, z: -275, col: 0xa67858, op: 0.18 },
    { x: 18, y: 15, z: -215, col: 0x9c6e50, op: 0.12 },
    { x: -24, y: 24, z: -325, col: 0x94685c, op: 0.16 },
  ];
  for (const fd of fogDefs) {
    const fMat = new THREE.ShaderMaterial({
      vertexShader: VOLUMETRIC_FOG_VERT,
      fragmentShader: VOLUMETRIC_FOG_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(fd.col) },
        uOpacity: { value: fd.op },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      fog: false,
    });
    const mist = new THREE.Mesh(fogGeo, fMat);
    mist.position.set(fd.x, fd.y, fd.z);
    fogLayersGroup.add(mist);
    fogMaterials.push(fMat);
    disposables.push(fMat);
  }
  disposables.push(fogGeo);
  root.add(fogLayersGroup);

  // 6. Normal-Mapped Towering Coastal Cliff Wall (Left Side)
  const cliffMaterial = new THREE.MeshStandardMaterial({
    map: texPack.rockAlbedo,
    normalMap: texPack.rockNormal,
    normalScale: new THREE.Vector2(2.1, 2.1),
    roughnessMap: texPack.rockRoughness,
    roughness: 0.9,
    metalness: 0.04,
  });
  disposables.push(cliffMaterial);

  const scrollingProps: {
    group: THREE.Group;
    baseZ: number;
  }[] = [];

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x5d6470,
    metalness: 0.78,
    roughness: 0.42,
  });
  const woodPoleMat = new THREE.MeshStandardMaterial({
    color: 0x3b281e,
    roughness: 0.9,
    metalness: 0.05,
  });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1e1918, transparent: true, opacity: 0.8 });
  const redPostMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.75,
    roughness: 0.3,
    toneMapped: true,
  });
  const chevronMat = new THREE.MeshBasicMaterial({ map: texPack.chevronTexture });
  const aoStripMat = new THREE.MeshBasicMaterial({
    color: 0x050406,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const pineTrunkMat = new THREE.MeshStandardMaterial({ color: 0x2b1d15, roughness: 0.95 });
  const pineNeedleMat = new THREE.MeshStandardMaterial({ color: 0x1f2b1f, roughness: 0.92 });
  disposables.push(steelMat, woodPoleMat, wireMat, redPostMat, chevronMat, aoStripMat, pineTrunkMat, pineNeedleMat);

  // Shared geometries for repeating roadside elements
  const railBeamGeo = new THREE.BoxGeometry(0.18, 0.34, SEGMENT_STEP + 0.35);
  const railPostGeo = new THREE.BoxGeometry(0.14, 0.92, 0.14);
  const chevronGeo = new THREE.PlaneGeometry(0.56, 0.56);
  const poleShaftGeo = new THREE.CylinderGeometry(0.14, 0.2, 10.5, 10);
  const crossArmGeo = new THREE.BoxGeometry(2.6, 0.14, 0.14);
  const reflectorGeo = new THREE.BoxGeometry(0.12, 0.22, 0.06);
  const whitePostGeo = new THREE.CylinderGeometry(0.06, 0.07, 1.05, 8);
  const aoLeftGeo = new THREE.PlaneGeometry(2.2, SEGMENT_STEP + 0.5);
  aoLeftGeo.rotateX(-Math.PI / 2);
  const aoRightGeo = new THREE.PlaneGeometry(1.5, SEGMENT_STEP + 0.5);
  aoRightGeo.rotateX(-Math.PI / 2);
  const pineTrunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.2, 6);
  const pineConeGeo = new THREE.ConeGeometry(1.5, 4.4, 7);

  // Curved sagging power wire geometry
  const wirePoints: THREE.Vector3[] = [];
  for (let w = 0; w <= 8; w++) {
    const t = w / 8;
    const z = -t * SEGMENT_STEP;
    const sag = -Math.sin(t * Math.PI) * 0.58;
    wirePoints.push(new THREE.Vector3(0, sag, z));
  }
  const wireGeo = new THREE.BufferGeometry().setFromPoints(wirePoints);

  // Build sculpted craggy cliff chunk geometry (displaced smoothly for rich normal-mapped facets)
  const cliffChunkGeo = new THREE.BoxGeometry(16, 26, SEGMENT_STEP + 0.6, 7, 10, 6);
  const cPos = cliffChunkGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    // Taper cliff face back as it climbs upward for natural mountain slope
    if (x > 0) {
      const slopeBack = (y + 13) * 0.42;
      const crag = Math.sin(y * 0.65 + z * 0.42) * 1.15 + Math.cos(y * 1.3 - z * 0.7) * 0.55;
      cPos.setX(i, x - slopeBack + crag);
    }
  }
  cliffChunkGeo.computeVertexNormals();
  disposables.push(
    railBeamGeo, railPostGeo, chevronGeo, poleShaftGeo, crossArmGeo,
    reflectorGeo, whitePostGeo, aoLeftGeo, aoRightGeo, pineTrunkGeo, pineConeGeo, wireGeo, cliffChunkGeo
  );

  const aoGroup = new THREE.Group();
  root.add(aoGroup);

  const propsHolder = new THREE.Group();
  root.add(propsHolder);

  for (let i = 0; i < SEGMENT_COUNT; i++) {
    const baseZ = 18 - i * SEGMENT_STEP;
    const segGroup = new THREE.Group();
    segGroup.position.z = baseZ;

    // Left cliff mass
    const cliff = new THREE.Mesh(cliffChunkGeo, cliffMaterial);
    cliff.position.set(-14.6, 11.2, 0);
    cliff.receiveShadow = true;
    cliff.castShadow = false;
    segGroup.add(cliff);

    // Pine silhouettes perched high on the cliff crest
    if (i % 2 === 0) {
      const pineCount = 2;
      for (let p = 0; p < pineCount; p++) {
        const trunk = new THREE.Mesh(pineTrunkGeo, pineTrunkMat);
        const cone = new THREE.Mesh(pineConeGeo, pineNeedleMat);
        const px = -14.2 - p * 3.8 + Math.sin(i * 1.9 + p) * 1.1;
        const py = 18.2 + Math.cos(i * 0.8 + p) * 1.4;
        const pz = (p - 0.5) * 4.2;
        trunk.position.set(px, py, pz);
        cone.position.set(px, py + 2.8, pz);
        cone.scale.setScalar(0.85 + ((i + p) % 3) * 0.16);
        segGroup.add(trunk, cone);
      }
    }

    // Left roadside red reflector marker post
    const leftPost = new THREE.Mesh(whitePostGeo, steelMat);
    leftPost.position.set(-6.95, 0.52, 0);
    const leftRef = new THREE.Mesh(reflectorGeo, redPostMat);
    leftRef.position.set(-6.95, 0.85, 0.08);
    segGroup.add(leftPost, leftRef);

    // Right steel guardrail + posts
    const beam = new THREE.Mesh(railBeamGeo, steelMat);
    beam.position.set(6.95, 0.68, 0);
    beam.castShadow = true;
    beam.receiveShadow = true;
    segGroup.add(beam);

    for (const pz of [-SEGMENT_STEP * 0.25, SEGMENT_STEP * 0.25]) {
      const post = new THREE.Mesh(railPostGeo, steelMat);
      post.position.set(7.02, 0.45, pz);
      post.castShadow = true;
      segGroup.add(post);
    }

    // Ambient Occlusion darkening strips along cliff & guardrail bases
    const aoLeft = new THREE.Mesh(aoLeftGeo, aoStripMat);
    aoLeft.position.set(-6.5, 0.02, 0);
    aoLeft.userData.aoStrip = true;
    const aoRight = new THREE.Mesh(aoRightGeo, aoStripMat);
    aoRight.position.set(6.6, 0.02, 0);
    aoRight.userData.aoStrip = true;
    segGroup.add(aoLeft, aoRight);

    // Red chevron curve signs on right side every 2 segments
    if (i % 2 === 1) {
      const chPost = new THREE.Mesh(railPostGeo, steelMat);
      chPost.position.set(7.55, 0.72, 0);
      const chSign = new THREE.Mesh(chevronGeo, chevronMat);
      chSign.position.set(7.55, 1.32, -0.05);
      segGroup.add(chPost, chSign);
    }

    // Iconic tall utility poles with sagging power lines (every 3 segments on right)
    if (i % 3 === 0) {
      const pole = new THREE.Mesh(poleShaftGeo, woodPoleMat);
      pole.position.set(8.25, 5.1, 0);
      pole.castShadow = true;
      const armTop = new THREE.Mesh(crossArmGeo, woodPoleMat);
      armTop.position.set(8.25, 9.75, 0);
      const armLow = new THREE.Mesh(crossArmGeo, woodPoleMat);
      armLow.position.set(8.25, 8.85, 0);
      segGroup.add(pole, armTop, armLow);

      // Overhead catenary cables spanning to the next pole
      for (const wx of [7.2, 8.25, 9.3]) {
        const wire1 = new THREE.Line(wireGeo, wireMat);
        wire1.position.set(wx, 9.75, 0);
        wire1.scale.z = 3; // span across 3 segments
        segGroup.add(wire1);
      }
    }

    propsHolder.add(segGroup);
    scrollingProps.push({ group: segGroup, baseZ });
  }

  return {
    root,
    roadMesh,
    roadMaterial,
    cliffMaterial,
    fogLayersGroup,
    fogMaterials,
    aoGroup,
    skyMesh,
    update: (travel: number, curve: number, timeSec: number, carPos: THREE.Vector3, boost: number) => {
      roadMaterial.uniforms.uTravel.value = travel;
      roadMaterial.uniforms.uCurve.value = curve;
      roadMaterial.uniforms.uCarPos.value.copy(carPos);
      roadMaterial.uniforms.uBoost.value = boost;

      // Wrap repeating highway segments seamlessly with identical curve math
      const totalSpan = SEGMENT_COUNT * SEGMENT_STEP;
      const showAO = roadMaterial.uniforms.uEnableAO.value > 0.5;
      for (let i = 0; i < scrollingProps.length; i++) {
        const entry = scrollingProps[i];
        let z = entry.baseZ + (travel % totalSpan);
        if (z > 24) z -= totalSpan;
        entry.group.position.z = z;
        const distZ = Math.max(0, -z);
        entry.group.position.x = curve * distZ * distZ * 0.00042;
        // Toggle guardrail/cliff AO strips dynamically
        for (const child of entry.group.children) {
          if (child.userData.aoStrip) {
            child.visible = showAO;
          }
        }
      }

      // Gently shift volumetric mist sheets
      for (const fm of fogMaterials) {
        fm.uniforms.uTime.value = timeSec;
      }
      // Subtle horizon shift with road bend for huge sense of speed & parallax
      mountainGroup.position.x = -curve * 6.5;
      fogLayersGroup.position.x = -curve * 4.5;
    },
    setReflectionTexture: (tex: THREE.Texture | null) => {
      roadMaterial.uniforms.tReflection.value = tex;
      roadMaterial.uniforms.uHasReflectionTex.value = tex ? 1 : 0;
    },
    setResolution: (w: number, h: number) => {
      roadMaterial.uniforms.uResolution.value.set(w, h);
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
