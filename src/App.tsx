import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Home,
  Heart,
  History,
  LayoutGrid,
  Dices,
  Plus,
  X,
} from 'lucide-react';
import { INITIAL_GAMES } from './data/games';
import type {
  BundleSummary,
  GameEntry,
  StoredGameBundle,
  UserPreferences,
} from './types/game';
import {
  checkRequiredFiles,
  deleteGameBundle,
  filesToStoredBundle,
  getGameBundle,
  listBundleSummaries,
  saveGameBundle,
} from './lib/gameBundle';
import {
  formatRelativeTime,
  loadCustomGames,
  loadPreferences,
  recordGamePlay,
  saveCustomGames,
  toggleFavorite,
} from './lib/preferences';
import { BrandLogoMark } from './components/BrandLogo';
import { CivcivEgg, CivcivGamer, CivcivMini } from './components/CivcivDecor';
import { HeroCarousel } from './components/HeroCarousel';
import { GameCard } from './components/GameCard';
import { GameDetailModal } from './components/GameDetailModal';
import { AddCustomGameModal } from './components/AddCustomGameModal';
import { GamePlayer } from './components/GamePlayer';
import { NitroGecidiGame } from './games/nitro-gecidi/NitroGecidiGame';
import { DolaptaEsnafGame } from './games/dolapta-esnaf/DolaptaEsnafGame';
import { MarketPatronuGame } from './games/market-patronu/MarketPatronuGame';
import { OkuldanKacisGame } from './games/okuldan-kacis/OkuldanKacisGame';
import { Kat74Game } from './games/kat-74/Kat74Game';
import { DonerdenKacGame } from './games/donerden-kac/DonerdenKacGame';
import { ZirveGame } from './games/zirve/ZirveGame';
import { CivcivTopuGame } from './games/civciv-topu/CivcivTopuGame';
import { EkspresKuryeGame } from './games/ekspres-kurye/EkspresKuryeGame';

type ActiveSection = 'home' | 'favorites' | 'recent';

export default function App() {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [customGames, setCustomGames] = useState<GameEntry[]>(() => loadCustomGames());
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [bundles, setBundles] = useState<Record<string, BundleSummary>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<ActiveSection>('home');

  const [detailGame, setDetailGame] = useState<GameEntry | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [activePlayer, setActivePlayer] = useState<{
    game: GameEntry;
    bundle: StoredGameBundle;
  } | null>(null);
  const [activeBuiltInId, setActiveBuiltInId] = useState<string | null>(null);

  const allGames = useMemo(() => [...INITIAL_GAMES, ...customGames], [customGames]);

  const otherGames = useMemo(() => {
    const preferredOrder = [
      'ekspres-kurye',
      'civciv-topu',
      'zirve',
      'donerden-kac',
      'kat-74',
      'okuldan-kacis',
      'market-patronu',
      'dolapta-esnaf',
    ];
    const orderedBuiltIns = preferredOrder
      .map((id) => INITIAL_GAMES.find((g) => g.id === id))
      .filter((g): g is GameEntry => Boolean(g));
    return [...orderedBuiltIns, ...customGames];
  }, [customGames]);

  const heroSlides = useMemo(() => {
    const slideIds = [
      'ekspres-kurye',
      'nitro-gecidi',
      'donerden-kac',
      'dolapta-esnaf',
      'market-patronu',
      'okuldan-kacis',
      'zirve',
    ];
    return slideIds
      .map((id) => INITIAL_GAMES.find((g) => g.id === id))
      .filter((g): g is GameEntry => Boolean(g));
  }, []);

  useEffect(() => {
    void listBundleSummaries().then(setBundles);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && !activeBuiltInId && !activePlayer && !detailGame && !showAddModal) {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag !== 'input' && tag !== 'textarea') {
          e.preventDefault();
          searchInputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeBuiltInId, activePlayer, detailGame, showAddModal]);

  const refreshBundles = async () => {
    const next = await listBundleSummaries();
    setBundles(next);
  };

  const handleToggleFavorite = (gameId: string) => {
    setPrefs((prev) => toggleFavorite(prev, gameId));
  };

  const handleUploadFiles = async (gameId: string, files: File[]) => {
    const existing = await getGameBundle(gameId);
    const nextBundle = await filesToStoredBundle(gameId, files, existing);
    await saveGameBundle(nextBundle);
    await refreshBundles();
  };

  const handleRemoveBundle = async (gameId: string) => {
    await deleteGameBundle(gameId);
    await refreshBundles();
  };

  const handleCreateCustomGame = async (entry: GameEntry, files: File[]) => {
    const bundle = await filesToStoredBundle(entry.id, files, null);
    await saveGameBundle(bundle);
    const updatedCustom = [entry, ...customGames];
    setCustomGames(updatedCustom);
    saveCustomGames(updatedCustom);
    await refreshBundles();
  };

  const handleDeleteCustomGame = async (gameId: string) => {
    await deleteGameBundle(gameId);
    const updatedCustom = customGames.filter((g) => g.id !== gameId);
    setCustomGames(updatedCustom);
    saveCustomGames(updatedCustom);
    if (detailGame?.id === gameId) setDetailGame(null);
    await refreshBundles();
  };

  const handleLaunchGame = async (game: GameEntry) => {
    if (game.isBuiltIn) {
      setPrefs((prev) => recordGamePlay(prev, game.id));
      setDetailGame(null);
      setActiveBuiltInId(game.id);
      return;
    }
    const stored = await getGameBundle(game.id);
    if (!stored || !stored.entryHtmlPath) {
      setDetailGame(game);
      return;
    }
    const check = checkRequiredFiles(game.requiredFiles, stored.files.map((f) => f.name));
    if (!check.isReady) {
      setDetailGame(game);
      return;
    }
    setPrefs((prev) => recordGamePlay(prev, game.id));
    setDetailGame(null);
    setActivePlayer({ game, bundle: stored });
  };

  const handleRandomPlay = () => {
    const playable = allGames.filter((g) => g.isBuiltIn);
    const pool = playable.length > 0 ? playable : allGames;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) void handleLaunchGame(pick);
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = Boolean(normalizedQuery);

  const filteredGames = useMemo(() => {
    if (!normalizedQuery) return allGames;
    return allGames.filter((game) => {
      return (
        game.title.toLowerCase().includes(normalizedQuery) ||
        game.category.toLowerCase().includes(normalizedQuery) ||
        game.shortDesc.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [allGames, normalizedQuery]);

  const favoriteGames = useMemo(
    () => allGames.filter((g) => prefs.favorites.includes(g.id)),
    [allGames, prefs.favorites]
  );

  const recentGames = useMemo(() => {
    return prefs.recent
      .map((item) => {
        const game = allGames.find((g) => g.id === item.gameId);
        return game ? { game, item } : null;
      })
      .filter(
        (
          entry
        ): entry is {
          game: GameEntry;
          item: { gameId: string; lastPlayedAt: number; playCount: number };
        } => entry !== null
      );
  }, [allGames, prefs.recent]);

  const switchTab = (tab: ActiveSection) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-dvh text-[#1f242d] flex flex-col">
      {/* Crisp White Header with Chick Logo */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b-2 border-[#f3e5ba]">
        <div className="max-w-[1220px] mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2.5 sm:gap-6">
          <div className="flex items-center gap-4 lg:gap-10 h-full shrink-0">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setSearchQuery('');
                switchTab('home');
              }}
              className="flex items-center gap-1.5 sm:gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#facc15] rounded-xl"
            >
              <BrandLogoMark className="w-8 h-8 sm:w-9 sm:h-9 shrink-0" />
              <span className="font-display text-[15px] sm:text-lg font-extrabold tracking-tight text-[#111827]">
                Oyun<span className="text-[#d97706]">Bassı</span>
              </span>
            </a>

            <nav className="hidden md:flex items-center gap-6 h-full text-sm font-semibold" aria-label="Ana menü">
              <button
                type="button"
                onClick={() => switchTab('home')}
                className={`relative h-full flex items-center gap-2 px-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeTab === 'home' ? 'text-[#b45309]' : 'text-[#64748b] hover:text-[#111827]'
                }`}
              >
                <Home className="w-4 h-4" strokeWidth={2.2} />
                <span>Ana sayfa</span>
                {activeTab === 'home' && (
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#facc15] rounded-t-full" />
                )}
              </button>

              <button
                type="button"
                onClick={() => switchTab('favorites')}
                className={`relative h-full flex items-center gap-2 px-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeTab === 'favorites' ? 'text-[#b45309]' : 'text-[#64748b] hover:text-[#111827]'
                }`}
              >
                <Heart className="w-4 h-4" strokeWidth={2.2} />
                <span>Favorilerim</span>
                {activeTab === 'favorites' && (
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#facc15] rounded-t-full" />
                )}
              </button>

              <button
                type="button"
                onClick={() => switchTab('recent')}
                className={`relative h-full flex items-center gap-2 px-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeTab === 'recent' ? 'text-[#b45309]' : 'text-[#64748b] hover:text-[#111827]'
                }`}
              >
                <History className="w-4 h-4" strokeWidth={2.2} />
                <span>Son oynananlar</span>
                {activeTab === 'recent' && (
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#facc15] rounded-t-full" />
                )}
              </button>
            </nav>
          </div>

          <div className="relative flex-1 min-w-0 max-w-[168px] sm:max-w-[260px]">
            <Search className="w-4 h-4 text-[#94a3b8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (activeTab !== 'home') setActiveTab('home');
              }}
              placeholder="Oyun ara..."
              aria-label="Oyun ara"
              className="w-full h-9 sm:h-10 pl-9 pr-8 rounded-xl bg-[#fffdf5] border-2 border-[#f2e4b8] text-xs sm:text-sm text-[#1f242d] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#facc15] transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Aramayı temizle"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#94a3b8] hover:text-[#1f242d] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:flex items-center justify-center w-5 h-5 rounded-md border border-[#e8d69a] bg-white text-[11px] font-mono text-[#a16207] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                /
              </kbd>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 w-full max-w-[1220px] mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-24 md:pb-14 space-y-10">
        {activeTab === 'home' && (
          <>
            {isSearching ? (
              <section className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <LayoutGrid className="w-5 h-5 text-[#d97706]" />
                    <h2 className="font-display text-2xl font-bold text-[#111827]">
                      Arama sonuçları
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-sm font-semibold text-[#b45309] hover:text-[#d97706] cursor-pointer whitespace-nowrap"
                  >
                    Temizle
                  </button>
                </div>

                {filteredGames.length === 0 ? (
                  <div className="rounded-3xl border-2 border-[#f2e4b8] bg-white p-12 text-center space-y-3">
                    <CivcivMini className="w-12 h-12 mx-auto" />
                    <p className="font-display text-lg font-bold text-[#111827]">
                      Cik cik! Oyun bulunamadı
                    </p>
                    <p className="text-sm text-[#64748b]">
                      Farklı bir kelime deneyebilir veya kendi oyununu ekleyebilirsin.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                    {filteredGames.map((game) => (
                      <GameCard
                        key={game.id}
                        game={game}
                        bundle={bundles[game.id]}
                        isFavorite={prefs.favorites.includes(game.id)}
                        onToggleFavorite={handleToggleFavorite}
                        onOpenDetail={setDetailGame}
                        onQuickPlay={(g) => void handleLaunchGame(g)}
                      />
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <>
                {/* Split White Hero Banner with Unobstructed Vivid Art & Peeking Chick */}
                <HeroCarousel
                  slides={heroSlides}
                  favorites={prefs.favorites}
                  onPlay={(g) => void handleLaunchGame(g)}
                  onToggleFavorite={handleToggleFavorite}
                />

                {/* "Diğer oyunlar" Row decorated with hatching chick */}
                <section aria-label="Diğer oyunlar" className="space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <div className="chick-wiggle shrink-0">
                        <CivcivEgg className="w-10 h-11" />
                      </div>
                      <h2 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#111827]">
                        Diğer oyunlar
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={handleRandomPlay}
                      className="min-h-[40px] px-4 rounded-xl bg-white hover:bg-[#fef9c3] border-2 border-[#f2e4b8] hover:border-[#facc15] text-xs sm:text-sm font-bold text-[#1f242d] flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98] shadow-sm"
                    >
                      <Dices className="w-4 h-4 text-[#d97706]" />
                      <span>Rastgele oyna</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                    {otherGames.map((game) => (
                      <GameCard
                        key={game.id}
                        game={game}
                        bundle={bundles[game.id]}
                        isFavorite={prefs.favorites.includes(game.id)}
                        onToggleFavorite={handleToggleFavorite}
                        onOpenDetail={setDetailGame}
                        onQuickPlay={(g) => void handleLaunchGame(g)}
                      />
                    ))}
                  </div>
                </section>
              </>
            )}
          </>
        )}

        {activeTab === 'favorites' && (
          <section className="space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <CivcivMini className="w-8 h-8" />
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111827]">
                  Favorilerim
                </h1>
              </div>
              <span className="text-sm font-medium text-[#64748b] tabular-nums">
                {favoriteGames.length} oyun
              </span>
            </div>

            {favoriteGames.length === 0 ? (
              <div className="rounded-3xl border-2 border-[#f2e4b8] bg-white p-12 text-center space-y-3 shadow-sm">
                <CivcivEgg className="w-16 h-18 mx-auto chick-bob" />
                <h2 className="font-display text-xl font-bold text-[#111827]">
                  Henüz favori oyunun yok
                </h2>
                <p className="text-sm text-[#64748b] max-w-md mx-auto">
                  Oyun kartlarındaki kalp simgesine dokunarak favori listeni oluşturabilirsin.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => switchTab('home')}
                    className="min-h-[44px] px-6 rounded-xl bg-[#facc15] hover:bg-[#fde047] border border-[#eab308] text-[#1f1907] text-sm font-bold cursor-pointer"
                  >
                    Oyunlara dön
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {favoriteGames.map((game) => (
                  <GameCard
                    key={game.id}
                    game={game}
                    bundle={bundles[game.id]}
                    isFavorite
                    onToggleFavorite={handleToggleFavorite}
                    onOpenDetail={setDetailGame}
                    onQuickPlay={(g) => void handleLaunchGame(g)}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'recent' && (
          <section className="space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <CivcivMini className="w-8 h-8" />
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111827]">
                  Son oynananlar
                </h1>
              </div>
              <span className="text-sm font-medium text-[#64748b] tabular-nums">
                {recentGames.length} oyun
              </span>
            </div>

            {recentGames.length === 0 ? (
              <div className="rounded-3xl border-2 border-[#f2e4b8] bg-white p-12 text-center space-y-3 shadow-sm">
                <CivcivGamer className="w-20 h-20 mx-auto chick-bob" />
                <h2 className="font-display text-xl font-bold text-[#111827]">
                  Henüz oyun geçmişin yok
                </h2>
                <p className="text-sm text-[#64748b] max-w-md mx-auto">
                  Bir oyun başlattığında son oynadıkların burada hızlı erişim için sıralanır.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => switchTab('home')}
                    className="min-h-[44px] px-6 rounded-xl bg-[#facc15] hover:bg-[#fde047] border border-[#eab308] text-[#1f1907] text-sm font-bold cursor-pointer"
                  >
                    Oyunları keşfet
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {recentGames.map(({ game, item }) => (
                  <GameCard
                    key={game.id}
                    game={game}
                    bundle={bundles[game.id]}
                    isFavorite={prefs.favorites.includes(game.id)}
                    lastPlayedLabel={formatRelativeTime(item.lastPlayedAt)}
                    onToggleFavorite={handleToggleFavorite}
                    onOpenDetail={setDetailGame}
                    onQuickPlay={(g) => void handleLaunchGame(g)}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Cheerful White Footer with Gamer Chick */}
      <footer className="border-t-2 border-[#f3e5ba] bg-white pb-24 md:pb-6 pt-5">
        <div className="max-w-[1220px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748b]">
          <div className="flex items-center gap-3">
            <CivcivGamer className="w-12 h-12 shrink-0 chick-bob" />
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-extrabold text-[#111827]">
                Oyun<span className="text-[#d97706]">Bassı</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>© {new Date().getFullYear()} Oyun Bassı</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="min-h-[38px] px-4 rounded-xl bg-[#fffdf5] hover:bg-[#fef9c3] border-2 border-[#f2e4b8] hover:border-[#facc15] text-[#1f242d] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#d97706]" />
            <span>Kendi oyununu ekle</span>
          </button>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t-2 border-[#f3e5ba] grid grid-cols-4 items-center h-16 pb-safe"
        aria-label="Mobil gezinme"
      >
        <button
          type="button"
          onClick={() => switchTab('home')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold cursor-pointer ${
            activeTab === 'home' ? 'text-[#b45309]' : 'text-[#64748b]'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Ana sayfa</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab('favorites')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold cursor-pointer ${
            activeTab === 'favorites' ? 'text-[#b45309]' : 'text-[#64748b]'
          }`}
        >
          <Heart className="w-5 h-5" fill={activeTab === 'favorites' ? 'currentColor' : 'none'} />
          <span>Favoriler</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab('recent')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold cursor-pointer ${
            activeTab === 'recent' ? 'text-[#b45309]' : 'text-[#64748b]'
          }`}
        >
          <History className="w-5 h-5" />
          <span>Son</span>
        </button>

        <button
          type="button"
          onClick={handleRandomPlay}
          className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold text-[#64748b] hover:text-[#b45309] cursor-pointer"
        >
          <Dices className="w-5 h-5 text-[#d97706]" />
          <span>Rastgele</span>
        </button>
      </nav>

      {/* Modals & Isolated Game Player */}
      {detailGame && (
        <GameDetailModal
          game={detailGame}
          bundle={bundles[detailGame.id]}
          isFavorite={prefs.favorites.includes(detailGame.id)}
          onClose={() => setDetailGame(null)}
          onToggleFavorite={handleToggleFavorite}
          onUploadFiles={handleUploadFiles}
          onRemoveBundle={handleRemoveBundle}
          onDeleteCustomGame={handleDeleteCustomGame}
          onLaunch={(g) => void handleLaunchGame(g)}
        />
      )}

      {showAddModal && (
        <AddCustomGameModal
          onClose={() => setShowAddModal(false)}
          onCreate={handleCreateCustomGame}
        />
      )}

      {activePlayer && (
        <GamePlayer
          game={activePlayer.game}
          bundle={activePlayer.bundle}
          onClose={() => setActivePlayer(null)}
          onOpenUploader={() => {
            const target = activePlayer.game;
            setActivePlayer(null);
            setDetailGame(target);
          }}
        />
      )}

      {activeBuiltInId === 'nitro-gecidi' && (
        <NitroGecidiGame onClose={() => setActiveBuiltInId(null)} />
      )}
      {activeBuiltInId === 'dolapta-esnaf' && (
        <DolaptaEsnafGame onClose={() => setActiveBuiltInId(null)} />
      )}
      {activeBuiltInId === 'market-patronu' && (
        <MarketPatronuGame onClose={() => setActiveBuiltInId(null)} />
      )}
      {activeBuiltInId === 'okuldan-kacis' && (
        <OkuldanKacisGame onClose={() => setActiveBuiltInId(null)} />
      )}
      {activeBuiltInId === 'kat-74' && (
        <Kat74Game onClose={() => setActiveBuiltInId(null)} />
      )}
      {activeBuiltInId === 'donerden-kac' && (
        <DonerdenKacGame onClose={() => setActiveBuiltInId(null)} />
      )}
      {activeBuiltInId === 'zirve' && (
        <ZirveGame onClose={() => setActiveBuiltInId(null)} />
      )}
      {activeBuiltInId === 'civciv-topu' && (
        <CivcivTopuGame onClose={() => setActiveBuiltInId(null)} />
      )}
      {activeBuiltInId === 'ekspres-kurye' && (
        <EkspresKuryeGame onClose={() => setActiveBuiltInId(null)} />
      )}
    </div>
  );
}
