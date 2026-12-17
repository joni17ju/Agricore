import { formatSectionLabel } from './sectionLabel.js';

const plural = (n, one, many) => (n === 1 ? one : many);

/**
 * The rows of the "Needs your attention" card. Zero rows are left out.
 * Pure, so a test can check the counts and wording.
 */
export function attentionRows({ pendingCount = 0, needsHelp = 0, inactive = 0, temporarySections = [], passwordOffSections = [] }) {
  const rows = [];
  if (pendingCount > 0) {
    rows.push({ key: 'requests', count: pendingCount, text: `${pendingCount} student ${plural(pendingCount, 'request is', 'requests are')} waiting for you`, action: 'Review requests', to: '/instructor/requests' });
  }
  if (needsHelp > 0) {
    rows.push({ key: 'needs-help', count: needsHelp, text: `${needsHelp} ${plural(needsHelp, 'student needs', 'students need')} help`, action: 'Show them', filter: 'needs-help' });
  }
  if (inactive > 0) {
    rows.push({ key: 'inactive', count: inactive, text: `${inactive} ${plural(inactive, 'student has', 'students have')} had no activity for 7 days or more`, action: 'Show them', filter: 'inactive' });
  }
  if (temporarySections.length > 0 || passwordOffSections.length > 0) {
    rows.push({
      key: 'password',
      count: temporarySections.length + passwordOffSections.length,
      text: temporarySections.length > 0
        ? `${temporarySections.length} ${plural(temporarySections.length, 'section still uses', 'sections still use')} a temporary password. Change it in My sections.`
        : null,
      chip: passwordOffSections.length > 0 ? `Section password is off for ${passwordOffSections.map((s) => formatSectionLabel(s)).join(', ')}` : null,
      action: temporarySections.length > 0 ? 'Open My sections' : null,
      to: '/instructor/sections',
    });
  }
  return rows;
}
