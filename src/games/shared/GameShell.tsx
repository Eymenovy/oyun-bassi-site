import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import { sfx } from './sfx';

interface GameShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  rightSlot?: ReactNode;
  children: ReactNode;
}

/**
 * Consistent isolated fullscreen game shell shared across built-in Oyun Bassı games.
 */
export function GameShell({ title, subtitle, onClose, rightSlot, children }: GameShellProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [muted, setMuted] = useState(sfx.isMuted());
  const [isFs, setIsFs] = useState(false);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onFs = () => setIsFs(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    sfx.setMuted(next);
  };

  const toggleFs = async () => {
    try {
      if (!document.fullscreenElement && hostRef.current) {
        await hostRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted inside nested iframes
    }
  };

  return (
    <div
      ref={hostRef}
      className="fixed inset-0 z-50 flex flex-col bg-[#090b0f] text-[#f2f4f7] select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <header className="shrink-0 h-14 px-3 sm:px-5 flex items-center justify-between gap-3 bg-[#10141b] border-b border-[#222833] pt-safe">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3 rounded-xl bg-[#1a202b] hover:bg-[#252d3c] text-xs sm:text-sm font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Geri Dön</span>
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold truncate leading-tight">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11px] text-[#9aa4b2] truncate hidden sm:block leading-tight">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {rightSlot}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
            className="min-w-[38px] min-h-[38px] rounded-xl bg-[#1a202b] hover:bg-[#252d3c] flex items-center justify-center cursor-pointer transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#f87171]" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={toggleFs}
            aria-label={isFs ? 'Tam ekrandan çık' : 'Tam ekran'}
            className="min-w-[38px] min-h-[38px] rounded-xl bg-[#1a202b] hover:bg-[#252d3c] flex items-center justify-center cursor-pointer transition-colors"
          >
            {isFs ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <div className="relative flex-1 overflow-y-auto overflow-x-hidden flex flex-col">
        {children}
      </div>
    </div>
  );
}
