import { useMemo, useRef } from 'react';
import { applyDefend, applyKey, applyLook, applyReveal, applySpecies, pestHint, pestRules, publicPest, recOf } from '../../../utils/pestId.js';
import PestIdGame from './PestIdGame.jsx';

/**
 * The instructor's "Preview as student": the real Bug Lab on the unsaved
 * draft, with every reveal, key answer, species pick, defence match and hint
 * worked out here by the same shared rules the server uses (the instructor
 * already sees the key). Nothing is sent anywhere; the record goes to the
 * preview's scorer.
 */
export default function PestPreview({ mission, onComplete, ...rest }) {
  const draft = mission.scenarioData;
  const record = useRef(recOf(null));
  const api = useMemo(() => {
    const run = (r) => {
      if (!r.ok) throw Object.assign(new Error(r.error), { code: r.code });
      record.current = r.record;
      const { ok: _ok, record: _rec, ...shown } = r;
      return shown;
    };
    return {
      reveal: async (specimenId, feature) => run(applyReveal(draft, record.current, specimenId, feature)).feature,
      look: async (specimenId) => {
        const r = run(applyLook(draft, record.current, specimenId));
        return { ...r.look, looksLeft: r.looksLeft, penalty: r.penalty };
      },
      key: async (specimenId, node, option) => run(applyKey(draft, record.current, specimenId, node, option)),
      species: async (specimenId, pick) => run(applySpecies(draft, record.current, specimenId, pick)),
      defend: async (pest, card) => run(applyDefend(draft, record.current, pest, card)),
      hint: async (specimenId) => {
        const rules = pestRules(draft);
        if ((record.current.hints ?? 0) >= rules.hintsPerLevel) throw new Error('No hints left in this level.');
        const h = pestHint(draft, record.current, specimenId);
        if (!h) throw new Error('There is nothing to hint at for this specimen right now.');
        record.current = { ...record.current, hints: (record.current.hints ?? 0) + 1, hinted: [...record.current.hinted, { specimenId, where: h.where, node: h.node }] };
        return { ...h, hintsLeft: rules.hintsPerLevel - record.current.hints };
      },
    };
  }, [draft]);
  const shown = useMemo(() => ({ ...mission, scenarioData: publicPest(draft) }), [mission, draft]);
  return <PestIdGame {...rest} mission={shown} api={api} onComplete={(answers) => onComplete(answers, { pest: record.current })} />;
}
