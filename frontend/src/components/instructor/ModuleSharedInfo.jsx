import Icon from '../common/Icon.jsx';
import { EditorLineFull } from './EditorLine.jsx';

export const SHARED_CONTENT_LABEL = 'Course content, shared by the department';
export const CARRY_OVER_NOTE = 'Modules carry over every school year. Only sections and student records change.';

/**
 * Staff only (instructors and the admin): modules belong to the department,
 * never to one instructor. Shows who created and last edited the module and
 * that it carries over to every school year.
 */
export default function ModuleSharedInfo({ module }) {
  return (
    <section className="module-shared-info" aria-label="About this module">
      <p className="module-shared-info__label"><Icon name="users" size={14} /> {SHARED_CONTENT_LABEL}</p>
      <EditorLineFull item={module} />
      <p className="module-shared-info__note"><Icon name="info" size={14} /> {CARRY_OVER_NOTE}</p>
    </section>
  );
}
