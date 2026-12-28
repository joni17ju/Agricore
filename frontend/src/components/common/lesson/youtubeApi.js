/**
 * Loads the YouTube IFrame Player API. Called only after the student taps
 * Play, so nothing from YouTube is requested before that.
 */
let pending = null;

export function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  pending ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      pending = null;
      script.remove();
      reject(new Error('The video player could not load.'));
    };
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return pending;
}

/** Player settings: our own controls. The addresses tried are in utils/videoLoad.js. */
export const YOUTUBE_PLAYER_VARS = Object.freeze({
  autoplay: 1,
  controls: 0,
  rel: 0,
  iv_load_policy: 3,
  disablekb: 1,
  playsinline: 1,
  fs: 0,
  enablejsapi: 1,
});
