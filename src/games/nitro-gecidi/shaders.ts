/**
 * Custom GLSL shaders for Nitro Geçidi:
 * - Sky Dome: Sunset mauve/violet -> warm peach -> blazing golden horizon + low sun
 * - Wet Road: World-locked procedural asphalt noise, tire wear, puddle roughness map,
 *   barrier/cliff Ambient Occlusion, planar reflection sampling with edge ripple scatter,
 *   dynamic nitro bounce light & double yellow center line.
 * - Volumetric Fog: Layered sun-scattering mist sheets nestled between mountain peaks.
 * - Radial Motion Blur: Keeps player car crisp while streaking road lines and barriers outward.
 */

export const SKY_VERT = `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SKY_FRAG = `
  varying vec3 vWorldDir;
  uniform vec3 uSunDir;
  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, -0.1, 1.0);

    // Rich, eye-friendly sunset palette well below bloom threshold
    vec3 zenith = vec3(0.14, 0.11, 0.21);
    vec3 midSky = vec3(0.34, 0.22, 0.28);
    vec3 lowSky = vec3(0.52, 0.31, 0.20);
    vec3 horizon = vec3(0.60, 0.40, 0.25);

    vec3 col = mix(horizon, lowSky, smoothstep(0.0, 0.14, h));
    col = mix(col, midSky, smoothstep(0.11, 0.42, h));
    col = mix(col, zenith, smoothstep(0.36, 0.88, h));

    // Soft layered sunset clouds catching warm peach undersides
    float cloudBand = smoothstep(0.04, 0.24, h) * (1.0 - smoothstep(0.34, 0.78, h));
    float cx = dir.x * 3.8 + sin(dir.z * 2.5) * 0.6;
    float cy = dir.y * 14.0;
    float cNoise = sin(cx * 2.3 + cy) * cos(cx * 1.1 - cy * 0.7) * 0.5 + 0.5;
    float cloud = smoothstep(0.46, 0.82, cNoise) * cloudBand;
    col = mix(col, vec3(0.24, 0.15, 0.23), cloud * 0.36);
    col += vec3(0.10, 0.05, 0.02) * cloud * max(0.0, dot(dir, uSunDir));

    // Very soft dusk sun disk & subtle halo (easy on the eyes)
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunHalo = pow(sunDot, 28.0) * 0.14 + pow(sunDot, 7.0) * 0.05;
    float sunDisk = smoothstep(0.9982, 0.9994, sunDot) * 0.42;
    col += vec3(0.68, 0.40, 0.20) * sunHalo;
    col += vec3(0.86, 0.64, 0.42) * sunDisk;

    // Gentle darkening right below horizon (sea tint)
    if (dir.y < 0.0) {
      col = mix(horizon * 0.62, vec3(0.14, 0.10, 0.14), clamp(-dir.y * 8.0, 0.0, 1.0));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const ROAD_VERT = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec4 vClipPos;
  uniform float uCurve;

  void main() {
    vUv = uv;
    vec3 p = position;
    vec4 worldPos = modelMatrix * vec4(p, 1.0);
    // Smooth horizontal road bend curving into the horizon
    float distZ = max(0.0, -worldPos.z);
    worldPos.x += uCurve * distZ * distZ * 0.00042;
    vWorldPos = worldPos.xyz;
    vClipPos = projectionMatrix * viewMatrix * worldPos;
    gl_Position = vClipPos;
  }
`;

export const ROAD_FRAG = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec4 vClipPos;

  uniform float uTravel;
  uniform float uCurve;
  uniform vec3 uSunDir;
  uniform vec3 uCarPos;
  uniform float uBoost;
  uniform vec2 uResolution;
  uniform sampler2D tReflection;
  uniform float uHasReflectionTex;
  uniform float uEnableNoise;
  uniform float uEnableRoughness;
  uniform float uEnableAO;
  uniform float uEnableReflection;
  uniform float uEnableShadows;
  uniform float uEnableFog;
  uniform float uEnableBloom;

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
      p = p * 2.03 + vec2(17.1, 9.4);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Reconstruct straight road-local X coordinate compensating for bend
    float distZ = max(0.0, -vWorldPos.z);
    float roadOffsetX = uCurve * distZ * distZ * 0.00042;
    float rx = vWorldPos.x - roadOffsetX; // -7.5 .. +7.5 across highway
    float rz = vWorldPos.z - uTravel;     // World-locked longitudinal coord (stays fixed to ground!)

    // 1. Procedural Noise: Fine asphalt aggregate grain, micro-cracks & worn tire tracks
    float fineGrain = vnoise(vec2(rx * 18.0, rz * 14.0));
    float microGrain = vnoise(vec2(rx * 56.0, rz * 44.0));
    float asphaltPatch = fbm(vec2(rx * 0.55, rz * 0.09));
    float crackField = abs(fbm(vec2(rx * 1.45, rz * 0.22)) - 0.5);
    float asphaltCrack = smoothstep(0.022, 0.004, crackField);

    // Subtle worn dark bands where tires roll in both lanes
    float trackL = exp(-pow((abs(rx + 2.4) - 0.9), 2.0) * 3.8);
    float trackR = exp(-pow((abs(rx - 2.4) - 0.9), 2.0) * 3.8);
    float wearTrack = clamp(trackL + trackR, 0.0, 1.0);

    vec3 baseAsphalt = vec3(0.085, 0.082, 0.09);
    if (uEnableNoise > 0.5) {
      baseAsphalt *= 0.76 + 0.36 * asphaltPatch;
      baseAsphalt += (fineGrain * 0.036 + microGrain * 0.022) - 0.028;
      baseAsphalt *= (1.0 - wearTrack * 0.26);
      baseAsphalt *= (1.0 - asphaltCrack * 0.32);
    }

    // 3. Roughness Map: Rain puddles shine smooth; dry patches stay matte
    float puddleNoise = fbm(vec2(rx * 0.32 + 2.1, rz * 0.048));
    float puddleDetail = fbm(vec2(rx * 0.95 - 1.4, rz * 0.16));
    float puddleField = puddleNoise * 0.72 + puddleDetail * 0.28 + wearTrack * 0.09;
    // Also slightly wetter near road edges/shoulders
    puddleField += smoothstep(3.8, 6.4, abs(rx)) * 0.14;

    float wetness = 0.20; // uniformly damp baseline when map off
    float roughness = 0.74;
    if (uEnableRoughness > 0.5) {
      wetness = smoothstep(0.46, 0.66, puddleField);
      roughness = mix(0.90, 0.05, wetness);
    }
    // Wet asphalt absorbs more diffuse light (darker albedo)
    vec3 albedo = mix(baseAsphalt, baseAsphalt * 0.40, wetness * 0.82);

    // Classic mountain highway double yellow center line + crisp white edge lines
    float lineCenterL = 1.0 - smoothstep(0.055, 0.095, abs(rx + 0.19));
    float lineCenterR = 1.0 - smoothstep(0.055, 0.095, abs(rx - 0.19));
    float centerYellow = clamp(lineCenterL + lineCenterR, 0.0, 1.0);
    float edgeWhite = 1.0 - smoothstep(0.075, 0.125, abs(abs(rx) - 6.15));
    // Slight wear break-up on road markings when procedural noise is active
    float paintWear = uEnableNoise > 0.5 ? (0.76 + 0.24 * fineGrain) : 1.0;

    albedo = mix(albedo, vec3(0.95, 0.72, 0.12) * paintWear, centerYellow * (0.94 - wetness * 0.12));
    albedo = mix(albedo, vec3(0.88, 0.86, 0.84) * paintWear, edgeWhite * 0.85);

    // 4. Ambient Occlusion: Darken cliff base (left) & steel guardrail base (right)
    float ao = 1.0;
    if (uEnableAO > 0.5) {
      float edgeLeftAO = smoothstep(-7.4, -4.4, rx);
      float edgeRightAO = smoothstep(7.4, 4.8, rx);
      ao = 0.36 + 0.64 * (edgeLeftAO * edgeRightAO);
    }

    // 5. Direct warm low-sun lighting with glare-free specular sheen on wet puddles
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 N = normalize(vec3(
      (uEnableNoise > 0.5 ? (fineGrain - 0.5) * (0.08 - wetness * 0.068) : 0.0),
      1.0,
      (uEnableNoise > 0.5 ? (microGrain - 0.5) * (0.07 - wetness * 0.058) : 0.0)
    ));
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + viewDir);
    float ndl = max(dot(N, L), 0.0);
    float specPow = mix(14.0, 160.0, 1.0 - roughness);
    float spec = min(0.30, pow(max(dot(N, H), 0.0), specPow) * mix(0.03, 0.30, 1.0 - roughness));

    vec3 sunCol = vec3(0.72, 0.46, 0.28);
    vec3 skyFill = vec3(0.34, 0.28, 0.36);
    vec3 color = albedo * (skyFill * 0.88 + sunCol * ndl * 0.72) * ao;
    color += sunCol * spec * 0.26;

    // Soft dual-tier elongated car shadow along road away from low horizon sun
    if (uEnableShadows > 0.5) {
      vec2 relCar = vec2(vWorldPos.x - uCarPos.x, vWorldPos.z - uCarPos.z);
      vec2 shadOffset = relCar - vec2(-0.65, 2.05);
      float farShadow = 1.0 - smoothstep(0.65, 3.1, length(shadOffset * vec2(0.72, 0.34)));
      float underCore = 1.0 - smoothstep(0.62, 1.48, length(relCar * vec2(0.95, 0.46)));
      color *= mix(1.0, 0.22, max(farShadow * 0.56, underCore * (uEnableAO > 0.5 ? 0.82 : 0.45)));
    }

    // 8. Planar Reflection: Mirror car, taillights, sky & nitro flames on wet puddles!
    if (uEnableReflection > 0.5) {
      float fresnel = pow(1.0 - max(dot(viewDir, N), 0.0), 3.2);
      float reflectMask = clamp(wetness * 0.74 + fresnel * 0.38 * wetness, 0.0, 0.76);

      // Organic ripple distortion strongest near puddle boundaries
      float edgeBand = smoothstep(0.06, 0.42, wetness) * (1.0 - smoothstep(0.62, 0.94, wetness));
      vec2 ripple = vec2(
        (fbm(vec2(rx * 2.5, rz * 0.6)) - 0.5) * (0.015 + edgeBand * 0.028),
        (vnoise(vec2(rx * 3.2, rz * 1.1)) - 0.5) * (0.01 + edgeBand * 0.018)
      );

      if (uHasReflectionTex > 0.5) {
        vec2 screenUv = (vClipPos.xy / vClipPos.w) * 0.5 + 0.5;
        vec2 refUv = clamp(vec2(screenUv.x, 1.0 - screenUv.y) + ripple, 0.002, 0.998);
        vec3 refCol = min(texture2D(tReflection, refUv).rgb, vec3(0.84));
        color = mix(color, refCol * 0.68, reflectMask * 0.64);
      } else {
        vec3 rDir = reflect(-viewDir, N);
        float rh = clamp(rDir.y, 0.0, 1.0);
        vec3 skyRef = mix(vec3(0.48, 0.32, 0.24), vec3(0.20, 0.15, 0.23), smoothstep(0.0, 0.55, rh));
        float sunGlow = pow(max(dot(rDir, L), 0.0), 26.0);
        skyRef += vec3(0.52, 0.30, 0.16) * sunGlow * 0.22;

        // Cobalt car silhouette reflection
        vec2 dCar = vec2(vWorldPos.x - uCarPos.x, vWorldPos.z - (uCarPos.z + 3.2));
        float carRef = exp(-dot(dCar * vec2(0.88, 0.32), dCar * vec2(0.88, 0.32)));
        skyRef = mix(skyRef, vec3(0.06, 0.14, 0.48), carRef * 0.58);

        color = mix(color, skyRef, reflectMask * 0.56);
      }

      // Vertical crimson taillight reflection streaks dancing across wet puddles
      float streakZ = smoothstep(0.5, 2.2, vWorldPos.z - uCarPos.z) * exp(-(vWorldPos.z - (uCarPos.z + 2.4)) * 0.32);
      float tailRefL = exp(-pow(vWorldPos.x - (uCarPos.x - 0.68), 2.0) * 6.5) * streakZ;
      float tailRefR = exp(-pow(vWorldPos.x - (uCarPos.x + 0.68), 2.0) * 6.5) * streakZ;
      color += vec3(0.68, 0.08, 0.08) * (tailRefL + tailRefR) * wetness * 0.42;
    }

    // 11. Subtle warm Nitro Flame bounce light on wet asphalt behind exhausts
    if (uBoost > 0.01) {
      float dxL = vWorldPos.x - (uCarPos.x - 0.56);
      float dxR = vWorldPos.x - (uCarPos.x + 0.56);
      float dz = vWorldPos.z - (uCarPos.z + 3.4);
      float dL = dxL * dxL * 1.25 + dz * dz * 0.16;
      float dR = dxR * dxR * 1.25 + dz * dz * 0.16;
      float glow = (exp(-dL) + exp(-dR)) * uBoost;
      float coreWhite = (exp(-dL * 4.2) + exp(-dR * 4.2)) * uBoost;
      float wetBoost = 0.45 + wetness * 0.55;
      float bloomMult = uEnableBloom > 0.5 ? 0.65 : 0.48;
      color += vec3(0.75, 0.28, 0.05) * glow * wetBoost * bloomMult;
      color += vec3(0.45, 0.38, 0.28) * coreWhite * wetBoost * bloomMult;
    }

    // Soft crimson taillight bounce on asphalt immediately behind rear bumper
    float tZ = vWorldPos.z - (uCarPos.z + 2.8);
    float tX = (vWorldPos.x - uCarPos.x) * 0.65;
    float redGlow = exp(-(tX * tX * 2.4 + tZ * tZ * 0.5));
    color += vec3(0.48, 0.04, 0.06) * redGlow * (0.38 + wetness * 0.3);

    // 9. Atmospheric golden sunset distance fog blending seamlessly into horizon peaks
    if (uEnableFog > 0.5) {
      float fogDist = length(cameraPosition - vWorldPos);
      float fogFactor = 1.0 - exp(-pow(fogDist * 0.0046, 1.55));
      vec3 fogColor = vec3(0.52, 0.36, 0.26);
      color = mix(color, fogColor, clamp(fogFactor, 0.0, 0.78));
    }

    gl_FragColor = vec4(color, 1.0);
  }
`;

export const VOLUMETRIC_FOG_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const VOLUMETRIC_FOG_FRAG = `
  varying vec2 vUv;
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  void main() {
    // Soft feathered elliptical mist sheet drifting gently between mountains
    vec2 centered = vUv - 0.5;
    float dist = length(centered * vec2(1.4, 2.2));
    float mask = smoothstep(0.9, 0.1, dist);
    float wave = 0.72 + 0.28 * sin(vUv.x * 6.0 + uTime * 0.16) * cos(vUv.y * 4.0 - uTime * 0.11);
    float verticalFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
    gl_FragColor = vec4(uColor, mask * wave * verticalFade * uOpacity);
  }
`;

/**
 * Custom radial speed motion blur shader:
 * Keeps the central region (where the player's sports car sits) razor-sharp,
 * while streaking road lines, cliff walls, and guardrails radially as speed & nitro rise.
 */
export const MOTION_BLUR_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uStrength: { value: 0.0 },
    uCenter: { value: { x: 0.5, y: 0.28 } },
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
      if (uStrength < 0.0005) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      vec2 dir = vUv - uCenter;
      float dist = length(dir);
      // Dead-zone mask keeps the hypercar silhouette super sharp while edges rush past!
      float edgeMask = smoothstep(0.14, 0.62, dist);
      vec2 stepUv = dir * uStrength * edgeMask;

      vec3 acc = vec3(0.0);
      const int SAMPLES = 8;
      for (int i = 0; i < SAMPLES; i++) {
        float t = float(i) / float(SAMPLES - 1) - 0.5;
        vec2 sampleUv = clamp(vUv + stepUv * t, 0.001, 0.999);
        acc += texture2D(tDiffuse, sampleUv).rgb;
      }

      gl_FragColor = vec4(acc / float(SAMPLES), 1.0);
    }
  `,
};
