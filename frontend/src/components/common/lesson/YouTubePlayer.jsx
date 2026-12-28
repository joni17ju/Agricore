import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import Icon from '../Icon.jsx';
import PlayerFrame from './PlayerFrame.jsx';
import { loadYouTubeApi, YOUTUBE_PLAYER_VARS } from './youtubeApi.js';
import { initialVideoState, READY_TIMEOUT_MS, VIDEO_FAILED_TEXT, VIDEO_HOSTS, VIDEO_PHASES, videoReducer, videoThumbnail } from '../../../utils/videoLoad.js';

const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;

/**
 * A YouTube video that plays inside the lesson, with our own controls under it.
 * First a poster (the video's still picture, a play button and the title);
 * the player loads only after a tap. The privacy enhanced address is tried
 * first; if it gives an error or is not ready in 10 seconds, the normal embed
 * address is tried once; if that fails too, a friendly card with "Try again"
 * shows in the same 16:9 box. No browser error page or address is ever shown,
 * and nothing sends the student away to YouTube. When the video ends, the
 * player is removed and our poster returns.
 */
export default function YouTubePlayer({ videoId, title }) {
  const [load, send] = useReducer(videoReducer, initialVideoState);
  const started = load.phase === VIDEO_PHASES.LOADING || load.phase === VIDEO_PHASES.READY;
  const ready = load.phase === VIDEO_PHASES.READY;
  const failed = load.phase === VIDEO_PHASES.FAILED;
  const { attempt } = load;
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [tracks, setTracks] = useState([]);
  const [captions, setCaptions] = useState(false);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const holder = useRef(null);
  const player = useRef(null);

  const reset = useCallback(() => {
    player.current?.destroy?.();
    player.current = null;
    holder.current?.replaceChildren();
    send({ type: 'ended' });
    setPlaying(false);
    setTime(0);
    setTracks([]);
    setCaptions(false);
    setMuted(false);
    setSpeed(1);
  }, []);

  useEffect(() => {
    if (!started) return undefined;
    let live = true;
    // A page that never answers (or a browser error page inside the frame,
    // which sends no event) counts as an error after 10 seconds.
    const timer = window.setTimeout(() => { if (live) send({ type: 'timeout', attempt }); }, READY_TIMEOUT_MS);
    const fail = () => { if (live) send({ type: 'error', attempt }); };
    loadYouTubeApi().then((YT) => {
      if (!live || !holder.current) return;
      const node = document.createElement('div');
      holder.current.replaceChildren(node);
      player.current = new YT.Player(node, {
        host: VIDEO_HOSTS[attempt],
        videoId,
        width: '100%',
        height: '100%',
        playerVars: { ...YOUTUBE_PLAYER_VARS, origin: window.location.origin },
        events: {
          onReady: ({ target }) => {
            if (!live) return;
            window.clearTimeout(timer);
            const frame = target.getIframe?.();
            if (frame) frame.title = title;
            send({ type: 'ready', attempt });
            setLength(target.getDuration());
            target.playVideo();
          },
          onStateChange: ({ data, target }) => {
            if (data === PLAYING) {
              setPlaying(true);
              setLength(target.getDuration());
            } else if (data === PAUSED) setPlaying(false);
            else if (data === ENDED) {
              // Back to the start and our poster, so no end screen stays up.
              target.seekTo(0, true);
              target.pauseVideo();
              reset();
            }
          },
          // The captions list arrives only for videos that have captions.
          onApiChange: ({ target }) => {
            const list = target.getOption?.('captions', 'tracklist') ?? [];
            setTracks(list);
            target.setOption?.('captions', 'track', {});
          },
          onError: fail,
        },
      });
    }).catch(fail);
    return () => {
      live = false;
      window.clearTimeout(timer);
      player.current?.destroy?.();
      player.current = null;
    };
    // Runs again only for a new attempt (or a new video), not when the player becomes ready.
  }, [started, attempt, videoId, title, reset]);

  useEffect(() => () => player.current?.destroy?.(), []);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setInterval(() => setTime(player.current?.getCurrentTime?.() ?? 0), 250);
    return () => window.clearInterval(timer);
  }, [playing]);

  const toggle = () => {
    if (failed) send({ type: 'retry' });
    else if (!started) send({ type: 'play' });
    else if (!ready) return;
    else if (playing) player.current.pauseVideo();
    else player.current.playVideo();
  };
  const replay = () => {
    if (!ready) {
      send({ type: failed ? 'retry' : 'play' });
      return;
    }
    player.current.seekTo(0, true);
    setTime(0);
    player.current.playVideo();
  };
  const mute = () => {
    if (muted) player.current.unMute();
    else player.current.mute();
    setMuted(!muted);
  };
  const toggleCaptions = () => {
    player.current.setOption('captions', 'track', captions ? {} : tracks[0]);
    setCaptions(!captions);
  };

  const changeVolume = (value) => {
    player.current?.setVolume?.(Math.round(value * 100));
    if (value === 0) player.current?.mute?.();
    else player.current?.unMute?.();
    setVolume(value);
    setMuted(value === 0);
  };
  const changeSpeed = (value) => {
    player.current?.setPlaybackRate?.(value);
    setSpeed(value);
  };

  const thumb = videoThumbnail(videoId);

  return (
    <PlayerFrame
      title={title}
      controls={{
        title, playing, ready, muted, time, length, captions, volume, speed,
        onToggle: toggle, onReplay: replay, onMute: mute,
        onVolume: changeVolume,
        onSpeed: changeSpeed,
        onCaptions: tracks.length > 0 ? toggleCaptions : null,
        onSeek: (value) => { setTime(value); player.current?.seekTo(value, true); },
      }}
    >
      <div className="watch-card__screen" data-video-state={load.phase}>
        <div ref={holder} className="watch-card__player" hidden={!started} />
        {started && !ready && (
          <div className="watch-card__loading" role="status">
            {thumb && <img className="watch-card__thumb" src={thumb} alt="" />}
            <span className="watch-card__spinner" aria-hidden="true" />
            <span className="visually-hidden">Loading the video</span>
          </div>
        )}
        {load.phase === VIDEO_PHASES.POSTER && (
          <button type="button" className="watch-card__poster" onClick={toggle} aria-label={`Play video: ${title}`}>
            {thumb && <img className="watch-card__thumb" src={thumb} alt="" loading="lazy" />}
            <span className="watch-card__disc" aria-hidden="true"><Icon name="play" size={28} /></span>
            <span className="watch-card__poster-title" aria-hidden="true">{title}</span>
          </button>
        )}
        {failed && (
          <div className="watch-card__failed" role="status">
            {thumb && <img className="watch-card__thumb" src={thumb} alt="" />}
            <div className="watch-card__failed-box">
              <p>{VIDEO_FAILED_TEXT}</p>
              <button type="button" className="watch-card__again" onClick={() => send({ type: 'retry' })}>
                <Icon name="refresh" size={18} /> Try again
              </button>
            </div>
          </div>
        )}
      </div>
    </PlayerFrame>
  );
}
