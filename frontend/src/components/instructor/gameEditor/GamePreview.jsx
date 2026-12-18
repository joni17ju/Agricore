import { useMemo } from 'react';
import Icon from '../../common/Icon.jsx';
import { QuestionCard, STEP_ICONS } from '../../common/lesson/FourASteps.jsx';
import QuestionPager from '../../common/lesson/QuestionPager.jsx';
import { FlipDeck, GameIntro, ThinkPrompt } from '../../common/lesson/GameParts.jsx';
import { prepareLessonContent, renderLessonContent } from '../../common/lesson/lessonContent.jsx';
import { previewGrade, STEP_XP } from '../../../constants/fourAGames.js';
import { FOUR_A_STAGES } from '../../../constants/fourAs.js';

/**
 * The section as a student sees it, built from the same components as the
 * lesson page and updated as the teacher types. Answers are checked here on
 * the page (this is the editor, which has the answers); nothing is saved and
 * no XP is given.
 */
export default function GamePreview({ stageKey, stage, mediaAssets = [], device = 'desktop' }) {
  const assets = useMemo(() => Object.fromEntries(mediaAssets.filter((item) => item.url && item.type === 'image').map((item) => [item.assetId, item])), [mediaAssets]);
  const intro = useMemo(() => renderLessonContent(prepareLessonContent(stage?.contentBody ?? '').root, {}), [stage?.contentBody]);
  const label = FOUR_A_STAGES.find((item) => item.key === stageKey)?.label ?? stageKey;
  const game = stage?.game ?? null;
  const questions = (stage?.questions ?? []).filter((question) => String(question.prompt ?? '').trim());
  const answer = (_stage, questionId, response) => {
    const question = (stage?.questions ?? []).find((item) => item.id === questionId);
    return question ? Promise.resolve(previewGrade(question, response)) : Promise.reject(new Error('This card changed. Try it again.'));
  };
  // A new card (or a changed answer) starts fresh in the preview.
  const version = JSON.stringify(stage?.questions ?? []).length;

  return (
    <div className={`game-preview game-preview--${device}`}>
      <p className="game-preview__note"><Icon name="info" size={14} /> Try it like a student. Answers are checked here; nothing is saved.</p>
      <div className="game-preview__frame">
        <div className="four-a-steps">
          <section className={`four-a-step four-a-step--${stageKey}`} aria-label={`${label} preview`}>
            <header className="four-a-step__head">
              <span className="four-a-step__badge" aria-hidden="true"><Icon name={STEP_ICONS[stageKey]} size={22} /></span>
              <div>
                <h2>{label}</h2>
                <p className="four-a-step__hint"><span className="four-a-step__xp">+{STEP_XP[stageKey]} XP</span></p>
              </div>
            </header>
            <div className="rich-text four-a-step__intro">{intro}</div>
            {game && <GameIntro game={game} assets={assets} />}
            {game?.gameType === 'flip' && <FlipDeck cards={game.flipCards} />}
            {questions.length > 0 ? (
              <QuestionPager
                key={`${game?.gameType ?? 'cards'}-${questions.length}-${version}`}
                questions={questions}
                isCorrect={() => false}
                continueLabel="Next section"
                onContinue={() => {}}
                renderCard={(question, onAnswered) => (
                  <QuestionCard stageKey={stageKey} question={question} alreadyCorrect={false} onAnswer={answer} onAnswered={onAnswered} assets={assets} game={game} />
                )}
              />
            ) : <p className="game-preview__empty">Write a question in a card to see it here.</p>}
            {game?.thinkPrompt && <ThinkPrompt prompt={game.thinkPrompt} />}
          </section>
        </div>
      </div>
    </div>
  );
}
