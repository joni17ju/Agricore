/**
 * How a lesson's YouTube video loads, as a small state machine (no React, so it
 * can be tested on its own).
 *
 * poster  -> play  -> loading (first address)
 * loading -> ready
 * loading or ready -> error or timeout -> loading (second address), once
 * second address fails too -> failed (a friendly card with "Try again")
 * failed  -> retry -> loading (first address again)
 * ready   -> ended -> poster
 */
export const VIDEO_HOSTS = Object.freeze(['https://www.youtube-nocookie.com', 'https://www.youtube.com']);
export const READY_TIMEOUT_MS = 10000;
export const VIDEO_PHASES = Object.freeze({ POSTER: 'poster', LOADING: 'loading', READY: 'ready', FAILED: 'failed' });
export const VIDEO_FAILED_TEXT = 'This video is not available right now. You can keep reading the lesson.';

export const initialVideoState = Object.freeze({ phase: VIDEO_PHASES.POSTER, attempt: 0 });

export function videoReducer(state, action) {
  const { POSTER, LOADING, READY, FAILED } = VIDEO_PHASES;
  switch (action.type) {
    case 'play':
      return state.phase === POSTER ? { phase: LOADING, attempt: 0 } : state;
    case 'retry':
      return state.phase === FAILED ? { phase: LOADING, attempt: 0 } : state;
    case 'ready':
      return state.phase === LOADING && action.attempt === state.attempt ? { ...state, phase: READY } : state;
    case 'error':
    case 'timeout':
      // A late event from a player that was already replaced is ignored.
      if (action.attempt !== state.attempt || (state.phase !== LOADING && state.phase !== READY)) return state;
      if (action.type === 'timeout' && state.phase === READY) return state;
      return state.attempt + 1 < VIDEO_HOSTS.length ? { phase: LOADING, attempt: state.attempt + 1 } : { phase: FAILED, attempt: state.attempt };
    case 'ended':
      return { phase: POSTER, attempt: 0 };
    default:
      return state;
  }
}

/** The still picture YouTube keeps for every video (an image only, no player). */
export function videoThumbnail(videoId) {
  return /^[A-Za-z0-9_-]{11}$/.test(String(videoId ?? '')) ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
}
