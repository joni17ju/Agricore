import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLES } from '../constants/roles.js';
import { SIDES, publicScenario, validateLabellingScenario } from '../utils/photoLabelling.js';
import Icon from '../components/common/Icon.jsx';
import LabelBoard from '../components/missions/labelling/LabelBoard.jsx';
import '../components/missions/labelling/labelling.css';

const silent = { drop() {}, pickup() {}, click() {} };
const blankRound = { id: '', status: 'pending photo', title: '', intro: '', photo: '', credit: '', license: '', labels: [], decoys: [] };
const slugify = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const round1 = (v) => Math.round(v * 10) / 10;

/**
 * Calibrate tool for photo-labelling rounds (development, or instructors).
 *
 *   /labelling/calibrate?round=module-4/goosegrass-whole-plant
 *
 * Loads the round file and its photo from public/images/labelling/ (or a
 * photo picked from this computer), then: click the photo to add a point,
 * drag a point to move it, select it to type its label text, side and fact,
 * or delete it. Preview shows the real game board with arrows. Copy or
 * download the JSON and save it next to the photo with the same name.
 */
export default function LabellingCalibratePage() {
  const { user } = useAuth();
  const allowed = import.meta.env.DEV || user?.role === ROLES.INSTRUCTOR;
  const [params, setParams] = useSearchParams();
  const roundPath = params.get('round') ?? '';
  const [data, setData] = useState(blankRound);
  const [imageUrl, setImageUrl] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const imgRef = useRef(null);
  const dragRef = useRef(null);
  const folder = roundPath.includes('/') ? roundPath.split('/')[0] : 'module-4';

  // Load a round from the photo folder.
  useEffect(() => {
    if (!roundPath || !allowed) return;
    const base = `/images/labelling/${roundPath}`;
    fetch(`${base}.json`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`No ${roundPath}.json yet: starting a new round.`))))
      .then((json) => {
        setData({ ...blankRound, ...json });
        setImageUrl(`/images/labelling/${folder}/${json.photo || `${roundPath.split('/').pop()}.jpg`}`);
        setStatus(`Loaded ${roundPath}.json`);
      })
      .catch((e) => {
        const id = roundPath.split('/').pop();
        setData({ ...blankRound, id, photo: `${id}.jpg` });
        setImageUrl(`${base}.jpg`);
        setStatus(e.message);
      });
  }, [roundPath, folder, allowed]);

  const pickFile = (file) => {
    if (!file) return;
    setImageUrl(URL.createObjectURL(file));
    const id = data.id || slugify(file.name.replace(/\.[a-z]+$/i, ''));
    const ext = (file.name.match(/\.(jpe?g|webp|png)$/i)?.[1] ?? 'jpg').toLowerCase();
    setData((d) => ({ ...d, id, photo: `${id}.${ext === 'jpeg' ? 'jpg' : ext}` }));
    setStatus(`Using ${file.name} from this computer. Save it as ${id}.${ext === 'jpeg' ? 'jpg' : ext} in public/images/labelling/${folder}/.`);
  };

  /** Pointer position as a percentage of the photo itself (not its frame). */
  const toPercent = useCallback((e) => {
    const img = imgRef.current;
    const r = img.getBoundingClientRect();
    return { x: round1(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100))), y: round1(Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100))) };
  }, []);

  const onPhotoClick = (e) => {
    if (dragRef.current?.moved) return;
    const { x, y } = toPercent(e);
    const n = data.labels.length + 1;
    const label = { id: `label-${n}`, text: '', x, y, side: 'auto', fact: '' };
    setData((d) => ({ ...d, labels: [...d.labels, label] }));
    setSelected(data.labels.length);
  };
  const onPointDown = (e, i) => {
    e.stopPropagation();
    setSelected(i);
    dragRef.current = { i, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    d.moved = true;
    const { x, y } = toPercent(e);
    setData((s) => ({ ...s, labels: s.labels.map((l, k) => (k === d.i ? { ...l, x, y } : l)) }));
  };
  const onPointUp = () => {
    window.setTimeout(() => {
      dragRef.current = null;
    }, 0);
  };

  const setLabel = (i, patch) => setData((d) => ({ ...d, labels: d.labels.map((l, k) => (k === i ? { ...l, ...patch } : l)) }));
  const removeLabel = (i) => {
    setData((d) => ({ ...d, labels: d.labels.filter((_, k) => k !== i) }));
    setSelected(null);
  };

  const output = useMemo(() => ({ ...data, status: 'ready', labels: data.labels.map((l) => ({ ...l, id: l.id || slugify(l.text) })) }), [data]);
  const issues = useMemo(() => validateLabellingScenario({ rounds: [{ ...output, image: `/images/labelling/${folder}/${output.photo || 'x.jpg'}` }] }), [output, folder]);
  const json = `${JSON.stringify(output, null, 2)}\n`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatus('Copy is blocked here: select the JSON text and copy it by hand.');
    }
  };
  const download = () => {
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${output.id || 'round'}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (!allowed) {
    return (
      <main className="lab-cal">
        <h1>Calibrate tool</h1>
        <p>This tool is for instructors. <Link to="/login">Sign in</Link> with an instructor account.</p>
      </main>
    );
  }

  const previewRound = preview && imageUrl && output.labels.length
    ? publicScenario({ rounds: [{ ...output, image: imageUrl }] }).rounds[0]
    : null;
  const previewCards = output.labels.map((l, i) => ({ id: `p${i}`, text: l.text || `Label ${i + 1}` }));
  const previewPlacements = Object.fromEntries(output.labels.map((_, i) => [`b${i + 1}`, `p${i}`]));

  return (
    <main className="lab-cal">
      <header className="lab-cal__head">
        <h1><Icon name="target" size={22} /> Calibrate a labelling photo</h1>
        <form
          className="lab-cal__load"
          onSubmit={(e) => {
            e.preventDefault();
            const v = new FormData(e.currentTarget).get('round');
            setParams(v ? { round: String(v) } : {});
          }}
        >
          <label>Round <input name="round" defaultValue={roundPath} placeholder="module-4/goosegrass-whole-plant" /></label>
          <button type="submit" className="lab-cal__btn">Load</button>
          <label className="lab-cal__btn lab-cal__file">
            <Icon name="upload" size={16} /> Use a photo from this computer
            <input type="file" accept="image/jpeg,image/webp,image/png" onChange={(e) => pickFile(e.target.files?.[0])} />
          </label>
        </form>
        {status && <p className="lab-cal__status" role="status">{status}</p>}
      </header>

      <div className="lab-cal__grid">
        <section>
          <div className="lab-cal__toolbar">
            <span>{preview ? 'Preview: the game board with arrows (labels shown in their boxes).' : 'Click the photo to add a point. Drag a point to move it.'}</span>
            <button type="button" className="lab-cal__btn" onClick={() => setPreview((v) => !v)} disabled={!output.labels.length}>{preview ? 'Back to editing' : 'Preview arrows'}</button>
          </div>
          {previewRound ? (
            <div className="lab-game">
              <LabelBoard round={previewRound} cards={previewCards} placements={previewPlacements} onPlace={() => {}} marks={{}} locked reveal={null} hintBox={null} selected={null} setSelected={() => {}} sound={silent} />
            </div>
          ) : imageUrl ? (
            <div className="lab-cal__photo" onPointerMove={onPointMove} onPointerUp={onPointUp}>
              {/* The image itself is the click target, so the percentages are of the photo, not its frame. */}
              <img ref={imgRef} src={imageUrl} alt="Photo being calibrated" onClick={onPhotoClick} draggable={false} onError={() => setStatus(`The photo ${data.photo} is not in public/images/labelling/${folder}/ yet. Pick it from this computer, or add the file and reload.`)} />
              {data.labels.map((l, i) => (
                <button
                  key={i}
                  type="button"
                  className={`lab-marker lab-cal__point ${selected === i ? 'is-hint' : ''}`}
                  style={{ left: `${l.x}%`, top: `${l.y}%` }}
                  onPointerDown={(e) => onPointDown(e, i)}
                  aria-label={`Point ${i + 1}: ${l.text || 'no text yet'} at ${l.x}%, ${l.y}%`}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          ) : (
            <p className="lab-cal__empty">Load a round (for example module-4/goosegrass-whole-plant) or pick a photo from this computer.</p>
          )}
        </section>

        <section className="lab-cal__form">
          <label>Round id (file name) <input value={data.id} onChange={(e) => setData((d) => ({ ...d, id: slugify(e.target.value) }))} /></label>
          <label>Photo file <input value={data.photo} onChange={(e) => setData((d) => ({ ...d, photo: e.target.value.trim() }))} placeholder="name.jpg" /></label>
          <label>Title <input value={data.title} onChange={(e) => setData((d) => ({ ...d, title: e.target.value }))} /></label>
          <label>Short intro <textarea rows={2} value={data.intro} onChange={(e) => setData((d) => ({ ...d, intro: e.target.value }))} /></label>
          <label>Photo credit <input value={data.credit} onChange={(e) => setData((d) => ({ ...d, credit: e.target.value }))} placeholder="Photographer or source" /></label>
          <label>License <input value={data.license} onChange={(e) => setData((d) => ({ ...d, license: e.target.value }))} placeholder="CC BY 4.0, Used with permission..." /></label>

          <h2>Points ({data.labels.length})</h2>
          <ol className="lab-cal__points">
            {data.labels.map((l, i) => (
              <li key={i} className={selected === i ? 'is-selected' : ''} onFocus={() => setSelected(i)}>
                <div className="lab-cal__row">
                  <strong>{i + 1}</strong>
                  <input aria-label={`Label ${i + 1} text`} value={l.text} onChange={(e) => setLabel(i, { text: e.target.value, id: !l.id || l.id.startsWith('label-') || l.id === slugify(l.text) ? slugify(e.target.value) || l.id : l.id })} placeholder="Label text" />
                  <select aria-label={`Label ${i + 1} side`} value={l.side ?? 'auto'} onChange={(e) => setLabel(i, { side: e.target.value })}>
                    {SIDES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button type="button" className="lab-cal__btn is-danger" onClick={() => removeLabel(i)} aria-label={`Delete point ${i + 1}`}><Icon name="trash" size={15} /></button>
                </div>
                <textarea aria-label={`Label ${i + 1} fact`} rows={2} value={l.fact ?? ''} onChange={(e) => setLabel(i, { fact: e.target.value })} placeholder="A short fact shown when this label is right" />
                <small>x {l.x}% · y {l.y}% · id {l.id}</small>
              </li>
            ))}
          </ol>

          <h2>Decoy cards (fit nowhere)</h2>
          {data.decoys.map((x, i) => (
            <div key={i} className="lab-cal__row">
              <input aria-label={`Decoy ${i + 1}`} value={x.text} onChange={(e) => setData((d) => ({ ...d, decoys: d.decoys.map((y, k) => (k === i ? { id: slugify(e.target.value) || y.id, text: e.target.value } : y)) }))} />
              <button type="button" className="lab-cal__btn is-danger" onClick={() => setData((d) => ({ ...d, decoys: d.decoys.filter((_, k) => k !== i) }))} aria-label={`Delete decoy ${i + 1}`}><Icon name="trash" size={15} /></button>
            </div>
          ))}
          {data.decoys.length < 3 && <button type="button" className="lab-cal__btn" onClick={() => setData((d) => ({ ...d, decoys: [...d.decoys, { id: `decoy-${d.decoys.length + 1}`, text: '' }] }))}><Icon name="plus" size={15} /> Add a decoy</button>}

          <h2>Result</h2>
          {issues.errors.length > 0 && <ul className="lab-cal__issues">{issues.errors.map((e) => <li key={e.path + e.message}>{e.message}</li>)}</ul>}
          <textarea className="lab-cal__json" readOnly rows={10} value={json} aria-label="Round JSON" />
          <div className="lab-cal__row">
            <button type="button" className="lab-cal__btn is-primary" onClick={copy}><Icon name="copy" size={15} /> {copied ? 'Copied!' : 'Copy JSON'}</button>
            <button type="button" className="lab-cal__btn" onClick={download}><Icon name="save" size={15} /> Download {output.id || 'round'}.json</button>
          </div>
          <p className="lab-cal__note">Save it as <code>public/images/labelling/{folder}/{output.id || 'name'}.json</code> next to <code>{output.photo || 'name.jpg'}</code>, then run <code>npm run check:labelling</code>.</p>
        </section>
      </div>
    </main>
  );
}
