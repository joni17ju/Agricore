import Icon from '../common/Icon.jsx';
import { CONTENT_MANAGED_NOTE } from '../../utils/contentPermission.js';

/** Shown in place of the editing controls when the instructor cannot edit course content. */
export default function ContentManagedNote({ className = '' }) {
  return (
    <p className={`content-managed-note ${className}`} role="note">
      <Icon name="info" size={16} /> {CONTENT_MANAGED_NOTE}
    </p>
  );
}
