import { getToken } from '../services/apiClient.js';

/** Role and id from the stored token, without verifying it (the server does that). Null when signed out. */
export function sessionClaims() {
  try {
    const payload = JSON.parse(atob(getToken().split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return { id: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}
