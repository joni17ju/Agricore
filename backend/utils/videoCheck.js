/**
 * Video links of lessons: which provider and id a link points to, and whether
 * the video can play inside a page. Used by the lesson editor (when a video
 * card is added or its link changes) and by check:lesson-videos.
 *
 * The answer comes from the public oEmbed address of YouTube or Vimeo. Only the
 * provider and a checked id ever go into that address, never the typed link.
 */
const YOUTUBE_ID = /^[\w-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;
const TIMEOUT_MS = 15000;

/** The provider and id of a YouTube or Vimeo link (the same rule as parseVideoUrl in the editor), or null. */
export function parseVideoLink(value) {
  const raw = String(value ?? '').trim();
  if (!raw || raw.length > 500) return null;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);
  if (host === 'youtu.be') return YOUTUBE_ID.test(parts[0] ?? '') ? { provider: 'youtube', id: parts[0] } : null;
  if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    const at = parts.findIndex((part) => ['embed', 'shorts', 'live'].includes(part));
    const id = url.searchParams.get('v') || (at >= 0 ? parts[at + 1] : '');
    return YOUTUBE_ID.test(id ?? '') ? { provider: 'youtube', id } : null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = parts.find((part) => VIMEO_ID.test(part));
    return id ? { provider: 'vimeo', id } : null;
  }
  return null;
}

async function askOembed(address, fetcher, provider) {
  let res;
  try {
    res = await fetcher(address, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    return { ok: null, status: 0, why: `no answer from ${provider} (network)` };
  }
  if (res.status !== 200) {
    const why = res.status === 401 || res.status === 403 ? 'embedding turned off or private' : res.status === 404 ? 'not found (deleted or wrong id)' : `answer ${res.status}`;
    // A busy or broken service says nothing about the video itself.
    return { ok: res.status === 429 || res.status >= 500 ? null : false, status: res.status, why };
  }
  const body = typeof res.json === 'function' ? await res.json().catch(() => ({})) : {};
  const text = (value) => String(value ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return { ok: true, status: 200, why: 'can be embedded', title: text(body?.title), author: text(body?.author_name), locked: Number(body?.domain_status_code) === 403 };
}

/** What YouTube says about one id: 200 = can be embedded, 401 or 403 = embedding off or private, 404 = not found. */
export async function checkVideo(id, fetcher = fetch) {
  const { locked, ...result } = await askOembed(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`, fetcher, 'YouTube');
  return result;
}

/** What Vimeo says about one id. A video locked to its owner's own site answers 200 with domain_status_code 403. */
export async function checkVimeo(id, fetcher = fetch) {
  const { locked, ...result } = await askOembed(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(`https://vimeo.com/${id}`)}`, fetcher, 'Vimeo');
  return locked ? { ok: false, status: 403, why: 'locked to its owner\'s website' } : result;
}

export const checkById = (provider, id, fetcher = fetch) => (provider === 'vimeo' ? checkVimeo(id, fetcher) : checkVideo(id, fetcher));

/** The full answer for a typed link, with a message in easy words when it cannot be used. */
export async function checkVideoLink(link, fetcher = fetch) {
  const video = parseVideoLink(link);
  if (!video) return { ok: false, message: 'Paste a YouTube or Vimeo link, for example https://www.youtube.com/watch?v=...' };
  const result = await checkById(video.provider, video.id, fetcher);
  if (result.ok) return { ok: true, ...video, title: result.title ?? '', author: result.author ?? '' };
  if (result.ok === null) return { ok: false, retry: true, message: 'We could not check this video right now. Check your internet, then try again.' };
  return {
    ok: false,
    message: result.status === 404 || result.status === 400
      ? 'We cannot find this video. It may be deleted, or the link is not complete. Copy the link again.'
      : 'This video cannot play inside a lesson. Its owner turned that off, or it is private. Please choose another video.',
  };
}
