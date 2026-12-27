import * as THREE from 'three';

function hash2(x: number, y: number, seed = 1337): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number, periodX: number, periodY: number, seed = 1337): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % periodX) + periodX) % periodX;
  const y0 = ((yi % periodY) + periodY) % periodY;
  const x1 = (x0 + 1) % periodX;
  const y1 = (y0 + 1) % periodY;

  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function tileableFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * smoothNoise(u * freq, v * freq, freq, freq, seed + i * 17);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export interface ProceduralTexturePack {
  rockAlbedo: THREE.CanvasTexture;
  rockNormal: THREE.CanvasTexture;
  rockRoughness: THREE.CanvasTexture;
  plateTexture: THREE.CanvasTexture;
  contactShadowTexture: THREE.CanvasTexture;
  pineFoliageAlpha: THREE.CanvasTexture;
  chevronTexture: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates high-detail seamless procedural textures in code (zero external assets).
 * Includes Sobel normal map derived from multi-octave fracture noise for cliff rocks.
 */
export function createProceduralTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  // 1. Cliff Rock Albedo + Fracture Normal Map + Roughness Map
  const rockSize = 512;
  const heights = new Float32Array(rockSize * rockSize);
  const rockAlbedoCanvas = document.createElement('canvas');
  rockAlbedoCanvas.width = rockSize;
  rockAlbedoCanvas.height = rockSize;
  const rCtx = rockAlbedoCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(rockSize, rockSize);

  const rockRoughCanvas = document.createElement('canvas');
  rockRoughCanvas.width = rockSize;
  rockRoughCanvas.height = rockSize;
  const rrCtx = rockRoughCanvas.getContext('2d')!;
  const rrImg = rrCtx.createImageData(rockSize, rockSize);

  for (let y = 0; y < rockSize; y++) {
    const v = y / rockSize;
    for (let x = 0; x < rockSize; x++) {
      const u = x / rockSize;
      // Layered strata + sharp angular fracture ridges
      const fbm1 = tileableFbm(u, v, 6, 5, 19);
      const strata = Math.sin((v * 10 + fbm1 * 2.2) * Math.PI * 2) * 0.5 + 0.5;
      const crackRaw = tileableFbm(u, v, 12, 4, 83);
      const crack = Math.pow(Math.abs(crackRaw * 2 - 1), 0.45);
      const micro = tileableFbm(u, v, 32, 2, 211);

      const h = fbm1 * 0.45 + strata * 0.25 + crack * 0.22 + micro * 0.08;
      heights[y * rockSize + x] = h;

      // Warm coastal granite/sandstone rock tones that glow nicely at sunset
      const idx = (y * rockSize + x) * 4;
      const shade = 0.32 + h * 0.72;
      const creviceDarken = 0.55 + crack * 0.45;
      rImg.data[idx] = Math.min(255, Math.floor(148 * shade * creviceDarken + strata * 16));
      rImg.data[idx + 1] = Math.min(255, Math.floor(108 * shade * creviceDarken + strata * 10));
      rImg.data[idx + 2] = Math.min(255, Math.floor(88 * shade * creviceDarken));
      rImg.data[idx + 3] = 255;

      // Rougher in crevices, slightly sheen-catching on ridges
      const roughVal = Math.floor((0.68 + (1 - h) * 0.28) * 255);
      rrImg.data[idx] = roughVal;
      rrImg.data[idx + 1] = roughVal;
      rrImg.data[idx + 2] = roughVal;
      rrImg.data[idx + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  rrCtx.putImageData(rrImg, 0, 0);

  // Build tangent-space normal map using Sobel operator
  const rockNormalCanvas = document.createElement('canvas');
  rockNormalCanvas.width = rockSize;
  rockNormalCanvas.height = rockSize;
  const nCtx = rockNormalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(rockSize, rockSize);
  const strength = 5.4;

  const sampleH = (x: number, y: number) => {
    const wx = ((x % rockSize) + rockSize) % rockSize;
    const wy = ((y % rockSize) + rockSize) % rockSize;
    return heights[wy * rockSize + wx];
  };

  for (let y = 0; y < rockSize; y++) {
    for (let x = 0; x < rockSize; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * rockSize + x) * 4;
      nImg.data[idx] = Math.floor((-dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.floor((-dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.floor((dz * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const configureRepeat = (tex: THREE.CanvasTexture, rx: number, ry: number, srgb: boolean) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const rockAlbedo = configureRepeat(new THREE.CanvasTexture(rockAlbedoCanvas), 8, 2.2, true);
  const rockNormal = configureRepeat(new THREE.CanvasTexture(rockNormalCanvas), 8, 2.2, false);
  const rockRoughness = configureRepeat(new THREE.CanvasTexture(rockRoughCanvas), 8, 2.2, false);

  // 2. License Plate CanvasTexture ("07 OB 012")
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 512;
  plateCanvas.height = 128;
  const pCtx = plateCanvas.getContext('2d')!;
  pCtx.fillStyle = '#f8f4ea';
  pCtx.fillRect(0, 0, 512, 128);
  // Blue strip on left (TR style)
  pCtx.fillStyle = '#1b47b8';
  pCtx.fillRect(0, 0, 56, 128);
  pCtx.fillStyle = '#ffffff';
  pCtx.font = 'bold 28px sans-serif';
  pCtx.textAlign = 'center';
  pCtx.textBaseline = 'middle';
  pCtx.fillText('TR', 28, 92);
  // Border frame
  pCtx.strokeStyle = '#1a1d24';
  pCtx.lineWidth = 8;
  pCtx.strokeRect(4, 4, 504, 120);
  // Crisp plate characters
  pCtx.fillStyle = '#111418';
  pCtx.font = '800 72px ui-monospace, monospace';
  pCtx.fillText('07 OB 012', 284, 68);
  const plateTexture = new THREE.CanvasTexture(plateCanvas);
  plateTexture.colorSpace = THREE.SRGBColorSpace;
  plateTexture.anisotropy = maxAnisotropy;

  // 3. Soft radial contact shadow & tire AO texture
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = 256;
  aoCanvas.height = 256;
  const aoCtx = aoCanvas.getContext('2d')!;
  const aoGrad = aoCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
  aoGrad.addColorStop(0, 'rgba(6, 5, 8, 0.92)');
  aoGrad.addColorStop(0.45, 'rgba(8, 6, 10, 0.56)');
  aoGrad.addColorStop(0.78, 'rgba(10, 8, 12, 0.16)');
  aoGrad.addColorStop(1, 'rgba(10, 8, 12, 0.0)');
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 256, 256);
  const contactShadowTexture = new THREE.CanvasTexture(aoCanvas);
  contactShadowTexture.needsUpdate = true;

  // 4. Pine silhouette alpha card
  const pineCanvas = document.createElement('canvas');
  pineCanvas.width = 128;
  pineCanvas.height = 128;
  const pfCtx = pineCanvas.getContext('2d')!;
  pfCtx.clearRect(0, 0, 128, 128);
  pfCtx.fillStyle = '#201f1b';
  pfCtx.beginPath();
  pfCtx.moveTo(64, 6);
  pfCtx.lineTo(112, 92);
  pfCtx.lineTo(16, 92);
  pfCtx.closePath();
  pfCtx.fill();
  const pineFoliageAlpha = new THREE.CanvasTexture(pineCanvas);
  pineFoliageAlpha.colorSpace = THREE.SRGBColorSpace;

  // 5. Red chevron road curve marker
  const chCanvas = document.createElement('canvas');
  chCanvas.width = 128;
  chCanvas.height = 128;
  const cCtx = chCanvas.getContext('2d')!;
  cCtx.fillStyle = '#f8fafc';
  cCtx.fillRect(0, 0, 128, 128);
  cCtx.fillStyle = '#dc2626';
  cCtx.beginPath();
  cCtx.moveTo(22, 16);
  cCtx.lineTo(74, 16);
  cCtx.lineTo(110, 64);
  cCtx.lineTo(74, 112);
  cCtx.lineTo(22, 112);
  cCtx.lineTo(58, 64);
  cCtx.closePath();
  cCtx.fill();
  const chevronTexture = new THREE.CanvasTexture(chCanvas);
  chevronTexture.colorSpace = THREE.SRGBColorSpace;
  chevronTexture.anisotropy = maxAnisotropy;

  return {
    rockAlbedo,
    rockNormal,
    rockRoughness,
    plateTexture,
    contactShadowTexture,
    pineFoliageAlpha,
    chevronTexture,
    dispose: () => {
      rockAlbedo.dispose();
      rockNormal.dispose();
      rockRoughness.dispose();
      plateTexture.dispose();
      contactShadowTexture.dispose();
      pineFoliageAlpha.dispose();
      chevronTexture.dispose();
    },
  };
}
