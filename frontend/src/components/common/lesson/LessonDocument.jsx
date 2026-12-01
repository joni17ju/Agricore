import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';
import { lessonThemeAttributes } from '../../../constants/lessonThemes.js';
import MediaAsset from '../../illustrations/MediaAsset.jsx';
import FigureDialog from './FigureDialog.jsx';
import { LessonTocDropdown, LessonTocRail, useActiveSection } from './LessonToc.jsx';
import { prepareLessonContent, renderLessonContent } from './lessonContent.jsx';

/**
 * The lesson reading layout, shared by the student lesson page and the
 * instructor's "Student view".
 *
 * A container query (not the viewport) picks the grid, because the app
 * sidebar and the mission panel both change the width available:
 *   wide    — "On this page" rail | article | side panel
 *   medium  — article | side panel, with "On this page" as a dropdown
 *   narrow  — one column; the side panel follows the article
 *
 * @param {string} kicker            small letter-spaced label, e.g. "Module 4 · Topic 3"
 * @param {string} [context]         muted text after the kicker, e.g. the module title
 * @param {React.ReactNode} [aside]  the side panel (student mission panel)
 * @param {boolean} [asideClosed]    the side panel is collapsed to its tab
 * @param {React.ReactNode} [afterContent] shown at the end of the article
 * @param {React.ReactNode} [footer] shown under the article
 * @param {string} [theme]           the lesson's theme key (constants/lessonThemes.js);
 *                                   missing or unknown means Classic. Its variables are
 *                                   set on this container only.
 */
export default function LessonDocument({
  kicker,
  context,
  title,
  titleAs: Title = 'h1',
  html,
  mediaAssets = [],
  aside = null,
  asideClosed = false,
  afterContent = null,
  footer = null,
  theme,
}) {
  const [zoomed, setZoomed] = useState(null);
  const closeZoom = useCallback(() => setZoomed(null), []);
  const { root, outline } = useMemo(() => prepareLessonContent(html), [html]);
  const content = useMemo(() => renderLessonContent(root, { onZoom: setZoomed }), [root]);
  const active = useActiveSection(outline.map((item) => item.id));
  const hasToc = outline.length > 1;

  return (
    <div className="lesson-doc" {...lessonThemeAttributes(theme)}>
      <div className={['lesson-doc__grid', hasToc ? 'has-toc' : '', aside ? 'has-aside' : '', asideClosed ? 'is-aside-closed' : ''].filter(Boolean).join(' ')}>
        {hasToc && (
          <div className="lesson-doc__toc">
            <LessonTocRail outline={outline} active={active} />
          </div>
        )}

        <div className="lesson-doc__main">
          <article className="lesson-sheet" aria-labelledby="lesson-title">
            <div className="lesson-sheet__inner">
              <header className="lesson-head">
                <p className="lesson-head__kicker">
                  <span>{kicker}</span>
                  {context && <span className="lesson-head__context">{context}</span>}
                </p>
                <Title id="lesson-title" className="lesson-head__title">{title}</Title>
              </header>

              {hasToc && <LessonTocDropdown outline={outline} active={active} />}

              <div className="rich-text lesson-prose">{content}</div>

              {mediaAssets.length > 0 && (
                <section className="lesson-plates" aria-label="Illustrations">
                  <p className="lesson-plates__label">Illustrations</p>
                  <div className="lesson-plates__grid">
                    {mediaAssets.map((asset) => <MediaAsset key={asset.assetId} asset={asset} />)}
                  </div>
                </section>
              )}

              {afterContent}
            </div>
          </article>
          {footer}
        </div>

        {aside && <div className="lesson-doc__aside">{aside}</div>}
      </div>

      <FigureDialog figure={zoomed} onClose={closeZoom} />
    </div>
  );
}

/**
 * Footer under a lesson: previous and next topic with their titles, and the
 * page's main action between them.
 *
 * A link may carry its own `label` ("Next module", "Back to dashboard"…) and
 * `ariaLabel`; a `muted` link is one whose target is still locked, with a
 * small `hint` line saying what unlocks it (it leads there, never nowhere).
 *
 * @param {{ to: string, title: string, label?: string, ariaLabel?: string, muted?: boolean, hint?: string } | null} previous
 * @param {{ to: string, title: string, label?: string, ariaLabel?: string, muted?: boolean, hint?: string } | null} next
 */
export function LessonFooter({ previous, next, action = null, previousLabel = 'Previous topic', nextLabel = 'Next topic' }) {
  return (
    <nav className="lesson-foot" aria-label="Topic navigation">
      <div className="lesson-foot__side">
        {previous && (
          <Link to={previous.to} className={`lesson-foot__link${previous.muted ? ' is-muted' : ''}`} aria-label={previous.ariaLabel}>
            <span className="lesson-foot__dir"><Icon name="arrow-left" size={14} /> {previous.label ?? previousLabel}</span>
            <span className="lesson-foot__title">{previous.title}</span>
            {previous.hint && <span className="lesson-foot__hint">{previous.hint}</span>}
          </Link>
        )}
      </div>
      <div className="lesson-foot__action">{action}</div>
      <div className="lesson-foot__side lesson-foot__side--next">
        {next && (
          <Link to={next.to} className={`lesson-foot__link${next.muted ? ' is-muted' : ''}`} aria-label={next.ariaLabel}>
            <span className="lesson-foot__dir">{next.label ?? nextLabel} <Icon name={next.muted ? 'lock' : 'arrow-right'} size={14} /></span>
            <span className="lesson-foot__title">{next.title}</span>
            {next.hint && <span className="lesson-foot__hint">{next.hint}</span>}
          </Link>
        )}
      </div>
    </nav>
  );
}
