/**
 * The guided spotlight tutorial of the IPM Farm Manager: what it explains, in
 * order, and how each step finds its target, prepares the screen and (for the
 * hands-on steps) knows it is done. CoachTour.jsx draws it.
 *
 * Every step is { id, title, text, target, since?, when?, before?, wait? }:
 *   target  a data-tour name, a function returning an element or a DOMRect, or null (a centred card)
 *   since   the level where the feature first appears (steps with since = N form level N's "new" tour)
 *   when    whether the step exists in this level
 *   before  prepares the screen (open the panel, the stats drawer...) through the game's controller
 *   wait    { done(ctl), showMe(ctl) }: a hands-on step; Next unlocks when done() is true
 *
 * The tutorial runs on the practice farm (useIpmFarm), so nothing in it is
 * scored, logged or counted as a hint.
 */
import { CHALLENGES, CROPS, PESTS } from '../../../utils/ipmFarm.js';

const STORAGE_PREFIX = 'agricore.ipmTour.v1.';

/** Which tours this student has seen: { full: boolean, levels: number[] }. */
export function readTourMemory(userId) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_PREFIX + (userId ?? 'guest')) ?? 'null');
    return { full: saved?.full === true, levels: Array.isArray(saved?.levels) ? saved.levels.filter(Number.isInteger) : [] };
  } catch {
    return { full: false, levels: [] };
  }
}

export function rememberTour(userId, { full, level }) {
  const seen = readTourMemory(userId);
  const next = { full: seen.full || Boolean(full), levels: [...new Set([...seen.levels, level])] };
  try {
    window.localStorage.setItem(STORAGE_PREFIX + (userId ?? 'guest'), JSON.stringify(next));
  } catch {
    // Storage blocked: the tour may simply show again next time.
  }
}

/** The tutorial plot: the eggplant bed when there is one (it has a pest early), else the first plot. */
export function tourPlot(params) {
  return params.plots.find((x) => x.id === 'eggplant-d') ?? params.plots.find((x) => x.crop === 'eggplant') ?? params.plots[0];
}

const eventsText = (p) => {
  const e = p.events;
  const list = [];
  if (e.rain) list.push('a rainy week (sprays wash off, snails and hoppers thrive)');
  if (e.outbreaks) list.push('outbreaks (pests fly in from outside)');
  if (e.drift) list.push("a neighbour's spray drifting onto your plots (it kills your natural enemies)");
  if (e.market) list.push('a price change at the market (it moves the EIL)');
  if (e.inspection) list.push('an inspection by the agriculture office (records, PPE, no calendar spraying)');
  if (e.pollinatorVisit) list.push('a pollinator visit (bees help eggplant and tomato, if you kept them safe)');
  return list;
};

/**
 * All steps for a level. `mode` 'full' gives every step that exists in the
 * level; 'new' gives only what is new in it (since === level), with an intro.
 */
export function buildTourSteps({ level, params, mode = 'full' }) {
  const plot = tourPlot(params);
  const crop = CROPS[plot.crop].name.toLowerCase();
  const plan = params.seasonPlan;
  const challengeNames = params.challenges.map((c) => CHALLENGES[c.id].name);
  const events = eventsText(params);
  const firstPest = plot.pests[0] ? PESTS[plot.pests[0].id] : null;

  const steps = [
    {
      id: 'goal', since: 1, target: null, title: 'Your goal this season',
      text: `Run this farm for ${params.weeks} weeks and keep the crops healthy and the farm profitable with Integrated Pest Management (IPM): look first, act only when needed, and use the safest control that works. This tour uses a practice farm: nothing you do here counts.`,
    },
    {
      id: 'map', since: 1, target: 'plot', title: 'The map and your crop plots',
      text: `Each brown or green field is a crop plot. Tap a plot to select it. Try it: tap ${plot.name}.`,
      before: (c) => { c.closePanel(); c.setTool(null); c.selectPlot(null); c.resetZoom(); },
      wait: { done: (c) => c.ui.plotId === plot.id, showMe: (c) => c.selectPlot(plot.id), prompt: `Tap ${plot.name} on the map.` },
    },
    {
      id: 'clock', since: 1, target: 'clock', title: 'Weeks, days and speed',
      text: 'The season moves one day at a time. Pause, play, play faster (2× or 4×) or move one day with Next day. "Skip to harvest" ends your work and lets the rest of the season play out. The clock stays paused during this tour.',
      before: (c) => { c.closePanel(); c.openStats(false); },
    },
    { id: 'budget', since: 1, target: 'budget', title: 'Budget', text: 'Money you can spend on scouting and control. Every action has a cost, so spend where it saves more crop than it costs.' },
    { id: 'health', since: 1, target: 'health', title: 'Crop health', text: 'How much of the harvest is still safe, and what it would sell for now. Pest damage lowers it; it rarely comes back.' },
    { id: 'pressure', since: 1, target: 'pressure', title: 'Pest pressure', text: 'How close the pests are to the action threshold (ET). It says "Unknown" until you scout, because in IPM you never guess: you count.' },
    {
      id: 'beneficials', since: 1, target: 'beneficials', title: 'Beneficials', text: 'Spiders, lady beetles, wasps and other natural enemies that eat pests for free. Broad-spectrum sprays kill them.',
      before: (c) => c.openStats(true),
    },
    {
      id: 'environment', since: 1, target: 'environment', title: 'Environment', text: 'Water, soil and bees. Pesticides and drift lower them; flower strips and careful choices keep them high.',
      before: (c) => c.openStats(true),
    },
    {
      id: 'rating', since: 1, target: 'rating', title: 'Farm rating', text: 'A quick summary of health, money, environment and your decisions so far, out of 100 with stars. It is a guide, not your final score.',
      before: (c) => c.openStats(false),
    },
    { id: 'hint', since: 1, target: 'hint', title: 'Hint and Tutorial', text: 'Stuck? A hint tells you what to look at next, but each one takes 2 points off your score. This tour never uses one. The ? Tutorial button replays this tour.', before: (c) => c.openStats(true) },
    { id: 'objectives', since: 1, target: 'objectives', title: 'Objectives', text: 'The goals of this level, ticked off as you meet them. Tap the chip to open or close the list.', before: (c) => c.openStats(false) },
    {
      id: 'tool-scout', since: 1, target: 'tool-scout', title: 'Scout',
      text: 'Scouting counts the pests on a plot (₱50). It is always the first step of IPM. Tap the Scout tool now.',
      before: (c) => { c.closePanel(); c.setTool(null); },
      wait: { done: (c) => c.ui.tool === 'scout', showMe: (c) => c.setTool('scout'), prompt: 'Tap the Scout tool.' },
    },
    {
      id: 'scout-plot', since: 1, target: 'plot', title: `Now scout ${plot.name}`,
      text: `With Scout selected, tap ${plot.name}. The Scouting Report will open with what you found.`,
      before: (c) => c.closePanel(),
      wait: { done: (c) => c.farm.log.some((a) => a.action === 'scout' && a.plot === plot.id), showMe: (c) => c.pickPlot(plot.id), prompt: `Tap ${plot.name}.` },
    },
    { id: 'tool-practice', since: 1, target: 'tool-practice', title: 'Practice', text: 'Cultural practices: sanitation, water management, flower strips. Prevention first: use them before pests build up.', before: (c) => { c.closePanel(); c.setTool(null); } },
    { id: 'tool-trap', since: 1, target: 'tool-trap', title: 'Traps', text: 'Mechanical and physical control: hand-picking, pheromone, sticky and light traps, nets. Safe for natural enemies.' },
    { id: 'tool-bio', since: 1, target: 'tool-bio', title: 'Bio Control', text: 'Biological control: release Trichogramma wasps or predators, use Bt or a fungus, or herd ducks into rice. Use it when counts approach the ET.' },
    { id: 'tool-spray', since: 1, target: 'tool-spray', title: 'Spray', text: 'Chemical control, the last resort. Choose a selective product, the label dose and PPE, and change the mode of action between sprays.' },
    { id: 'tool-clear', since: 1, target: 'tool-clear', title: 'Move or Clear', text: 'Remove infested plants and clear weeds and residues where pests hide. Good sanitation lowers the next outbreak.' },
    { id: 'tool-plan', since: 3, when: plan, target: 'tool-plan', title: 'Season Plan', text: 'Prevention you choose before day 1 ends: resistant varieties, rotation, spacing, clean seed, balanced fertilizer and a record book.' },
    { id: 'tool-guide', since: 1, target: 'tool-guide', title: 'Guide', text: 'The Pest and Beneficial guide: symptoms, signs, thresholds and what controls each pest. Open it whenever you are unsure.' },
    {
      id: 'tabs', since: 1, target: 'tabs', title: 'The side panel',
      text: 'Selecting a plot opens this panel. Its tabs: Control Options (what you can do), Scouting Report (what you found), Guide' + (plan ? ', and Season Plan.' : '.'),
      before: (c) => { c.setTool(null); c.openPanel('options', plot.id); },
    },
    {
      id: 'option-row', since: 1, target: 'option-row', title: 'Reading a control option',
      text: 'Each row shows the pest it targets, the cost, the expected effect, the harm to beneficials and the resistance risk. Choose the row that works with the least harm.',
      before: (c) => c.openPanel('options', plot.id),
    },
    {
      id: 'apply', since: 1, target: 'apply', title: 'Apply',
      text: 'The green button carries out the option. It is grey when you cannot use it here (wrong crop, no money, already in place); the reason is written under it.',
      before: (c) => c.openPanel('options', plot.id),
    },
    {
      id: 'report', since: 1, target: 'report', title: 'Scouting Report',
      text: 'After scouting, each named pest shows its count on a bar with the ET (act now) and the EIL (money is being lost). Below the ET, do nothing.',
      before: (c) => c.openPanel('report', plot.id),
    },
    {
      id: 'diagnose', since: 1, target: 'diagnose', title: 'Name the pest',
      text: firstPest
        ? `A new pest shows only its symptoms and signs. Read them, think about the feeding type, and choose its name. (Here it is the ${firstPest.name}, a pest of ${crop}.)`
        : 'A new pest shows only its symptoms and signs. Read them and choose its name.',
      before: (c) => c.openPanel('report', plot.id),
      wait: {
        done: (c) => plot.pests.some((x) => c.farm.state.identified.includes(x.id)),
        showMe: (c) => { const id = plot.pests.find((x) => c.farm.plots.find((q) => q.id === plot.id)?.lastScoutCounts?.counts[x.id] > 0)?.id ?? plot.pests[0]?.id; if (id) c.act({ action: 'diagnose', plot: plot.id, option: id }); },
        prompt: 'Choose the name, then press Name it.',
      },
    },
    { id: 'tab-plan', since: 3, when: plan, target: 'tab-plan', title: 'Season Plan tab', text: 'The same plan as the toolbar button: add preventive practices to each plot before the season starts.', before: (c) => c.openPanel('report', plot.id) },
    { id: 'tab-guide', since: 1, target: 'tab-guide', title: 'Guide tab', text: 'The guide is also here, next to your plot, so you can compare the signs with what you found.', before: (c) => c.openPanel('report', plot.id) },
    {
      id: 'zoom', since: 1, target: 'zoom', title: 'Zoom and pan',
      text: 'Use these buttons or pinch with two fingers to zoom. Drag the map to move around. With a keyboard: arrow keys move between plots, Enter picks one.',
      before: (c) => c.closePanel(),
    },
    {
      id: 'events', since: 2, when: events.length > 0, target: 'challenges', title: 'Events',
      text: `Things happen during the season: ${events.join('; ')}. Read the messages and scout again after an event.`,
      before: (c) => c.closePanel(),
    },
    {
      id: 'challenges', since: 1, when: challengeNames.length > 0, target: 'challenges', title: 'Challenges',
      text: `Optional goals for stars: ${challengeNames.join(', ')}. Tap the chip to see each one. They never change your score.`,
      before: (c) => c.closePanel(),
    },
    {
      id: 'done', since: 1, target: null, title: 'Ready to farm',
      text: 'That is everything. The practice farm goes away and your real season starts on day 1, paused. Replay this tour any time with the ? button.',
    },
  ];

  // Later levels add these, shown in their "new in this level" tour.
  const extra = {
    2: [{ id: 'new2-spray', since: 2, target: 'tool-spray', title: 'New: more products and resistance', text: 'This level has several products. Watch the resistance risk column: the same mode of action twice in a row breeds resistant pests. Broad-spectrum sprays on rice cause resurgence.' }],
    3: [{ id: 'new3-bio', since: 3, target: 'tool-bio', title: 'New: ducks and flower strips', text: 'Bio Control and Practice now include ducks for rice and a flower strip that feeds natural enemies and bees all season.' }],
    4: [{ id: 'new4-spray', since: 4, target: 'tool-spray', title: 'New: the four considerations', text: 'Every spray now matters for the consumer (pre-harvest interval), the operator (PPE, label dose), the environment and profit. The inspector checks your records and PPE.' }],
  };

  const exists = (s) => s.when === undefined || s.when;
  if (mode === 'full') return steps.filter(exists).filter((s) => !s.id.startsWith('new'));
  const fresh = [...steps.filter((s) => s.since === level && s.id !== 'goal' && s.id !== 'done'), ...(extra[level] ?? [])].filter(exists);
  if (!fresh.length) return [];
  return [
    { id: 'new-intro', target: null, title: `New in Level ${level}`, text: 'A short look at what is new in this level. You can replay the full tutorial any time with the ? button.', fullLink: true },
    ...fresh,
    { id: 'new-done', target: null, title: 'Good luck', text: 'Your season starts on day 1, paused. Press Play when you are ready.' },
  ];
}
