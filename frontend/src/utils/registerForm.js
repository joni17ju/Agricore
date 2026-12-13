import { ROLES } from '../constants/roles.js';
import { validatePassword } from './passwordPolicy.js';
import { sectionPasswordProblems } from '../services/sectionService.js';
import { isBlank, isValidEmail, isValidStudentId, SCHOOL_ID_FORMAT } from './validation.js';

/**
 * The register form's rules, in the order the fields are shown, so the first
 * problem found is the first one on screen. The server checks all of it again.
 */

export const ACCOUNT_TYPES = [
  { value: ROLES.STUDENT, label: 'Student' },
  { value: ROLES.INSTRUCTOR, label: 'Instructor' },
];

export const MESSAGES = Object.freeze({
  name: 'Enter your first and last name.',
  email: 'Enter a valid email address.',
  accountType: 'Choose an account type.',
  schoolIdMissing: 'Enter your school ID number.',
  schoolIdFormat: `School ID number must be in the format ${SCHOOL_ID_FORMAT}.`,
  section: 'Select your section.',
  sectionName: 'Type a section name.',
  sectionPasswordsDiffer: 'The two section passwords do not match.',
  passwordsDiffer: 'Passwords do not match.',
  terms: 'Please agree to the Terms and Conditions and the Privacy Notice to create an account.',
});

/** The values shared by both account types, kept when the type changes. */
export const SHARED_FIELDS = ['firstName', 'lastName', 'email', 'password', 'confirmPassword'];

export const EMPTY_FORM = Object.freeze({
  firstName: '',
  lastName: '',
  email: '',
  accountType: '',
  // Student only.
  schoolId: '',
  sectionId: '',
  sectionPassword: '',
  // Instructor only: their first section.
  instructorAccessCode: '',
  sectionName: '',
  newSectionPassword: '',
  confirmSectionPassword: '',
  password: '',
  confirmPassword: '',
});

/**
 * The form after the account type changes: the shared values stay, everything
 * that belongs to one type only (school ID, section, every section password,
 * section name) is cleared.
 */
export function switchAccountType(form, accountType) {
  const next = { ...EMPTY_FORM, accountType };
  for (const key of SHARED_FIELDS) next[key] = form[key];
  return next;
}

/**
 * Every problem, as [{ field, message }], in screen order.
 * `agreed` is the terms checkbox. An empty student section password is not a
 * problem here: Create account then opens the "Enter the password" dialog.
 */
export function registerProblems(form, { agreed }) {
  const problems = [];
  const add = (field, message) => problems.push({ field, message });
  if (isBlank(form.firstName)) add('firstName', MESSAGES.name);
  if (isBlank(form.lastName)) add('lastName', MESSAGES.name);
  if (!isValidEmail(form.email)) add('email', MESSAGES.email);
  if (form.accountType !== ROLES.STUDENT && form.accountType !== ROLES.INSTRUCTOR) {
    add('accountType', MESSAGES.accountType);
    return problems;
  }
  const isStudent = form.accountType === ROLES.STUDENT;
  if (isStudent) {
    if (isBlank(form.schoolId)) add('schoolId', MESSAGES.schoolIdMissing);
    else if (!isValidStudentId(form.schoolId)) add('schoolId', MESSAGES.schoolIdFormat);
    if (isBlank(form.sectionId)) add('sectionId', MESSAGES.section);
  } else {
    if (isBlank(form.sectionName)) add('sectionName', MESSAGES.sectionName);
    const sectionProblems = sectionPasswordProblems(form.newSectionPassword, form.sectionName);
    if (sectionProblems.length) add('newSectionPassword', sectionProblems[0]);
    else if (form.confirmSectionPassword !== form.newSectionPassword) add('confirmSectionPassword', MESSAGES.sectionPasswordsDiffer);
    if (isBlank(form.instructorAccessCode)) add('instructorAccessCode', 'Enter the instructor access code.');
  }
  const context = { firstName: form.firstName, lastName: form.lastName, email: form.email, schoolId: isStudent ? form.schoolId : '' };
  const password = validatePassword(form.password ?? '', context);
  if (!password.ok) add('password', password.problems[0].message);
  else if (form.confirmPassword !== form.password) add('confirmPassword', MESSAGES.passwordsDiffer);
  if (!agreed) add('terms', MESSAGES.terms);
  return problems;
}
