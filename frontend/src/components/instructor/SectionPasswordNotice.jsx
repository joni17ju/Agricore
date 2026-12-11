import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import Modal from '../common/Modal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useClosedSections } from '../../hooks/useClosedSections.js';
import { setPasswordPath } from '../../utils/accountRequests.js';
import { formatSectionLabel } from '../../utils/sectionLabel.js';
import BatchBadge from '../../components/common/BatchBadge.jsx';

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
          <p>Set a section password so students can join: <strong><BatchBadge section={section} /></strong></p>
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
        {closed.map((s) => <li key={s._id}><strong><BatchBadge section={s} /></strong></li>)}
      </ul>
      <p className="text-sm text-muted">Students already in your sections are not affected.</p>
    </Modal>
  );
}

/** The exact reminder for a section on the school's temporary password. */
export const temporaryPasswordText = (sectionLabel) => `Your section ${sectionLabel} uses the temporary password 1234. Change it before sharing it with students.`;

/**
 * One line per section still on the temporary password (dashboard and My
 * sections), with a "Temporary" label and Change password. It goes away once
 * the password is changed. The password itself is never sent by the server:
 * 1234 is the school's known starting password.
 */
export function TemporaryPasswordBanner({ sections, onChange }) {
  const navigate = useNavigate();
  if (!sections?.length) return null;
  return (
    <div className="closed-sections-banner temporary-password-banner anim-fade-up" role="status">
      {sections.map((section) => (
        <div key={section._id} className="closed-sections-banner__row" data-temporary-banner>
          <Icon name="alert" size={18} />
          <span className="temporary-label">Temporary</span>
          <p>{temporaryPasswordText(formatSectionLabel(section, { inline: true }))}</p>
          <Button size="sm" icon="lock" onClick={() => (onChange ? onChange(section) : navigate(setPasswordPath(section._id)))}>Change password</Button>
        </div>
      ))}
    </div>
  );
}
