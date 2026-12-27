import { useEffect, useState } from 'react';
import Modal from '../common/Modal.jsx';
import Button from '../common/Button.jsx';
import { SelectInput, TextInput } from '../common/Form.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { assignSectionInstructor, saveSectionDetails } from '../../services/adminService.js';
import { formatSectionLabel } from '../../utils/sectionLabel.js';
import './manage.css';

const profName = (u) => (u ? `Prof. ${u.firstName} ${u.lastName}` : '');

/**
 * Edit section (Manage sections, administrator): the name, Open or Closed, and
 * the instructor. Saving shows what will change and asks once more
 * ("Assign Prof. X to BSA 1-D?"), then a toast. The server logs each change.
 * The school year is not chosen here: a section stays in its own year.
 */
export default function EditSectionDialog({ section, instructors, onClose, onSaved }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [status, setStatus] = useState('open');
  const [instructorId, setInstructorId] = useState('');
  const [step, setStep] = useState('form');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!section) return;
    setName(section.sectionName);
    setStatus(section.closedAt ? 'closed' : 'open');
    setInstructorId(String(section.instructorId ?? ''));
    setStep('form');
    setError('');
  }, [section]);

  if (!section) return null;
  const label = formatSectionLabel(section, { inline: true });
  const chosen = instructors.find((u) => String(u._id) === instructorId) ?? null;
  const changes = [];
  if (name.trim() !== section.sectionName) changes.push(`Rename it to ${name.trim()}.`);
  if ((status === 'closed') !== Boolean(section.closedAt)) changes.push(status === 'closed' ? 'Close it: no new students can join.' : 'Open it: students can join with the section password.');
  const instructorChanged = instructorId !== String(section.instructorId ?? '');
  if (instructorChanged) changes.push(chosen ? `Assign ${profName(chosen)} to ${label}.` : `Leave ${label} without an instructor.`);

  const next = () => {
    if (!name.trim()) { setError('Type a section name.'); return; }
    if (!changes.length) { onClose(); return; }
    setError('');
    setStep('confirm');
  };

  const save = async () => {
    setSaving(true);
    try {
      if (name.trim() !== section.sectionName || (status === 'closed') !== Boolean(section.closedAt)) {
        await saveSectionDetails(section._id, { sectionName: name.trim(), status });
      }
      if (instructorChanged) await assignSectionInstructor(section._id, instructorId || null);
      toast.success(instructorChanged && chosen ? `${profName(chosen)} now looks after ${name.trim()}.` : `${name.trim()} saved.`);
      onSaved?.();
    } catch (err) {
      setError(err.message);
      setStep('form');
    } finally {
      setSaving(false);
    }
  };

  const title = step === 'confirm'
    ? (instructorChanged && chosen ? `Assign ${profName(chosen)} to ${label}?` : `Save changes to ${label}?`)
    : `Edit section: ${label}`;

  return (
    <Modal
      isOpen
      onClose={saving ? () => {} : onClose}
      size="sm"
      title={title}
      footer={step === 'form' ? (
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={next}>Save</Button>
        </>
      ) : (
        <>
          <Button variant="secondary" onClick={() => setStep('form')} disabled={saving}>Back</Button>
          <Button onClick={save} isLoading={saving}>{instructorChanged && chosen ? 'Assign' : 'Save changes'}</Button>
        </>
      )}
    >
      {step === 'form' ? (
        <form className="stack edit-section" onSubmit={(e) => { e.preventDefault(); next(); }} noValidate>
          {error && <p className="form-error" role="alert">{error}</p>}
          <TextInput label="Section name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
          <fieldset className="edit-section__status">
            <legend>Status</legend>
            {[['open', 'Open', 'Students can join with the section password.'], ['closed', 'Closed', 'No new students can join. Current students keep working.']].map(([value, text, help]) => (
              <label key={value} className={`access-preset${status === value ? ' is-on' : ''}`}>
                <input type="radio" name="section-status" checked={status === value} onChange={() => setStatus(value)} />
                <span><strong>{text}</strong><small>{help}</small></span>
              </label>
            ))}
          </fieldset>
          <SelectInput
            label="Instructor"
            value={instructorId}
            onChange={(e) => setInstructorId(e.target.value)}
            placeholder="No instructor yet"
            options={instructors.map((u) => ({ value: String(u._id), label: `${profName(u)} (${u.email})` }))}
            hint="Only active, approved instructors are listed."
          />
        </form>
      ) : (
        <div className="stack">
          <ul className="edit-section__changes">{changes.map((c) => <li key={c}>{c}</li>)}</ul>
          <p className="text-muted">The change is written in the activity log.</p>
        </div>
      )}
    </Modal>
  );
}
