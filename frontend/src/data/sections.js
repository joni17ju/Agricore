/**
 * Seed `sections` collection.
 * Shape: { _id, sectionName, instructorId }
 *
 * BSA 1-A and 1-B belong to Prof. Reyes. BSA 1-C has no instructor yet, so an
 * instructor can claim it. The seed gives all three the temporary section
 * password (docs/section-passwords.md).
 */
const sections = [
  { _id: 'sec_bsa1a', sectionName: 'BSA 1-A', instructorId: 'usr_ins_reyes' },
  { _id: 'sec_bsa1b', sectionName: 'BSA 1-B', instructorId: 'usr_ins_reyes' },
  { _id: 'sec_bsa1c', sectionName: 'BSA 1-C', instructorId: null },
];

export default sections;
