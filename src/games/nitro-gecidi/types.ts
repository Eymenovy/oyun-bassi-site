export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsToggles {
  proceduralNoise: boolean;
  normalMapping: boolean;
  roughnessMap: boolean;
  ambientOcclusion: boolean;
  softShadows: boolean;
  clearcoat: boolean;
  planarReflection: boolean;
  volumetricFog: boolean;
  motionBlur: boolean;
  emissiveBloom: boolean;
  acesToneMapping: boolean;
}

export const DEFAULT_GRAPHICS_TOGGLES: GraphicsToggles = {
  proceduralNoise: true,
  normalMapping: true,
  roughnessMap: true,
  ambientOcclusion: true,
  softShadows: true,
  clearcoat: true,
  planarReflection: true,
  volumetricFog: true,
  motionBlur: true,
  emissiveBloom: true,
  acesToneMapping: true,
};

export interface HudSnapshot {
  phase: 'title' | 'playing' | 'paused' | 'crashed';
  speedKmh: number;
  nitro: number; // 0..100
  isBoosting: boolean;
  distanceM: number;
  score: number;
  bestScore: number;
  overtakes: number;
  nearMisses: number;
  position: number; // 1..4
  elapsedSec: number;
}

export const GRAPHICS_FEATURE_LABELS: {
  key: keyof GraphicsToggles;
  num: string;
  label: string;
  detail: string;
}[] = [
  { key: 'proceduralNoise', num: '01', label: 'Procedural Noise', detail: 'Zemine sabit asfalt taneleri ve aşınma' },
  { key: 'normalMapping', num: '02', label: 'Normal Mapping', detail: 'Kaya çatlaklarında ışığa bağlı kabartma' },
  { key: 'roughnessMap', num: '03', label: 'Roughness Map', detail: 'Parlak su birikintileri ve mat asfalt' },
  { key: 'ambientOcclusion', num: '04', label: 'Ambient Occlusion', detail: 'Bariyer dipleri ve tekerlek altı karartma' },
  { key: 'softShadows', num: '05', label: 'Soft Shadows', detail: 'Ufka inen güneşten yumuşak gölge' },
  { key: 'clearcoat', num: '07', label: 'Clearcoat', detail: 'Kaportada gezinen vernik yansıması' },
  { key: 'planarReflection', num: '08', label: 'Planar Reflection', detail: 'Islak yolda araç ve stop yansıması' },
  { key: 'volumetricFog', num: '09', label: 'Volumetric Fog', detail: 'Dağların arasında katmanlı gün batımı sisi' },
  { key: 'motionBlur', num: '10', label: 'Motion Blur', detail: 'Hızla uzayan kenar çizgileri ve bariyerler' },
  { key: 'emissiveBloom', num: '11', label: 'Emissive Bloom', detail: 'Beyaz-turuncu nitro alevi ve parlama' },
  { key: 'acesToneMapping', num: '12', label: 'ACES Tone Mapping', detail: 'Dengeli güneş ışığı ve gölge detayı' },
];
