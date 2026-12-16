import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../Icon.jsx';
import PlayerControls from './PlayerControls.jsx';
import { loadYouTubeApi, YOUTUBE_HOST, YOUTUBE_PLAYER_VARS } from './youtubeApi.js';

const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;

/**
 * A YouTube video with our own controls under it. The player keeps its own
 * title, logo and links: nothing of ours is placed over it. When the video
 * ends, the player is removed and our poster returns.
 */
export default function YouTubePlayer({ videoId, title, source }) {
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [tracks, setTracks] = useState([]);
  const [captions, setCaptions] = useState(false);
  const [failed, setFailed] = useState(false);
  const holder = useRef(null);
  const player = useRef(null);

  const reset = useCallback(() => {
    player.current?.destroy?.();
    player.current = null;
    holder.current?.replaceChildren();
    setStarted(false);
    setReady(false);
    setPlaying(false);
    setTime(0);
    setTracks([]);
    setCaptions(false);
    setMuted(false);
  }, []);

  useEffect(() => {
    if (!started) return undefined;
    let live = true;
    loadYouTubeApi().then((YT) => {
      if (!live || !holder.current) return;
      const node = document.createElement('div');
      holder.current.replaceChildren(node);
      player.current = new YT.Player(node, {
        host: YOUTUBE_HOST,
        videoId,
        width: '100%',
        height: '100%',
        playerVars: { ...YOUTUBE_PLAYER_VARS, origin: window.location.origin },
        events: {
          onReady: ({ target }) => {
            if (!live) return;
            const frame = target.getIframe?.();
            if (frame) frame.title = title;
            setReady(true);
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
          onError: () => setFailed(true),
        },
      });
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [started, videoId, title, reset]);

  useEffect(() => () => player.current?.destroy?.(), []);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setInterval(() => setTime(player.current?.getCurrentTime?.() ?? 0), 250);
    return () => window.clearInterval(timer);
  }, [playing]);

  const toggle = () => {
    if (!started) setStarted(true);
    else if (!ready) return;
    else if (playing) player.current.pauseVideo();
    else player.current.playVideo();
  };
  const replay = () => {
    if (!ready) {
      setStarted(true);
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

  return (
    <>
      <div className="watch-card__screen">
        {failed && <p className="watch-card__failed" role="status">This video could not play. Open the source instead.</p>}
        <div ref={holder} className="watch-card__player" hidden={failed || !started} />
        {!failed && !started && (
          <button type="button" className="watch-card__poster" onClick={toggle} aria-label={`Play video: ${title}`}>
            <span className="watch-card__disc" aria-hidden="true"><Icon name="play" size={28} /></span>
            <span aria-hidden="true">Tap to load the video</span>
          </button>
        )}
      </div>

      {!failed && (
        <PlayerControls
          title={title} playing={playing} ready={ready} muted={muted} time={time} length={length} captions={captions}
          onToggle={toggle} onReplay={replay} onMute={mute}
          onCaptions={tracks.length > 0 ? toggleCaptions : null}
          onSeek={(value) => { setTime(value); player.current?.seekTo(value, true); }}
        />
      )}
      {failed && source && <p><a href={source} target="_blank" rel="noopener noreferrer">Watch it on YouTube</a></p>}
    </>
  );
}
