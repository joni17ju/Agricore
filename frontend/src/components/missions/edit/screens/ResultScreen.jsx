import { useMemo } from 'react';
import { scoreMission } from '../../../../utils/scoring.js';
import MissionResult from '../../MissionResult.jsx';

/** A few normal moves, so the result screen has a season to show. */
const MOVES = {
  'population-sim': { actions: [{ day: 9, type: 'scout' }, { day: 16, type: 'scout' }, { day: 17, type: 'spray' }, { day: 34, type: 'spray' }] },
  'ipm-farm': { log: [] },
};

/** The result screen of a level, for the text that is shown after the season. */
export default function ResultScreen({ mission, module }) {
  const { gameType, scenarioData, maxXP } = mission;
  const result = useMemo(() => {
    const scored = scoreMission({ gameType, scenarioData, answers: MOVES[gameType], context: { seed: 20261 } });
    return { ...scored, xpEarned: scored.isPassed ? maxXP : 0, totalXP: maxXP, level: { level: 1, progressPercent: 40 }, newBadges: [], unlockedLessons: [] };
  }, [gameType, scenarioData, maxXP]);
  return <MissionResult result={result} answers={MOVES[gameType]} mission={mission} module={module} onRetry={() => {}} />;
}
