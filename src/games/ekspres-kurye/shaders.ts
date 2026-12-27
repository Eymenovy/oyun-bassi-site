export const SKY_VERT = `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(worldPos.xyz - cameraPosition);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const SKY_FRAG = `
  uniform vec3 uSunDir;
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, -0.05, 1.0);

    // Eye-friendly twilight-sunset palette (balanced luminance, zero harsh glare)
    vec3 zenithCol  = vec3(0.16, 0.21, 0.34);
    vec3 midSkyCol  = vec3(0.36, 0.29, 0.37);
    vec3 lowGlowCol = vec3(0.66, 0.42, 0.29);
    vec3 horizonCol = vec3(0.76, 0.50, 0.32);

    vec3 col = mix(horizonCol, lowGlowCol, smoothstep(0.0, 0.14, h));
    col = mix(col, midSkyCol, smoothstep(0.12, 0.40, h));
    col = mix(col, zenithCol, smoothstep(0.36, 0.88, h));

    // Soft distant volumetric twilight clouds lit gently from below
    if (dir.y > 0.025) {
      vec2 cuv = dir.xz / (dir.y + 0.20) * 1.45 + vec2(uTime * 0.008, -uTime * 0.004);
      float c = fbm(cuv);
      float cMask = smoothstep(0.45, 0.78, c) * smoothstep(0.025, 0.22, dir.y) * smoothstep(0.95, 0.35, dir.y);
      float sunFacing = pow(max(0.0, dot(dir, normalize(uSunDir))), 3.0);
      vec3 cloudDark = vec3(0.24, 0.21, 0.28);
      vec3 cloudLit  = vec3(0.78, 0.52, 0.34);
      vec3 cloudCol  = mix(cloudDark, cloudLit, clamp(0.24 + sunFacing * 0.62 + (1.0 - c) * 0.25, 0.0, 1.0));
      col = mix(col, cloudCol, cMask * 0.68);
    }

    // Soft balanced low-horizon sun disc & restrained warm halo
    float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
    float sunHalo = pow(sunDot, 16.0) * 0.16 + pow(sunDot, 72.0) * 0.07;
    float sunDisk = smoothstep(0.9985, 0.9996, sunDot) * 0.52;
    col += vec3(0.95, 0.62, 0.36) * sunHalo;
    col += vec3(1.0, 0.82, 0.60) * sunDisk;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const OCEAN_VERT = `
  uniform float uTime;
  uniform float uWaterSim;
  varying vec3 vWorldPos;
  varying float vWaveH;

  void main() {
    vec3 p = position;
    float w = 0.0;
    if (uWaterSim > 0.5) {
      w += sin(p.x * 0.22 + uTime * 1.45) * 0.24;
      w += cos(p.y * 0.18 - uTime * 1.2 + p.x * 0.1) * 0.18;
      w += sin((p.x + p.y) * 0.42 + uTime * 2.1) * 0.08;
    }
    p.z += w;
    vWaveH = w;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const OCEAN_FRAG = `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform float uWaterSim;
  varying vec3 vWorldPos;
  varying float vWaveH;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 wp = vWorldPos.xz;
    float rippleX = 0.0;
    float rippleZ = 0.0;
    if (uWaterSim > 0.5) {
      rippleX = (noise(wp * 0.35 + vec2(uTime * 0.45, 0.0)) - 0.5) * 0.26;
      rippleZ = (noise(wp * 0.42 - vec2(0.0, uTime * 0.38)) - 0.5) * 0.26;
    }
    vec3 N = normalize(vec3(rippleX, 1.0, rippleZ));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);

    float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);
    vec3 deepSea = vec3(0.04, 0.13, 0.21);
    vec3 shallowTeal = vec3(0.09, 0.24, 0.28);
    vec3 horizonSky = vec3(0.62, 0.42, 0.30);
    vec3 seaBase = mix(deepSea, shallowTeal, smoothstep(-0.25, 0.35, vWaveH));
    vec3 col = mix(seaBase, horizonSky, clamp(fresnel * 0.86 + 0.06, 0.0, 1.0));

    float spec = pow(max(0.0, dot(N, H)), 120.0) * 0.62;
    float broadSpec = pow(max(0.0, dot(N, H)), 24.0) * 0.14;
    col += vec3(0.96, 0.66, 0.38) * (spec + broadSpec);
    float crestFoam = smoothstep(0.24, 0.44, vWaveH) * (0.45 + noise(wp * 1.4 + uTime * 0.5) * 0.55);
    col = mix(col, vec3(0.76, 0.72, 0.68), crestFoam * 0.28);

    float dist = length(vWorldPos.xz - cameraPosition.xz);
    float fogAmt = 1.0 - exp(-dist * 0.0044);
    col = mix(col, vec3(0.50, 0.35, 0.26), clamp(fogAmt, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const ROAD_VERT = `
  uniform float uCurve;
  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec4 vScreenPos;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Bend distant horizon highway organically into curves
    float dist = max(0.0, -pos.y);
    pos.x += uCurve * dist * dist * 0.00042;
    vLocalPos = pos;
    vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    vScreenPos = clipPos;
    gl_Position = clipPos;
  }
`;

export const ROAD_FRAG = `
  uniform float uTravel;
  uniform float uTime;
  uniform vec3 uCarPos;
  uniform vec3 uSunDir;
  uniform float uBoost;
  uniform vec2 uResolution;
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

  varying vec2 vUv;
  varying vec3 vLocalPos;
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
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p *= 2.07;
      a *= 0.5;
    }
    return v;
  }

  // Animated concentric raindrop ripples inside water puddles (Water Simulation)
  vec2 computeRainRipples(vec2 wp, float t) {
    vec2 grad = vec2(0.0);
    for (int k = 0; k < 2; k++) {
      float scale = k == 0 ? 0.55 : 0.92;
      vec2 gv = fract(wp * scale) - 0.5;
      vec2 id = floor(wp * scale);
      float seed = hash21(id + float(k) * 19.3);
      float phase = fract(t * (0.95 + seed * 0.45) + seed);
      vec2 offset = (vec2(hash21(id + 3.1), hash21(id + 7.4)) - 0.5) * 0.45;
      vec2 dVec = gv - offset;
      float dist = length(dVec) + 0.0001;
      float ring = sin((dist - phase * 0.48) * 38.0) * exp(-dist * 7.5) * (1.0 - phase);
      float mask = smoothstep(0.0, 0.06, dist) * smoothstep(0.46, 0.14, dist);
      grad += (dVec / dist) * ring * mask * 0.055;
    }
    return grad;
  }

  void main() {
    float x = vLocalPos.x;
    float forwardZ = -vLocalPos.y;
    float worldZ = forwardZ + uTravel;
    vec2 worldXZ = vec2(x, worldZ);

    // 01. Procedural Noise locked strictly to road ground
    float grainFine = vnoise(worldXZ * 22.0);
    float grainMed  = vnoise(worldXZ * 4.4);
    float wearMask  = fbm(vec2(worldXZ.x * 0.42, worldXZ.y * 0.055));

    float rutL = exp(-pow((abs(x) - 1.65) / 0.52, 2.0));
    float rutR = exp(-pow((abs(x) - 4.20) / 0.52, 2.0));
    float ruts = max(rutL, rutR);

    vec3 dryAlbedo = vec3(0.115, 0.12, 0.13);
    if (uEnableNoise > 0.5) {
      dryAlbedo *= (0.76 + grainFine * 0.34 + grainMed * 0.16);
      dryAlbedo = mix(dryAlbedo, dryAlbedo * 0.72, ruts * 0.42);
      dryAlbedo += (wearMask - 0.5) * 0.04;
    }

    // Road markings (crisp solid edges + warm amber double center + dashed lane dividers)
    float solidEdge = smoothstep(0.09, 0.03, abs(abs(x) - 5.9));
    float centerDouble = smoothstep(0.075, 0.025, abs(abs(x) - 0.16));
    float dashPattern = smoothstep(0.0, 0.06, sin(worldZ * 0.52));
    float laneDiv = smoothstep(0.08, 0.025, abs(abs(x) - 3.0)) * dashPattern;
    float markingWear = uEnableNoise > 0.5 ? (0.72 + grainFine * 0.28) : 1.0;

    dryAlbedo = mix(dryAlbedo, vec3(0.76, 0.78, 0.80) * markingWear, clamp(solidEdge + laneDiv, 0.0, 1.0));
    dryAlbedo = mix(dryAlbedo, vec3(0.84, 0.62, 0.22) * markingWear, centerDouble);

    // 03. Roughness Map: glossy rain puddles vs matte asphalt
    float puddleNoise = fbm(vec2(worldXZ.x * 0.24 + 1.8, worldXZ.y * 0.045));
    float puddleEdge = 0.0;
    float puddle = 0.0;
    float roughness = 0.86;
    if (uEnableRoughness > 0.5) {
      puddle = smoothstep(0.50, 0.68, puddleNoise + ruts * 0.14);
      // Soft puddle border transition zone where reflections break up
      puddleEdge = smoothstep(0.45, 0.58, puddleNoise + ruts * 0.14) * (1.0 - smoothstep(0.68, 0.82, puddleNoise + ruts * 0.14));
      roughness = mix(0.88, 0.07, puddle);
    }

    // Darken wet asphalt albedo realistically
    vec3 albedo = mix(dryAlbedo, dryAlbedo * 0.46, puddle * 0.82);

    // 04. Ambient Occlusion at barrier bases and under car
    float barrierAO = smoothstep(4.2, 6.45, abs(x));
    if (uEnableAO > 0.5) {
      albedo *= (1.0 - barrierAO * 0.58);
      vec2 relCar = vec2(x - uCarPos.x, forwardZ);
      float underCar = exp(-dot(relCar * vec2(0.86, 0.36), relCar * vec2(0.86, 0.36)) * 1.45);
      albedo *= (1.0 - underCar * 0.66);
    }

    // 05 & 13. Soft Directional + Cascaded elongated horizon shadow under vehicle
    if (uEnableShadows > 0.5) {
      vec2 rel = vec2(x - uCarPos.x, forwardZ);
      vec2 sunOff = normalize(uSunDir.xz);
      // Near sharp contact tier
      vec2 sNear = rel + sunOff * 1.1;
      float nearMask = exp(-dot(sNear * vec2(0.68, 0.28), sNear * vec2(0.68, 0.28)) * 2.2);
      // Far elongated soft penumbra tier (cascaded-style dual falloff)
      float cascadeMask = 0.0;
      if (uEnableCascaded > 0.5) {
        vec2 sFar = rel + sunOff * 3.8;
        cascadeMask = exp(-dot(sFar * vec2(0.32, 0.16), sFar * vec2(0.32, 0.16)) * 1.15) * 0.42;
      }
      albedo *= (1.0 - clamp(nearMask * 0.48 + cascadeMask, 0.0, 0.62));
    }

    // Water simulation ripple normal perturbations inside puddles
    vec2 ripple = vec2(0.0);
    if (uEnableWaterSim > 0.5 && puddle > 0.05) {
      ripple = computeRainRipples(worldXZ, uTime) * puddle;
      float breezeX = (vnoise(worldXZ * 1.5 + vec2(uTime * 0.6, 0.0)) - 0.5) * 0.02;
      ripple.x += breezeX * puddle;
    }

    // Balanced sunset specular reflection on wet road
    vec3 N = normalize(vec3(
      (uEnableNoise > 0.5 ? (grainFine - 0.5) * 0.12 * (1.0 - puddle) : 0.0) + ripple.x,
      1.0,
      (uEnableNoise > 0.5 ? (grainMed - 0.5) * 0.12 * (1.0 - puddle) : 0.0) + ripple.y
    ));
    vec3 V = normalize(vec3(-x * 0.22, 2.35, -6.2 - forwardZ));
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);
    float specPower = mix(10.0, 128.0, 1.0 - roughness);
    float sunSpec = pow(max(0.0, dot(N, H)), specPower) * mix(0.06, 0.58, puddle);
    vec3 col = albedo * vec3(1.06, 0.90, 0.78) + vec3(0.95, 0.58, 0.34) * min(0.34, sunSpec);

    // 08. Planar Reflection distorted naturally along puddle edges & ripples
    if (uEnableReflection > 0.5 && uHasReflectionTex > 0.5) {
      vec2 screenUv = (vScreenPos.xy / vScreenPos.w) * 0.5 + 0.5;
      float edgeScatter = puddleEdge * (fbm(worldXZ * 2.8) - 0.5) * 0.035;
      vec2 refUv = vec2(screenUv.x, 1.0 - screenUv.y);
      refUv += ripple * 0.55 + vec2(edgeScatter, (grainFine - 0.5) * 0.008 * (1.0 - puddle));
      vec3 refCol = texture2D(tReflection, clamp(refUv, 0.002, 0.998)).rgb;
      float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.0);
      float refStrength = mix(0.05, 0.74, puddle) * clamp(0.35 + fresnel * 0.75, 0.0, 1.0);
      col = mix(col, min(refCol * 0.88, vec3(0.84)), refStrength);
    } else if (uEnableReflection > 0.5) {
      // Crisp sky Fresnel reflection fallback for software WebGL
      float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);
      vec3 skyRef = mix(vec3(0.24, 0.24, 0.32), vec3(0.66, 0.44, 0.30), clamp(fresnel * 1.4, 0.0, 1.0));
      col = mix(col, skyRef, puddle * 0.42);
    }

    // Wet puddle reflection bounce from crimson taillights, amber cargo pod & nitro flames
    float rearDistX = abs(x - uCarPos.x);
    float tailBounce = exp(-pow(rearDistX / 1.15, 2.0)) * smoothstep(-4.8, 0.5, forwardZ) * smoothstep(2.2, -0.5, forwardZ);
    col += vec3(0.85, 0.14, 0.09) * tailBounce * (0.14 + puddle * 0.34);

    if (uBoost > 0.01) {
      float bloomBoost = uEnableBloom > 0.5 ? 1.0 : 0.45;
      float nDistX = abs(x - uCarPos.x);
      float nTrail = smoothstep(-7.5, -2.0, forwardZ) * smoothstep(1.2, -2.0, forwardZ);
      float flameGlow = exp(-pow(nDistX / 0.95, 2.0)) * nTrail * uBoost * bloomBoost;
      col += vec3(0.95, 0.44, 0.10) * flameGlow * (0.30 + puddle * 0.48);
    }

    // 09. Distance Volumetric Fog blend
    if (uEnableFog > 0.5) {
      float fogAmt = 1.0 - exp(-forwardZ * 0.0052);
      vec3 fogCol = vec3(0.50, 0.35, 0.26);
      col = mix(col, fogCol, clamp(fogAmt, 0.0, 1.0));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const HEAT_HAZE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uOrigin: { value: [0.5, 0.30] },
    uIntensity: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uOrigin;
    uniform float uIntensity;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      vec3 col;
      if (uIntensity > 0.001) {
        vec2 d = vUv - uOrigin;
        // Focused dual-frequency thermal plume rising behind twin exhausts
        float plume = exp(-dot(d * vec2(8.0, 5.8), d * vec2(8.0, 5.8)));
        float lowWaveX = sin(vUv.y * 62.0 - uTime * 19.0 + sin(vUv.x * 34.0 + uTime * 9.5)) * 0.0038;
        float hiWaveX  = sin(vUv.y * 128.0 - uTime * 31.0 + vUv.x * 52.0) * 0.0020;
        float waveY    = cos(vUv.x * 78.0 - uTime * 18.0 + sin(vUv.y * 46.0 - uTime * 12.0)) * 0.0024;
        vec2 distort = vec2(lowWaveX + hiWaveX, waveY) * plume * uIntensity;
        uv = clamp(uv + distort, 0.001, 0.999);
        col = texture2D(tDiffuse, uv).rgb;

        // Subtle warm optical shimmer inside peak exhaust plume (eye-friendly)
        float edgeMix = smoothstep(0.20, 0.90, uIntensity) * plume * 0.09;
        vec2 rUv = clamp(uv + distort * 0.55, 0.001, 0.999);
        vec2 bUv = clamp(uv - distort * 0.45, 0.001, 0.999);
        vec3 fringe = vec3(
          texture2D(tDiffuse, rUv).r,
          col.g,
          texture2D(tDiffuse, bUv).b
        );
        col = mix(col, fringe * vec3(1.04, 1.00, 0.96), edgeMix);
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export const MOTION_BLUR_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uStrength: { value: 0.0 },
    uCenter: { value: [0.5, 0.28] },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    uniform vec2 uCenter;
    varying vec2 vUv;

    void main() {
      if (uStrength <= 0.001) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }
      vec2 dir = vUv - uCenter;
      float dist = length(dir);
      // Tight dead-zone keeps the motorcycle tack-sharp while edges streak smoothly
      float edgeMask = smoothstep(0.16, 0.54, dist);
      vec2 stepVec = dir * uStrength * edgeMask;

      vec3 sum = vec3(0.0);
      sum += texture2D(tDiffuse, clamp(vUv - stepVec * 3.0, 0.001, 0.999)).rgb * 0.06;
      sum += texture2D(tDiffuse, clamp(vUv - stepVec * 2.0, 0.001, 0.999)).rgb * 0.11;
      sum += texture2D(tDiffuse, clamp(vUv - stepVec * 1.0, 0.001, 0.999)).rgb * 0.19;
      sum += texture2D(tDiffuse, clamp(vUv, 0.001, 0.999)).rgb * 0.28;
      sum += texture2D(tDiffuse, clamp(vUv + stepVec * 1.0, 0.001, 0.999)).rgb * 0.19;
      sum += texture2D(tDiffuse, clamp(vUv + stepVec * 2.0, 0.001, 0.999)).rgb * 0.11;
      sum += texture2D(tDiffuse, clamp(vUv + stepVec * 3.0, 0.001, 0.999)).rgb * 0.06;

      gl_FragColor = vec4(sum, 1.0);
    }
  `,
};
