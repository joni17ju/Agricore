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
 * lesson page and updated as the teacher types. "Try it" (the default): the
 * answers are checked here on the page with the editor's own answer key;
 * nothing is sent, saved or scored. "Look": the same view, not clickable.
 */
export default function PracticePreview({ stageKey, stage, mediaAssets = [], device = 'desktop', mode = 'try' }) {
  const assets = useMemo(() => Object.fromEntries(mediaAssets.filter((item) => item.url && item.type === 'image').map((item) => [item.assetId, item])), [mediaAssets]);
  const intro = useMemo(() => renderLessonContent(prepareLessonContent(stage?.contentBody ?? '').root, {}), [stage?.contentBody]);
  const label = FOUR_A_STAGES.find((item) => item.key === stageKey)?.label ?? stageKey;
  const game = stage?.game ?? null;
  const questions = (stage?.questions ?? []).filter((question) => String(question.prompt ?? '').trim());
  const answer = (_stage, questionId, response) => {
    const question = (stage?.questions ?? []).find((item) => item.id === questionId);
    return question ? Promise.resolve(previewGrade(question, response)) : Promise.reject(new Error('This question changed. Try it again.'));
  };
  // A new question (or a changed answer) starts fresh in the preview.
  const version = JSON.stringify(stage?.questions ?? []).length;

  return (
    <div className={`game-preview game-preview--${device}${mode === 'look' ? ' is-look' : ''}`} data-testid="practice-preview">
      <p className="game-preview__note"><Icon name="info" size={16} /> {mode === 'look' ? 'This is what students see.' : 'Try it like a student. Answers are checked here; nothing is sent or scored.'}</p>
      <div className="game-preview__frame" inert={mode === 'look' ? '' : undefined}>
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
            {game?.gameType === 'flip' && <FlipDeck cards={game.flipCards} assets={assets} />}
            {game?.gameType === 'think' ? (
              game.thinkPrompt ? <ThinkPrompt prompt={game.thinkPrompt} onDone={() => {}} /> : <p className="game-preview__empty">Write the question to think about to see it here.</p>
            ) : questions.length > 0 ? (
              <QuestionPager
                key={`${game?.gameType ?? 'cards'}-${questions.length}-${version}`}
                questions={questions}
                isCorrect={() => false}
                continueLabel="Next section"
                onContinue={() => {}}
                renderCard={(question, onAnswered, nav) => (
                  <QuestionCard nav={nav} stageKey={stageKey} question={question} alreadyCorrect={false} onAnswer={answer} onAnswered={onAnswered} assets={assets} game={game} />
                )}
              />
            ) : <p className="game-preview__empty">Write a question to see it here.</p>}
            {game?.thinkPrompt && game.gameType !== 'think' && <ThinkPrompt prompt={game.thinkPrompt} />}
          </section>
        </div>
      </div>
    </div>
  );
}
