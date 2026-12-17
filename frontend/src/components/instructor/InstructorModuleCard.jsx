import { Link } from 'react-router-dom';
import { moduleGameLabel } from '../../constants/gameTypes.js';
import Icon from '../common/Icon.jsx';
import { EditorLineCompact } from './EditorLine.jsx';
import { ModuleCover, gameIcon, moduleDescription } from '../student/CourseMap.jsx';
import { portalBase } from '../../utils/portalBase.js';

/**
 * Module card for the instructor's modules overview.
 * Reuses the student module card's shape, cover and styling (.module-card*),
 * swapping student progress for authoring counts and an edit affordance.
 * With `onHistory` (only for people who may see the history) a "History"
 * button sits on the cover, next to the card link rather than inside it.
 */
export default function InstructorModuleCard({ module, lessonCount, missionCount, mediaCount, index, onHistory, syllabusLessons, editSearch, sharedSearch }) {
  const canOpen = !syllabusLessons || Boolean(editSearch);
  const Card = canOpen ? Link : 'article';
  const link = canOpen ? {
    to: `${portalBase()}/course-content/${module._id}${editSearch ?? sharedSearch}`,
    'aria-label': `${editSearch ? 'Edit learning content for' : 'Edit'} Module ${module.moduleNumber}: ${module.title}`,
  } : {};

  return (
    <div className="module-card-wrap anim-fade-up" style={{ '--i': index }}>
    {onHistory && (
      <button type="button" className="module-card__history" onClick={(event) => onHistory(module, event.currentTarget)} aria-label={`History of Module ${module.moduleNumber}: ${module.title}`}>
        <Icon name="clock" size={16} /> History
      </button>
    )}
    <Card
      {...link}
      className="module-card module-card--available"
    >
      <div className="module-card__cover">
        {module.moduleNumber != null && <>
          <ModuleCover module={module} eager={index < 3} />
          <span className="module-card__number module-card__number--available">{module.moduleNumber}</span>
        </>}
        {/* Visual affordance only — the whole card is the link target. */}
        {canOpen && <span className="module-card__edit" aria-hidden="true" title={editSearch ? 'Edit Learning Content' : undefined}>
          <Icon name="edit" size={16} />
        </span>}
      </div>

      <div className="module-card__content">
        {module.moduleNumber != null && <span className="module-card__eyebrow">
          <Icon name={gameIcon(module.gameType)} size={13} />
          Module {module.moduleNumber} · {moduleGameLabel(module.gameType)}
        </span>}
        <h3>{module.title}</h3>
        <p className="module-card__desc">{moduleDescription(module)}</p>
        <EditorLineCompact item={module} />
        {syllabusLessons && <ol className="syllabus-card-lessons" aria-label={`Mapped lessons for ${module.title}`}>
          {syllabusLessons.map((lesson) => <li key={lesson._id}>{lesson.title}</li>)}
        </ol>}

        <div className="module-card__progress">
          <div className="module-card__meta">
            <span title="Lessons"><Icon name="file" size={14} /> {lessonCount} lessons</span>
            <span title="Mission levels"><Icon name="target" size={14} /> {missionCount}</span>
            <span title="Media assets"><Icon name="image" size={14} /> {mediaCount}</span>
            {canOpen && <Icon name="chevron-right" size={18} className="module-card__chevron" />}
          </div>
        </div>
      </div>
    </Card>
    </div>
  );
}
