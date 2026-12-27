import {
  Heart,
  Play,
  Compass,
  Ghost,
  ShoppingCart,
  Store,
  Flame,
  Gauge,
  Mountain,
  Gamepad2,
} from 'lucide-react';
import type { BundleSummary, GameCategory, GameEntry } from '../types/game';
import { GameCover } from './GameCover';

interface GameCardProps {
  game: GameEntry;
  bundle?: BundleSummary;
  isFavorite: boolean;
  lastPlayedLabel?: string;
  onToggleFavorite: (gameId: string) => void;
  onOpenDetail: (game: GameEntry) => void;
  onQuickPlay: (game: GameEntry) => void;
}

function CategoryIcon({ category }: { category: GameCategory }) {
  const cls = 'w-3.5 h-3.5 shrink-0 text-[#d97706]';
  switch (category) {
    case 'Yarış':
      return <Gauge className={cls} />;
    case 'Simülasyon':
      return <Store className={cls} />;
    case 'Yönetim':
      return <ShoppingCart className={cls} />;
    case 'Macera':
      return <Compass className={cls} />;
    case 'Gerilim':
      return <Ghost className={cls} />;
    case 'Aksiyon':
      return <Flame className={cls} />;
    case 'Beceri':
      return <Mountain className={cls} />;
    default:
      return <Gamepad2 className={cls} />;
  }
}

export function GameCard({
  game,
  isFavorite,
  lastPlayedLabel,
  onToggleFavorite,
  onQuickPlay,
}: GameCardProps) {
  return (
    <article className="group flex flex-col bg-white border-2 border-[#f2e4b8] rounded-2xl overflow-hidden transition-all duration-200 hover:border-[#facc15] hover:-translate-y-1 shadow-[0_6px_18px_rgba(234,179,8,0.08)] hover:shadow-[0_14px_28px_rgba(234,179,8,0.18)]">
      {/* Vivid, zero-washout rounded artwork */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#fef9e7]">
        <button
          type="button"
          onClick={() => onQuickPlay(game)}
          className="block w-full h-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#facc15] focus-visible:ring-inset cursor-pointer"
          aria-label={`${game.title} oyununu başlat`}
        >
          <GameCover game={game} className="w-full h-full" />
        </button>

        {/* Clean circular white-glass favorite heart */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(game.id);
          }}
          aria-label={isFavorite ? `${game.title} favorilerden çıkar` : `${game.title} favorilere ekle`}
          aria-pressed={isFavorite}
          className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-md border transition-all duration-150 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#facc15] shadow-sm ${
            isFavorite
              ? 'bg-[#ffe4e6] border-[#fb7185] text-[#e11d48]'
              : 'bg-white/90 border-white text-[#4b5563] hover:bg-white hover:text-[#e11d48]'
          }`}
        >
          <Heart className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} strokeWidth={2.2} />
        </button>
      </div>

      {/* Crisp white compact footer */}
      <div className="px-3.5 py-3 flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => onQuickPlay(game)}
          className="min-w-0 text-left flex-1 cursor-pointer focus-visible:outline-none"
        >
          <h3 className="font-display text-[15px] font-bold text-[#1f242d] truncate leading-tight group-hover:text-[#b45309] transition-colors">
            {game.title}
          </h3>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-[#64748b] truncate">
            <CategoryIcon category={game.category} />
            <span className="truncate">{game.category}</span>
            {lastPlayedLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums shrink-0">{lastPlayedLabel}</span>
              </>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onQuickPlay(game)}
          aria-label={`${game.title} oyna`}
          className="w-9 h-9 rounded-full bg-[#fef08a] text-[#1f1907] border border-[#facc15] group-hover:bg-[#facc15] flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer active:scale-95"
        >
          <Play className="w-3.5 h-3.5 translate-x-[1px]" fill="currentColor" />
        </button>
      </div>
    </article>
  );
}
