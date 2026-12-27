import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  RotateCw,
  Smartphone,
  AlertTriangle,
} from 'lucide-react';
import type { GameEntry, StoredGameBundle } from '../types/game';
import { buildPlayableBundleUrl } from '../lib/gameBundle';

interface GamePlayerProps {
  game: GameEntry;
  bundle: StoredGameBundle;
  onClose: () => void;
  onOpenUploader: () => void;
}

export function GamePlayer({ game, bundle, onClose, onOpenUploader }: GamePlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [frameUrl, setFrameUrl] = useState<string | null>(null);
  const [frameKey, setFrameKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [showRotateHint, setShowRotateHint] = useState(false);

  // Build isolated Blob URL bundle with rewritten ES module imports
  useEffect(() => {
    let revokeFn: (() => void) | null = null;
    try {
      const built = buildPlayableBundleUrl(bundle);
      setFrameUrl(built.url);
      setBuildError(null);
      revokeFn = built.revokeAll;
    } catch (err) {
      setBuildError(err instanceof Error ? err.message : 'Oyun paketi başlatılamadı.');
      setFrameUrl(null);
    }

    return () => {
      if (revokeFn) revokeFn();
    };
  }, [bundle, frameKey]);

  // Monitor fullscreen state & escape key
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Show gentle mobile portrait hint for landscape games (e.g. Nitro Geçidi)
  useEffect(() => {
    const checkOrientation = () => {
      if (game.orientation === 'landscape' && window.innerWidth < 768 && window.innerHeight > window.innerWidth) {
        setShowRotateHint(true);
      } else {
        setShowRotateHint(false);
      }
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, [game.orientation]);

  // Lock page scroll while game is active
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
        // Try locking landscape on supported mobile browsers for landscape games
        if (game.orientation === 'landscape' && 'orientation' in screen) {
          const orient = screen.orientation as ScreenOrientation & {
            lock?: (orientation: string) => Promise<void>;
          };
          orient.lock?.('landscape').catch(() => {});
        }
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked in embedded iframe contexts
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col bg-[#080a0d] text-[#f2f4f7]"
      role="dialog"
      aria-modal="true"
      aria-label={`${game.title} oyun ekranı`}
    >
      {/* Compact player bar */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-3 sm:px-5 h-14 bg-[#0f1318] border-b border-[#222833] pt-safe">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3 rounded-xl bg-[#1a202a] hover:bg-[#252e3c] text-[#f2f4f7] text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Geri Dön</span>
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold truncate">{game.title}</h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setFrameKey((k) => k + 1)}
            aria-label="Oyunu yeniden başlat"
            title="Yeniden başlat"
            className="min-w-[40px] min-h-[40px] rounded-xl text-[#9aa4b2] hover:text-[#f2f4f7] hover:bg-[#1a202a] flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
            title={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
            className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl bg-[#1a202a] hover:bg-[#252e3c] text-[#f2f4f7] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Küçült' : 'Tam Ekran'}</span>
          </button>
        </div>
      </div>

      {/* Landscape recommendation strip on narrow portrait mobile screens */}
      {showRotateHint && (
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2 bg-[#1c1512] border-b border-[#3a261e] text-xs text-[#f5b095]">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 rotate-90 shrink-0 text-[#ff7a47]" />
            <span>En iyi kontrol için telefonunu yatay konuma çevirebilirsin.</span>
          </div>
          <button
            type="button"
            onClick={() => setShowRotateHint(false)}
            className="text-[#f2f4f7] underline whitespace-nowrap cursor-pointer"
          >
            Kapat
          </button>
        </div>
      )}

      {/* Isolated sandboxed game viewport */}
      <div className="relative flex-1 w-full bg-black overflow-hidden">
        {buildError ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto gap-4">
            <AlertTriangle className="w-10 h-10 text-[#ff7a47]" />
            <h3 className="font-display text-xl font-semibold">Oyun dosyaları yüklenemedi</h3>
            <p className="text-sm text-[#9aa4b2]">{buildError}</p>
            <button
              type="button"
              onClick={onOpenUploader}
              className="px-5 py-2.5 rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] text-white text-sm font-semibold cursor-pointer"
            >
              Dosyaları Kontrol Et
            </button>
          </div>
        ) : frameUrl ? (
          <iframe
            key={frameKey}
            src={frameUrl}
            title={game.title}
            sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-modals allow-forms allow-downloads"
            allow="fullscreen; autoplay; gamepad; accelerometer; gyroscope"
            className="w-full h-full border-0 bg-black"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-sm text-[#9aa4b2]">
            Oyun hazırlanıyor…
          </div>
        )}
      </div>
    </div>
  );
}
