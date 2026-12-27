import { useEffect, useState } from 'react';
import { Heart, Play } from 'lucide-react';
import type { GameEntry } from '../types/game';
import { GameCover } from './GameCover';
import { CivcivMini, CivcivPeeking } from './CivcivDecor';

interface HeroCarouselProps {
  slides: GameEntry[];
  favorites: string[];
  onPlay: (game: GameEntry) => void;
  onToggleFavorite: (gameId: string) => void;
}

const SLIDE_TAGLINES: Record<string, string> = {
  'nitro-gecidi': 'Islak virajlarda rakiplerini geç, düzlükte nitroyu ateşle!',
  'dolapta-esnaf': 'Sıcak mahalle dükkânında siparişleri yetiştir, rekor ciro yap!',
  'market-patronu': 'Reyonları yönet, fiyatları dengele ve marketini büyüt!',
  'okuldan-kacis': 'Nöbetçi ışığından gizlen, 3 altın anahtarı toplayıp kaç!',
  'kat-74': 'Karanlık lobideki anomalileri fark et ve Kat 0’a ulaş!',
  'donerden-kac': 'Gece pazarında döner şişlerinden sıyrıl, ayran kalkanını kap!',
  zirve: 'Taş, buz ve yaylı platformlardan sekerek yıldızlı zirveye tırman!',
};

function HeroWordmark({ game }: { game: GameEntry }) {
  if (game.slug === 'nitro-gecidi') {
    return (
      <div className="select-none space-y-1" aria-label={game.title}>
        <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.75rem] font-extrabold italic tracking-tight text-[#111827] leading-[0.88]">
          NİTRO
        </h1>
        <div className="flex items-center gap-2 pt-0.5">
          <div className="flex items-center gap-1" aria-hidden="true">
            <span className="w-1.5 h-5 sm:h-6 bg-gradient-to-b from-[#facc15] to-[#ea580c] -skew-x-[18deg] rounded-[1px]" />
            <span className="w-1.5 h-5 sm:h-6 bg-gradient-to-b from-[#facc15] to-[#ea580c] -skew-x-[18deg] rounded-[1px]" />
            <span className="w-1.5 h-5 sm:h-6 bg-gradient-to-b from-[#facc15] to-[#ea580c] -skew-x-[18deg] rounded-[1px]" />
          </div>
          <span className="font-display text-2xl sm:text-3xl font-extrabold italic tracking-[0.04em] bg-gradient-to-r from-[#ea580c] via-[#f59e0b] to-[#ea580c] bg-clip-text text-transparent leading-none">
            GEÇİDİ
          </span>
          <div className="flex items-center gap-1" aria-hidden="true">
            <span className="w-1.5 h-5 sm:h-6 bg-gradient-to-b from-[#facc15] to-[#ea580c] -skew-x-[18deg] rounded-[1px]" />
            <span className="w-1.5 h-5 sm:h-6 bg-gradient-to-b from-[#facc15] to-[#ea580c] -skew-x-[18deg] rounded-[1px]" />
            <span className="w-1.5 h-5 sm:h-6 bg-gradient-to-b from-[#facc15] to-[#ea580c] -skew-x-[18deg] rounded-[1px]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <h1 className="font-display text-3xl sm:text-4xl lg:text-[3.35rem] font-extrabold italic tracking-tight text-[#111827] uppercase leading-[0.95]">
      {game.title}
    </h1>
  );
}

export function HeroCarousel({ slides, favorites, onPlay, onToggleFavorite }: HeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeIndex = activeIndex % Math.max(1, slides.length);
  const activeGame = slides[safeIndex];

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const id = window.setInterval(() => {
      setActiveIndex((i) => (i + 1) % slides.length);
    }, 7000);
    return () => window.clearInterval(id);
  }, [paused, slides.length]);

  if (!activeGame) return null;
  const isFav = favorites.includes(activeGame.id);
  const tagline = SLIDE_TAGLINES[activeGame.slug] ?? activeGame.shortDesc;

  return (
    <section
      aria-label="Öne çıkan oyunlar"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative pt-8"
    >
      {/* Cute peeking chick resting on top of the hero card */}
      <div className="pointer-events-none absolute top-0 left-8 sm:left-14 z-20 chick-bob">
        <CivcivPeeking className="w-20 h-14 sm:w-24 sm:h-16 drop-shadow-sm" />
      </div>

      {/* Split white + 100% unobstructed vivid artwork banner */}
      <div className="relative rounded-[28px] overflow-hidden bg-white border-2 border-[#f2e2ad] shadow-[0_18px_46px_rgba(234,179,8,0.14)] grid grid-cols-1 lg:grid-cols-12 min-h-[340px] lg:min-h-[395px]">
        {/* Crisp right-side FULL-BRIGHTNESS, ZERO-OVERLAY artwork (shows on top on mobile) */}
        <div className="relative order-1 lg:order-2 lg:col-span-7 aspect-[16/10] lg:aspect-auto w-full h-full overflow-hidden bg-[#fef9e7]">
          <GameCover
            key={activeGame.id}
            game={activeGame}
            eager
            className="w-full h-full"
          />
        </div>

        {/* Clean sunlit white left panel */}
        <div className="relative order-2 lg:order-1 lg:col-span-5 flex flex-col justify-center px-6 sm:px-9 lg:px-10 py-7 lg:py-10 bg-gradient-to-br from-white via-[#fffdf4] to-[#fef9c3]/55 space-y-4">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold tracking-[0.14em] uppercase text-[#d97706]">
            <CivcivMini className="w-5 h-5" />
            <span>Öne Çıkan</span>
          </div>

          <HeroWordmark game={activeGame} />

          <p className="text-sm sm:text-[15px] text-[#4b5563] leading-relaxed max-w-sm">
            {tagline}
          </p>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onPlay(activeGame)}
              className="min-h-[48px] px-7 rounded-2xl bg-[#facc15] hover:bg-[#fde047] text-[#1f1907] text-sm font-extrabold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98] shadow-[0_6px_18px_rgba(234,179,8,0.34)] border border-[#eab308]"
            >
              <Play className="w-4 h-4" fill="currentColor" />
              <span>Hemen oyna</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(activeGame.id)}
              aria-label={isFav ? `${activeGame.title} favorilerden çıkar` : `${activeGame.title} favorilere ekle`}
              aria-pressed={isFav}
              className={`w-12 h-12 rounded-2xl border-2 flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
                isFav
                  ? 'bg-[#ffe4e6] border-[#fb7185] text-[#e11d48]'
                  : 'bg-white border-[#efe1b3] text-[#4b5563] hover:border-[#facc15] hover:text-[#d97706]'
              }`}
            >
              <Heart className="w-5 h-5" fill={isFav ? 'currentColor' : 'none'} strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom pagination dots below card so they never obscure art */}
      {slides.length > 1 && (
        <div
          className="flex items-center justify-center gap-2 pt-4"
          role="tablist"
          aria-label="Öne çıkan slaytlar"
        >
          {slides.map((slide, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`${slide.title} slaytına git`}
                onClick={() => setActiveIndex(idx)}
                className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
                  active ? 'w-7 bg-[#f59e0b]' : 'w-2 bg-[#e8d69a] hover:bg-[#facc15]'
                }`}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
