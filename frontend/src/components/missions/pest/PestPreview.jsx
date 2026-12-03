import { useMemo, useRef } from 'react';
import { applyClue, checkSpecimen, pestHint, pestRules, publicPest } from '../../../utils/pestId.js';
import PestIdGame from './PestIdGame.jsx';

/**
 * The instructor's "Preview as student": the real Pest Identification game
 * on the unsaved draft, with clues, checks and hints worked out here by the
 * same shared rules the server uses (the instructor already sees the key).
 * Nothing is sent anywhere; the record goes to the preview's scorer.
 */
export default function PestPreview({ mission, onComplete, ...rest }) {
  const draft = mission.scenarioData;
  const record = useRef({ clues: {}, checks: {}, hints: 0, hinted: [] });
  const api = useMemo(() => ({
    clue: async (specimenId, clue) => {
      const r = applyClue(draft, record.current, specimenId, clue);
      if (!r.ok) throw Object.assign(new Error(r.error), { code: r.code });
      record.current = r.record;
      return r.clue;
    },
    check: async (specimenId, answers) => {
      const r = checkSpecimen(draft, record.current, specimenId, answers);
      if (!r.ok) throw Object.assign(new Error(r.error), { code: r.code });
      record.current = r.record;
      return r;
    },
    hint: async (specimenId) => {
      const rules = pestRules(draft);
      if (record.current.hints >= rules.hintsPerLevel) throw new Error('No hints left in this level.');
      const h = pestHint(draft, record.current, specimenId);
      if (!h) throw new Error('There is nothing to hint at for this specimen.');
      record.current = { ...record.current, hints: record.current.hints + 1, hinted: [...record.current.hinted, { specimenId, step: h.step }] };
      return { ...h, hintsLeft: rules.hintsPerLevel - record.current.hints };
    },
  }), [draft]);
  const shown = useMemo(() => ({ ...mission, scenarioData: publicPest(draft) }), [mission, draft]);
  return <PestIdGame {...rest} mission={shown} api={api} onComplete={(answers) => onComplete(answers, { pest: record.current })} />;
}
