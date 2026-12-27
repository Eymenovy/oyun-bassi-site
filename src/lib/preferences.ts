import type { GameEntry, UserPreferences } from '../types/game';

const PREFS_KEY = 'oyun_bassi_prefs_v1';
const CUSTOM_GAMES_KEY = 'oyun_bassi_custom_games_v1';

const DEFAULT_PREFS: UserPreferences = {
  favorites: [],
  recent: [],
};

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      recent: Array.isArray(parsed.recent) ? parsed.recent : [],
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function toggleFavorite(prefs: UserPreferences, gameId: string): UserPreferences {
  const exists = prefs.favorites.includes(gameId);
  const next: UserPreferences = {
    ...prefs,
    favorites: exists
      ? prefs.favorites.filter((id) => id !== gameId)
      : [gameId, ...prefs.favorites],
  };
  savePreferences(next);
  return next;
}

export function recordGamePlay(prefs: UserPreferences, gameId: string): UserPreferences {
  const existing = prefs.recent.find((r) => r.gameId === gameId);
  const updatedItem = {
    gameId,
    lastPlayedAt: Date.now(),
    playCount: (existing?.playCount ?? 0) + 1,
  };
  const rest = prefs.recent.filter((r) => r.gameId !== gameId);
  const next: UserPreferences = {
    ...prefs,
    recent: [updatedItem, ...rest].slice(0, 20),
  };
  savePreferences(next);
  return next;
}

export function loadCustomGames(): GameEntry[] {
  try {
    const raw = localStorage.getItem(CUSTOM_GAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GameEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomGames(games: GameEntry[]): void {
  try {
    localStorage.setItem(CUSTOM_GAMES_KEY, JSON.stringify(games));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Az önce';
  if (mins < 60) return `${mins} dk önce`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} saat önce`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} gün önce`;
  return new Date(timestamp).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}
