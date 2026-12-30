/**
 * The decision game (Module 1): what a student's browser gets, and what the
 * server answers when a card is confirmed. The points, the feedback and the
 * "Why?" text of a situation stay on the server until a card was picked.
 */
const arr = (v) => (Array.isArray(v) ? v : []);

export const isDecisionScenario = (data) => arr(data?.scenarios).some((s) => Array.isArray(s?.choices));

/** The level without its answers. */
export function publicDecision(data) {
  return {
    ...data,
    scenarios: arr(data?.scenarios).map(({ explanation: _why, choices, ...scene }) => ({
      ...scene,
      choices: arr(choices).map(({ id, title, description, icon }) => ({ id, title, description, icon })),
    })),
  };
}

export const situationOf = (data, scenarioId) => arr(data?.scenarios).find((s) => s.id === scenarioId) ?? null;

/** The answer to one picked card (null: there is no such card). */
export function verdictOf(scene, choiceId) {
  const choice = arr(scene?.choices).find((c) => c.id === choiceId);
  if (!choice) return null;
  const best = scene.choices.reduce((a, b) => (b.points > a.points ? b : a));
  return {
    scenarioId: scene.id,
    choiceId: choice.id,
    points: choice.points,
    isBest: choice.points === best.points,
    outcome: choice.outcome ?? '',
    explanation: scene.explanation ?? '',
    best: { id: best.id, title: best.title },
  };
}

/** For the result screen, once the level is scored: the best card and the "Why?" of each situation. */
export const decisionReview = (data) => arr(data?.scenarios).map((s) => {
  const { best, explanation } = verdictOf(s, s.choices[0].id);
  return { scenarioId: s.id, best, explanation };
});
