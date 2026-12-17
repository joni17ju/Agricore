import { Progress } from '../models/index.js';
import { QUESTION_STAGES } from './fourAs.js';

/**
 * The order of the answers (right column) of a match card is shuffled by the
 * server for each student and kept in their progress row, so a refresh shows
 * the same order. A new order is made only when the card's answers change.
 */

/** A random order of ids that is not the stored order (when there are 2 or more). */
export function shuffleOrder(ids, random = Math.random) {
  const order = [...ids];
  for (let tries = 0; tries < 5; tries += 1) {
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (order.length < 2 || order.some((id, index) => id !== ids[index])) return order;
  }
  // Still the same order after every try: move each answer down one place.
  return [...ids.slice(1), ids[0]];
}

const sameSet = (a, b) => Array.isArray(a) && a.length === b.length && b.every((id) => a.includes(id));

/**
 * Puts each match card's answers of a student view in that student's order.
 * Returns the orders that are new (to be saved), by "stage:questionId".
 */
export function applyMatchOrders(fourAs, saved = {}) {
  const fresh = {};
  for (const stage of QUESTION_STAGES) {
    for (const question of fourAs?.[stage]?.questions ?? []) {
      if (question.kind !== 'match' || !Array.isArray(question.right)) continue;
      const key = `${stage}:${question.id}`;
      const ids = question.right.map((item) => item.id);
      let order = saved[key];
      if (!sameSet(order, ids)) {
        order = shuffleOrder(ids);
        fresh[key] = order;
      }
      const byId = new Map(question.right.map((item) => [item.id, item]));
      question.right = order.map((id) => byId.get(id));
    }
  }
  return fresh;
}

/** Applies and saves a student's match orders for a lesson view. */
export async function withMatchOrders(view, studentId, lessonId, row) {
  const saved = row?.fourAMatchOrders ?? {};
  const fresh = applyMatchOrders(view.fourAs, saved instanceof Map ? Object.fromEntries(saved) : saved);
  if (Object.keys(fresh).length) {
    const set = Object.fromEntries(Object.entries(fresh).map(([key, order]) => [`fourAMatchOrders.${key}`, order]));
    await Progress.updateOne({ studentId, lessonId }, { $set: set, $setOnInsert: { status: 'in-progress', fourAXp: 0 } }, { upsert: true }).catch(() => {});
  }
  return view;
}
