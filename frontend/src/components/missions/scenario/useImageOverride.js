import { useEffect, useState } from 'react';
import { hasImage } from './assetManifest.js';

/*
 * Image files that replace drawn art when they exist. For each base path the
 * game looks for "{base}.webp", then "{base}.png" in the asset manifest
 * (module-1-assets.json, written by `npm run check:audio`); the first one
 * listed is used, otherwise the drawing stays. No request is made for a file
 * that is not listed.
 */
export async function findImage(bases) {
  for (const base of bases) {
    for (const ext of ['webp', 'png']) {
      const url = `${base}.${ext}`;
      // eslint-disable-next-line no-await-in-loop
      if (await hasImage(url)) return url;
    }
  }
  return null;
}

/** The first existing image among the base paths, or null (keep the drawing). */
export function useImageOverride(bases) {
  const key = bases.join('|');
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    findImage(key.split('|')).then((found) => alive && setUrl(found));
    return () => {
      alive = false;
    };
  }, [key]);
  return url;
}
