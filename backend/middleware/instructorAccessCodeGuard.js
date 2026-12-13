import { createLoginGuard, LOGIN_LIMITS } from '../utils/loginGuard.js';

export const instructorAccessCodeGuard = createLoginGuard(LOGIN_LIMITS);
