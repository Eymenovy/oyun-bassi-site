import coverNitro from '../assets/images/cover_nitro_gecidi_1798384692779.jpg';
import coverDolapta from '../assets/images/cover_dolapta_esnaf_1798384692837.jpg';
import coverMarket from '../assets/images/cover_market_patronu_1798384693689.jpg';
import coverOkul from '../assets/images/cover_okuldan_kacis_1798384694313.jpg';
import coverKat74 from '../assets/images/cover_kat_74_1798384694035.jpg';
import coverDoner from '../assets/images/cover_donerden_kacis_1798384695893.jpg';
import coverCivcivTopu from '../assets/images/cover_civciv_topu_1798392337200.jpg';
import type { GameCategory, GameEntry } from '../types/game';

export const GAME_CATEGORIES: GameCategory[] = [
  'Tümü',
  'Yarış',
  'Simülasyon',
  'Yönetim',
  'Macera',
  'Gerilim',
  'Aksiyon',
  'Beceri',
];

export const INITIAL_GAMES: GameEntry[] = [
  {
    id: 'nitro-gecidi',
    slug: 'nitro-gecidi',
    title: 'Nitro Geçidi',
    category: 'Yarış',
    shortDesc: 'Gün batımı sahil geçidinde 12 gerçekçi grafik efektli 3D WebGL yarış deneyimi.',
    description:
      'Özel 3D WebGL motoruyla geliştirilen yüksek poligonlu kobalt spor otomobil yarışı. Zemine sabit procedural noise asfalt, normal-mapped kaya çatlakları, parlak su birikintisi roughness haritası, bariyer ve tekerlek altı ambient occlusion, yumuşak ufuk gölgeleri, vernikli clearcoat kaporta, gerçek planar reflection, dağlar arası volumetric fog, hız duyarlı motion blur, beyaz-turuncu emissive bloom nitro alevleri ve ACES Filmic tone mapping içerir.',
    coverImage: coverNitro,
    featured: true,
    isNew: true,
    isBuiltIn: true,
    orientation: 'landscape',
    controls: ['W / A / S / D veya Ok Tuşları', 'Shift / Boşluk: Nitro Alevi', 'Mobilde Dokunmatik Direksiyon + NİTRO'],
    preservedFeatures: [
      '01–04. Procedural Noise, Normal, Roughness & AO',
      '05–06. Yumuşak gölgeler & yüksek poligon spor araç',
      '07–08. Clearcoat vernik & ıslak yolda planar reflection',
      '09–10. Volumetric fog & hız duyarlı motion blur',
      '11–12. Emissive bloom nitro & ACES tone mapping',
      'Motor sesleri, rakip araçlar & 12 Efekt ayar paneli',
    ],
    requiredFiles: [
      { name: 'play.mjs', role: 'Ana oyun akışı ve kontroller' },
      { name: 'race.mjs', role: 'Yarış fiziği, tur ve rakip mantığı' },
      { name: 'gl.mjs', role: 'WebGL bağlamı ve çizim hattı' },
      { name: 'light.mjs', role: 'Sahne ışıklandırma sistemi' },
      { name: 'engine.mjs', role: 'Motor simülasyonu ve sesler' },
      { name: 'mesh.mjs', role: '3D araç ve pist geometrileri' },
      { name: 'shaders.mjs', role: 'GLSL gölgelendirici kodları' },
      { name: 'style.css', role: 'Arayüz, HUD ve mobil stil dosyası' },
      { name: 'index.html', role: 'Nitro Geçidi HTML giriş dosyası', pattern: '.html' },
    ],
    staticPath: './games/nitro-gecidi/index.html',
    addedAt: 1735300700000,
  },
  {
    id: 'dolapta-esnaf',
    slug: 'dolapta-esnaf',
    title: 'Dolapta Esnaf',
    category: 'Simülasyon',
    shortDesc: 'Mahalle bakkalında siparişleri hızlıca yetiştir, rafları doldur ve kombo rekoru kır.',
    description:
      'Sıcak mahalle dükkânında 75 saniyelik vardiya boyunca müşterilerin çay, simit, süt, ekmek ve gazete siparişlerini tek dokunuşla yetiştir. Tükenen rafları yenile, sabır çubuğu dolmadan teslim et ve art arda kombolarla yüksek ciro yap.',
    coverImage: coverDolapta,
    featured: true,
    isNew: true,
    isBuiltIn: true,
    orientation: 'any',
    controls: ['Fare veya Dokunmatik Seçim', 'Raf Yenileme ve Hızlı Sipariş'],
    preservedFeatures: [
      'Canlı müşteri sabır ve kombo sistemi',
      'Raf stok takibi ve hızlı yenileme',
      'En yüksek ciro kaydı (LocalStorage)',
    ],
    requiredFiles: [
      { name: 'index.html', role: 'Oyun HTML giriş dosyası', pattern: '.html' },
    ],
    staticPath: './games/dolapta-esnaf/index.html',
    addedAt: 1735300600000,
  },
  {
    id: 'market-patronu',
    slug: 'market-patronu',
    title: 'Market Patronu',
    category: 'Yönetim',
    shortDesc: '4 reyonlu süpermarkette fiyat, stok ve ekip dengesiyle kasanı büyüt.',
    description:
      'Manav, fırın, süt ürünleri ve içecek reyonlarını yöneterek kendi market zincirini kur. Fiyatları ayarla, raf kapasitelerini genişlet, personel işe al ve otomatik stok takviyesiyle günlük cironu zirveye taşı.',
    coverImage: coverMarket,
    featured: false,
    isNew: true,
    isBuiltIn: true,
    orientation: 'any',
    controls: ['Fare veya Dokunmatik Kontrol', 'Fiyat, Stok ve Ekip Yönetimi'],
    preservedFeatures: [
      'Dinamik fiyat ve müşteri memnuniyeti',
      '4 reyon genişletme ve personel sistemi',
      'En yüksek kasa kaydı (LocalStorage)',
    ],
    requiredFiles: [
      { name: 'index.html', role: 'Oyun HTML giriş dosyası', pattern: '.html' },
    ],
    staticPath: './games/market-patronu/index.html',
    addedAt: 1735300500000,
  },
  {
    id: 'okuldan-kacis',
    slug: 'okuldan-kacis',
    title: 'Okuldan Kaçış',
    category: 'Macera',
    shortDesc: 'Nöbetçi öğretmen fenerinden gizlen, 3 altın anahtarı topla ve çıkışa ulaş.',
    description:
      'Gün batımı okul koridorlarında dolap ve sıraların arkasına saklanarak devriye gezen nöbetçilerin görüş açısından kaç. Her katta 3 altın anahtarı toplayıp yeşil çıkış kapısını aç ve daha hızlı katlara ilerle.',
    coverImage: coverOkul,
    featured: false,
    isNew: false,
    isBuiltIn: true,
    orientation: 'landscape',
    controls: ['W / A / S / D veya Ok Tuşları', 'Mobilde Dokunmatik Yön Tuşları'],
    preservedFeatures: [
      'Gerçek görüş açısı ve engel gölgeleri',
      '3 farklı kat planı ve artan hız',
      'En iyi kat ve süre kaydı (LocalStorage)',
    ],
    requiredFiles: [
      { name: 'index.html', role: 'Oyun HTML giriş dosyası', pattern: '.html' },
    ],
    staticPath: './games/okuldan-kacis/index.html',
    addedAt: 1735300400000,
  },
  {
    id: 'kat-74',
    slug: 'kat-74',
    title: 'Kat 74',
    category: 'Gerilim',
    shortDesc: 'Sessiz gökdelen lobisindeki anomalileri fark et ve Kat 0’a inmeye çalış.',
    description:
      'Gece yarısı 74. kat asansör lobisini el fenerinle incele. İlk kat tamamen normaldir; sonraki katlarda tuhaf bir değişiklik görürsen geri dön, her şey temizse devam et. 7 doğru kararla lobiye ulaş.',
    coverImage: coverKat74,
    featured: true,
    isNew: false,
    isBuiltIn: true,
    orientation: 'landscape',
    controls: ['Fare / Dokunmatik: Fener Işığı', 'Anomali Var / Koridor Temiz Seçimi'],
    preservedFeatures: [
      '10 farklı gerilim anomalisi havuzu',
      'İnteraktif fener ışığı ve atmosfer',
      'En düşük kat ve kaçış kaydı (LocalStorage)',
    ],
    requiredFiles: [
      { name: 'index.html', role: 'Oyun HTML giriş dosyası', pattern: '.html' },
    ],
    staticPath: './games/kat-74/index.html',
    addedAt: 1735300300000,
  },
  {
    id: 'donerden-kac',
    slug: 'donerden-kac',
    title: 'Dönerden Kaç',
    category: 'Aksiyon',
    shortDesc: 'Gece pazarında döner şişleri ve mangal arabalarından sıyrıl, ayran kalkanını kap.',
    description:
      'Işıklı gece pazarında 3 şerit boyunca hızlanan refleks oyunu. Dev döner şişlerinden ve mangallardan kaç, alçak biber kasalarının üstünden zıpla. Lavaş toplayarak kombo yap, Ayran kaparak kalkan kazan.',
    coverImage: coverDoner,
    featured: false,
    isNew: true,
    isBuiltIn: true,
    orientation: 'any',
    controls: ['A / D veya Ok Tuşları · Kaydırma', 'Boşluk / W / Yukarı: Zıplama'],
    preservedFeatures: [
      'Ayran kalkanı ve Lavaş kombo sistemi',
      'Zıplanabilir engeller ve hızlanma',
      'Yüksek skor kaydı (LocalStorage)',
    ],
    requiredFiles: [
      { name: 'index.html', role: 'Oyun HTML giriş dosyası', pattern: '.html' },
    ],
    staticPath: './games/donerden-kac/index.html',
    addedAt: 1735300200000,
  },
  {
    id: 'zirve',
    slug: 'zirve',
    title: 'Zirve',
    category: 'Beceri',
    shortDesc: 'Taş, buz ve yaylı platformlardan sekerek yıldızlı zirveye tırman.',
    description:
      'Gün batımından yıldızlı gece gökyüzüne uzanan hassas dikey tırmanış oyunu. Kırılan buz raflarına, hareketli sarı teleferiklere ve yüksek fırlatan yeşil yaylara dikkat et. 80 metreden sonra sert dağ rüzgarı başlar.',
    featured: false,
    isNew: false,
    isBuiltIn: true,
    orientation: 'any',
    controls: ['A / D veya Ok Tuşları', 'Dokunmatik Sol / Sağ veya Sürükleme'],
    preservedFeatures: [
      'Yüksekliğe göre değişen gökyüzü ve rüzgar',
      'Kaya, buz, teleferik ve yaylı platformlar',
      'Zirve rekoru kaydı (LocalStorage)',
    ],
    requiredFiles: [
      { name: 'index.html', role: 'Oyun HTML giriş dosyası', pattern: '.html' },
    ],
    staticPath: './games/zirve/index.html',
    addedAt: 1735300100000,
  },
  {
    id: 'civciv-topu',
    slug: 'civciv-topu',
    title: 'Civciv Topu',
    category: 'Aksiyon',
    shortDesc: 'Gözlüklü civcivi fırlat, renkli tuğlaları kır ve altın yumurta güçlerini yakala.',
    description:
      'Güneşli çayırların üzerinde geçen neşeli tuğla kırma oyunu. Aviator gözlüklü civcivi ahşap sepetinle yönlendir, 6 farklı bölümdeki renkli blokları parçala ve altın yumurtalardan düşen 3x Çoklu Civciv, Geniş Sepet, Altın Alev ve Ekstra Can güçlerini topla.',
    coverImage: coverCivcivTopu,
    featured: true,
    isNew: true,
    isBuiltIn: true,
    orientation: 'any',
    controls: ['Fare veya Parmağını Sürükle', 'A / D veya Ok Tuşları · Boşluk: Fırlat'],
    preservedFeatures: [
      '6 farklı bölüm ve artan hız dengesi',
      'Altın yumurta güçlendirmeleri ve kombo',
      'En yüksek skor ve bölüm kaydı (LocalStorage)',
    ],
    requiredFiles: [
      { name: 'index.html', role: 'Oyun HTML giriş dosyası', pattern: '.html' },
    ],
    staticPath: './games/civciv-topu/index.html',
    addedAt: 1735300800000,
  },
];
