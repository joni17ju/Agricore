import { useEffect, useRef, useState } from 'react';
import { shownPictures } from '../../../services/apiClient.js';
import { openPhoto, photoFileProblem, photoSizeCheck, cropPixels, uploadPhoto } from '../../../services/missionPhoto.js';
import { PHOTO_NOTE, PHOTO_RULES } from '../../../utils/missionContent.js';
import Button from '../../common/Button.jsx';
import { TextArea, TextInput } from '../../common/Form.jsx';
import Icon from '../../common/Icon.jsx';
import Modal from '../../common/Modal.jsx';
import CropBox from './CropBox.jsx';

const WHOLE = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });
const isWhole = (c) => c.x < 0.001 && c.y < 0.001 && c.w > 0.999 && c.h > 0.999;
const SIZE_ICON = { good: 'check-circle', warn: 'alert', block: 'x-circle' };

/**
 * Change one photo of a level: another file, a crop, the description (needed)
 * and the credit (optional). `part` is where the person came from: replace,
 * crop, alt or credit. Nothing is saved before "Use this photo", and that can
 * be undone in the editor.
 */
export default function PhotoDialog({ field, value, missionId, part = 'replace', onSave, onClose }) {
  const [photo, setPhoto] = useState(null); // an opened file or the opened current photo
  const [isNew, setIsNew] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [crop, setCrop] = useState(WHOLE);
  const [alt, setAlt] = useState(value?.alt ?? '');
  const [credit, setCredit] = useState({ author: '', licence: '', licenceUrl: '', source: '', ...(value?.credit ?? {}) });
  const [error, setError] = useState('');
  const [altError, setAltError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const altRef = useRef(null);
  const creditRef = useRef(null);
  const shown = value ? shownPictures(value.src) : null;

  const startCrop = async () => {
    setError('');
    try {
      if (!photo) setPhoto(await openPhoto(shown));
      setCropping(true);
    } catch (err) {
      setError(err.message);
    }
  };
  useEffect(() => {
    if (part === 'crop') startCrop();
    if (part === 'alt') altRef.current?.querySelector('textarea')?.focus();
    if (part === 'credit') creditRef.current?.querySelector('input')?.focus();
    // Only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const bad = photoFileProblem(file);
    setError(bad);
    if (bad) return;
    try {
      const opened = await openPhoto(file);
      setPhoto(opened);
      setIsNew(true);
      setCrop(WHOLE);
      setCropping(true);
      // The words and the credit belong to the old photo.
      setAlt('');
      setCredit({ author: '', licence: '', licenceUrl: '', source: '' });
    } catch (err) {
      setError(err.message);
    }
  };

  const changed = isNew || (cropping && !isWhole(crop));
  const size = photo && changed ? cropPixels(photo, crop) : { sw: value?.width ?? 0, sh: value?.height ?? 0 };
  const check = changed || value?.width ? photoSizeCheck(size.sw, size.sh) : null;

  const save = async () => {
    setError('');
    if (!alt.trim()) {
      setAltError('Write what the photo shows. Students who cannot see it hear this text.');
      altRef.current?.querySelector('textarea')?.focus();
      return;
    }
    setBusy(true);
    try {
      const file = changed ? await uploadPhoto(missionId, photo, crop) : { src: value.src, small: value.small, width: value.width, height: value.height };
      const hasCredit = Object.values(credit).some((v) => String(v ?? '').trim());
      const bad = onSave({ src: file.src, small: file.small, width: file.width, height: file.height, alt, credit: hasCredit ? credit : null });
      if (bad) setError(bad); else onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const blocked = changed && check?.level === 'block';
  return (
    <Modal
      isOpen onClose={onClose} size="lg" title={`Change photo: ${field.label}`} description={field.help}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon="check" onClick={save} isLoading={busy} disabled={blocked || (!value && !isNew)}>{changed ? 'Use this photo' : 'Save'}</Button>
        </>
      )}
    >
      <div className="mce-photo">
        <div className="mce-photo__view">
          {cropping && photo
            ? <CropBox src={photo.url} crop={crop} onChange={setCrop} alt={isNew ? 'The new photo' : alt} />
            : shown ? <img className="mce-photo__now" src={shown} alt={alt || field.label} /> : <p className="edit-slot is-photo"><Icon name="image" size={20} /> No photo yet</p>}
          {cropping && <p className="text-sm text-muted">Drag the frame or its corners to crop. {!isWhole(crop) && <button type="button" className="mce-link" onClick={() => setCrop(WHOLE)}>Use the whole photo</button>}</p>}
          {check && <p className={`mce-size is-${check.level}`} role="status"><Icon name={SIZE_ICON[check.level]} size={18} /> {check.text}</p>}
          <div className="mce-photo__buttons">
            <Button variant={isNew ? 'secondary' : 'primary'} icon="upload" onClick={() => fileRef.current?.click()}>{isNew ? 'Choose another photo' : 'Choose a photo'}</Button>
            {!cropping && value && <Button variant="secondary" icon="expand" onClick={startCrop}>Crop</Button>}
          </div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" onChange={choose} tabIndex={-1} aria-hidden="true" data-testid="photo-file" />
          <p className="mce-note"><Icon name="info" size={18} /> {PHOTO_NOTE}</p>
        </div>
        <div className="mce-photo__form">
          {error && <p className="form-error" role="alert"><Icon name="alert" size={16} /> {error}</p>}
          <div ref={altRef}>
            <TextArea label="What the photo shows (alt text)" value={alt} onChange={(e) => { setAlt(e.target.value); setAltError(''); }} rows={3} maxLength={PHOTO_RULES.maxAlt} required error={altError} hint="One short sentence. Do not give the answer away." />
          </div>
          <fieldset className="mce-credit" ref={creditRef}>
            <legend>Credit (optional)</legend>
            <TextInput label="Who made the photo" value={credit.author} onChange={(e) => setCredit({ ...credit, author: e.target.value })} maxLength={PHOTO_RULES.maxCredit} />
            <TextInput label="License" value={credit.licence} onChange={(e) => setCredit({ ...credit, licence: e.target.value })} maxLength={60} placeholder="For example CC BY 4.0" />
            <TextInput label="Link to the photo" value={credit.source} onChange={(e) => setCredit({ ...credit, source: e.target.value })} maxLength={400} placeholder="https://" />
            <p className="text-sm text-muted">Students see the credit behind the small (i) button and on the Photo credits page.</p>
          </fieldset>
        </div>
      </div>
    </Modal>
  );
}
