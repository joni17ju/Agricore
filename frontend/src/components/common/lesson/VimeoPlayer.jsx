import { useEffect, useRef, useState } from 'react';
import Icon from '../Icon.jsx';
import PlayerFrame from './PlayerFrame.jsx';

const ORIGIN = 'https://player.vimeo.com';

/**
 * A Vimeo video with our own controls. The frame is made only after a tap,
 * without the title, byline and portrait. Commands go through Vimeo's
 * postMessage API. At the end the poster returns.
 */
export default function VimeoPlayer({ videoId, title }) {
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [volume, setVolume] = useState(1);
  const frame = useRef(null);
  const send = (method, value) => frame.current?.contentWindow?.postMessage(JSON.stringify(value === undefined ? { method } : { method, value }), ORIGIN);

  useEffect(() => {
    if (!started) return undefined;
    const listen = (event) => {
      if (event.origin !== ORIGIN || event.source !== frame.current?.contentWindow) return;
      let data;
      try { data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
      if (data.event === 'ready') {
        setReady(true);
        for (const name of ['play', 'pause', 'finish', 'timeupdate']) send('addEventListener', name);
      } else if (data.event === 'play') setPlaying(true);
      else if (data.event === 'pause') setPlaying(false);
      else if (data.event === 'timeupdate') {
        setTime(data.data.seconds);
        setLength(data.data.duration);
      } else if (data.event === 'finish') {
        setStarted(false);
        setReady(false);
        setPlaying(false);
        setTime(0);
      }
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [started]);

  const toggle = () => {
    if (!started) setStarted(true);
    else send(playing ? 'pause' : 'play');
  };

  return (
    <PlayerFrame
      title={title}
      controls={{
        title, playing, ready, muted, time, length, volume,
        onToggle: toggle,
        onReplay: () => { send('setCurrentTime', 0); send('play'); },
        onMute: () => { send('setVolume', muted ? volume || 1 : 0); setMuted(!muted); },
        onVolume: (value) => { send('setVolume', value); setVolume(value); setMuted(value === 0); },
        onSeek: (value) => { send('setCurrentTime', value); setTime(value); },
      }}
    >
      <div className="watch-card__screen">
        {started ? (
          <iframe
            ref={frame}
            src={`${ORIGIN}/video/${videoId}?autoplay=1&title=0&byline=0&portrait=0&dnt=1&playsinline=1&api=1`}
            title={title}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="autoplay; picture-in-picture; fullscreen"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
          />
        ) : (
          <button type="button" className="watch-card__poster" onClick={toggle} aria-label={`Play video: ${title}`}>
            <span className="watch-card__disc" aria-hidden="true"><Icon name="play" size={28} /></span>
            <span aria-hidden="true">Tap to load the video</span>
          </button>
        )}
      </div>
    </PlayerFrame>
  );
}
