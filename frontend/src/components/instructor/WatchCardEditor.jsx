import { useState } from 'react';
import Button from '../common/Button.jsx';
import Card from '../common/Card.jsx';
import { TextArea, TextInput } from '../common/Form.jsx';
import { ConfirmDialog } from '../common/Modal.jsx';
import { watchCards } from '../../utils/lessonFigures.js';
import { parseVideoUrl } from '../../utils/richText.js';

const FIELDS = ['title', 'url', 'caption', 'description', 'credit'];
const valuesOf = (item) => Object.fromEntries(FIELDS.map((key) => [key, item[key] ?? '']));

function WatchCardForm({ item, onSave, onRemove }) {
  const [values, setValues] = useState(() => valuesOf(item));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(values) !== JSON.stringify(valuesOf(item));
  const set = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));

  const save = async () => {
    const url = values.url.trim();
    const keepAnimation = Boolean(item.animationId) && !url;
    if (!keepAnimation && (!parseVideoUrl(url) || !url.startsWith('https://'))) {
      setError('Paste a full YouTube or Vimeo link that starts with https://.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      // A different video has a different source page.
      // A video link takes the place of the drawn animation.
      await onSave(keepAnimation
        ? { ...values, url: null }
        : { ...values, url, animationId: '', creditUrl: url === item.url ? item.creditUrl ?? '' : url });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <TextInput label="Card title" value={values.title} onChange={set('title')} />
      {item.animationId && <p className="text-muted text-sm">This card shows a drawn animation. Paste a video link to replace it, or leave the link empty to keep it.</p>}
      <TextInput label="Video link (YouTube or Vimeo)" value={values.url} onChange={set('url')} error={error} />
      <TextInput label="What to notice (one sentence)" value={values.caption} onChange={set('caption')} />
      <TextArea label="What you will see" value={values.description} onChange={set('description')} rows={3} />
      <TextInput label="Credit" value={values.credit} onChange={set('credit')} />
      <div className="row">
        <Button onClick={save} disabled={!changed} isLoading={busy}>Keep these changes</Button>
        <Button variant="ghost" icon="trash" onClick={onRemove}>Remove the card</Button>
      </div>
    </div>
  );
}

/**
 * See, replace or remove a lesson's "Watch and learn" card. The change is part
 * of the lesson, so it is kept in the version history.
 */
export default function WatchCardEditor({ items, onSave, onRemove, note }) {
  const [removing, setRemoving] = useState(null);
  const cards = watchCards(items);
  if (!cards.length) return null;
  return (
    <Card title="Watch and learn card" icon="play">
      <p className="text-muted text-sm">{note}</p>
      {cards.map((item) => (
        <WatchCardForm key={`${item.assetId}:${item.url}`} item={item} onSave={(patch) => onSave(item.assetId, patch)} onRemove={() => setRemoving(item)} />
      ))}
      <ConfirmDialog
        isOpen={Boolean(removing)}
        title="Remove the video card?"
        message="Students will no longer see this video in the lesson. The old version stays in the version history."
        confirmLabel="Remove"
        onConfirm={() => {
          onRemove(removing.assetId);
          setRemoving(null);
        }}
        onClose={() => setRemoving(null)}
      />
    </Card>
  );
}
