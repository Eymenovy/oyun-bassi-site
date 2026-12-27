import * as THREE from 'three';

export interface CourierTexturePack {
  cliffColor: THREE.CanvasTexture;
  cliffNormal: THREE.CanvasTexture;
  plateTexture: THREE.CanvasTexture;
  podBadgeTexture: THREE.CanvasTexture;
  parcelTexture: THREE.CanvasTexture;
  contactShadowTexture: THREE.CanvasTexture;
  smokePuffTexture: THREE.CanvasTexture;
  carbonTexture: THREE.CanvasTexture;
  grilleTexture: THREE.CanvasTexture;
  rotorTexture: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2D(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq) * amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return sum;
}

export function createCourierTexturePack(maxAnisotropy: number): CourierTexturePack {
  const size = 256;

  // 1. Cracked coastal basalt cliff albedo & Sobel normal map
  const cliffHeight = new Float32Array(size * size);
  const cColCanvas = document.createElement('canvas');
  cColCanvas.width = size;
  cColCanvas.height = size;
  const cColCtx = cColCanvas.getContext('2d')!;
  const cColData = cColCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = x / 32;
      const ny = y / 32;
      const base = fbm(nx, ny, 5);
      const ridge1 = 1 - Math.abs(fbm(nx * 1.4 + 3.1, ny * 0.9 - 1.7, 4) * 2 - 1);
      const ridge2 = 1 - Math.abs(fbm(nx * 0.7 - 2.3, ny * 1.8 + 4.2, 4) * 2 - 1);
      const crack = Math.pow(ridge1 * 0.65 + ridge2 * 0.35, 3.0);
      const strata = 0.5 + 0.5 * Math.sin(y * 0.14 + base * 4.2);
      const h = Math.max(0, Math.min(1, base * 0.55 + strata * 0.25 - crack * 0.45 + 0.15));
      cliffHeight[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const shade = 0.62 + h * 0.55 - crack * 0.24;
      const warmTint = strata * 18;
      cColData.data[idx] = Math.min(255, Math.max(0, Math.round((86 + warmTint) * shade)));
      cColData.data[idx + 1] = Math.min(255, Math.max(0, Math.round((68 + warmTint * 0.55) * shade)));
      cColData.data[idx + 2] = Math.min(255, Math.max(0, Math.round((56 + warmTint * 0.22) * shade)));
      cColData.data[idx + 3] = 255;
    }
  }
  cColCtx.putImageData(cColData, 0, 0);
  const cliffColor = new THREE.CanvasTexture(cColCanvas);
  cliffColor.wrapS = THREE.RepeatWrapping;
  cliffColor.wrapT = THREE.RepeatWrapping;
  cliffColor.repeat.set(3, 2);
  cliffColor.colorSpace = THREE.SRGBColorSpace;
  cliffColor.anisotropy = maxAnisotropy;

  const cNormCanvas = document.createElement('canvas');
  cNormCanvas.width = size;
  cNormCanvas.height = size;
  const cNormCtx = cNormCanvas.getContext('2d')!;
  const cNormData = cNormCtx.createImageData(size, size);
  const strength = 5.2;
  const sampleH = (x: number, y: number) =>
    cliffHeight[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sampleH(x + 1, y) - sampleH(x - 1, y)) * strength;
      const dy = (sampleH(x, y + 1) - sampleH(x, y - 1)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);
      const idx = (y * size + x) * 4;
      cNormData.data[idx] = Math.round((-dx / len * 0.5 + 0.5) * 255);
      cNormData.data[idx + 1] = Math.round((-dy / len * 0.5 + 0.5) * 255);
      cNormData.data[idx + 2] = Math.round((dz / len * 0.5 + 0.5) * 255);
      cNormData.data[idx + 3] = 255;
    }
  }
  cNormCtx.putImageData(cNormData, 0, 0);
  const cliffNormal = new THREE.CanvasTexture(cNormCanvas);
  cliffNormal.wrapS = THREE.RepeatWrapping;
  cliffNormal.wrapT = THREE.RepeatWrapping;
  cliffNormal.repeat.set(3, 2);
  cliffNormal.anisotropy = maxAnisotropy;

  // 2. License Plate ("34 KRY 07")
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 512;
  pCanvas.height = 128;
  const pCtx = pCanvas.getContext('2d')!;
  pCtx.fillStyle = '#e5e7eb';
  pCtx.fillRect(0, 0, 512, 128);
  pCtx.fillStyle = '#1d4ed8';
  pCtx.fillRect(0, 0, 58, 128);
  pCtx.fillStyle = '#ffffff';
  pCtx.font = 'bold 34px sans-serif';
  pCtx.textAlign = 'center';
  pCtx.textBaseline = 'middle';
  pCtx.fillText('TR', 29, 86);
  pCtx.strokeStyle = '#1f2937';
  pCtx.lineWidth = 6;
  pCtx.strokeRect(4, 4, 504, 120);
  pCtx.fillStyle = '#111827';
  pCtx.font = 'bold 68px monospace';
  pCtx.fillText('34 KRY 07', 284, 68);
  const plateTexture = new THREE.CanvasTexture(pCanvas);
  plateTexture.colorSpace = THREE.SRGBColorSpace;
  plateTexture.anisotropy = maxAnisotropy;

  // 3. Insulated Delivery Pod Badge Texture
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 192;
  const bCtx = bCanvas.getContext('2d')!;
  const bGrad = bCtx.createLinearGradient(0, 0, 512, 192);
  bGrad.addColorStop(0, '#c25a18');
  bGrad.addColorStop(0.55, '#ea7c23');
  bGrad.addColorStop(1, '#f59e0b');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 512, 192);
  bCtx.fillStyle = 'rgba(255,255,255,0.16)';
  bCtx.fillRect(0, 0, 512, 24);
  bCtx.fillStyle = '#1f1307';
  bCtx.fillRect(28, 134, 456, 30);
  bCtx.fillStyle = '#fef3c7';
  bCtx.font = '900 58px sans-serif';
  bCtx.textAlign = 'left';
  bCtx.textBaseline = 'middle';
  bCtx.fillText('EKSPRES', 34, 78);
  bCtx.fillStyle = '#fde68a';
  bCtx.font = 'bold 20px monospace';
  bCtx.fillText('SICAK • HIZLI • 7/24 KURYE', 42, 150);
  // Stylized wing/arrow icon
  bCtx.fillStyle = '#fef9c3';
  bCtx.beginPath();
  bCtx.moveTo(395, 52);
  bCtx.lineTo(476, 78);
  bCtx.lineTo(395, 104);
  bCtx.lineTo(414, 78);
  bCtx.closePath();
  bCtx.fill();
  const podBadgeTexture = new THREE.CanvasTexture(bCanvas);
  podBadgeTexture.colorSpace = THREE.SRGBColorSpace;
  podBadgeTexture.anisotropy = maxAnisotropy;

  // 4. Parcel Crate Cardboard + Fragile Tape Texture
  const kCanvas = document.createElement('canvas');
  kCanvas.width = 256;
  kCanvas.height = 256;
  const kCtx = kCanvas.getContext('2d')!;
  kCtx.fillStyle = '#c8924e';
  kCtx.fillRect(0, 0, 256, 256);
  kCtx.fillStyle = '#b47d3b';
  for (let i = 0; i < 40; i++) {
    kCtx.fillRect(0, i * 7, 256, 1.5);
  }
  kCtx.fillStyle = '#facc15';
  kCtx.fillRect(0, 108, 256, 40);
  kCtx.fillStyle = '#1f2937';
  kCtx.font = 'bold 24px sans-serif';
  kCtx.textAlign = 'center';
  kCtx.textBaseline = 'middle';
  kCtx.fillText('KARGO ▲', 128, 129);
  kCtx.strokeStyle = '#784c1b';
  kCtx.lineWidth = 8;
  kCtx.strokeRect(4, 4, 248, 248);
  const parcelTexture = new THREE.CanvasTexture(kCanvas);
  parcelTexture.colorSpace = THREE.SRGBColorSpace;
  parcelTexture.anisotropy = maxAnisotropy;

  // 5. Soft Radial AO Contact Shadow under Vehicle & Wheels
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = 256;
  aoCanvas.height = 512;
  const aoCtx = aoCanvas.getContext('2d')!;
  aoCtx.clearRect(0, 0, 256, 512);
  const mainGrad = aoCtx.createRadialGradient(128, 256, 24, 128, 256, 165);
  mainGrad.addColorStop(0, 'rgba(0,0,0,0.88)');
  mainGrad.addColorStop(0.55, 'rgba(0,0,0,0.52)');
  mainGrad.addColorStop(1, 'rgba(0,0,0,0)');
  aoCtx.save();
  aoCtx.translate(128, 256);
  aoCtx.scale(0.86, 1.48);
  aoCtx.translate(-128, -256);
  aoCtx.fillStyle = mainGrad;
  aoCtx.fillRect(0, 0, 256, 512);
  aoCtx.restore();
  for (const [wx, wy] of [
    [62, 138],
    [194, 138],
    [58, 368],
    [198, 368],
  ]) {
    const wg = aoCtx.createRadialGradient(wx, wy, 4, wx, wy, 36);
    wg.addColorStop(0, 'rgba(0,0,0,0.92)');
    wg.addColorStop(1, 'rgba(0,0,0,0)');
    aoCtx.fillStyle = wg;
    aoCtx.beginPath();
    aoCtx.arc(wx, wy, 36, 0, Math.PI * 2);
    aoCtx.fill();
  }
  const contactShadowTexture = new THREE.CanvasTexture(aoCanvas);

  // 6. Soft Volumetric Smoke / Tire Spray Puff Texture
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 128;
  sCanvas.height = 128;
  const sCtx = sCanvas.getContext('2d')!;
  const sg = sCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  sg.addColorStop(0, 'rgba(255,250,242,0.72)');
  sg.addColorStop(0.4, 'rgba(235,222,210,0.34)');
  sg.addColorStop(0.75, 'rgba(210,198,190,0.1)');
  sg.addColorStop(1, 'rgba(210,198,190,0)');
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, 128, 128);
  const smokePuffTexture = new THREE.CanvasTexture(sCanvas);
  smokePuffTexture.colorSpace = THREE.SRGBColorSpace;

  // 7. Carbon Fiber Weave Texture
  const cfCanvas = document.createElement('canvas');
  cfCanvas.width = 128;
  cfCanvas.height = 128;
  const cfCtx = cfCanvas.getContext('2d')!;
  cfCtx.fillStyle = '#111419';
  cfCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const alt = (x / 8 + y / 8) % 2 === 0;
      cfCtx.fillStyle = alt ? '#232a35' : '#0f1217';
      cfCtx.fillRect(x, y, 7, 4);
      cfCtx.fillStyle = alt ? '#0f1217' : '#262d38';
      cfCtx.fillRect(x, y + 4, 7, 4);
    }
  }
  const carbonTexture = new THREE.CanvasTexture(cfCanvas);
  carbonTexture.wrapS = THREE.RepeatWrapping;
  carbonTexture.wrapT = THREE.RepeatWrapping;
  carbonTexture.repeat.set(4, 4);
  carbonTexture.colorSpace = THREE.SRGBColorSpace;

  // 8. Rear Honeycomb Grille Texture
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 256;
  gCanvas.height = 128;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.fillStyle = '#080a0d';
  gCtx.fillRect(0, 0, 256, 128);
  gCtx.strokeStyle = '#242b35';
  gCtx.lineWidth = 2.2;
  for (let row = -1; row < 12; row++) {
    for (let col = -1; col < 18; col++) {
      const cx = col * 16 + (row % 2 === 0 ? 0 : 8);
      const cy = row * 14;
      gCtx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const px = cx + Math.cos(a) * 6.4;
        const py = cy + Math.sin(a) * 6.4;
        if (k === 0) gCtx.moveTo(px, py);
        else gCtx.lineTo(px, py);
      }
      gCtx.closePath();
      gCtx.stroke();
    }
  }
  const grilleTexture = new THREE.CanvasTexture(gCanvas);
  grilleTexture.wrapS = THREE.RepeatWrapping;
  grilleTexture.wrapT = THREE.RepeatWrapping;
  grilleTexture.repeat.set(3, 1);
  grilleTexture.colorSpace = THREE.SRGBColorSpace;

  // 9. Cross-Drilled Brake Rotor Texture
  const dCanvas = document.createElement('canvas');
  dCanvas.width = 256;
  dCanvas.height = 256;
  const dCtx = dCanvas.getContext('2d')!;
  const rg = dCtx.createRadialGradient(128, 128, 24, 128, 128, 124);
  rg.addColorStop(0, '#2a2f38');
  rg.addColorStop(0.45, '#7e8794');
  rg.addColorStop(0.75, '#adb6c4');
  rg.addColorStop(1, '#58606c');
  dCtx.fillStyle = rg;
  dCtx.fillRect(0, 0, 256, 256);
  dCtx.fillStyle = '#191d24';
  for (let i = 0; i < 12; i++) {
    const baseAngle = (i / 12) * Math.PI * 2;
    for (let r = 68; r <= 108; r += 16) {
      const a = baseAngle + (r - 68) * 0.008;
      dCtx.beginPath();
      dCtx.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 3.2, 0, Math.PI * 2);
      dCtx.fill();
    }
  }
  const rotorTexture = new THREE.CanvasTexture(dCanvas);
  rotorTexture.colorSpace = THREE.SRGBColorSpace;

  return {
    cliffColor,
    cliffNormal,
    plateTexture,
    podBadgeTexture,
    parcelTexture,
    contactShadowTexture,
    smokePuffTexture,
    carbonTexture,
    grilleTexture,
    rotorTexture,
    dispose: () => {
      cliffColor.dispose();
      cliffNormal.dispose();
      plateTexture.dispose();
      podBadgeTexture.dispose();
      parcelTexture.dispose();
      contactShadowTexture.dispose();
      smokePuffTexture.dispose();
      carbonTexture.dispose();
      grilleTexture.dispose();
      rotorTexture.dispose();
    },
  };
}
