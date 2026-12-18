/**
 * The plan behind scripts/sync-playable-missions.js, kept pure so the tests
 * and the mission-count checker can use it without a database.
 *
 * Rule: in a module whose own game is not decision-making, a published
 * decision-making level (a leftover level of another game) is set unpublished.
 */
const DECISION = 'decision-making';
const published = (m) => m.isPublished !== false;

export function planPlayableSync({ modules, lessons, missions }) {
  const moduleOfLesson = new Map(lessons.map((l) => [String(l._id), String(l.moduleId)]));
  const rows = [];
  const toHide = [];
  for (const module of modules) {
    const own = missions.filter((m) => moduleOfLesson.get(String(m.lessonId)) === String(module._id));
    const hide = module.gameType === DECISION ? [] : own.filter((m) => published(m) && m.gameType === DECISION);
    const before = own.filter(published);
    rows.push({ moduleNumber: module.moduleNumber, moduleId: module._id, publishedBefore: before.length, publishedAfter: before.length - hide.length, publishedIds: before.map((m) => String(m._id)), toHide: hide });
    for (const m of hide) toHide.push({ _id: m._id, moduleNumber: module.moduleNumber, levelNumber: m.levelNumber, title: m.scenarioData?.title ?? '' });
  }
  return { modules: rows, toHide };
}

/**
 * Students cleared per module (every playable level passed), before and after
 * the plan, as numbers only. Hiding levels can only make "every level passed"
 * easier, so `lost` is expected to be 0; it is counted, not assumed.
 */
export function clearedCounts({ plan, attempts }) {
  const passed = new Map();
  for (const a of attempts) {
    const key = String(a.studentId);
    if (!passed.has(key)) passed.set(key, new Set());
    passed.get(key).add(String(a.missionId));
  }
  const hidden = new Set(plan.toHide.map((m) => String(m._id)));
  return plan.modules.filter((row) => row.toHide.length > 0).map((row) => {
    const beforeIds = row.publishedIds;
    const afterIds = beforeIds.filter((id) => !hidden.has(id));
    let before = 0;
    let after = 0;
    let lost = 0;
    let passedOnlyHidden = 0;
    for (const set of passed.values()) {
      const wasCleared = beforeIds.length > 0 && beforeIds.every((id) => set.has(id));
      const isCleared = afterIds.length > 0 && afterIds.every((id) => set.has(id));
      if (wasCleared) before += 1;
      if (isCleared) after += 1;
      if (wasCleared && !isCleared) lost += 1;
      const inModule = beforeIds.filter((id) => set.has(id));
      if (inModule.length > 0 && inModule.every((id) => hidden.has(id))) passedOnlyHidden += 1;
    }
    return { moduleNumber: row.moduleNumber, before, after, lost, passedOnlyHidden };
  });
}
