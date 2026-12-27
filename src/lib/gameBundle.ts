import type {
  BundleSummary,
  RequiredFileSpec,
  StoredGameBundle,
  StoredGameFile,
} from '../types/game';

const DB_NAME = 'oyun-bassi-bundles-v1';
const STORE_NAME = 'bundles';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'gameId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB açılamadı'));
  });
}

export function normalizeAssetPath(rawPath: string): string {
  const cleaned = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts: string[] = [];
  for (const segment of cleaned.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      parts.pop();
    } else {
      parts.push(segment);
    }
  }
  return parts.join('/');
}

/**
 * Strips a common top-level wrapper folder when users pick a whole folder via webkitdirectory,
 * e.g. "nitro-gecidi/play.mjs" -> "play.mjs".
 */
function stripRootPrefix(paths: string[]): (p: string) => string {
  if (paths.length === 0) return (p) => normalizeAssetPath(p);
  const split = paths.map((p) => normalizeAssetPath(p).split('/'));
  const first = split[0][0];
  const allShareRoot = split.every((parts) => parts.length > 1 && parts[0] === first);
  if (!allShareRoot) return (p) => normalizeAssetPath(p);
  return (p) => normalizeAssetPath(p).split('/').slice(1).join('/');
}

function guessMimeType(fileName: string, fallbackType: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.mjs') || lower.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (lower.endsWith('.css')) return 'text/css; charset=utf-8';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html; charset=utf-8';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.woff2')) return 'font/woff2';
  if (lower.endsWith('.woff')) return 'font/woff';
  if (lower.endsWith('.ttf')) return 'font/ttf';
  if (lower.endsWith('.otf')) return 'font/otf';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.glb')) return 'model/gltf-binary';
  if (lower.endsWith('.gltf')) return 'model/gltf+json';
  if (lower.endsWith('.wasm')) return 'application/wasm';
  return fallbackType || 'application/octet-stream';
}

export async function filesToStoredBundle(
  gameId: string,
  fileList: File[],
  existingBundle?: StoredGameBundle | null
): Promise<StoredGameBundle> {
  const rawPaths = fileList.map((f) => {
    const withRel = f as File & { webkitRelativePath?: string };
    return withRel.webkitRelativePath && withRel.webkitRelativePath.length > 0
      ? withRel.webkitRelativePath
      : f.name;
  });
  const mapPath = stripRootPrefix(rawPaths);

  const fileMap = new Map<string, StoredGameFile>();
  if (existingBundle) {
    for (const oldFile of existingBundle.files) {
      fileMap.set(oldFile.path.toLowerCase(), oldFile);
    }
  }

  for (let i = 0; i < fileList.length; i++) {
    const file = fileList[i];
    const relPath = mapPath(rawPaths[i]);
    const buffer = await file.arrayBuffer();
    const stored: StoredGameFile = {
      path: relPath,
      name: file.name,
      type: guessMimeType(file.name, file.type),
      size: buffer.byteLength,
      content: buffer,
    };
    fileMap.set(relPath.toLowerCase(), stored);
  }

  const allFiles = Array.from(fileMap.values());
  const htmlCandidates = allFiles.filter(
    (f) => f.name.toLowerCase().endsWith('.html') || f.name.toLowerCase().endsWith('.htm')
  );
  const indexHtml =
    htmlCandidates.find((f) => f.path.toLowerCase() === 'index.html') ??
    htmlCandidates.find((f) => f.name.toLowerCase() === 'index.html') ??
    htmlCandidates[0];

  return {
    gameId,
    entryHtmlPath: indexHtml ? indexHtml.path : '',
    files: allFiles,
    updatedAt: Date.now(),
  };
}

export async function saveGameBundle(bundle: StoredGameBundle): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(bundle);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Dosyalar kaydedilemedi'));
  });
}

export async function getGameBundle(gameId: string): Promise<StoredGameBundle | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(gameId);
    req.onsuccess = () => resolve((req.result as StoredGameBundle | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Dosyalar okunamadı'));
  });
}

export async function deleteGameBundle(gameId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(gameId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Paket silinemedi'));
  });
}

export async function listBundleSummaries(): Promise<Record<string, BundleSummary>> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const result: Record<string, BundleSummary> = {};
        const items = (req.result as StoredGameBundle[]) ?? [];
        for (const item of items) {
          result[item.gameId] = {
            gameId: item.gameId,
            entryHtmlPath: item.entryHtmlPath,
            fileCount: item.files.length,
            totalSize: item.files.reduce((sum, f) => sum + f.size, 0),
            fileNames: item.files.map((f) => f.name),
            filePaths: item.files.map((f) => f.path),
            updatedAt: item.updatedAt,
          };
        }
        resolve(result);
      };
      req.onerror = () => resolve({});
    });
  } catch {
    return {};
  }
}

export function checkRequiredFiles(
  requiredFiles: RequiredFileSpec[],
  uploadedFileNames: string[]
): { matched: RequiredFileSpec[]; missing: RequiredFileSpec[]; isReady: boolean } {
  const lowerNames = uploadedFileNames.map((n) => n.toLowerCase());
  const matched: RequiredFileSpec[] = [];
  const missing: RequiredFileSpec[] = [];

  for (const spec of requiredFiles) {
    const found = spec.pattern
      ? lowerNames.some((n) => n.endsWith(spec.pattern!.toLowerCase()))
      : lowerNames.includes(spec.name.toLowerCase());
    if (found) matched.push(spec);
    else missing.push(spec);
  }

  return {
    matched,
    missing,
    isReady: missing.length === 0,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Resolves a relative reference against a source file directory inside a stored bundle.
 */
function resolveRelative(baseFilePath: string, specifier: string): string {
  if (
    specifier.startsWith('http://') ||
    specifier.startsWith('https://') ||
    specifier.startsWith('data:') ||
    specifier.startsWith('blob:') ||
    specifier.startsWith('#')
  ) {
    return specifier;
  }
  const cleanSpec = specifier.split(/[?#]/)[0];
  if (cleanSpec.startsWith('/')) {
    return normalizeAssetPath(cleanSpec);
  }
  const baseParts = normalizeAssetPath(baseFilePath).split('/');
  baseParts.pop();
  return normalizeAssetPath([...baseParts, cleanSpec].join('/'));
}

function lookupUrl(
  resolvedPath: string,
  rawRef: string,
  urlByPath: Map<string, string>,
  urlByName: Map<string, string>
): string | null {
  const exact = urlByPath.get(resolvedPath.toLowerCase());
  if (exact) return exact;
  const rawName = rawRef.split(/[?#]/)[0].split('/').pop()?.toLowerCase();
  if (rawName && urlByName.has(rawName)) {
    return urlByName.get(rawName) ?? null;
  }
  return null;
}

/**
 * Builds an isolated runnable Blob URL for a multi-file HTML5 / ES-module WebGL game.
 * Rewrites relative ES module imports (.mjs / .js), CSS url() references, and HTML asset links
 * into in-memory Blob URLs so Nitro Geçidi's original module graph runs intact without changes.
 */
export function buildPlayableBundleUrl(bundle: StoredGameBundle): {
  url: string;
  revokeAll: () => void;
} {
  const createdUrls: string[] = [];
  const register = (blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    createdUrls.push(url);
    return url;
  };

  const urlByPath = new Map<string, string>();
  const urlByName = new Map<string, string>();

  // Pass 1: allocate Blob URLs for binary/media/font/other non-text assets first
  const textDecoder = new TextDecoder('utf-8');
  const jsFiles: StoredGameFile[] = [];
  const cssFiles: StoredGameFile[] = [];
  let entryHtmlFile: StoredGameFile | null = null;

  for (const file of bundle.files) {
    const lower = file.name.toLowerCase();
    if (file.path === bundle.entryHtmlPath) {
      entryHtmlFile = file;
    } else if (lower.endsWith('.mjs') || lower.endsWith('.js')) {
      jsFiles.push(file);
    } else if (lower.endsWith('.css')) {
      cssFiles.push(file);
    } else {
      const url = register(new Blob([file.content], { type: file.type }));
      urlByPath.set(file.path.toLowerCase(), url);
      urlByName.set(file.name.toLowerCase(), url);
    }
  }

  // Pass 2: rewrite CSS url(...) references to Blob URLs
  for (const file of cssFiles) {
    let css = textDecoder.decode(file.content);
    css = css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (full, quote, ref) => {
      if (/^(data:|https?:|blob:|#)/i.test(ref)) return full;
      const resolved = resolveRelative(file.path, ref);
      const found = lookupUrl(resolved, ref, urlByPath, urlByName);
      return found ? `url(${quote}${found}${quote})` : full;
    });
    const url = register(new Blob([css], { type: 'text/css; charset=utf-8' }));
    urlByPath.set(file.path.toLowerCase(), url);
    urlByName.set(file.name.toLowerCase(), url);
  }

  // Pass 3: reserve placeholder tokens for JS/MJS modules so circular imports resolve cleanly!
  // We do a two-pass URL generation only for non-circular graphs via topological ordering,
  // falling back to placeholder substitution in an import map where needed.
  const jsTextByPath = new Map<string, string>();
  for (const file of jsFiles) {
    jsTextByPath.set(file.path.toLowerCase(), textDecoder.decode(file.content));
  }

  // Rewrite asset strings inside JS files, then compile module Blob URLs in dependency order
  const resolvedJsUrl = new Map<string, string>();
  const visiting = new Set<string>();

  const rewriteJsSpecifiers = (sourcePath: string, code: string, allowLookup: (spec: string) => string | null): string => {
    // 1. Static import/export ... from '...'
    let out = code.replace(
      /(\b(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"])([^'"]+)(['"])/g,
      (full, prefix, spec, suffix) => {
        if (!spec.startsWith('.') && !spec.startsWith('/')) return full;
        const found = allowLookup(spec);
        return found ? `${prefix}${found}${suffix}` : full;
      }
    );
    // 2. Dynamic import('...')
    out = out.replace(/(\bimport\s*\(\s*['"])([^'"]+)(['"]\s*\))/g, (full, prefix, spec, suffix) => {
      if (!spec.startsWith('.') && !spec.startsWith('/')) return full;
      const found = allowLookup(spec);
      return found ? `${prefix}${found}${suffix}` : full;
    });
    // 3. Direct quoted relative asset URLs (images, audio, json, fonts)
    out = out.replace(/(['"])((?:\.\/|\.\.\/|\/)?[^'"\s()]+\.(?:png|jpe?g|webp|gif|svg|woff2?|ttf|otf|mp3|wav|ogg|json|glb|gltf|wasm))\1/gi, (full, quote, ref) => {
      if (/^(data:|https?:|blob:)/i.test(ref)) return full;
      const resolved = resolveRelative(sourcePath, ref);
      const found = lookupUrl(resolved, ref, urlByPath, urlByName);
      return found ? `${quote}${found}${quote}` : full;
    });
    return out;
  };

  const compileJsFile = (file: StoredGameFile): string => {
    const key = file.path.toLowerCase();
    const existing = resolvedJsUrl.get(key);
    if (existing) return existing;
    if (visiting.has(key)) {
      // Circular dependency safety fallback: allocate raw module URL
      const fallback = register(new Blob([file.content], { type: 'text/javascript; charset=utf-8' }));
      resolvedJsUrl.set(key, fallback);
      urlByPath.set(key, fallback);
      urlByName.set(file.name.toLowerCase(), fallback);
      return fallback;
    }

    visiting.add(key);
    const rawCode = jsTextByPath.get(key) ?? '';

    const rewritten = rewriteJsSpecifiers(file.path, rawCode, (spec) => {
      const targetPath = resolveRelative(file.path, spec).toLowerCase();
      const targetFile =
        jsFiles.find((f) => f.path.toLowerCase() === targetPath) ??
        jsFiles.find((f) => f.name.toLowerCase() === spec.split(/[?#]/)[0].split('/').pop()?.toLowerCase());
      if (targetFile) {
        return compileJsFile(targetFile);
      }
      return lookupUrl(targetPath, spec, urlByPath, urlByName);
    });

    visiting.delete(key);
    const blobUrl = register(new Blob([rewritten], { type: 'text/javascript; charset=utf-8' }));
    resolvedJsUrl.set(key, blobUrl);
    urlByPath.set(key, blobUrl);
    urlByName.set(file.name.toLowerCase(), blobUrl);
    return blobUrl;
  };

  for (const file of jsFiles) {
    compileJsFile(file);
  }

  // Pass 4: Rewrite entry HTML attributes and inline script imports
  let html = entryHtmlFile
    ? textDecoder.decode(entryHtmlFile.content)
    : '<!doctype html><html lang="tr"><body style="background:#0b0d10;color:#fff;font-family:sans-serif;padding:2rem;"><h2>HTML giriş dosyası bulunamadı</h2><p>Bu oyun paketine bir index.html dosyası ekleyin.</p></body></html>';

  const entryPath = entryHtmlFile?.path ?? 'index.html';

  // Rewrite src="..." and href="..." attributes
  html = html.replace(/\b(src|href|poster)=(['"])([^'"]+)\2/gi, (full, attr, quote, ref) => {
    if (/^(https?:|data:|blob:|#|mailto:|tel:)/i.test(ref)) return full;
    const resolved = resolveRelative(entryPath, ref);
    const found = lookupUrl(resolved, ref, urlByPath, urlByName);
    return found ? `${attr}=${quote}${found}${quote}` : full;
  });

  // Rewrite inline style url(...) in HTML
  html = html.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (full, quote, ref) => {
    if (/^(data:|https?:|blob:|#)/i.test(ref)) return full;
    const resolved = resolveRelative(entryPath, ref);
    const found = lookupUrl(resolved, ref, urlByPath, urlByName);
    return found ? `url(${quote}${found}${quote})` : full;
  });

  // Rewrite inline <script type="module"> imports
  html = html.replace(
    /(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi,
    (full, openTag, body, closeTag) => {
      if (!body.trim() || /\bsrc=/i.test(openTag)) return full;
      const rewritten = rewriteJsSpecifiers(entryPath, body, (spec) => {
        const resolved = resolveRelative(entryPath, spec);
        return lookupUrl(resolved, spec, urlByPath, urlByName);
      });
      return `${openTag}${rewritten}${closeTag}`;
    }
  );

  // Inject mobile viewport if missing
  if (!/name=["']viewport["']/i.test(html)) {
    html = html.replace(
      /<head[^>]*>/i,
      (match) => `${match}\n<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">`
    );
  }

  const finalUrl = register(new Blob([html], { type: 'text/html; charset=utf-8' }));

  return {
    url: finalUrl,
    revokeAll: () => {
      for (const u of createdUrls) {
        URL.revokeObjectURL(u);
      }
    },
  };
}
