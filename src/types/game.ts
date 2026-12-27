export type GameCategory =
  | 'Tümü'
  | 'Yarış'
  | 'Simülasyon'
  | 'Yönetim'
  | 'Macera'
  | 'Gerilim'
  | 'Aksiyon'
  | 'Beceri';

export type OrientationPreference = 'landscape' | 'portrait' | 'any';

export interface RequiredFileSpec {
  name: string;
  role: string;
  pattern?: string; // optional matcher for flexible HTML entry names
}

export interface GameEntry {
  id: string;
  slug: string;
  title: string;
  category: Exclude<GameCategory, 'Tümü'>;
  shortDesc: string;
  description: string;
  coverImage?: string; // undefined uses bespoke inline SVG cover (e.g. Zirve)
  featured?: boolean;
  isNew?: boolean;
  orientation: OrientationPreference;
  controls: string[];
  preservedFeatures: string[];
  requiredFiles: RequiredFileSpec[];
  /** Optional relative path for GitHub Pages static hosting once files are copied to public/games/<slug>/ */
  staticPath?: string;
  isBuiltIn?: boolean;
  isCustom?: boolean;
  addedAt: number;
}

export interface StoredGameFile {
  path: string; // normalized relative path e.g. "play.mjs" or "assets/car.png"
  name: string;
  type: string;
  size: number;
  content: ArrayBuffer;
}

export interface StoredGameBundle {
  gameId: string;
  entryHtmlPath: string;
  files: StoredGameFile[];
  updatedAt: number;
}

export interface BundleSummary {
  gameId: string;
  entryHtmlPath: string;
  fileCount: number;
  totalSize: number;
  fileNames: string[];
  filePaths: string[];
  updatedAt: number;
}

export interface RecentPlayItem {
  gameId: string;
  lastPlayedAt: number;
  playCount: number;
}

export interface UserPreferences {
  favorites: string[];
  recent: RecentPlayItem[];
}
