import { Term } from '../../models/index.js';
import { DEFAULT_TERM_NAME } from '../../utils/terms.js';

/** What the terms install would do: { count, current, name, needed }. */
export async function planTerms(env = process.env) {
  const count = await Term.countDocuments();
  const current = await Term.findOne({ isCurrent: true }).lean();
  const name = String(env.TERM_NAME ?? '').trim().slice(0, 80) || DEFAULT_TERM_NAME;
  return { count, current, name, needed: count === 0 };
}

/** Creates the first term, current, only when there is none. Returns it, or null. */
export async function applyTerms(plan) {
  if (!plan.needed) return null;
  if (await Term.countDocuments()) return null;
  return (await Term.create({ name: plan.name, startedAt: new Date(), isCurrent: true })).toObject();
}
