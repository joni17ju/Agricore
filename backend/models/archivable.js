import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * Archive instead of delete. An archived lesson or module keeps all its
 * versions, missions and student data, but every find, count and aggregate
 * skips it unless the query names isArchived itself or passes the option
 * { includeArchived: true }. So students, counts and reports never see it.
 */
export const archiveFields = {
  isArchived: { type: Boolean, default: false },
  archivedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  archivedAt: { type: Date, default: null },
  // The number it had before it was archived (its number moves out of the way).
  archivedNumber: { type: Number, default: null },
};

/** Numbers at or above this are parked archived items, out of the way of live numbering. */
export const ARCHIVED_NUMBER_BASE = 100000;

export function hideArchived(schema) {
  const skip = function skip() {
    if (this.getOptions?.().includeArchived) return;
    const filter = this.getFilter();
    if (Object.prototype.hasOwnProperty.call(filter, 'isArchived')) return;
    this.where({ isArchived: { $ne: true } });
  };
  for (const op of ['find', 'findOne', 'countDocuments', 'distinct', 'findOneAndUpdate', 'exists']) schema.pre(op, skip);
  schema.pre('aggregate', function hideInAggregate() {
    if (this.options?.includeArchived) return;
    const first = this.pipeline()[0];
    if (first?.$match && Object.prototype.hasOwnProperty.call(first.$match, 'isArchived')) return;
    this.pipeline().unshift({ $match: { isArchived: { $ne: true } } });
  });
}

export const withArchived = { includeArchived: true };
