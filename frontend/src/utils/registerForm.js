import { ROLES } from '../constants/roles.js';
import { validatePassword } from './passwordPolicy.js';
import { isBlank, isEmailAddress, isValidEmail, isValidStudentId, SCHOOL_ID_FORMAT } from './validation.js';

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
  passwordsDiffer: 'Passwords do not match.',
  terms: 'Please agree to the Terms and Conditions and the Privacy Notice to create an account.',
});

/** The instructor's messages: each one sits under its own field. */
export const INSTRUCTOR_MESSAGES = Object.freeze({
  name: 'Please enter your full name.',
  email: 'Please enter a valid email, for example name@gmail.com.',
  passwordsDiffer: 'The passwords do not match.',
  tooMany: 'Too many tries. Please wait a few minutes and try again.',
  server: 'Something went wrong. Please try again.',
});

/**
 * One instructor field's problem, or '' when it is fine. The form calls this
 * again while the person types, so a message goes away as soon as it is fixed.
 */
export function instructorFieldProblem(form, field) {
  if (field === 'firstName' || field === 'lastName') return isBlank(form[field]) ? INSTRUCTOR_MESSAGES.name : '';
  if (field === 'email') return isEmailAddress(form.email) ? '' : INSTRUCTOR_MESSAGES.email;
  if (field === 'password') {
    const result = validatePassword(form.password ?? '', { firstName: form.firstName, lastName: form.lastName, email: form.email });
    return result.ok ? '' : result.problems.map((p) => p.message).join(' ');
  }
  if (field === 'confirmPassword') return form.confirmPassword && form.confirmPassword === form.password ? '' : INSTRUCTOR_MESSAGES.passwordsDiffer;
  return '';
}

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
  password: '',
  confirmPassword: '',
});

/**
 * The form after the account type changes: the shared values stay, everything
 * that belongs to one type only (school ID, section, section password) is
 * cleared.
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
  // An instructor sees every problem at once, each under its own field.
  if (form.accountType === ROLES.INSTRUCTOR) {
    for (const field of ['firstName', 'lastName', 'email', 'password', 'confirmPassword']) {
      const message = instructorFieldProblem(form, field);
      if (message) add(field, message);
    }
    if (!agreed) add('terms', MESSAGES.terms);
    return problems;
  }
  if (isBlank(form.firstName)) add('firstName', MESSAGES.name);
  if (isBlank(form.lastName)) add('lastName', MESSAGES.name);
  if (!isValidEmail(form.email)) add('email', MESSAGES.email);
  if (form.accountType !== ROLES.STUDENT && form.accountType !== ROLES.INSTRUCTOR) {
    add('accountType', MESSAGES.accountType);
    return problems;
  }
  if (isBlank(form.schoolId)) add('schoolId', MESSAGES.schoolIdMissing);
  else if (!isValidStudentId(form.schoolId)) add('schoolId', MESSAGES.schoolIdFormat);
  if (isBlank(form.sectionId)) add('sectionId', MESSAGES.section);
  const context = { firstName: form.firstName, lastName: form.lastName, email: form.email, schoolId: form.schoolId };
  const password = validatePassword(form.password ?? '', context);
  if (!password.ok) add('password', password.problems[0].message);
  else if (form.confirmPassword !== form.password) add('confirmPassword', MESSAGES.passwordsDiffer);
  if (!agreed) add('terms', MESSAGES.terms);
  return problems;
}
