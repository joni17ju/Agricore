import { shownPictures } from '../../../../services/apiClient.js';
import { publicScenario } from '../../../../utils/photoLabelling.js';
import PhotoLabellingGame from '../../labelling/PhotoLabellingGame.jsx';

/** A photo of a label level: every right card in its box, the extra cards in the tray. */
export default function LabelScreen({ mission, view, state }) {
  const data = mission.scenarioData;
  const shown = shownPictures(publicScenario(data));
  const index = Math.max(0, data.rounds.findIndex((r) => r.id === view));
  const cards = {};
  const rounds = {};
  data.rounds.forEach((r, i) => {
    const at = `rounds.${r.id}`;
    const { boxes } = shown.rounds[i];
    boxes.forEach((b, n) => { b.edit = `${at}.labels.${r.labels[n].id}`; });
    cards[r.id] = [
      ...r.labels.map((l) => ({ id: l.id, text: l.text, edit: `${at}.labels.${l.id}.text` })),
      ...(r.decoys ?? []).map((x) => ({ id: `~${x.id}`, text: x.text, edit: `${at}.decoys.${x.id}.text` })),
    ];
    rounds[r.id] = {
      placements: Object.fromEntries(boxes.map((b, n) => [b.id, r.labels[n].id])),
      facts: Object.fromEntries(boxes.map((b, n) => [b.id, r.labels[n].fact ?? ''])),
      last: null, marks: {}, triesLeft: shown.triesPerRound, hintsLeft: shown.hintsPerRound, tries: 0, hints: 0, solved: false, revealed: false, needsFix: false, answers: null, correct: 0, total: 0, hintBox: null,
    };
  });
  return <PhotoLabellingGame mode="edit" at={{ index, rounds, cards, facts: state.facts, intro: state.intro }} mission={{ ...mission, scenarioData: shown }} onComplete={() => {}} />;
}
