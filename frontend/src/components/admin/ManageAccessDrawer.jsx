import { useEffect, useMemo, useState } from 'react';
import Modal, { ConfirmDialog } from '../common/Modal.jsx';
import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { saveInstructorPermissions } from '../../services/adminService.js';
import './manage.css';

const sameSet = (a, b) => a.length === b.length && a.every((key) => b.includes(key));

/**
 * Manage access: what one instructor may do. Presets fill the boxes; any
 * other mix is "Custom". Saving asks first, then shows a toast; closing with
 * changes asks before throwing them away. The server logs every change.
 */
export default function ManageAccessDrawer({ person, catalog, onClose, onSaved }) {
  const toast = useToast();
  const original = useMemo(() => person?.permissions ?? [], [person]);
  const [keys, setKeys] = useState(original);
  const [asking, setAsking] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setKeys(original); }, [original]);

  const order = useMemo(() => catalog?.groups.flatMap((g) => g.items.map((i) => i.key)) ?? [], [catalog]);
  const dirty = Boolean(person) && !sameSet(keys, original);
  const preset = catalog?.presets.find((p) => sameSet(p.keys, keys))?.key ?? 'custom';
  const [customPicked, setCustomPicked] = useState(false);
  const shownPreset = customPicked && preset === 'custom' ? 'custom' : preset;

  // The browser's own "leave site?" prompt while there are changes.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!person || !catalog) return null;
  const name = `${person.firstName} ${person.lastName}`;

  const toggle = (key) => setKeys((current) => {
    const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
    return order.filter((k) => next.includes(k));
  });
  const pickPreset = (key) => {
    if (key === 'custom') { setCustomPicked(true); return; }
    setCustomPicked(false);
    setKeys([...catalog.presets.find((p) => p.key === key).keys]);
  };
  const close = () => (dirty ? setAsking('discard') : onClose());

  const save = async () => {
    setSaving(true);
    try {
      const result = await saveInstructorPermissions(person._id, keys);
      toast.success(`Access saved for ${name}.`);
      setAsking(null);
      onSaved?.(result);
    } catch (error) {
      toast.error(error.message);
      setAsking(null);
    } finally {
      setSaving(false);
    }
  };

  const labelOf = (key) => catalog.groups.flatMap((g) => g.items).find((i) => i.key === key)?.label ?? key;
  const added = keys.filter((k) => !original.includes(k)).map(labelOf);
  const removed = original.filter((k) => !keys.includes(k)).map(labelOf);
  const lastName = person.lastName;
  const askTitle = added.length === 1 && !removed.length ? `Give Prof. ${lastName} permission to ${added[0]}?` : removed.length === 1 && !added.length ? `Take away from Prof. ${lastName} the permission to ${removed[0]}?` : `Save access for ${name}?`;
  const presetLabel = shownPreset === 'custom' ? 'Custom' : catalog.presets.find((p) => p.key === shownPreset)?.label;

  return (
    <>
      <Modal
        isOpen
        onClose={close}
        placement="drawer"
        size="lg"
        className="access-drawer"
        title={`Manage access: ${name}`}
        description="Choose what this instructor can do. A change counts from their next click."
        footer={(
          <>
            <Button variant="secondary" onClick={close} disabled={saving}>Cancel</Button>
            <Button onClick={() => setAsking('save')} disabled={!dirty || saving}>Save changes</Button>
          </>
        )}
      >
        <fieldset className="access-presets">
          <legend>Start from</legend>
          {[...catalog.presets, { key: 'custom', label: 'Custom', keys: null }].map((p) => (
            <label key={p.key} className={`access-preset${shownPreset === p.key ? ' is-on' : ''}`}>
              <input type="radio" name="access-preset" checked={shownPreset === p.key} onChange={() => pickPreset(p.key)} />
              <span>
                <strong>{p.label}</strong>
                <small>{p.keys ? `${p.keys.length} of ${order.length} permissions` : 'Pick each box yourself'}</small>
              </span>
            </label>
          ))}
        </fieldset>

        {catalog.groups.map((group) => (
          <fieldset key={group.key} className="access-group">
            <legend>{group.label}</legend>
            {group.items.map((item) => (
              <label key={item.key} className="access-check">
                <input type="checkbox" checked={keys.includes(item.key)} onChange={() => { setCustomPicked(true); toggle(item.key); }} />
                <span>{item.label}{item.help && <small className="access-check__help">{item.help}</small>}</span>
              </label>
            ))}
          </fieldset>
        ))}

        <fieldset className="access-group access-group--locked">
          <legend><Icon name="lock" size={16} /> Admin only (locked)</legend>
          <p className="text-muted">Only an administrator can do these. They cannot be given to an instructor.</p>
          <ul>
            {catalog.adminOnly.map((label) => (
              <li key={label}><Icon name="lock" size={16} /><span>{label}</span></li>
            ))}
          </ul>
        </fieldset>
        {dirty && <p className="access-drawer__unsaved" role="status"><Icon name="edit" size={16} /> Unsaved changes</p>}
      </Modal>

      <ConfirmDialog
        isOpen={asking === 'save'}
        onClose={() => setAsking(null)}
        onConfirm={save}
        isLoading={saving}
        variant="primary"
        title={askTitle}
        message={`${added.length ? `Gives: ${added.join(', ')}. ` : ''}${removed.length ? `Takes away: ${removed.join(', ')}. ` : ''}${presetLabel}: ${keys.length} of ${order.length} permissions. It counts from their next click, and the change is written in the activity log.`}
        confirmLabel="Save access"
      />
      <ConfirmDialog
        isOpen={asking === 'discard'}
        onClose={() => setAsking(null)}
        onConfirm={() => { setAsking(null); onClose(); }}
        title="Leave without saving?"
        message="Your changes to this instructor's access will be lost."
        confirmLabel="Leave without saving"
      />
    </>
  );
}
