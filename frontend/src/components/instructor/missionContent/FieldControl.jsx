import { useEffect, useId, useRef, useState } from 'react';
import { shownPictures } from '../../../services/apiClient.js';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';

/** A text field that keeps what is typed until it is saved: on Enter, or when the person leaves it. Esc puts the old text back. */
function TextField({ field, value, onSave, problem, autoFocus }) {
  const id = useId();
  const [text, setText] = useState(value ?? '');
  const [error, setError] = useState('');
  const ref = useRef(null);
  // A new value from outside (undo, the game screen) shows here, unless something else is being typed.
  const [known, setKnown] = useState(value);
  if (known !== value) {
    setKnown(value);
    if (text === (known ?? '')) { setText(value ?? ''); setError(''); }
  }
  useEffect(() => { if (autoFocus) ref.current?.focus({ preventScroll: true }); }, [autoFocus]);
  const save = () => { if (text !== (value ?? '')) setError(onSave(text)); };
  const Tag = field.kind === 'long' ? 'textarea' : 'input';
  const bad = error || problem;
  return (
    <div className={`mce-field ${bad ? 'is-bad' : ''}`}>
      <label htmlFor={id}>{field.label}{field.required && <span className="mce-req" aria-hidden="true"> *</span>}</label>
      <Tag
        id={id} ref={ref} className={`input ${field.kind === 'long' ? 'input--textarea' : ''}`} value={text} placeholder={field.slot ?? (field.required ? 'Add text' : 'Empty')}
        required={field.required} aria-invalid={Boolean(bad)} aria-describedby={`${id}-foot`} {...(field.kind === 'long' ? { rows: Math.min(6, Math.max(2, Math.ceil(text.length / 38))) } : { type: 'text' })}
        onChange={(e) => { setText(e.target.value); setError(''); }}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.stopPropagation(); setText(value ?? ''); setError(''); }
          if (e.key === 'Enter' && !(field.kind === 'long' && e.shiftKey)) { e.preventDefault(); save(); }
        }}
      />
      <p className="mce-field__foot" id={`${id}-foot`}>
        <span className={bad ? 'mce-field__bad' : 'text-muted'}>{bad || field.help || ''}</span>
        <span className={text.length > field.limit ? 'mce-field__bad' : 'text-muted'}>{text.length} / {field.limit}</span>
      </p>
    </div>
  );
}

function ChoiceField({ field, value, onSave, problem }) {
  const id = useId();
  const [error, setError] = useState('');
  const bad = error || problem;
  const known = field.options.some((o) => o.value === value);
  return (
    <div className={`mce-field ${bad ? 'is-bad' : ''}`}>
      <label htmlFor={id}>{field.label}{field.required && <span className="mce-req" aria-hidden="true"> *</span>}</label>
      <div className="select">
        <select id={id} className="input select__control" value={known ? value : ''} aria-invalid={Boolean(bad)} aria-describedby={`${id}-foot`} onChange={(e) => setError(onSave(e.target.value))}>
          {!known && <option value="" disabled>Choose one</option>}
          {field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <Icon name="chevron-down" size={16} className="select__chevron" />
      </div>
      {(bad || field.help) && <p className="mce-field__foot" id={`${id}-foot`}><span className={bad ? 'mce-field__bad' : 'text-muted'}>{bad || field.help}</span></p>}
    </div>
  );
}

/** The right answer: one option ("Mark as correct") or more than one (tick all that are right). */
function AnswerField({ field, value, onSave, problem }) {
  const id = useId();
  const [error, setError] = useState('');
  const many = field.kind === 'answers';
  const list = many ? value ?? [] : [value];
  const bad = error || problem;
  const pick = (v) => setError(onSave(many ? (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]) : v));
  return (
    <fieldset className={`mce-field mce-answer ${bad ? 'is-bad' : ''}`} aria-describedby={`${id}-foot`}>
      <legend>{field.label}{field.required && <span className="mce-req" aria-hidden="true"> *</span>}</legend>
      {field.options.map((o) => {
        const on = list.includes(o.value);
        return (
          <label key={o.value} className={`mce-option ${on ? 'is-on' : ''}`}>
            <input type={many ? 'checkbox' : 'radio'} name={id} checked={on} onChange={() => pick(o.value)} />
            <span className="mce-option__text">{o.label}</span>
            <span className="mce-option__mark">{on ? <><Icon name="check" size={16} strokeWidth={3} /> Correct</> : many ? '' : <span className="mce-option__hint">Mark as correct</span>}</span>
          </label>
        );
      })}
      {(bad || field.help) && <p className="mce-field__foot" id={`${id}-foot`}><span className={bad ? 'mce-field__bad' : 'text-muted'}>{bad || field.help}</span></p>}
    </fieldset>
  );
}

const PHOTO_ACTIONS = [['replace', 'Replace', 'upload'], ['crop', 'Crop', 'expand'], ['alt', 'Alt text', 'edit'], ['credit', 'Credit', 'copy']];

function PhotoField({ field, value, onPhoto, problem }) {
  return (
    <div className={`mce-field ${problem ? 'is-bad' : ''}`} role="group" aria-label={field.label}>
      <span className="mce-field__label">{field.label}{field.required && <span className="mce-req" aria-hidden="true"> *</span>}</span>
      {value
        ? <img className="mce-field__photo" src={shownPictures(value.small ?? value.src)} alt={value.alt} loading="lazy" />
        : <button type="button" className="edit-slot is-photo" onClick={() => onPhoto(field, 'replace')}><Icon name="plus" size={18} /> Add photo</button>}
      {value && (
        <div className="mce-field__buttons">
          {PHOTO_ACTIONS.map(([part, label, icon]) => <Button key={part} size="sm" variant="secondary" icon={icon} onClick={() => onPhoto(field, part)} aria-label={`${label}: ${field.label}`}>{label}</Button>)}
        </div>
      )}
      <p className="mce-field__foot"><span className={problem ? 'mce-field__bad' : 'text-muted'}>{problem || (value?.credit?.author ? `Credit: ${value.credit.author}` : field.help ?? '')}</span></p>
    </div>
  );
}

/** A circle or a pin: the same place in numbers, for the keyboard and for phones. */
function PlaceField({ field, value, onSave, problem }) {
  const id = useId();
  const [error, setError] = useState('');
  const parts = field.kind === 'spot' ? [['x', 'Left to right', 0, 100], ['y', 'Top to bottom', 0, 100], ['r', 'Size', 1, 30]] : [['x', 'Left to right', 0, 100], ['y', 'Top to bottom', 0, 100]];
  const bad = error || problem;
  return (
    <fieldset className={`mce-field mce-place ${bad ? 'is-bad' : ''}`}>
      <legend>{field.label}</legend>
      {parts.map(([k, label, min, max]) => (
        <label key={k} htmlFor={`${id}-${k}`} className="mce-place__row">
          <span>{label}</span>
          <input id={`${id}-${k}`} type="range" min={min} max={max} step={0.5} value={value?.[k] ?? min} onChange={(e) => setError(onSave({ ...value, [k]: Number(e.target.value) }))} />
          <output htmlFor={`${id}-${k}`}>{Math.round((value?.[k] ?? min) * 10) / 10}</output>
        </label>
      ))}
      <p className="mce-field__foot"><span className={bad ? 'mce-field__bad' : 'text-muted'}>{bad || (field.kind === 'spot' ? 'Drag the circle on the photo, or use the sliders.' : 'Drag the pin on the photo, or use the sliders.')}</span></p>
    </fieldset>
  );
}

const CONTROLS = { text: TextField, long: TextField, choice: ChoiceField, answer: AnswerField, answers: AnswerField, photo: PhotoField, spot: PlaceField, pin: PlaceField };

/** The right control for one field of a level. `value` is the value now; `onSave` answers '' or what is wrong. */
export default function FieldControl({ field, data, problem, onSave, onPhoto, autoFocus = false }) {
  const Control = CONTROLS[field.kind];
  // A circle keeps its own zoom, which is set by the system: only the place and the size are changed here.
  const raw = field.get(data);
  const value = raw && (field.kind === 'spot' || field.kind === 'pin') ? { x: raw.x, y: raw.y, ...(field.kind === 'spot' ? { r: raw.r } : {}) } : raw;
  return <Control field={field} value={value} problem={problem} onSave={(v) => onSave(field.key, v)} onPhoto={onPhoto} autoFocus={autoFocus} />;
}
