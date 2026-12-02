import { useEffect, useId, useState } from 'react';
import Icon from '../../../common/Icon.jsx';
import { SpeakerIcon } from '../../sound/MissionSound.jsx';

const SLIDERS = [
  ['music', 'Music'],
  ['voice', 'Voice'],
  ['ambience', 'Ambience'],
  ['sfx', 'Effects'],
];

function Credits({ onClose }) {
  const [list, setList] = useState(null);
  useEffect(() => {
    fetch('/audio/module-1/credits.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setList(Array.isArray(d?.credits) ? d.credits : []))
      .catch(() => setList([]));
  }, []);
  return (
    <div className="sg-credits">
      <header><strong>Sound credits</strong><button type="button" className="sg-iconbtn" onClick={onClose} aria-label="Close credits"><Icon name="x" size={16} /></button></header>
      {list === null && <p>Loading…</p>}
      {list?.length === 0 && <p>Every sound in this game is generated in code. No recordings are used yet.</p>}
      {list?.length > 0 && (
        <ul>
          {list.map((c) => (
            <li key={c.file}><strong>{c.title ?? c.file}</strong>{c.author ? ` by ${c.author}` : ''}{c.license ? ` · ${c.license}` : ''}{c.source ? <> · <a href={c.source} target="_blank" rel="noreferrer">source</a></> : null}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The game's sound panel: one master mute (the mission's), four layer volumes, Read aloud and Voice blips. */
export default function AudioSettings({ settings, update, muted, setMuted }) {
  const [open, setOpen] = useState(false);
  const [credits, setCredits] = useState(false);
  const uid = useId().replace(/:/g, '');
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  return (
    <div className="sg-audio">
      <button type="button" className="sg-iconbtn" data-own-sound aria-expanded={open} aria-controls={`${uid}-panel`} aria-label="Sound settings" title="Sound settings" onClick={() => setOpen((v) => !v)}>
        <SpeakerIcon muted={muted} />
      </button>
      {open && (
        <div id={`${uid}-panel`} className="sg-audio__panel" role="dialog" aria-label="Sound settings">
          <label className="sg-switch">
            <input type="checkbox" checked={!muted} onChange={(e) => setMuted(!e.target.checked)} />
            <span>Sound {muted ? 'off' : 'on'}</span>
          </label>
          {SLIDERS.map(([k, label]) => (
            <label key={k} className="sg-slider">
              <span>{label}</span>
              <input type="range" min="0" max="1" step="0.05" value={settings[k]} disabled={muted} onChange={(e) => update({ [k]: Number(e.target.value) })} aria-label={`${label} volume`} />
              <output>{Math.round(settings[k] * 100)}%</output>
            </label>
          ))}
          <label className="sg-switch">
            <input type="checkbox" checked={settings.readAloud} onChange={(e) => update({ readAloud: e.target.checked })} />
            <span>Read aloud (the browser&apos;s voice)</span>
          </label>
          <label className="sg-switch">
            <input type="checkbox" checked={settings.blips} onChange={(e) => update({ blips: e.target.checked })} />
            <span>Voice blips</span>
          </label>
          <button type="button" className="sg-link" onClick={() => setCredits((v) => !v)}>Sound credits</button>
          {credits && <Credits onClose={() => setCredits(false)} />}
        </div>
      )}
    </div>
  );
}
