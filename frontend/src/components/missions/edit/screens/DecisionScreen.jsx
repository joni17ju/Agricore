import ScenarioGame from '../../scenario/ScenarioGame.jsx';

/** A situation of a decision level: its cards, or (state) what is said before them, or the feedback of one card. */
export default function DecisionScreen({ mission, view, state }) {
  const { scenarios } = mission.scenarioData;
  const index = Math.max(0, scenarios.findIndex((s) => s.id === view));
  const scene = scenarios[index];
  const best = scene.choices.reduce((a, b) => (b.points > a.points ? b : a));
  const card = scene.choices.find((c) => c.id === state.card) ?? best;
  const at = {
    index,
    phase: state.phase ?? 'choose',
    answers: state.phase === 'outcome' ? { [scene.id]: card.id } : {},
    verdicts: { [scene.id]: { choiceId: card.id, points: card.points, isBest: card === best, outcome: card.outcome, explanation: scene.explanation, best } },
  };
  return <ScenarioGame mode="edit" at={at} mission={mission} seed={1} onComplete={() => {}} />;
}
