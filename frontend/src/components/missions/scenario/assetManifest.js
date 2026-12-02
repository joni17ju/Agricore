/*
 * Which real art and audio files exist for the Module 1 game.
 *
 * frontend/public/module-1-assets.json lists them ({ "images": [...],
 * "audio": [...] }, paths from the site root). `npm run check:audio` scans
 * the folders and rewrites it, so after adding files the game uses them
 * without probing for every possible file (no failed requests). Anything not
 * listed is drawn or generated in code.
 */
let manifest = null;

export function loadManifest() {
  if (!manifest) {
    manifest = (typeof fetch === 'function'
      ? fetch('/module-1-assets.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      : Promise.resolve(null)
    ).then((m) => ({
      images: new Set(Array.isArray(m?.images) ? m.images : []),
      audio: new Set(Array.isArray(m?.audio) ? m.audio : []),
    }));
  }
  return manifest;
}

export async function hasImage(path) {
  return (await loadManifest()).images.has(path);
}
export async function hasAudio(path) {
  return (await loadManifest()).audio.has(path);
}
