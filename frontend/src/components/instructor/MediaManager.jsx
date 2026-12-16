import { useEffect, useRef, useState } from 'react';
import { useToast } from '../../context/ToastContext.jsx';
import { MAX_MOCK_UPLOAD_BYTES } from '../../constants/rules.js';
import { addFigure, moveFigure, removeMediaAsset, setFigureImage, setFigureVideo, updateMediaAsset } from '../../services/lessonService.js';
import { figureKind, hasFigureMedia } from '../../utils/lessonFigures.js';
import Button, { IconButton } from '../common/Button.jsx';
import { EmptyState } from '../common/Display.jsx';
import { SelectInput, TextArea, TextInput } from '../common/Form.jsx';
import { abstractionPlaces, placeIndexFor } from '../../utils/abstractionPlaces.js';
import Icon from '../common/Icon.jsx';
import Modal, { ConfirmDialog } from '../common/Modal.jsx';

const PHOTO_TYPES = 'image/jpeg,image/png,image/webp';
const LIMIT_MB = (MAX_MOCK_UPLOAD_BYTES / 1024 / 1024).toFixed(1);

/**
 * "Figures and photos" of a lesson: one compact card per figure with its
 * picture (or an "Add photo" box when it has none), title, caption and photo
 * credit, plus move up/down and Remove. A figure without a picture is kept
 * and saved, but students never see it.
 */
export default function MediaManager({ lesson, onChanged, uploadOpen, onUploadOpenChange, draft = false }) {
  const [assetToRemove, setAssetToRemove] = useState(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const toast = useToast();
  const items = lesson.mediaAssets ?? [];
  // 4 A's lessons: each figure shows inside the Abstraction; the instructor picks the part.
  const abstractionHtml = lesson.fourAs?.abstraction?.contentBody ?? '';
  const places = abstractionHtml ? abstractionPlaces(abstractionHtml) : null;

  const run = async (action, success) => {
    try {
      await action();
      if (success) toast.success(success);
      onChanged();
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    }
  };

  const confirmRemove = async () => {
    setIsRemoving(true);
    await run(() => removeMediaAsset(lesson._id, assetToRemove.assetId, draft), 'Figure removed.');
    setIsRemoving(false);
    setAssetToRemove(null);
  };

  return (
    <div className="stack figures-manager">
      <div className="figures-manager__head">
        <div>
          <h2 className="figures-manager__title">Figures and photos</h2>
          <p className="text-muted text-sm">{draft ? 'These figures are saved with the unpublished 4 A’s draft.' : 'Add pictures or videos that help students understand this lesson.'}</p>
        </div>
        <Button size="sm" icon="plus" onClick={() => onUploadOpenChange(true)}>Add a figure</Button>
      </div>

      {items.length === 0 ? (
        <EmptyState icon="image" title="No figures yet" message="Students see no figures section until you add a picture or video." />
      ) : (
        <ol className="figures-manager__list">
          {items.map((asset, index) => (
            <FigureCard
              key={asset.assetId}
              lessonId={lesson._id}
              asset={asset}
              isFirst={index === 0}
              isLast={index === items.length - 1}
              run={run}
              draft={draft}
              onRemove={() => setAssetToRemove(asset)}
              places={asset.placement === 'watch' ? null : places}
              abstractionHtml={abstractionHtml}
            />
          ))}
        </ol>
      )}

      <UploadModal lessonId={lesson._id} isOpen={uploadOpen} onClose={() => onUploadOpenChange(false)} onUploaded={onChanged} draft={draft} />
      <ConfirmDialog
        isOpen={Boolean(assetToRemove)}
        onClose={() => setAssetToRemove(null)}
        onConfirm={confirmRemove}
        isLoading={isRemoving}
        title="Remove this figure?"
        message={`“${assetToRemove?.title || 'Untitled figure'}” will be removed from this lesson.`}
        confirmLabel="Remove"
      />
    </div>
  );
}

/** The picture area of a card: a thumbnail, or the dashed "Add photo" box. */
function FigureThumb({ asset, onPickPhoto, onAddLink, isBusy }) {
  const { kind, video } = figureKind(asset);
  if (kind === 'image') return <img className="figure-card__img" src={asset.url} alt={asset.title || ''} width="160" height="120" loading="lazy" decoding="async" />;
  if (kind === 'video-file') return <video className="figure-card__img" src={asset.url} preload="metadata" muted aria-label={asset.title || 'Video'} />;
  if (kind === 'video-link') {
    return (
      <span className="figure-card__video">
        <Icon name="video" size={22} />
        <span>{video.provider === 'vimeo' ? 'Vimeo' : 'YouTube'} video</span>
      </span>
    );
  }
  return (
    <div className="figure-card__empty">
      <Button size="sm" variant="secondary" icon="upload" onClick={onPickPhoto} isLoading={isBusy}>Add photo</Button>
      {asset.type !== 'image' && <button type="button" className="figure-card__link-btn" onClick={onAddLink}>or paste a video link</button>}
    </div>
  );
}

function FigureCard({ lessonId, asset, isFirst, isLast, run, onRemove, draft = false, places = null, abstractionHtml = '' }) {
  const [title, setTitle] = useState(asset.title ?? '');
  const [caption, setCaption] = useState(asset.caption ?? '');
  const [credit, setCredit] = useState(asset.credit ?? '');
  const [isBusy, setIsBusy] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const fileRef = useRef(null);
  const shown = hasFigureMedia(asset);

  // Each field is saved when it loses focus, only if it changed.
  const saveField = (field, value) => {
    if ((asset[field] ?? '') === value.trim()) return;
    run(() => updateMediaAsset(lessonId, asset.assetId, { [field]: value.trim() }, draft), 'Figure saved.');
  };

  const busy = async (action, success) => {
    setIsBusy(true);
    const ok = await run(action, success);
    setIsBusy(false);
    return ok;
  };

  const pickPhoto = (file) => {
    if (file) busy(() => setFigureImage(lessonId, asset.assetId, file, draft), draft ? 'Photo added to the draft.' : 'Photo added. Students can see this figure now.');
  };

  const saveLink = async (event) => {
    event.preventDefault();
    if (await busy(() => setFigureVideo(lessonId, asset.assetId, link, draft), 'Video link added.')) {
      setLinkOpen(false);
      setLink('');
    }
  };

  return (
    <li className={`figure-card ${shown ? '' : 'is-empty'}`}>
      <div className="figure-card__media">
        <FigureThumb asset={asset} isBusy={isBusy} onPickPhoto={() => fileRef.current?.click()} onAddLink={() => setLinkOpen(true)} />
        <input ref={fileRef} type="file" accept={PHOTO_TYPES} className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(event) => { pickPhoto(event.target.files[0]); event.target.value = ''; }} />
        {shown && figureKind(asset).kind === 'image' && (
          <button type="button" className="figure-card__link-btn" onClick={() => fileRef.current?.click()} disabled={isBusy}>Change photo</button>
        )}
      </div>

      <div className="figure-card__body">
        {!shown && (
          <p className="figure-card__hidden-note">
            <Icon name="eye-off" size={14} /> Not shown to students until you add a photo
          </p>
        )}
        {linkOpen && (
          <form className="figure-card__link-form" onSubmit={saveLink}>
            <TextInput label="Video link" placeholder="https://www.youtube.com/watch?v=…" value={link} onChange={(e) => setLink(e.target.value)} autoFocus />
            <div className="row">
              <Button size="sm" type="submit" isLoading={isBusy} disabled={!link.trim()}>Save link</Button>
              <Button size="sm" variant="ghost" onClick={() => { setLinkOpen(false); setLink(''); }}>Cancel</Button>
            </div>
          </form>
        )}
        <TextInput label="Title" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => saveField('title', title)} maxLength={200} />
        <TextArea label="Caption" rows={2} value={caption} onChange={(e) => setCaption(e.target.value)} onBlur={() => saveField('caption', caption)} maxLength={600} placeholder="What should students notice?" />
        <TextInput label="Photo credit (optional)" value={credit} onChange={(e) => setCredit(e.target.value)} onBlur={() => saveField('credit', credit)} maxLength={300} placeholder="e.g. Photo: J. Cruz, CC BY 4.0" />
        {places?.length > 0 && (
          <SelectInput
            label="Shown in the Abstraction, in"
            hint="Students see this figure inside this part of the Abstraction, after its last paragraph."
            value={String(placeIndexFor(abstractionHtml, asset.anchor ?? ''))}
            options={[...places.map((place, index) => ({ value: String(index), label: place.title })), { value: '-1', label: 'End of the Abstraction' }]}
            onChange={(e) => {
              const index = Number(e.target.value);
              const anchor = index >= 0 ? places[index].anchor : '';
              if ((asset.anchor ?? '') !== anchor) run(() => updateMediaAsset(lessonId, asset.assetId, { anchor }, draft), 'Figure moved.');
            }}
          />
        )}
      </div>

      <div className="figure-card__actions">
        <IconButton icon="arrow-up" label="Move up" size="sm" disabled={isFirst || isBusy} onClick={() => busy(() => moveFigure(lessonId, asset.assetId, -1, draft))} />
        <IconButton icon="arrow-down" label="Move down" size="sm" disabled={isLast || isBusy} onClick={() => busy(() => moveFigure(lessonId, asset.assetId, 1, draft))} />
        <Button size="sm" variant="ghost" icon="trash" className="figure-card__remove" onClick={onRemove}>Remove</Button>
      </div>
    </li>
  );
}

/**
 * "Add a figure": upload an image (JPG, PNG or WebP, scaled to 1600 px wide)
 * or paste a YouTube or Vimeo link. Exported as well: the editor's full-screen
 * mode opens it from its Media button, because switching tabs would unmount
 * the editor and drop the mode.
 */
export function UploadModal({ lessonId, isOpen, onClose, onUploaded, draft = false }) {
  const toast = useToast();
  const [mode, setMode] = useState('image');
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [credit, setCredit] = useState('');
  const [error, setError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

  const reset = () => {
    setMode('image');
    setFile(null);
    setPreviewUrl('');
    setVideoUrl('');
    setTitle('');
    setCaption('');
    setCredit('');
    setError('');
  };

  const pick = (picked) => {
    if (!picked) return;
    setError('');
    if (!PHOTO_TYPES.split(',').includes(picked.type)) {
      setError('Upload a JPG, PNG or WebP image.');
      return;
    }
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    if (!title) setTitle(picked.name.replace(/\.[^.]+$/, ''));
  };

  const close = () => {
    reset();
    onClose();
  };

  const save = async () => {
    setIsUploading(true);
    setError('');
    try {
      await addFigure(lessonId, mode === 'image' ? { file, title, caption, credit, draft } : { videoUrl, title, caption, credit, draft });
      toast.success(mode === 'image' ? 'Photo added.' : 'Video added.');
      onUploaded();
      close();
    } catch (err) {
      setError(err.message);
    } finally {
      setIsUploading(false);
    }
  };

  const ready = mode === 'image' ? Boolean(file) : Boolean(videoUrl.trim());

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title="Add a figure"
      description="Pictures and videos appear under the lesson text, in the order you set."
      footer={
        <>
          <Button variant="secondary" onClick={close}>Cancel</Button>
          <Button icon={mode === 'image' ? 'upload' : 'video'} onClick={save} disabled={!ready} isLoading={isUploading}>
            {mode === 'image' ? 'Upload' : 'Add video'}
          </Button>
        </>
      }
    >
      <div className="stack">
        <div className="figure-choice" role="radiogroup" aria-label="What to add">
          {[
            { value: 'image', icon: 'image', label: 'Upload an image' },
            { value: 'video', icon: 'video', label: 'Paste a video link' },
          ].map((choice) => (
            <button
              key={choice.value}
              type="button"
              role="radio"
              aria-checked={mode === choice.value}
              className={`figure-choice__option ${mode === choice.value ? 'is-active' : ''}`}
              onClick={() => { setMode(choice.value); setError(''); }}
            >
              <Icon name={choice.icon} size={18} /> {choice.label}
            </button>
          ))}
        </div>

        {mode === 'image' ? (
          <label
            className={`dropzone ${isDragOver ? 'is-over' : ''} ${file ? 'has-file' : ''}`}
            onDragOver={(event) => { event.preventDefault(); setIsDragOver(true); }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(event) => { event.preventDefault(); setIsDragOver(false); pick(event.dataTransfer.files[0]); }}
          >
            <input type="file" accept={PHOTO_TYPES} onChange={(event) => pick(event.target.files[0])} className="visually-hidden" />
            {file ? (
              <div className="dropzone__preview anim-scale-in">
                <img src={previewUrl} alt="Preview" />
                <span className="text-sm text-muted">{file.name} · {(file.size / 1024).toFixed(0)} KB · click to change</span>
              </div>
            ) : (
              <>
                <span className="dropzone__icon"><Icon name="upload" size={28} /></span>
                <strong>Drop a photo here</strong>
                <span className="text-sm text-muted">or click to browse · JPG, PNG or WebP · max {LIMIT_MB} MB</span>
              </>
            )}
          </label>
        ) : (
          <TextInput label="YouTube or Vimeo link" placeholder="https://www.youtube.com/watch?v=…" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} />
        )}

        {error && <div className="form-error"><Icon name="alert" size={16} /> {error}</div>}
        <TextInput label="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        <TextArea label="Caption" rows={2} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="What should students notice?" maxLength={600} />
        <TextInput label="Photo credit (optional)" value={credit} onChange={(e) => setCredit(e.target.value)} placeholder="e.g. Photo: J. Cruz, CC BY 4.0" maxLength={300} />
      </div>
    </Modal>
  );
}
