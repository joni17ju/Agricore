import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLES } from '../constants/roles.js';
import { CAT_LABELS, FEATURE_CATS, publicIds } from '../utils/pestId.js';
import { api } from '../services/apiClient.js';
import Icon from '../components/common/Icon.jsx';
import LensStage from '../components/missions/pest/LensStage.jsx';
import { PHOTO_BASE } from '../components/missions/pest/SpecimenPhoto.jsx';
import '../components/missions/pest/pest.css';

const round1 = (v) => Math.round(v * 10) / 10;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const silent = { click() {}, pickup() {} };

/**
 * Hotspot calibration for the Bug Lab (development, or instructors).
 *
 *   /pest-lab/calibrate?level=3&specimen=l3-bph
 *
 * Loads the Module 3 levels (instructors receive the full level data), then
 * for one specimen: click the photo to add a hotspot, drag one to move it,
 * pick it to set its feature, radius and zoom, or delete it. "Try it in the game"
 * shows the real game view with these hotspots. Copy or download the JSON,
 * or copy generator lines to paste into
 * backend/content/pest-id/build-module-3.cjs, then run
 * npm run check:pest-lab (backend).
 */
export default function PestLabCalibratePage() {
  const { user } = useAuth();
  const allowed = import.meta.env.DEV || user?.role === ROLES.INSTRUCTOR;
  const [params, setParams] = useSearchParams();
  const level = Number(params.get('level') ?? 1);
  const specimenId = params.get('specimen') ?? '';
  const [levels, setLevels] = useState([]);
  const [features, setFeatures] = useState([]);
  const [photo, setPhoto] = useState(params.get('photo') ?? '');
  const [sel, setSel] = useState(null);
  const [status, setStatus] = useState('');
  const [lens, setLens] = useState(false);
  const [copied, setCopied] = useState('');
  const boxRef = useRef(null);
  const drag = useRef(null);

  // The Module 3 levels, through the API (an instructor receives the full data).
  useEffect(() => {
    if (!allowed || !user) return;
    (async () => {
      try {
        const modules = await api.get('/modules');
        const m3 = (modules.modules ?? modules.data ?? modules).find((m) => m.moduleNumber === 3);
        const lessons = await api.get(`/lessons?moduleId=${m3._id}`);
        const out = [];
        for (const l of lessons.lessons ?? lessons.data ?? lessons) {
          const r = await api.get(`/missions?lessonId=${l._id}`);
          for (const m of r.missions ?? r.data ?? r) if (m.gameType === 'pest-identification' && m.scenarioData?.lab >= 2) out.push(m);
        }
        out.sort((a, b) => a.levelNumber - b.levelNumber);
        setLevels(out.map((m, i) => ({ n: i + 1, title: m.scenarioData.title, data: m.scenarioData })));
        setStatus(out.length ? `Loaded ${out.length} Bug Lab levels.` : 'No Bug Lab levels found.');
      } catch (e) {
        setStatus(`Could not load the levels (${e.message}). You can still type a photo file name below.`);
      }
    })();
  }, [allowed, user]);

  const current = levels.find((l) => l.n === level);
  const spec = current?.data.specimens.find((s) => s.id === specimenId);
  // Load the chosen specimen's features once when it changes (state adjusted during render, not in an effect).
  const [loadedFor, setLoadedFor] = useState(null);
  if (spec && loadedFor !== spec) {
    setLoadedFor(spec);
    setFeatures(JSON.parse(JSON.stringify(spec.features ?? [])));
    setPhoto(spec.photo?.file ?? '');
    setSel(null);
    if (!spec.features) setStatus('This account receives only the student view (no saved hotspots). Sign in as an instructor to edit the saved ones.');
  }

  const toPct = (e) => {
    const r = boxRef.current.getBoundingClientRect();
    return { x: round1(clamp(((e.clientX - r.left) / r.width) * 100, 0, 100)), y: round1(clamp(((e.clientY - r.top) / r.height) * 100, 0, 100)) };
  };
  const onBoxDown = (e) => {
    if (e.target.closest('.plc-spot')) return;
    const p = toPct(e);
    const used = new Set(features.map((f) => f.cat));
    const cat = FEATURE_CATS.find((c) => !used.has(c)) ?? 'body';
    const f = { id: cat, cat, title: CAT_LABELS[cat], text: 'Describe this feature in easy words.', hotspot: { ...p, r: 6, zoom: 2 } };
    setFeatures((fs) => [...fs, f]);
    setSel(features.length);
  };
  const onSpotDown = (e, i) => {
    e.stopPropagation();
    setSel(i);
    drag.current = i;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onSpotMove = (e) => {
    if (drag.current === null) return;
    const p = toPct(e);
    setFeatures((fs) => fs.map((f, j) => (j === drag.current ? { ...f, hotspot: { ...f.hotspot, ...p } } : f)));
  };
  const set = (i, patch) => setFeatures((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const setHot = (i, patch) => setFeatures((fs) => fs.map((f, j) => (j === i ? { ...f, hotspot: { ...f.hotspot, ...patch } } : f)));

  const json = useMemo(() => JSON.stringify({ level, specimen: specimenId, photo, features }, null, 2), [level, specimenId, photo, features]);
  const lines = features.map((f) => (f.hotspot
    ? `      H('${f.cat}', ${f.hotspot.x}, ${f.hotspot.y}, ${f.hotspot.r}, ${f.hotspot.zoom}, ${JSON.stringify(f.title)}, ${JSON.stringify(f.text)}),`
    : `      C('${f.cat}', ${JSON.stringify(f.title)}, ${JSON.stringify(f.text)}),`)).join('\n');
  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      window.setTimeout(() => setCopied(''), 1500);
    } catch {
      setStatus('Copy is blocked here: select the text below and copy it.');
    }
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = `${specimenId || 'specimen'}-hotspots.json`;
    a.click();
  };

  if (!allowed) return <main className="plc"><p>This tool is for instructors.</p><Link to="/">Back</Link></main>;
  const ids = publicIds({ features });
  const preview = { id: specimenId || 'calibrate', card: spec?.card ?? 'arthropod', photo: photo ? { file: photo } : null, hotspots: features.filter((f) => f.hotspot).map((f) => ({ id: ids[f.id], ...f.hotspot })), chips: [] };

  return (
    <main className="plc">
      <header className="plc__head">
        <h1><Icon name="zoom-in" size={22} /> Bug Lab hotspot calibration</h1>
        <p className="pid-muted">{status}</p>
        <div className="plc__pick">
          <label>Level <select value={level} onChange={(e) => setParams({ level: e.target.value })}>{levels.map((l) => <option key={l.n} value={l.n}>{l.n}. {l.title}</option>)}</select></label>
          <label>Specimen <select value={specimenId} onChange={(e) => setParams({ level: String(level), specimen: e.target.value })}>
            <option value="">Choose…</option>
            {current?.data.specimens.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}
          </select></label>
          <label>Photo file <input value={photo} onChange={(e) => setPhoto(e.target.value.trim())} placeholder="grasshopper.webp" /></label>
          <button type="button" className="pid-btn" onClick={() => setLens((v) => !v)} aria-pressed={lens}>{lens ? 'Back to editing' : 'Try it in the game'}</button>
        </div>
      </header>
      <div className="plc__body">
        <div className="plc__stage">
          {lens ? (
            <div className="pid plc__lens"><div className="pid-stagebox"><LensStage specimen={preview} found={{}} onReveal={(id) => setStatus(`Revealed ${id} (preview only).`)} look={null} busy={false} sound={silent} calm={false} /></div></div>
          ) : photo ? (
            <div ref={boxRef} className="plc__box" onPointerDown={onBoxDown} onPointerMove={onSpotMove} onPointerUp={() => { drag.current = null; }}>
              <img src={`${PHOTO_BASE}${photo}`} alt="" draggable={false} />
              {features.map((f, i) => f.hotspot && (
                <button
                  key={`${f.id}-${i}`}
                  type="button"
                  className={`plc-spot ${sel === i ? 'is-sel' : ''}`}
                  style={{ left: `${f.hotspot.x}%`, top: `${f.hotspot.y}%`, width: `${f.hotspot.r * 2}%` }}
                  onPointerDown={(e) => onSpotDown(e, i)}
                  aria-label={`${f.cat} hotspot`}
                >
                  <span>{f.cat}</span>
                </button>
              ))}
            </div>
          ) : <p>Choose a specimen or type a photo file name.</p>}
          <p className="pid-muted">Click the photo to add a hotspot; drag one to move it. Positions are percent of the photo; the radius is percent of its width.</p>
        </div>
        <aside className="plc__side">
          <ol className="plc__list">
            {features.map((f, i) => (
              <li key={`${f.id}-${i}`} className={sel === i ? 'is-sel' : ''}>
                <button type="button" className="pid-linkbtn" onClick={() => setSel(i)}>{f.cat}{f.hotspot ? ` (${f.hotspot.x}, ${f.hotspot.y})` : ' (caption chip)'}</button>
                {sel === i && (
                  <div className="plc__edit">
                    <label>Feature <select value={f.cat} onChange={(e) => set(i, { cat: e.target.value, id: e.target.value })}>{FEATURE_CATS.map((c) => <option key={c} value={c}>{c}: {CAT_LABELS[c]}</option>)}</select></label>
                    <label>Title <input value={f.title} onChange={(e) => set(i, { title: e.target.value })} /></label>
                    <label>Text <textarea value={f.text} rows={3} onChange={(e) => set(i, { text: e.target.value })} /></label>
                    {f.hotspot ? (
                      <>
                        <label>Radius {f.hotspot.r}% <input type="range" min="1" max="20" step="0.5" value={f.hotspot.r} onChange={(e) => setHot(i, { r: Number(e.target.value) })} /></label>
                        <label>Zoom needed {f.hotspot.zoom}× <input type="range" min="1" max="8" step="0.5" value={f.hotspot.zoom} onChange={(e) => setHot(i, { zoom: Number(e.target.value) })} /></label>
                        <button type="button" className="pid-btn is-small" onClick={() => { const { hotspot: _h, ...rest } = f; setFeatures((fs) => fs.map((x, j) => (j === i ? rest : x))); }}>Make it a caption chip</button>
                      </>
                    ) : (
                      <button type="button" className="pid-btn is-small" onClick={() => setHot(i, { x: 50, y: 50, r: 6, zoom: 2 })}>Place it on the photo</button>
                    )}
                    <button type="button" className="pid-btn is-small" onClick={() => { setFeatures((fs) => fs.filter((_, j) => j !== i)); setSel(null); }}><Icon name="trash" size={14} /> Delete</button>
                  </div>
                )}
              </li>
            ))}
          </ol>
          <div className="plc__out">
            <button type="button" className="pid-btn" onClick={() => copy(json, 'json')}><Icon name="copy" size={14} /> {copied === 'json' ? 'Copied' : 'Copy JSON'}</button>
            <button type="button" className="pid-btn" onClick={download}><Icon name="save" size={14} /> Download JSON</button>
            <button type="button" className="pid-btn" onClick={() => copy(lines, 'lines')}><Icon name="code" size={14} /> {copied === 'lines' ? 'Copied' : 'Copy generator lines'}</button>
          </div>
          <textarea className="plc__json" readOnly value={lines} rows={8} aria-label="Generator lines" />
        </aside>
      </div>
    </main>
  );
}
