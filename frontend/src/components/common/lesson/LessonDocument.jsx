import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';
import { lessonThemeAttributes } from '../../../constants/lessonThemes.js';
import FigureDialog from './FigureDialog.jsx';
import LessonFigures, { FigureCard, figureCards } from './LessonFigures.jsx';
import FigureGallery from './FigureGallery.jsx';
import WatchCard from './WatchCard.jsx';
import { figureKind, watchCards } from '../../../utils/lessonFigures.js';
import { videoCardIds } from '../../../utils/videoCards.js';
import { LessonTocDropdown, LessonTocRail, useActiveSection } from './LessonToc.jsx';
import { prepareLessonContent, renderLessonContent } from './lessonContent.jsx';
import FourAInteraction from './FourAInteraction.jsx';
import FourASteps from './FourASteps.jsx';
import { FOUR_A_STAGES } from '../../../constants/fourAs.js';
import { previewGrade } from '../../../constants/fourAGames.js';

/**
 * The lesson reading layout, shared by the student lesson page and the
 * instructor's "Preview".
 *
 * A container query (not the viewport) picks the grid, because the app
 * sidebar and the mission panel both change the width available:
 *   wide    : "On this page" rail | article
 *   narrower: one column, with "On this page" as a dropdown
 *
 * @param {string} kicker            small letter-spaced label, e.g. "Module 4 · Topic 3"
 * @param {string} [context]         muted text after the kicker, e.g. the module title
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
  fourAs = null,
  onInteractionAnswer,
  fourAProgress = null,
  onQuestionAnswer,
  onReadEnd,
  playMission = null,
  finalMission = null,
  mediaAssets = [],
  afterContent = null,
  footer = null,
  theme,
  onStageChange = null,
}) {
  const [zoomed, setZoomed] = useState(null);
  const closeZoom = useCallback(() => setZoomed(null), []);
  const { root, outline } = useMemo(() => prepareLessonContent(html), [html]);
  // In a 4 A's lesson the figures sit inside the Abstraction, after the block their anchor names
  // (no anchor: at the end of the Abstraction). Old format lessons keep them at the end.
  const [gallery, setGallery] = useState(null);
  const figures = useMemo(() => (fourAs ? figureCards(mediaAssets) : []), [fourAs, mediaAssets]);
  // The lesson's own pictures by id, for question cards that show one.
  const assets = useMemo(() => Object.fromEntries(mediaAssets.filter((item) => item.url && item.type === 'image').map((item) => [item.assetId, item])), [mediaAssets]);
  const pictures = useMemo(() => figures.filter((f) => f.kind === 'image').map((f) => f.item), [figures]);
  // Video cards are blocks in the text. A card from an older lesson (kept in the media list)
  // still shows, unless the same video is already a block.
  const cardText = fourAs ? fourAs.abstraction?.contentBody : html;
  const olderCards = useMemo(() => {
    const blocks = videoCardIds(cardText);
    return watchCards(mediaAssets).filter((item) => { const { video } = figureKind(item); return !video || !blocks.has(`${video.provider}:${video.id}`); });
  }, [cardText, mediaAssets]);
  const watch = useMemo(
    () => [
      ...figures.map(({ item, kind, video }) => ({
        anchor: item.anchor,
        element: (
          <div key={item.assetId} className="lesson-figure-inline">
            <FigureCard item={item} kind={kind} video={video} onOpen={(opener) => setGallery({ index: pictures.indexOf(item), opener })} />
          </div>
        ),
      })),
      ...olderCards.map((item) => ({ anchor: item.anchor, element: <WatchCard key={item.assetId} item={item} /> })),
    ],
    [olderCards, figures, pictures],
  );
  const content = useMemo(() => renderLessonContent(root, { onZoom: setZoomed, inserts: fourAs ? [] : watch }), [root, fourAs, watch]);
  const stages = useMemo(() => FOUR_A_STAGES.map((stage, stageIndex) => {
    const prepared = prepareLessonContent(fourAs?.[stage.key]?.contentBody ?? '');
    const headings = [...(prepared.root?.querySelectorAll?.('h2, h3') ?? [])];
    const stageOutline = prepared.outline.map((item, index) => {
      const id = `${stage.key}-${index + 1}`;
      if (headings[index]) headings[index].id = id;
      // Sub items have no number; References (an unnumbered heading) gets a book icon.
      return { ...item, id, number: '', refs: item.number === '' };
    });
    return { ...stage, id: `four-a-${stage.key}`, prepared, outline: stageOutline };
  }), [fourAs]);
  // Lessons in the question-card format stack the four sections, with a step bar on top.
  const isCardFormat = Boolean(fourAs) && ['activity', 'analysis', 'application'].some((key) => Array.isArray(fourAs[key]?.questions));
  const stageOutline = useMemo(() => (fourAs
    ? stages.flatMap((stage, index) => [
        { id: isCardFormat ? stage.key : stage.id, number: String(index + 1), title: stage.label, step: stage.key },
        // In the card format the lesson's own headings sit nested under their step.
        ...stage.outline.map((item) => ({ ...item, sub: true })),
      ])
    : outline.map((item) => ({ ...item, number: '', refs: item.number === '' && /reference/i.test(item.title) }))), [fourAs, stages, isCardFormat, outline]);
  const active = useActiveSection(stageOutline.map((item) => item.id));
  // The 4 A's the student has finished, for the green checks in On this page (kept up to date by FourASteps).
  const [stepsDone, setStepsDone] = useState(() => new Set(fourAProgress?.stages ?? []));
  const hasToc = fourAs ? true : outline.length > 1;
  const renderStageHtml = useCallback((stageHtml, stageKey) => {
    const prepared = stages.find((stage) => stage.key === stageKey)?.prepared ?? prepareLessonContent(stageHtml);
    return renderLessonContent(prepared.root, { onZoom: setZoomed, inserts: stageKey === 'abstraction' ? watch : [] });
  }, [stages, watch]);
  // Preview (instructor): grade on the page from the full lesson; students are graded by the server.
  const answerQuestion = (stageKey, questionId, response) => {
    if (onQuestionAnswer) return onQuestionAnswer(stageKey, questionId, response);
    const question = fourAs?.[stageKey]?.questions?.find((item) => item.id === questionId);
    if (!question) return Promise.reject(new Error('This question is unavailable.'));
    return Promise.resolve(previewGrade(question, response));
  };

  const answerInteraction = (stageKey, response) => {
    if (onInteractionAnswer) return onInteractionAnswer(stageKey, response);
    const interaction = fourAs?.[stageKey]?.interaction;
    if (!interaction) return Promise.reject(new Error('This interaction is unavailable.'));
    const submitted = interaction.type === 'multi-select'
      ? [...new Set(response.optionIds ?? [])].sort()
      : [response.optionId];
    const expected = interaction.type === 'multi-select'
      ? [...(interaction.correctOptionIds ?? [])].sort()
      : [interaction.correctOptionId];
    const isCorrect = submitted.length === expected.length && submitted.every((id, index) => id === expected[index]);
    return Promise.resolve({
      isCorrect,
      feedback: isCorrect ? interaction.feedbackCorrect : interaction.feedbackIncorrect,
    });
  };

  return (
    <div className="lesson-doc" {...lessonThemeAttributes(theme)}>
      <div className={hasToc ? 'lesson-doc__grid has-toc' : 'lesson-doc__grid'}>
        {hasToc && (
          <div className="lesson-doc__toc">
            <LessonTocRail outline={stageOutline} active={active} done={stepsDone} />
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

              {hasToc && <LessonTocDropdown outline={stageOutline} active={active} done={stepsDone} />}

              {isCardFormat ? (
                <FourASteps
                  key={title}
                  fourAs={fourAs}
                  progress={fourAProgress}
                  onAnswer={answerQuestion}
                  onReadEnd={onReadEnd}
                  renderHtml={renderStageHtml}
                  play={playMission}
                  finalMission={finalMission}
                  assets={assets}
                  onZoom={setZoomed}
                  onStageChange={onStageChange}
                  onDoneChange={setStepsDone}
                />
              ) : fourAs ? (
                <div className="four-a-stages lesson-prose">
                  {stages.map((stage) => (
                    <section className="four-a-stage" id={stage.id} key={stage.key} aria-labelledby={`${stage.id}-heading`}>
                      <h2 id={`${stage.id}-heading`}>{stage.label}</h2>
                      <div className="rich-text">{renderLessonContent(stage.prepared.root, { onZoom: setZoomed, inserts: stage.key === 'abstraction' ? watch : [] })}</div>
                      <FourAInteraction
                        stageKey={stage.key}
                        value={fourAs[stage.key]?.interaction}
                        onAnswer={fourAs[stage.key]?.interaction?.type === 'reflection' ? undefined : answerInteraction}
                      />
                    </section>
                  ))}
                </div>
              ) : (
                <div className="rich-text lesson-prose">{content}</div>
              )}

              {/* Only figures with a real picture or video; none means no section. */}
              {!fourAs && <LessonFigures items={mediaAssets} />}

              {afterContent}
            </div>
          </article>
          {footer}
        </div>
      </div>

      <FigureDialog figure={zoomed} onClose={closeZoom} />
      {fourAs && <FigureGallery items={pictures} index={gallery?.index ?? null} opener={gallery?.opener} onIndex={(index) => setGallery((g) => ({ ...g, index }))} onClose={() => setGallery(null)} />}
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
