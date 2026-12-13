import { setCourseAccessByEmail } from '../../utils/courseAccess.js';

/** Changes one instructor's Course access using the same last-holder guard as the API. */
export async function setContentEdit(email, value) {
  return setCourseAccessByEmail(email, value);
}
