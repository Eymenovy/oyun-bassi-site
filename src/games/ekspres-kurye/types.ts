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
  cascadedShadows: boolean;
  waterSim: boolean;
  volumetricSmoke: boolean;
  heatHaze: boolean;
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
  cascadedShadows: true,
  waterSim: true,
  volumetricSmoke: true,
  heatHaze: true,
};

export interface PaintSwatch {
  id: string;
  label: string;
  color: number;
  sheenColor: number;
  hex: string;
  price: number;
}

export const BIKE_PAINTS: PaintSwatch[] = [
  { id: 'emerald', label: 'Zümrüt', color: 0x0f766e, sheenColor: 0xc2703a, hex: '#14856f', price: 0 },
  { id: 'copper', label: 'Bakır', color: 0xa6461f, sheenColor: 0xf59e0b, hex: '#c25a2b', price: 250 },
  { id: 'cobalt', label: 'Kobalt', color: 0x1d4ed8, sheenColor: 0x38bdf8, hex: '#2563eb', price: 350 },
  { id: 'amber', label: 'Amber', color: 0xb97c10, sheenColor: 0xfde047, hex: '#d9981e', price: 400 },
  { id: 'crimson', label: 'Kızıl', color: 0x991b1b, sheenColor: 0xf87171, hex: '#b91c1c', price: 500 },
  { id: 'obsidian', label: 'Siyah', color: 0x181c24, sheenColor: 0x94a3b8, hex: '#262d38', price: 600 },
];

export interface RimSwatch {
  id: string;
  label: string;
  color: number;
  hex: string;
  price: number;
}

export const RIM_COLORS: RimSwatch[] = [
  { id: 'silver', label: 'Gümüş', color: 0xd0d7e2, hex: '#d0d7e2', price: 0 },
  { id: 'gold', label: 'Altın', color: 0xd9a430, hex: '#d9a430', price: 300 },
  { id: 'bronze', label: 'Bronz', color: 0x8c5a32, hex: '#8c5a32', price: 350 },
  { id: 'matte', label: 'Siyah', color: 0x222730, hex: '#222730', price: 250 },
];

export interface GarageSaveData {
  cash: number;
  bestScore: number;
  totalDeliveries: number;
  ownedPaints: string[];
  selectedPaint: string;
  ownedRims: string[];
  selectedRim: string;
  engineLevel: number; // 1..4
  nitroLevel: number; // 1..4
  handlingLevel: number; // 1..4
  boxLevel: number; // 1..3
}

export const DEFAULT_GARAGE_SAVE: GarageSaveData = {
  cash: 150,
  bestScore: 0,
  totalDeliveries: 0,
  ownedPaints: ['emerald'],
  selectedPaint: 'emerald',
  ownedRims: ['silver'],
  selectedRim: 'silver',
  engineLevel: 1,
  nitroLevel: 1,
  handlingLevel: 1,
  boxLevel: 1,
};

export interface HouseTargetInfo {
  id: number;
  address: string;
  reward: number;
  distanceM: number;
  orderLabel: string;
}

export interface CourierHudSnapshot {
  phase: 'title' | 'playing' | 'garage';
  speedKmh: number;
  nitro: number;
  isBoosting: boolean;
  cash: number;
  score: number;
  bestScore: number;
  deliveries: number;
  combo: number;
  activeHouse: HouseTargetInfo | null;
  nearGarage: boolean;
  inPuddle: boolean;
}

export const COURIER_FX_LABELS: {
  key: keyof GraphicsToggles;
  num: string;
  label: string;
  detail: string;
}[] = [
  { key: 'proceduralNoise', num: '01', label: 'İşlemsel Gürültü', detail: 'Zemine sabit asfalt taneleri ve çatlak izleri' },
  { key: 'normalMapping', num: '02', label: 'Normal Eşleme', detail: 'Kaya ve duvar çatlaklarında ışığa göre derinlik' },
  { key: 'roughnessMap', num: '03', label: 'Pürüzlülük Haritası', detail: 'Su birikintileri ayna gibi parlak, kuru yol mat' },
  { key: 'ambientOcclusion', num: '04', label: 'Ortam Gölgelemesi', detail: 'Bariyer, kaldırım dipleri ve tekerlek altı karartma' },
  { key: 'softShadows', num: '05', label: 'Yumuşak Yönlü Gölgeler', detail: 'Ufuktaki güneşten uzayan yumuşak gölgeler' },
  { key: 'clearcoat', num: '07', label: 'Şeffaf Kaplama', detail: '3D metalik vernik boyada gezinen canlı ışık' },
  { key: 'planarReflection', num: '08', label: 'Düzlemsel Yansıma', detail: 'Islak yolda araç ve kırmızı stop yansımaları' },
  { key: 'volumetricFog', num: '09', label: 'Hacimsel Sis', detail: 'Tepeler arasında katmanlı ince gün batımı sisi' },
  { key: 'motionBlur', num: '10', label: 'Hareket Bulanıklığı', detail: 'Araç netken uzayan yol çizgileri ve çevre' },
  { key: 'emissiveBloom', num: '11', label: 'Emisyonlu Çiçeklenme', detail: 'Beyaz çekirdekli sıcak turuncu nitro parlaması' },
  { key: 'acesToneMapping', num: '12', label: 'ACES Filmik Ton Eşleme', detail: 'Dengeli güneş ışığı ve zengin gölge detayı' },
  { key: 'cascadedShadows', num: '13', label: 'Kademeli Gölgeler', detail: 'Yakın keskin ve uzak yumuşak çift gölge katmanı' },
  { key: 'waterSim', num: '14', label: 'Su Hacmi & Simülasyonu', detail: 'Yağmur halkalı birikintiler ve köpüklü deniz' },
  { key: 'volumetricSmoke', num: '15', label: 'Hacimsel Duman', detail: 'Işıklı egzoz buharı ve su spreyi bulutları' },
  { key: 'heatHaze', num: '16', label: 'Isı Kırılması', detail: 'Egzoz arkasında dalgalanan sıcak hava kırılması' },
];
