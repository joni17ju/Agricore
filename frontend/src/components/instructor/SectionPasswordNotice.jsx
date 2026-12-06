import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import Modal from '../common/Modal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useClosedSections } from '../../hooks/useClosedSections.js';
import { setPasswordPath } from '../../utils/accountRequests.js';

/**
 * Reminders for instructors whose sections have no section password yet
 * ("closed to new students"). Nothing is blocked: they are only reminders.
 */

/** One line per closed section, on the dashboard and class pages. */
export function ClosedSectionsBanner({ sections }) {
  const navigate = useNavigate();
  if (!sections?.length) return null;
  return (
    <div className="closed-sections-banner anim-fade-up" role="status">
      {sections.map((section) => (
        <div key={section._id} className="closed-sections-banner__row">
          <Icon name="alert" size={18} />
          <p>Set a section password so students can join: <strong>{section.sectionName}</strong></p>
          <Button size="sm" onClick={() => navigate(setPasswordPath(section._id))}>Set now</Button>
        </div>
      ))}
    </div>
  );
}

const promptKey = (userId) => `agricore.sectionPasswordPrompt.${userId}`;

function alreadyShown(userId) {
  try {
    return window.sessionStorage.getItem(promptKey(userId)) === 'shown';
  } catch {
    return false;
  }
}

/**
 * Shown once after signing in (once per browser session) when some of the
 * instructor's sections are closed. "Later" simply closes it.
 */
export function ClosedSectionsPrompt() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { closed } = useClosedSections();
  const [dismissed, setDismissed] = useState(() => alreadyShown(user?._id));
  const isOpen = !dismissed && closed.length > 0;

  const close = () => {
    try {
      window.sessionStorage.setItem(promptKey(user?._id), 'shown');
    } catch {
      // Storage unavailable: it simply may show again next time.
    }
    setDismissed(true);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title="Set a section password"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={close}>Later</Button>
          <Button
            icon="lock"
            onClick={() => {
              close();
              navigate(setPasswordPath(closed[0]._id));
            }}
          >
            Set now
          </Button>
        </>
      }
    >
      <p className="text-muted">
        New students join a section by typing its section password. {closed.length === 1 ? 'This section has' : 'These sections have'} no password yet, so no new student can join:
      </p>
      <ul className="closed-sections-list">
        {closed.map((s) => <li key={s._id}><strong>{s.sectionName}</strong></li>)}
      </ul>
      <p className="text-sm text-muted">Students already in your sections are not affected.</p>
    </Modal>
  );
}
