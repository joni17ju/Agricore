import { useMemo, useRef } from 'react';
import { applyToolUse, clinicRules, hintFor, publicClinic, submitClinicPage, submittedPages } from '../../../utils/plantClinic.js';
import PlantClinicGame from './PlantClinicGame.jsx';

/**
 * The instructor's "Preview as student": the real Plant Clinic on the unsaved
 * draft, with the tool clues and hints worked out here by the same shared
 * rules the server uses (the instructor already sees the key). Nothing is
 * sent anywhere; the record goes to the preview's scorer as extra context.
 */
export default function ClinicPreview({ mission, onComplete, ...rest }) {
  const draft = mission.scenarioData;
  const record = useRef({ uses: {}, seen: {}, hints: 0, hinted: [], pages: {} });
  const api = useMemo(() => ({
    tool: async (plantId, tool) => {
      const r = applyToolUse(draft, record.current, plantId, tool);
      if (!r.ok) throw Object.assign(new Error(r.error), { code: r.code });
      record.current = { ...record.current, ...r.record };
      return { ...r.clue, left: r.left };
    },
    hint: async () => {
      const rules = clinicRules(draft);
      if (record.current.hints >= rules.hintsPerLevel) throw new Error('No hints left in this level.');
      const h = hintFor(draft, record.current);
      if (!h) throw new Error('There is nothing left to hint at.');
      record.current = { ...record.current, hints: record.current.hints + 1, hinted: [...record.current.hinted, h.plantId] };
      return { ...h, hintsLeft: rules.hintsPerLevel - record.current.hints };
    },
    page: async (plantId, page) => {
      const r = submitClinicPage(draft, record.current, plantId, page);
      if (!r.ok) throw Object.assign(new Error(r.error), { code: r.code });
      record.current = r.record;
      return { plantId, submitted: true };
    },
  }), [draft]);
  const shown = useMemo(() => ({ ...mission, scenarioData: publicClinic(draft) }), [mission, draft]);
  return <PlantClinicGame {...rest} mission={shown} api={api} onComplete={() => onComplete({ pages: submittedPages(record.current) }, { clinic: record.current })} />;
}
