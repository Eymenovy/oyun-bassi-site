import { useRef, useState } from 'react';
import { X, FolderUp, FolderOpen, FileCode2, AlertCircle } from 'lucide-react';
import type { GameCategory, GameEntry, OrientationPreference } from '../types/game';
import { GAME_CATEGORIES } from '../data/games';

interface AddCustomGameModalProps {
  onClose: () => void;
  onCreate: (entry: GameEntry, files: File[]) => Promise<void>;
}

const SELECTABLE_CATEGORIES = GAME_CATEGORIES.filter(
  (c): c is Exclude<GameCategory, 'Tümü'> => c !== 'Tümü'
);

export function AddCustomGameModal({ onClose, onCreate }: AddCustomGameModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Exclude<GameCategory, 'Tümü'>>('Aksiyon');
  const [orientation, setOrientation] = useState<OrientationPreference>('any');
  const [shortDesc, setShortDesc] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setErrorMsg('Lütfen oyun adını yaz.');
      return;
    }
    if (selectedFiles.length === 0) {
      setErrorMsg('Lütfen en az bir HTML dosyası ve oyun kaynaklarını ekle.');
      return;
    }
    const hasHtml = selectedFiles.some((f) => /\.html?$/i.test(f.name));
    if (!hasHtml) {
      setErrorMsg('Oyun paketinde bir HTML giriş dosyası (ör. index.html) bulunmalı.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    const slug =
      trimmed
        .toLowerCase()
        .replace(/[^a-z0-9ğüşıöç]+/gi, '-')
        .replace(/^-|-$/g, '') || `oyun-${Date.now()}`;

    const entry: GameEntry = {
      id: `${slug}-${Date.now()}`,
      slug,
      title: trimmed,
      category,
      shortDesc:
        shortDesc.trim() ||
        'Platforma eklenen orijinal HTML5 oyun paketi.',
      description:
        shortDesc.trim() ||
        'Kullanıcı tarafından yüklenen orijinal HTML, CSS, JavaScript ve medya dosyaları değiştirilmeden izole oyun ekranında çalıştırılır.',
      isNew: true,
      isCustom: true,
      orientation,
      controls: ['Fare, Klavye veya Dokunmatik (orijinal yapı)'],
      preservedFeatures: [
        'Orijinal kaynak dosyalar',
        'İzole oyun ekranı',
        'Tam ekran ve mobil uyum',
      ],
      requiredFiles: [{ name: 'index.html', role: 'Oyun HTML giriş dosyası', pattern: '.html' }],
      addedAt: Date.now(),
    };

    try {
      await onCreate(entry, selectedFiles);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Oyun eklenemedi.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[#050608]/80 backdrop-blur-sm p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Yeni oyun ekle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[92dvh] flex flex-col bg-[#11151b] border border-[#242b37] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e2530]">
          <h2 className="font-display text-xl font-bold text-[#f2f4f7]">Yeni Oyun Ekle</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-w-[40px] min-h-[40px] rounded-xl text-[#9aa4b2] hover:text-white hover:bg-[#1a202a] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="custom-game-title" className="block text-sm font-medium text-[#d8dee9]">
              Oyun Adı
            </label>
            <input
              id="custom-game-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn. Uzay Koşusu"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#161b23] border border-[#27303e] text-sm text-[#f2f4f7] placeholder:text-[#687385] focus:outline-none focus:border-[#ff5c28]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="custom-game-category" className="block text-sm font-medium text-[#d8dee9]">
                Kategori
              </label>
              <select
                id="custom-game-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as Exclude<GameCategory, 'Tümü'>)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#161b23] border border-[#27303e] text-sm text-[#f2f4f7] focus:outline-none focus:border-[#ff5c28]"
              >
                {SELECTABLE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="custom-game-orient" className="block text-sm font-medium text-[#d8dee9]">
                Ekran Yönü
              </label>
              <select
                id="custom-game-orient"
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as OrientationPreference)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#161b23] border border-[#27303e] text-sm text-[#f2f4f7] focus:outline-none focus:border-[#ff5c28]"
              >
                <option value="any">Yatay ve Dikey</option>
                <option value="landscape">Yatay Önerilir</option>
                <option value="portrait">Dikey Önerilir</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="custom-game-desc" className="block text-sm font-medium text-[#d8dee9]">
              Kısa Açıklama
            </label>
            <textarea
              id="custom-game-desc"
              rows={2}
              value={shortDesc}
              onChange={(e) => setShortDesc(e.target.value)}
              placeholder="Oyunun kısaca ne hakkında olduğunu yaz..."
              className="w-full p-3 rounded-xl bg-[#161b23] border border-[#27303e] text-sm text-[#f2f4f7] placeholder:text-[#687385] focus:outline-none focus:border-[#ff5c28] resize-none"
            />
          </div>

          <div className="space-y-2.5">
            <span className="block text-sm font-medium text-[#d8dee9]">Oyun Dosyaları</span>
            <div className="rounded-2xl border border-dashed border-[#2f3847] bg-[#151a22] p-4 flex flex-col items-center gap-3 text-center">
              <FolderUp className="w-6 h-6 text-[#ff7a47]" />
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#1f2632] hover:bg-[#2a3342] text-xs font-semibold text-[#f2f4f7] flex items-center gap-1.5 cursor-pointer"
                >
                  <FileCode2 className="w-4 h-4" />
                  Dosya Seç
                </button>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#1f2632] hover:bg-[#2a3342] text-xs font-semibold text-[#f2f4f7] flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                  Klasör Seç
                </button>
              </div>
              {selectedFiles.length > 0 && (
                <p className="text-xs text-[#5cd6a0] tabular-nums">
                  {selectedFiles.length} dosya seçildi
                </p>
              )}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) setSelectedFiles(Array.from(e.target.files));
                }}
              />
              <input
                ref={folderInputRef}
                type="file"
                multiple
                className="hidden"
                webkitdirectory=""
                onChange={(e) => {
                  if (e.target.files) setSelectedFiles(Array.from(e.target.files));
                }}
              />
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 text-sm text-[#fca5a5] bg-[#2a1416] border border-[#512126] rounded-xl px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-[#9aa4b2] hover:text-white hover:bg-[#1a202a] cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[44px] px-6 rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {isSaving ? 'Kaydediliyor…' : 'Platforma Ekle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
