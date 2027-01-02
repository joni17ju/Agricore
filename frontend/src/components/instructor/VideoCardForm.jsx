import { useEffect, useRef, useState } from 'react';
import Button from '../common/Button.jsx';
import { TextArea, TextInput } from '../common/Form.jsx';
import { parseVideoUrl } from '../../utils/richText.js';
import { NOTICE_LENGTH, TITLE_LENGTH, videoPageUrl } from '../../utils/videoCards.js';

const NOT_A_VIDEO = 'Paste a YouTube or Vimeo link, for example https://www.youtube.com/watch?v=...';

/**
 * The details of a video card: link, title and "What to notice". A new or
 * changed link is checked first: a video that cannot play inside a lesson is
 * refused with a friendly message. Used when a card is added and when it is edited.
 *
 * @param {{ provider?: string, videoId?: string, title?: string, notice?: string, url?: string }} card
 * @param {(url: string) => Promise<object>} checkVideo asks the server
 */
export default function VideoCardForm({ card = {}, checkVideo, onSave, onCancel, saveLabel = 'Save' }) {
  const [url, setUrl] = useState(card.videoId ? videoPageUrl(card.provider, card.videoId) : card.url ?? '');
  const [title, setTitle] = useState(card.title ?? '');
  const [notice, setNotice] = useState(card.notice ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const save = async () => {
    if (busy) return;
    const video = parseVideoUrl(url);
    if (!video) { setError(NOT_A_VIDEO); return; }
    const words = { title: title.trim(), notice: notice.trim() };
    if (video.provider === card.provider && video.id === card.videoId) {
      onSave(words);
      return;
    }
    setBusy(true);
    setError('');
    let answer;
    try {
      answer = await checkVideo(url.trim());
    } catch (err) {
      answer = { ok: false, message: err?.message || 'We could not check this video right now. Try again.' };
    }
    if (!live.current) return;
    setBusy(false);
    if (!answer?.ok) { setError(answer?.message || NOT_A_VIDEO); return; }
    // Another video: the old credit and description belonged to the old one.
    onSave({ ...words, title: words.title || answer.title || 'Lesson video', provider: answer.provider, videoId: answer.id, about: '', credit: answer.author ? `Video by ${answer.author}` : '' });
  };

  return (
    <form
      className="vc-form"
      onSubmit={(event) => { event.preventDefault(); event.stopPropagation(); save(); }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }}
    >
      <TextInput label="Video link (YouTube or Vimeo)" value={url} onChange={(e) => { setUrl(e.target.value); setError(''); }} error={error} placeholder="https://www.youtube.com/watch?v=" inputMode="url" autoComplete="off" autoFocus={!card.videoId} />
      <TextInput label="Title" hint={card.videoId ? undefined : 'Leave empty to use the title of the video.'} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_LENGTH} autoComplete="off" autoFocus={Boolean(card.videoId)} />
      <TextArea label="What to notice (one sentence)" value={notice} onChange={(e) => setNotice(e.target.value)} rows={2} maxLength={NOTICE_LENGTH} placeholder="Tell students what to look for" />
      <div className="vc-form__actions">
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" icon="check" isLoading={busy}>{busy ? 'Checking the video' : saveLabel}</Button>
      </div>
    </form>
  );
}
