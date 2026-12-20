import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import Button from '../../common/Button.jsx';
import { TextInput } from '../../common/Form.jsx';
import QuestionImage from '../../common/lesson/QuestionImage.jsx';
import { ANSWER_WORDS, CROPS, PICTURE_FILE_TYPES, fileProblem } from '../../../utils/picturePrep.js';

/**
 * What the picture tools need from the lesson editor:
 * { upload(file, { crop }) => Promise<{ pictureId, width, height }>, figures: mediaAssets, assets: { [assetId]: asset } }.
 * Without it (no lesson yet) no picture tools are shown.
 */
export const PictureContext = createContext(null);

export const PICTURE_NOTE = 'Use your own photos or photos that are free to reuse, and add the credit.';

/** The checks of a description, in the words the teacher sees. */
export function altProblem(alt) {
  if (!String(alt ?? '').trim()) return 'Describe the picture in a few words. Students who cannot see it hear this.';
  if (ANSWER_WORDS.test(alt)) return 'Describe what the picture shows without giving the answer.';
  return '';
}

/**
 * "Add picture" for a question or a choice: a dashed drop area that becomes a
 * thumbnail with Replace, Edit and Remove. A picture is only kept with its
 * description (alt text); the credit is optional. Uploads go through the
 * lesson's picture upload (resized, compressed and stripped of metadata).
 */
export default function PictureField({ label, value, onChange, compact = false }) {
  const tools = useContext(PictureContext);
  const id = useId();
  const fileRef = useRef(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [picking, setPicking] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => () => { if (draft?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(draft.previewUrl); }, [draft]);
  if (!tools) return null;
  const figures = (tools.figures ?? []).filter((asset) => asset.type === 'image' && asset.url);

  const start = (file) => {
    const problem = fileProblem(file);
    if (problem) { setError(problem); return; }
    setError('');
    setTried(false);
    setPicking(false);
    setDraft({ file, previewUrl: URL.createObjectURL(file), crop: 'original', alt: value?.alt ?? '', credit: value?.credit ?? '' });
  };
  const fromFigure = (asset) => {
    setPicking(false);
    setTried(false);
    setDraft({ assetId: asset.assetId, previewUrl: asset.url, alt: value?.alt ?? '', credit: asset.credit ?? '', caption: asset.caption || asset.title || '' });
  };
  const editText = () => setDraft({ keep: true, previewUrl: null, alt: value.alt ?? '', credit: value.credit ?? '' });
  const cancel = () => { setDraft(null); setError(''); };

  const save = async () => {
    setTried(true);
    if (altProblem(draft.alt)) return;
    const words = { alt: draft.alt.trim(), ...(draft.credit.trim() ? { credit: draft.credit.trim() } : {}) };
    if (draft.keep) { onChange({ ...value, ...words, credit: words.credit }); setDraft(null); return; }
    if (draft.assetId) { onChange({ assetId: draft.assetId, ...words }); setDraft(null); return; }
    setBusy(true);
    setError('');
    try {
      const saved = await tools.upload(draft.file, { crop: draft.crop });
      onChange({ pictureId: saved.pictureId, width: saved.width, height: saved.height, ...words });
      setDraft(null);
    } catch (err) {
      setError(err.message || 'The picture could not be uploaded. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const fileInput = (
    <input ref={fileRef} type="file" accept={PICTURE_FILE_TYPES.join(',')} className="visually-hidden" tabIndex={-1} aria-hidden="true"
      onChange={(event) => { start(event.target.files?.[0]); event.target.value = ''; }} />
  );

  if (draft) {
    const problem = tried ? altProblem(draft.alt) : '';
    return (
      <div className={`se-pic se-pic--panel${compact ? ' is-compact' : ''}`} role="group" aria-label={label}>
        {fileInput}
        <p className="se-pic__label">{label}</p>
        <div className="se-pic__panel">
          {draft.previewUrl && (
            <span className={`se-pic__preview se-pic__preview--${draft.crop ?? 'original'}`}><img src={draft.previewUrl} alt="" /></span>
          )}
          {!draft.previewUrl && value && <span className="se-pic__preview"><QuestionImage image={value} assets={tools.assets} size="small" /></span>}
          <div className="se-pic__fields">
            {draft.file && (
              <div className="se-seg se-seg--small" role="radiogroup" aria-label="Crop">
                {CROPS.map((crop) => (
                  <button key={crop.key} type="button" role="radio" aria-checked={draft.crop === crop.key} className={draft.crop === crop.key ? 'is-on' : ''} onClick={() => setDraft({ ...draft, crop: crop.key })}>{crop.label}</button>
                ))}
              </div>
            )}
            <TextInput label="Describe the picture" required maxLength={200} value={draft.alt} error={problem || undefined}
              hint="A few words about what it shows, for students who cannot see it."
              onChange={(event) => setDraft({ ...draft, alt: event.target.value })} />
            {draft.caption && !draft.alt && <button type="button" className="se-link" onClick={() => setDraft({ ...draft, alt: draft.caption.slice(0, 200) })}>Use the caption</button>}
            <TextInput label="Photo credit (optional)" maxLength={200} value={draft.credit} placeholder="Photo: your name, or the source" onChange={(event) => setDraft({ ...draft, credit: event.target.value })} />
            <p className="se-help">{PICTURE_NOTE}</p>
            {error && <p className="se-error" role="alert"><Icon name="alert" size={16} /> {error}</p>}
            <div className="se-pic__buttons">
              <Button size="sm" icon="check" onClick={save} isLoading={busy}>{error && !busy ? 'Try again' : 'Use picture'}</Button>
              <Button size="sm" variant="secondary" onClick={cancel} disabled={busy}>Cancel</Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (value) {
    return (
      <div className={`se-pic se-pic--set${compact ? ' is-compact' : ''}`} role="group" aria-label={label}>
        {fileInput}
        <span className="se-pic__thumb"><QuestionImage image={value} assets={tools.assets} size="small" /></span>
        <div className="se-pic__about">
          <span className="se-pic__alt">{value.alt}</span>
          {value.credit && <span className="se-pic__credit">{value.credit}</span>}
        </div>
        <span className="se-pic__toolbar">
          <button type="button" className="se-tool" aria-label={`Replace ${label.toLowerCase()}`} title="Replace" onClick={() => fileRef.current?.click()}><Icon name="refresh" size={18} /></button>
          <button type="button" className="se-tool" aria-label={`Edit the description of ${label.toLowerCase()}`} title="Edit the description" onClick={editText}><Icon name="edit" size={18} /></button>
          <button type="button" className="se-tool se-tool--danger" aria-label={`Remove ${label.toLowerCase()}`} title="Remove" onClick={() => onChange(null)}><Icon name="trash" size={18} /></button>
        </span>
        {error && <p className="se-error" role="alert"><Icon name="alert" size={16} /> {error}</p>}
      </div>
    );
  }

  return (
    <div className={`se-pic${compact ? ' is-compact' : ''}`}>
      {fileInput}
      <button
        type="button"
        id={id}
        className={`se-drop${over ? ' is-over' : ''}`}
        onClick={() => fileRef.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => { event.preventDefault(); setOver(false); start(event.dataTransfer.files?.[0]); }}
      >
        <Icon name="image" size={compact ? 18 : 22} />
        <span className="se-drop__text"><strong>Add picture</strong>{!compact && <span>{label}. JPG, PNG or WebP up to 5 MB.</span>}</span>
        {compact && <span className="visually-hidden">: {label}</span>}
      </button>
      {figures.length > 0 && <button type="button" className="se-link se-pic__figures" aria-expanded={picking} onClick={() => setPicking(!picking)}>Choose from this lesson&apos;s figures</button>}
      {picking && (
        <ul className="se-figs" aria-label="This lesson's figures">
          {figures.map((asset) => (
            <li key={asset.assetId}>
              <button type="button" className="se-fig" onClick={() => fromFigure(asset)} aria-label={`Use ${asset.title || asset.caption || 'this figure'}`}>
                <img src={asset.url} alt="" loading="lazy" />
                <span>{asset.title || asset.caption || 'Figure'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="se-error" role="alert"><Icon name="alert" size={16} /> {error}</p>}
    </div>
  );
}
