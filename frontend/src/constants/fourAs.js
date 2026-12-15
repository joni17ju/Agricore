export const FOUR_A_STAGES = Object.freeze([
  { key: 'activity', label: 'Activity', purpose: 'Observe, explore, or notice a real example.', defaultInteraction: 'choice' },
  { key: 'analysis', label: 'Analysis', purpose: 'Compare evidence and explain what it means.', defaultInteraction: 'reflection' },
  { key: 'abstraction', label: 'Abstraction', purpose: 'State the general idea or principle.', defaultInteraction: 'choice' },
  { key: 'application', label: 'Application', purpose: 'Use the idea to make a decision in a new situation.', defaultInteraction: 'scenario' },
]);

export function emptyFourAs() {
  return Object.fromEntries(FOUR_A_STAGES.map(({ key, defaultInteraction }) => [key, {
    contentBody: '',
    interaction: {
      type: defaultInteraction,
      prompt: '',
      options: [],
      correctOptionId: '',
      correctOptionIds: [],
      feedbackCorrect: '',
      feedbackIncorrect: '',
      reflectionGuidance: '',
    },
  }]));
}

export function copyFourAs(value) {
  const empty = emptyFourAs();
  return Object.fromEntries(FOUR_A_STAGES.map(({ key }) => [
    key,
    {
      ...empty[key],
      ...(value?.[key] ?? {}),
      interaction: { ...empty[key].interaction, ...(value?.[key]?.interaction ?? {}) },
      contentBody: value?.[key]?.contentBody ?? '',
    },
  ]));
}
