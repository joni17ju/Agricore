/**
 * HTTP client for the AgriCore API.
 *
 * The only module in the frontend that knows the API exists. Services call
 * api.get/post/patch/del; pages and components never touch this.
 *
 * Errors are thrown as ServiceError so callers handle an HTTP failure exactly
 * as they handled a mock failure — same shape, same `status`, same message.
 */
import { ServiceError } from './serviceError.js';

const BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api').replace(/\/$/, '');
/** The API address, for <img> tags that load from it (question pictures). */
export const API_BASE_URL = BASE_URL;

/*
 * The token is kept in localStorage rather than only in memory.
 *
 * In memory alone, every page refresh would sign the user out — the prototype
 * has always kept you signed in across a refresh, and losing that would be a
 * visible behaviour change. The trade-off is that a cross-site scripting bug
 * could read the token; the main untrusted content this app renders is lesson
 * HTML, which already goes through the SafeHtml sanitiser's tag and attribute
 * allow-list before it reaches the DOM.
 */
const TOKEN_KEY = 'agricore.token';

let memoryToken = null;

export function getToken() {
  if (memoryToken) return memoryToken;
  try {
    memoryToken = window.localStorage.getItem(TOKEN_KEY);
  } catch {
    memoryToken = null;
  }
  return memoryToken;
}

export function setToken(token) {
  memoryToken = token ?? null;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Private browsing or blocked storage: the in-memory copy still works
    // for this tab, the session just will not survive a refresh.
  }
}

/*
 * Cold starts, handled quietly.
 *
 * The API runs on a host that sleeps when idle and needs up to about a minute
 * to start again. The user only ever sees each page's own loading state:
 *   - Reads (GET) are retried every RETRY_EVERY_MS for up to GIVE_UP_AFTER_MS
 *     when there is no response or a gateway error (502/503/504) while the
 *     server starts. Only then does the page show its error, with Try again.
 *   - Writes (POST, PATCH, DELETE) are never repeated: repeating one could
 *     apply it twice (a mission attempt, a new record). If the server has not
 *     answered recently, the client first waits for GET /health to answer,
 *     then sends the write exactly once.
 * A 4xx is a real answer and is never retried.
 */
const RETRY_EVERY_MS = 3000;
const GIVE_UP_AFTER_MS = 90000;
const RECENTLY_OK_MS = 60000;
const RETRYABLE_STATUS = new Set([502, 503, 504]);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Shown by the page's error state when a page still cannot load after the quiet retries. */
export const LOAD_FAILED_MESSAGE = 'We could not load this page. Please try again.';
const SEND_FAILED_MESSAGE = 'We could not reach AgriCore. Please try again.';

let lastOkAt = 0;
const markServerOk = () => {
  lastOkAt = Date.now();
};

/*
 * One silent request to the health endpoint, so a sleeping server is already
 * starting while the visitor reads the landing, login or register page.
 * Called once per page load (main.jsx); later calls do nothing. No user data
 * or cookies are sent, nothing waits for it and errors are ignored.
 */
let warmedUp = false;
export function warmUpServer() {
  if (warmedUp) return;
  warmedUp = true;
  fetch(`${BASE_URL}/health`, { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store' })
    .then((response) => {
      if (response.ok) markServerOk();
    })
    .catch(() => {});
}

/** Resolves true once the server answers its health check (shared by concurrent writes), or false after GIVE_UP_AFTER_MS. */
let healthWait = null;
function waitForServer() {
  if (Date.now() - lastOkAt < RECENTLY_OK_MS) return Promise.resolve(true);
  if (!healthWait) {
    healthWait = (async () => {
      const deadline = Date.now() + GIVE_UP_AFTER_MS;
      for (;;) {
        try {
          const response = await fetch(`${BASE_URL}/health`, { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store' });
          if (response.ok) {
            markServerOk();
            return true;
          }
        } catch {
          // Not up yet: try again below.
        }
        if (Date.now() + RETRY_EVERY_MS > deadline) return false;
        await wait(RETRY_EVERY_MS);
      }
    })().finally(() => {
      healthWait = null;
    });
  }
  return healthWait;
}

/** Raised once when a signed-in session stops being valid, so the app can say so and keep the student's place. */
export const SESSION_EXPIRED_EVENT = 'agricore:session-expired';

async function send(path, { method, body, headers = {}, serialize = true }) {
  const token = getToken();
  return fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : serialize ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : serialize ? JSON.stringify(body) : body,
  });
}

async function sendWithRetry(path, options) {
  if (options.method !== 'GET') {
    // A write is sent exactly once, after the server is known to be up.
    if (!(await waitForServer())) throw new ServiceError(SEND_FAILED_MESSAGE, 0);
    let response;
    try {
      response = await send(path, options);
    } catch {
      throw new ServiceError(SEND_FAILED_MESSAGE, 0);
    }
    if (!RETRYABLE_STATUS.has(response.status)) markServerOk();
    return response;
  }

  // Reads: retried quietly while the server starts.
  const deadline = Date.now() + GIVE_UP_AFTER_MS;
  for (;;) {
    let response = null;
    let failure = null;
    try {
      response = await send(path, options);
    } catch (error) {
      failure = error;
    }
    if (!failure && !RETRYABLE_STATUS.has(response.status)) {
      markServerOk();
      return response;
    }
    if (Date.now() + RETRY_EVERY_MS > deadline) {
      if (failure) throw new ServiceError(LOAD_FAILED_MESSAGE, 0);
      return response;
    }
    await wait(RETRY_EVERY_MS);
  }
}

/*
 * Photos uploaded in the mission editor are stored as "/api/mission-pictures/KEY".
 * They come from the API, so <img> needs the API's full address: every answer
 * gets it here, once. The editor turns it back before it saves (storedPictures).
 */
const PICTURES = '"/api/mission-pictures/';
const FULL_PICTURES = `"${BASE_URL}/mission-pictures/`;
const fullPictureUrls = (text) => (text.includes(PICTURES) ? text.replaceAll(PICTURES, FULL_PICTURES) : text);
/** The same for data that is already in memory: full addresses for <img>, or the stored form. */
export const shownPictures = (value) => JSON.parse(fullPictureUrls(JSON.stringify(value ?? null)));
export const storedPictures = (value) => JSON.parse(JSON.stringify(value ?? null).replaceAll(FULL_PICTURES, PICTURES));

/*
 * Identical GETs in flight at the same moment share one request. Several
 * widgets on one page often ask for the same record (the signed-in user, the
 * student's attempts) while it is still loading; this sends it once.
 */
const inFlight = new Map();

async function call(path, { method = 'GET', body } = {}) {
  if (method === 'GET') {
    const key = `${getToken() ?? ''} ${path}`;
    if (inFlight.has(key)) return inFlight.get(key);
    const promise = request(path, { method, body }).finally(() => inFlight.delete(key));
    inFlight.set(key, promise);
    return promise;
  }
  return request(path, { method, body });
}

async function request(path, { method = 'GET', body, responseType = 'json', headers, serialize } = {}) {
  const hadToken = Boolean(getToken());
  const response = await sendWithRetry(path, { method, body, headers, serialize });

  if (response.status === 204) return null;

  const text = response.ok && (responseType === 'blob' || responseType === 'file') ? '' : fullPictureUrls(await response.text());
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    /*
     * Discard the token only when the session itself is no longer valid, which
     * the server marks with code "invalid_session". A 401 can also mean a route
     * rejected supplied credentials — mistyping your current password on the
     * change-password form, for instance — and signing the user out for that
     * would be both confusing and wrong.
     */
    if (response.status === 401 && data?.code === 'invalid_session') {
      setToken(null);
      // Only a session that existed can expire; a stray 401 while signed out is not news.
      if (hadToken) window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { message: data?.message } }));
    }
    const message = (data && typeof data === 'object' && data.message) || 'Something went wrong.';
    const error = new ServiceError(message, response.status, data?.code, Array.isArray(data?.problems) ? data.problems : undefined);
    // A few safe extra fields some answers carry (a masked email, seconds to wait).
    if (data && typeof data === 'object') {
      for (const key of ['email', 'cooldownSeconds', 'retryAfter']) if (data[key] !== undefined) error[key] = data[key];
    }
    throw error;
  }

  if (responseType === 'blob') return response.blob();
  if (responseType === 'file') {
    // The file and the name the server gave it (Content-Disposition), for exports.
    const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? null;
    return { blob: await response.blob(), filename: name };
  }
  return data;
}

const query = (params = {}) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const string = search.toString();
  return string ? `?${string}` : '';
};

export const api = {
  get: (path, params) => call(`${path}${query(params)}`),
  post: (path, body) => call(path, { method: 'POST', body }),
  patch: (path, body) => call(path, { method: 'PATCH', body }),
  put: (path, body) => call(path, { method: 'PUT', body }),
  del: (path, body) => call(path, { method: 'DELETE', body }),
  uploadPdf: (path, file) => request(path, {
    method: 'POST',
    body: file,
    serialize: false,
    headers: {
      'Content-Type': 'application/pdf',
      'X-File-Name': encodeURIComponent(file.name),
    },
  }),
  downloadPdf: (path) => request(path, { method: 'GET', responseType: 'blob' }),
  // Any file download (a CSV export, for example), with the sign-in token.
  downloadFile: (path, params) => request(`${path}${query(params)}`, { method: 'GET', responseType: 'blob' }),
  // A file with the name the server chose: { blob, filename }.
  downloadNamed: (path, params) => request(`${path}${query(params)}`, { method: 'GET', responseType: 'file' }),
};
