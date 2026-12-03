import { Suspense, lazy, useState } from 'react';
import { PASSING_SCORE } from '../../../constants/rules.js';
import { isPassingScore, xpForScore } from '../../../utils/gamification.js';
import { scoreMission } from '../../../utils/scoring.js';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import Modal from '../../common/Modal.jsx';
import DecisionGame from '../../missions/decision/DecisionGame.jsx';
import IdentificationGame from '../../missions/identification/IdentificationGame.jsx';
import MatchingGame from '../../missions/matching/MatchingGame.jsx';
import StrategyGame from '../../missions/strategy/StrategyGame.jsx';
import PopulationGame from '../../missions/population/PopulationGame.jsx';
import { previewSeed } from '../../missions/population/usePopulationGame.js';

const LabellingGame = lazy(() => import('../../missions/labelling/PhotoLabellingGame.jsx'));

const GAMES = {
  'decision-making': DecisionGame,
  identification: IdentificationGame,
  matching: MatchingGame,
  // Module 4's drag-and-drop levels play as labelling rounds (checked locally here: the instructor has the key).
  'drag-and-drop': LabellingGame,
  'strategy-management': StrategyGame,
  'population-sim': PopulationGame,
  // Loaded only when previewed: the farm game is its own chunk.
  'ipm-farm': lazy(() => import('../../missions/ipmfarm/IpmFarmGame.jsx')),
  'photo-labelling': LabellingGame,
  // Module 2: the Plant Clinic, with its tool clues worked out locally on the draft.
  'plant-clinic': lazy(() => import('../../missions/clinic/ClinicPreview.jsx')),
  'pest-identification': lazy(() => import('../../missions/pest/PestPreview.jsx')),
};

/**
 * "Preview as student": the real game component, run on the unsaved draft.
 *
 * The games only report answers through onComplete — none of them calls the
 * API — and here those answers are scored in the browser by the same scorer
 * the server uses. Nothing is submitted: no attempt, no XP, no progress, no
 * notification. Mounted only while open, so every preview starts fresh.
 */
export default function PreviewModal({ onClose, draft, maxXP, module, levelNumber, totalLevels }) {
  const [run, setRun] = useState(0);
  const [result, setResult] = useState(null);
  // Simulation games need a seed; the preview makes its own (nothing is submitted).
  const [seed, setSeed] = useState(previewSeed);
  const Game = GAMES[module.gameType];

  // Games that check on the way (photo labelling) pass their local record of the checks as extra context.
  const finish = (answers, extra) => {
    const scored = scoreMission({ gameType: module.gameType, scenarioData: draft, answers, context: { seed, ...(extra ?? {}) } });
    setResult({ score: scored.score, passed: isPassingScore(scored.score), xp: xpForScore(maxXP, scored.score) });
  };
  const again = () => {
    setResult(null);
    setSeed(previewSeed());
    setRun((value) => value + 1);
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="preview"
      title={`Preview: ${draft.title || 'Untitled mission'}`}
      description="The real game with your unsaved changes. Nothing you do here is submitted or counted."
      footer={
        <>
          {result && <Button variant="secondary" icon="refresh" onClick={again}>Play again</Button>}
          <Button onClick={onClose}>Back to the editor</Button>
        </>
      }
    >
      <div className={`me-preview mission-page--${module.gameType}`}>
        {result ? (
          <div className={`me-preview__result ${result.passed ? 'is-pass' : 'is-fail'}`} role="status">
            <span className="me-preview__score">{result.score}%</span>
            <strong>{result.passed ? 'Passed' : 'Not passed'}</strong>
            <span className="text-muted">
              Pass mark {PASSING_SCORE}%. A first attempt like this would earn {result.passed ? result.xp : 0} XP.
            </span>
            <span className="me-note"><Icon name="shield" size={14} /> Preview only — no attempt was recorded.</span>
          </div>
        ) : Game ? (
          <Suspense fallback={<p className="text-muted">Loading the game…</p>}>
            <Game
              key={run}
              mission={{ levelNumber, maxXP, scenarioData: draft }}
              module={module}
              totalLevels={totalLevels}
              onComplete={finish}
              seed={seed}
            />
          </Suspense>
        ) : (
          <p className="text-muted">This game type has no preview yet.</p>
        )}
      </div>
    </Modal>
  );
}
