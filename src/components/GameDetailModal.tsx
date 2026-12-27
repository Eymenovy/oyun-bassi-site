import { useRef, useState } from 'react';
import {
  X,
  Heart,
  Play,
  FolderUp,
  FileCode2,
  Check,
  AlertCircle,
  Trash2,
  Smartphone,
  Monitor,
  FolderOpen,
} from 'lucide-react';
import type { BundleSummary, GameEntry } from '../types/game';
import { checkRequiredFiles, formatBytes } from '../lib/gameBundle';
import { GameCover } from './GameCover';

interface GameDetailModalProps {
  game: GameEntry;
  bundle?: BundleSummary;
  isFavorite: boolean;
  onClose: () => void;
  onToggleFavorite: (gameId: string) => void;
  onUploadFiles: (gameId: string, files: File[]) => Promise<void>;
  onRemoveBundle: (gameId: string) => Promise<void>;
  onDeleteCustomGame?: (gameId: string) => Promise<void>;
  onLaunch: (game: GameEntry) => void;
}

export function GameDetailModal({
  game,
  bundle,
  isFavorite,
  onClose,
  onToggleFavorite,
  onUploadFiles,
  onRemoveBundle,
  onDeleteCustomGame,
  onLaunch,
}: GameDetailModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileCheck = checkRequiredFiles(game.requiredFiles, bundle?.fileNames ?? []);
  const isReady =
    Boolean(game.isBuiltIn) ||
    Boolean(bundle && bundle.entryHtmlPath && fileCheck.isReady);

  const handleFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setIsBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await onUploadFiles(game.id, arr);
      setSuccessMsg(`${arr.length} dosya eklendi ve kaydedildi.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Dosyalar yüklenemedi.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemove = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await onRemoveBundle(game.id);
      setSuccessMsg('Bağlı oyun dosyaları temizlendi.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Dosyalar temizlenemedi.');
    } finally {
      setIsBusy(false);
    }
  };

  const orientationLabel =
    game.orientation === 'landscape'
      ? 'Yatay ekran önerilir'
      : game.orientation === 'portrait'
        ? 'Dikey ekran uyumlu'
        : 'Yatay ve dikey uyumlu';

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[#050608]/80 backdrop-blur-sm p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${game.title} detayları`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-4xl max-h-[92dvh] flex flex-col bg-[#11151b] border border-[#242b37] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl">
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Kapat"
          className="absolute top-3.5 right-3.5 z-10 min-w-[40px] min-h-[40px] rounded-xl bg-[#0b0d10]/80 hover:bg-[#1a202a] text-[#f2f4f7] flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Scrollable body */}
        <div className="overflow-y-auto flex-1">
          {/* Header hero */}
          <div className="relative aspect-[16/8] sm:aspect-[16/6] w-full bg-[#0b0d10]">
            <GameCover game={game} className="w-full h-full" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#11151b] via-[#11151b]/45 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-7 flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#cbd5e1]">
                <span>{game.category}</span>
                <span aria-hidden="true">·</span>
                <span>{orientationLabel}</span>
                <span aria-hidden="true">·</span>
                <span className={isReady ? 'text-[#5cd6a0] font-semibold' : 'text-[#ff9b75]'}>
                  {isReady ? 'Oynamaya hazır' : 'Kaynak dosya bekleniyor'}
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#f2f4f7] tracking-tight">
                {game.title}
              </h2>
            </div>
          </div>

          <div className="p-5 sm:p-7 space-y-7">
            {/* Primary action bar */}
            <div className="flex flex-wrap items-center gap-3">
              {isReady ? (
                <button
                  type="button"
                  onClick={() => onLaunch(game)}
                  className="min-h-[46px] px-7 py-2.5 rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4" fill="currentColor" />
                  Oyunu Başlat
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isBusy}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FolderUp className="w-4 h-4" />
                  Orijinal Dosyaları Yükle
                </button>
              )}

              <button
                type="button"
                onClick={() => onToggleFavorite(game.id)}
                className={`min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 border transition-colors cursor-pointer whitespace-nowrap ${
                  isFavorite
                    ? 'bg-[#2a1914] border-[#ff5c28]/50 text-[#ff9b75]'
                    : 'bg-[#171c24] border-[#262e3c] text-[#d8dee9] hover:text-white hover:border-[#394558]'
                }`}
              >
                <Heart className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
                {isFavorite ? 'Favorilerde' : 'Favorilere Ekle'}
              </button>

              {game.isCustom && onDeleteCustomGame && (
                <button
                  type="button"
                  onClick={() => onDeleteCustomGame(game.id)}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-medium text-[#f87171] hover:bg-[#2a1416] flex items-center gap-2 transition-colors cursor-pointer ml-auto"
                >
                  <Trash2 className="w-4 h-4" />
                  Oyunu Sil
                </button>
              )}
            </div>

            {/* Description & features grid */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-1 border-t border-[#1e2530]">
              <div className="md:col-span-7 space-y-4 pt-5">
                <h3 className="font-display text-lg font-semibold text-[#f2f4f7]">Oyun Hakkında</h3>
                <p className="text-sm sm:text-[15px] text-[#b4bcc8] leading-relaxed">
                  {game.description}
                </p>

                <div className="pt-2 space-y-2">
                  <h4 className="text-sm font-semibold text-[#f2f4f7]">Korunan Özellikler</h4>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm text-[#9aa4b2]">
                    {game.preservedFeatures.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#ff7a47] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="md:col-span-5 space-y-4 pt-5 md:border-l md:border-[#1e2530] md:pl-6">
                <h3 className="font-display text-lg font-semibold text-[#f2f4f7]">Kontroller ve Ekran</h3>
                <ul className="space-y-2 text-sm text-[#b4bcc8]">
                  {game.controls.map((ctrl) => (
                    <li key={ctrl} className="flex items-center gap-2.5">
                      <Monitor className="w-4 h-4 text-[#9aa4b2] shrink-0" />
                      <span>{ctrl}</span>
                    </li>
                  ))}
                  <li className="flex items-center gap-2.5 text-[#9aa4b2]">
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>{orientationLabel}</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Source file importer & Nitro Geçidi checklist */}
            <div className="pt-6 border-t border-[#1e2530] space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-[#f2f4f7]">
                  {game.isBuiltIn ? 'Yerleşik Oyun Motoru (İsteğe Bağlı Harici Dosya)' : 'Orijinal Kaynak Dosyaları'}
                </h3>
                {bundle && (
                  <span className="text-xs font-mono text-[#9aa4b2] tabular-nums">
                    {bundle.fileCount} dosya · {formatBytes(bundle.totalSize)}
                  </span>
                )}
              </div>

              <p className="text-sm text-[#9aa4b2]">
                {game.isBuiltIn
                  ? 'Bu oyun doğrudan Oyun Bassı içine 12 gerçekçi grafik efektiyle yerleşik olarak kuruldu ve hemen oynanabilir. İstersen aşağıdan kendi harici kaynak dosyalarını da bağlayabilirsin.'
                  : <>Bu oyunun orijinal HTML, CSS, JavaScript (<code className="font-mono text-[#d8dee9]">.mjs</code> / <code className="font-mono text-[#d8dee9]">.js</code>), görsel ve font dosyalarını seçerek veya sürükleyip bırakarak hiçbir kodu değiştirmeden doğrudan tarayıcıda çalıştırabilirsin. Dosyalar yalnızca kendi cihazındaki tarayıcı deposuna kaydedilir.</>}
              </p>

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files) {
                    void handleFiles(e.dataTransfer.files);
                  }
                }}
                className={`rounded-2xl border border-dashed p-5 text-center transition-colors ${
                  isDragging
                    ? 'border-[#ff5c28] bg-[#ff5c28]/10'
                    : 'border-[#2f3847] bg-[#151a22]'
                }`}
              >
                <div className="flex flex-col items-center gap-3">
                  <FolderUp className="w-7 h-7 text-[#ff7a47]" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[#f2f4f7]">
                      Dosyaları buraya bırak veya cihazından seç
                    </p>
                    <p className="text-xs text-[#9aa4b2]">
                      HTML, MJS, JS, CSS, PNG, JPG, SVG, WOFF2, MP3, WAV, GLB desteklenir
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <FileCode2 className="w-4 h-4" />
                      Dosya Seç
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => folderInputRef.current?.click()}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1f2632] hover:bg-[#2a3342] text-[#f2f4f7] text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <FolderOpen className="w-4 h-4" />
                      Klasör Seç
                    </button>
                    {bundle && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={handleRemove}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl text-[#f87171] hover:bg-[#2a1416] text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Paketi Temizle
                      </button>
                    )}
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) {
                      void handleFiles(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  webkitdirectory=""
                  onChange={(e) => {
                    if (e.target.files) {
                      void handleFiles(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 text-sm text-[#fca5a5] bg-[#2a1416] border border-[#512126] rounded-xl px-4 py-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-center gap-2 text-sm text-[#86efac] bg-[#102419] border border-[#1d432e] rounded-xl px-4 py-2.5">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Required file checklist */}
              <div className="divide-y divide-[#1e2530] border border-[#1e2530] rounded-2xl overflow-hidden bg-[#0e1217]">
                {game.requiredFiles.map((spec) => {
                  const found = fileCheck.matched.some((m) => m.name === spec.name);
                  return (
                    <div
                      key={spec.name}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {found ? (
                          <Check className="w-4 h-4 text-[#5cd6a0] shrink-0" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-[#9aa4b2] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <span className="font-mono text-xs text-[#f2f4f7]">{spec.name}</span>
                          <span className="text-xs text-[#9aa4b2] ml-2 hidden sm:inline">
                            {spec.role}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`text-xs shrink-0 ${
                          found ? 'text-[#5cd6a0] font-medium' : 'text-[#9aa4b2]'
                        }`}
                      >
                        {found ? 'Bağlandı' : 'Eksik'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {bundle && bundle.filePaths.length > 0 && (
                <details className="text-xs text-[#9aa4b2]">
                  <summary className="cursor-pointer hover:text-[#f2f4f7] py-1">
                    Yüklü tüm dosyaları göster ({bundle.filePaths.length})
                  </summary>
                  <div className="mt-2 p-3 rounded-xl bg-[#0e1217] border border-[#1e2530] font-mono text-[11px] grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-40 overflow-y-auto">
                    {bundle.filePaths.map((p) => (
                      <div key={p} className="truncate text-[#cbd5e1]">
                        {p}
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
