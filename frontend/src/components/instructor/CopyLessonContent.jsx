/**
 * Lesson "..." menu → Copy lesson content from another lesson.
 *
 * Pick a lesson and one of its sections (Activity, Analysis, Abstraction,
 * Application), then add a copy at the cursor or at the end of the section
 * being edited. The source lesson is never changed.
 */
import { useMemo, useState } from 'react';
import Button from '../common/Button.jsx';
import { SelectInput } from '../common/Form.jsx';
import Modal from '../common/Modal.jsx';
import { getLessonForEditing } from '../../services/lessonService.js';
import { FOUR_A_STAGES } from '../../constants/fourAs.js';

const isFourA = (lesson) => lesson?.contentFormat === 'four-a' || Boolean(lesson?.fourAsDraft);

/** The stored HTML of one section: the published lesson, else its open draft. */
export function sectionHtml(lesson, section) {
  if (!isFourA(lesson)) return lesson?.contentBody ?? '';
  return lesson.fourAs?.[section]?.contentBody || lesson.fourAsDraft?.fourAs?.[section]?.contentBody || '';
}

export default function CopyLessonContent({ isOpen, onClose, structure, currentLessonId, onCopy }) {
  const lessons = useMemo(() => (structure ?? []).flatMap(({ module, lessons: entries }) =>
    entries
      .filter(({ lesson }) => lesson._id !== currentLessonId)
      .map(({ lesson }) => ({ lesson, label: `${module.moduleNumber}.${lesson.lessonNumber} ${lesson.title}` }))), [structure, currentLessonId]);
  const [lessonId, setLessonId] = useState('');
  const [section, setSection] = useState('abstraction');
  const [where, setWhere] = useState('cursor');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const chosen = lessons.find((item) => item.lesson._id === lessonId)?.lesson;
  const onePage = chosen && !isFourA(chosen);

  const copy = async () => {
    if (!lessonId) { setError('Choose a lesson to copy from.'); return; }
    setBusy(true);
    setError('');
    try {
      const fresh = await getLessonForEditing(lessonId);
      const html = sectionHtml(fresh, section);
      if (!html.replace(/<[^>]+>/g, '').trim() && !/<img|data-video/.test(html)) {
        setError('That section is empty in this lesson. Choose another section.');
        return;
      }
      const stageLabel = isFourA(fresh) ? FOUR_A_STAGES.find((stage) => stage.key === section)?.label : null;
      if (onCopy(html, where, { title: fresh.title, section: stageLabel })) onClose();
      else setError('Click in the lesson text first, then try again.');
    } catch (err) {
      setError(err.message || 'The lesson could not be loaded. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Copy lesson content from another lesson"
      description="The other lesson stays as it is. You can edit the copy here before you save."
      footer={(
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon="copy" onClick={copy} isLoading={busy}>Copy here</Button>
        </>
      )}
    >
      <SelectInput
        label="Lesson"
        value={lessonId}
        placeholder="Choose a lesson"
        options={lessons.map((item) => ({ value: item.lesson._id, label: item.label }))}
        onChange={(e) => { setLessonId(e.target.value); setError(''); }}
      />
      <SelectInput
        label="Section"
        value={section}
        disabled={onePage}
        hint={onePage ? 'This lesson is one page, so all of it is copied.' : undefined}
        options={FOUR_A_STAGES.map((stage) => ({ value: stage.key, label: stage.label }))}
        onChange={(e) => { setSection(e.target.value); setError(''); }}
      />
      <SelectInput
        label="Put the copy"
        value={where}
        options={[{ value: 'cursor', label: 'Where the cursor is' }, { value: 'end', label: 'At the end of this section' }]}
        onChange={(e) => setWhere(e.target.value)}
      />
      {error && <p className="form-error" role="alert">{error}</p>}
    </Modal>
  );
}
