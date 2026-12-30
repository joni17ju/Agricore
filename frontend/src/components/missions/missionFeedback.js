/**
 * Turns a scoring breakdown into readable feedback lines for the result screen.
 * Each line: { ok: boolean, title: string, detail?: string }
 */
import { GAME_TYPES } from '../../constants/gameTypes.js';

/** `review` comes with the server's result: the page itself never knew the best cards. */
function decisionFeedback(scenarioData, breakdown, review = []) {
  return breakdown.results.map((result, index) => {
    const scenario = scenarioData.scenarios.find((s) => s.id === result.scenarioId);
    const chosen = scenario.choices.find((c) => c.id === result.choiceId);
    const { best, explanation = '' } = review.find((r) => r.scenarioId === result.scenarioId) ?? {};
    return {
      ok: result.isBest,
      title: `Scenario ${index + 1}: you chose “${chosen?.title ?? 'no decision'}”`,
      detail: result.isBest || !best ? explanation : `Best decision: “${best.title}”. ${explanation}`,
    };
  });
}

function identificationFeedback(scenarioData, breakdown) {
  const correct = scenarioData.pathogenOptions.find((p) => p.id === scenarioData.correctPathogenId);
  return [
    {
      ok: breakdown.spotsFound === breakdown.totalSpots,
      title: `Symptoms marked: ${breakdown.spotsFound} of ${breakdown.totalSpots}`,
      detail: breakdown.misplacedMarks ? `${breakdown.misplacedMarks} mark(s) placed on healthy tissue (−5 each).` : 'No marks on healthy tissue.',
    },
    {
      ok: breakdown.identified && breakdown.wrongGuesses === 0,
      title: `Pathogen: ${correct.commonName} (${correct.scientificName})`,
      detail: breakdown.wrongGuesses
        ? `${breakdown.wrongGuesses} incorrect identification(s) before the right answer (−25 each).`
        : 'Identified on the first try.',
    },
    { ok: true, title: 'Why', detail: scenarioData.explanation },
  ];
}

function matchingFeedback(scenarioData, breakdown) {
  const lines = scenarioData.columns.map((column) => {
    const result = breakdown.results.find((r) => r.columnKey === column.key);
    const chosen = column.options.find((o) => o.id === result.selectedOptionId);
    const correct = column.options.find((o) => o.id === column.correctOptionId);
    return {
      ok: result.isCorrect,
      title: `${column.title}: ${chosen ? chosen.label : 'no answer'}`,
      detail: result.isCorrect ? correct.sublabel : `Correct match: ${correct.label} (${correct.sublabel})`,
    };
  });
  lines.push({
    ok: breakdown.beatClock,
    title: breakdown.beatClock ? 'Beat the clock (+10)' : 'Beat the clock',
    detail: breakdown.beatClock ? 'All matches correct before time ran out.' : 'Complete all three correct matches before the timer ends for the bonus.',
  });
  lines.push({ ok: true, title: `${scenarioData.target.commonName} (${scenarioData.target.scientificName})`, detail: scenarioData.explanation });
  return lines;
}

function dragDropFeedback(scenarioData, breakdown) {
  const labelText = (id) => scenarioData.labels.find((l) => l.id === id)?.text;
  return [
    ...breakdown.results.map((result, index) => ({
      ok: result.isCorrect,
      title: `Target ${index + 1}: ${labelText(result.labelId) ?? 'left empty'}`,
      detail: result.isCorrect ? 'Correct placement.' : `Correct label: ${labelText(scenarioData.targets[index].correctLabelId)}`,
    })),
    { ok: true, title: `${scenarioData.specimen.commonName} (${scenarioData.specimen.scientificName})`, detail: scenarioData.explanation },
  ];
}

function strategyFeedback(scenarioData, breakdown, answers) {
  const pest = scenarioData.pestOptions.find((p) => p.id === scenarioData.correctPestId);
  const chosenPest = scenarioData.pestOptions.find((p) => p.id === answers?.pestId);
  const bestNames = scenarioData.tactics.filter((t) => scenarioData.bestTacticIds.includes(t.id)).map((t) => t.name);
  return [
    {
      ok: breakdown.goals.diagnosed,
      title: `Diagnosis: ${chosenPest?.name ?? 'none'}`,
      detail: breakdown.goals.diagnosed ? 'Correct diagnosis.' : `The field clues point to ${pest.name} (${pest.scientificName}).`,
    },
    {
      ok: breakdown.isBestCombination,
      title: `Tactics deployed: ${breakdown.goals.deployedRequired ? scenarioData.requiredTacticCount : 'incomplete'}`,
      detail: breakdown.isBestCombination ? 'You chose the most effective combination.' : `Most effective combination: ${bestNames.join(' + ')}.`,
    },
    {
      ok: breakdown.goals.environmentalGoalMet,
      title: `Environmental score: ${breakdown.environmentalScore}% (${breakdown.environmentalGrade})`,
      detail: breakdown.goals.environmentalGoalMet ? 'A+ environmental goal achieved.' : 'Goal not met. The plan harms beneficial organisms or the environment.',
    },
    { ok: true, title: 'Why', detail: scenarioData.explanation },
  ];
}

function inspectionFeedback(scenarioData, breakdown) {
  return breakdown.rounds.flatMap((result, index) => {
    const round = scenarioData.rounds.find((r) => r.id === result.roundId);
    if (!round) return [];
    const correct = round.choices.find((c) => c.id === round.correctChoiceId);
    const chosen = round.choices.find((c) => c.id === result.choiceId);
    const penalties = [
      result.misplaced ? `${result.misplaced} mark(s) on nothing` : '',
      result.hintsUsed ? `${result.hintsUsed} hint(s) used` : '',
    ].filter(Boolean).join(', ');
    return [{
      ok: result.correct && result.foundRequired === result.required,
      title: `Sample ${index + 1}: ${result.foundRequired} of ${result.required} findings${result.featuresRequired ? `, ${result.featuresFound} of ${result.featuresRequired} microscope features` : ''}, answered “${chosen?.label ?? 'no answer'}” (${result.roundScore}%)`,
      detail: `${result.correct ? '' : `Correct answer: ${correct?.label}. `}${round.explanation ?? ''}${penalties ? ` (${penalties}.)` : ''}`,
    }];
  });
}

/** A season of the field simulation, explained in the lesson's own terms (ET, EIL, economic damage). */
function populationFeedback(scenarioData, breakdown) {
  const b = breakdown;
  if (!b || b.invalid) return [{ ok: false, title: 'This season could not be checked', detail: b?.error }];
  const c = b.currency ?? '₱';
  const money = (v) => `${v < 0 ? '−' : ''}${c}${Math.abs(v).toLocaleString()}`;
  const pct = (share) => `${Math.round(share * 100)}%`;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const lines = [];
  const ref = b.references ?? {};
  lines.push({
    ok: b.parts?.profit >= 50,
    title: `Profit ${money(b.profit)}: ${b.yieldSavedPercent}% of the yield saved, ${plural(b.sprayCount, 'spray')}, ${plural(b.scoutCount, 'scouting trip')}`,
    detail: `The crop sold for ${money(b.cropValue)} of a possible ${money(b.maxCropValue)}; spraying and scouting cost ${money(b.costs)}.`,
  });
  if (b.sprayCount === 0) {
    if (b.firstDayAtEil !== null) {
      lines.push({ ok: false, title: `You never sprayed: pests passed the EIL on day ${b.firstDayAtEil}`, detail: 'Above the economic injury level the loss is worth more than the cost of control, so waiting caused economic damage.' });
    } else if (b.firstDayAtEt !== null) {
      lines.push({ ok: false, title: `Pests reached the ET on day ${b.firstDayAtEt} and you did not act`, detail: 'The economic threshold is the density at which control starts, set below the EIL to allow time for control to work.' });
    } else {
      lines.push({ ok: true, title: 'Pests never reached the ET, and you did not spray', detail: 'A pest being present does not automatically justify control. Waiting was right.' });
    }
  } else {
    const first = b.sprays[0];
    if (first.shareOfEt < 0.6) {
      lines.push({ ok: false, title: `You sprayed at ${pct(first.shareOfEt)} of the ET (day ${first.day}), which wasted money`, detail: 'Below the ET, control costs more than the loss it prevents, and the pests grow back before harvest.' });
    } else if (first.shareOfEt < 0.8) {
      lines.push({ ok: true, title: `You sprayed a little early: at ${pct(first.shareOfEt)} of the ET (day ${first.day})`, detail: 'Close to the rule. Scouting estimates can be off, so scout again when they come near the ET before you spend on a spray.' });
    } else if (first.density > b.eil) {
      lines.push({ ok: false, title: `Pests passed the EIL on day ${b.firstDayAtEil} before you acted (day ${first.day})`, detail: 'The ET is set below the EIL to allow time for control to work. Act when pests reach the ET.' });
    } else if (first.timing < 1) {
      lines.push({ ok: false, title: `Your first spray came late: ${pct(first.shareOfEt)} of the ET, close to the EIL (day ${first.day})`, detail: 'A spray needs time to work, so start control at the ET, not at the EIL.' });
    } else {
      lines.push({ ok: true, title: `You sprayed at ${pct(first.shareOfEt)} of the ET (day ${first.day})`, detail: 'That is the lesson rule: start control at the economic threshold, before pests reach the economic injury level.' });
    }
    const early = b.sprays.slice(1).filter((s) => s.shareOfEt < 0.8);
    if (early.length) {
      const shares = early.map((s) => `day ${s.day}: ${pct(s.shareOfEt)}`).join(', ');
      const wasteful = early.some((s) => s.shareOfEt < 0.6);
      lines.push({ ok: !wasteful, title: `${plural(early.length, 'later spray')} came before the pests reached the ET (${shares} of the ET)`, detail: wasteful ? 'Well below the ET, a spray costs more than the loss it prevents.' : 'Only a little early, but every spray costs money and kills natural enemies.' });
    }
  }
  if (b.daysAboveEil > 0) {
    lines.push({ ok: false, title: `Pests were above the EIL for ${plural(b.daysAboveEil, 'day')}`, detail: 'Every day above the economic injury level, the damage was worth more than the cost of control.' });
  }
  if (b.parts?.oversprayPenalty > 0) {
    lines.push({ ok: false, title: `${b.sprayCount} sprays: more than needed`, detail: `Spraying at the ET needed ${ref.et?.sprays ?? '?'} on this field. Extra sprays cost money and kill natural enemies, which helps the pests come back.` });
  }
  if (b.scoutCount === 0) lines.push({ ok: false, title: 'You never scouted', detail: 'Without monitoring you cannot tell when the pests reach the ET.' });
  if (ref.never && ref.weekly && ref.et) {
    lines.push({ ok: true, title: 'On this same field', detail: `Never spraying would have made ${money(ref.never.profit)}; spraying every week ${money(ref.weekly.profit)}; spraying when pests reach the ET ${money(ref.et.profit)}. You made ${money(b.profit)}.` });
  }
  if (scenarioData.explanation) lines.push({ ok: true, title: 'Why', detail: scenarioData.explanation, edit: 'explanation' });
  return lines;
}

/** IPM Farm Manager: the objectives, then the explanation (the season report shows the rest). */
function ipmFarmFeedback(scenarioData, breakdown) {
  const b = breakdown;
  if (!b || b.invalid) return [{ ok: false, title: 'This season could not be checked', detail: b?.error }];
  const lines = (b.objectives ?? []).map((o) => ({ ok: o.done, title: o.text }));
  if (scenarioData.explanation) lines.push({ ok: true, title: 'Why it matters', detail: scenarioData.explanation, edit: 'explanation' });
  return lines;
}

/** Photo labelling: one line per photo (the review below shows every label and fact). */
function labellingFeedback(breakdown) {
  if (!breakdown || breakdown.invalid) return [{ ok: false, title: 'These labels could not be checked', detail: breakdown?.error }];
  return (breakdown.rounds ?? []).map((r) => {
    const right = (r.boxes ?? []).filter((b) => b.right).length;
    return {
      ok: r.solved,
      title: `${r.title}: ${r.solved ? 'all labels right' : `${right} of ${(r.boxes ?? []).length} right`} (${r.score} points)`,
      detail: `${r.tries} ${r.tries === 1 ? 'try' : 'tries'}${r.hints ? `, ${r.hints} hint${r.hints === 1 ? '' : 's'}` : ''}${r.revealed ? '; the answers were shown after the last try.' : '.'}`,
    };
  });
}

/** Plant Clinic: one line per client request (the page-by-page review follows on the result screen). */
function clinicFeedback(scenarioData, breakdown) {
  if (!breakdown?.clinic) return [];
  const requests = scenarioData?.requests ?? [];
  return (breakdown.requests ?? []).map((r, i) => {
    const q = requests.find((x) => x.id === r.requestId);
    const ok = r.match && r.cause && r.disease;
    const parts = [r.match ? 'right plant' : 'wrong plant', r.cause ? 'right cause' : 'wrong cause', r.disease ? 'right disease' : 'wrong disease'];
    return { ok, title: `Request ${i + 1}${q ? ` from ${q.from}` : ''}: ${ok ? 'diagnosed correctly' : 'not fully right'}`, detail: `${parts.join(', ')}.` };
  });
}

function pestFeedback(breakdown) {
  return (breakdown?.review ?? []).map((r, i) => ({
    ok: r.correct,
    title: `Specimen ${i + 1}${r.dex?.common ? `: ${r.dex.common}` : ''}, ${r.correct ? 'identified' : 'not fully right'}`,
    detail: Object.entries(r.labels ?? {}).map(([step, label]) => `${r.results?.[step] ? '✓' : '✗'} ${label}`).join(' · '),
  }));
}

export function describeFeedback({ gameType, scenarioData, breakdown, answers, review }) {
  switch (gameType) {
    case GAME_TYPES.DECISION_MAKING:
      return decisionFeedback(scenarioData, breakdown, review);
    case GAME_TYPES.IDENTIFICATION:
      return identificationFeedback(scenarioData, breakdown);
    case GAME_TYPES.MATCHING:
      return matchingFeedback(scenarioData, breakdown);
    case GAME_TYPES.DRAG_AND_DROP:
      // Played as a labelling round since the server checks it; older attempts have per-target results.
      return breakdown?.rounds ? labellingFeedback(breakdown) : dragDropFeedback(scenarioData, breakdown);
    case GAME_TYPES.STRATEGY_MANAGEMENT:
      return strategyFeedback(scenarioData, breakdown, answers);
    case GAME_TYPES.INSPECTION:
      return breakdown?.rounds ? inspectionFeedback(scenarioData, breakdown) : [];
    case GAME_TYPES.POPULATION_SIM:
      return populationFeedback(scenarioData, breakdown);
    case GAME_TYPES.PHOTO_LABELLING:
      return labellingFeedback(breakdown);
    case GAME_TYPES.IPM_FARM:
      return ipmFarmFeedback(scenarioData, breakdown);
    case GAME_TYPES.PLANT_CLINIC:
      return clinicFeedback(scenarioData, breakdown);
    case GAME_TYPES.PEST_ID:
      return pestFeedback(breakdown);
    default:
      return [];
  }
}
