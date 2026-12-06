/**
 * Rewrites long dashes in course content stored in the database (modules,
 * lessons, missions, sections and notifications), and the pure helpers
 * shared by scripts/fix-long-dashes.js and the tests.
 *
 * Rules, in order:
 * 1. the hand-written phrases in longDashPhrases.js (the same wording as the
 *    seed data);
 * 2. a number range written with a dash ("3–5", "1969–1972") becomes
 *    "3 to 5", "1969 to 1972".
 * Anything else is reported as "needs a rule" and left unchanged, so nothing
 * is ever rewritten blindly.
 *
 * Lesson text (contentBody, HTML) is changed in its text only: tags,
 * attributes, links, code and pre blocks are never touched, and a reference
 * entry (a numbered source, a DOI or a web address) is left as cited.
 * Accounts, attempts, sessions and progress are never read or written.
 */
import { DASH_PHRASES } from './longDashPhrases.js';
import { findDashes, isCitation } from './dashScan.js';

export const COLLECTIONS = Object.freeze(['modules', 'lessons', 'missions', 'sections', 'notifications']);

// Fields that hold identifiers, links or files, never prose.
const NOT_TEXT = /(^|\.)(_id|id|ids|key|slug|url|urls|href|src|image|images|photo|file|path|email|password\w*|token\w*|gameType|type|status|role|placeholderKey|assetId|theme|coverImage|creditUrl)$/i;
const RANGE = /(\d)\s?[–—]\s?(\d)/g;

/** A plain piece of text with the rules applied. */
export function rewriteText(text) {
  let out = text;
  for (const [before, after] of DASH_PHRASES) if (!before.includes('<')) out = out.split(before).join(after);
  return out.replace(RANGE, '$1 to $2');
}

const BLOCK_END = /(<\/(?:li|p|h[1-6]|td|th|figcaption|blockquote|dd|dt)>)/i;

/**
 * Lesson HTML with the rules applied to text nodes only. Blocks that are
 * reference entries, and anything inside <code> or <pre>, stay as they are.
 */
export function rewriteHtml(html) {
  if (typeof html !== 'string' || !/[–—]/.test(html)) return html;
  let codeDepth = 0;
  return html
    .split(BLOCK_END)
    .map((block, i) => {
      if (i % 2 === 1) return block; // a closing tag kept by split
      const plain = block.replace(/<[^>]*>/g, '');
      const cite = isCitation(plain);
      return block
        .split(/(<[^>]*>)/)
        .map((part) => {
          if (part.startsWith('<')) {
            if (/^<(code|pre)\b/i.test(part)) codeDepth++;
            else if (/^<\/(code|pre)>/i.test(part)) codeDepth = Math.max(0, codeDepth - 1);
            return part;
          }
          return cite || codeDepth ? part : rewriteText(part);
        })
        .join('');
    })
    .join('');
}

/** The dashes still in a value after the rules: text a person must still look at. */
export function leftover(value, html = false) {
  if (typeof value !== 'string') return [];
  if (!html) return findDashes(value).length ? [value] : [];
  return value
    .split(BLOCK_END)
    .filter((_, i) => i % 2 === 0)
    .map((b) => b.replace(/<[^>]*>/g, ''))
    .filter((t) => !isCitation(t) && findDashes(t).length);
}

/** Every string in a document with its dotted path (identifier fields skipped). */
export function stringFields(doc, at = '') {
  const out = [];
  const visit = (v, p) => {
    if (typeof v === 'string') {
      if (!NOT_TEXT.test(p)) out.push({ path: p, value: v });
    } else if (Array.isArray(v)) v.forEach((x, i) => visit(x, p ? `${p}.${i}` : String(i)));
    else if (v && typeof v === 'object' && !(v instanceof Date) && !v._bsontype) {
      for (const [k, x] of Object.entries(v)) if (k !== '_id' && k !== '__v') visit(x, p ? `${p}.${k}` : k);
    }
  };
  visit(doc, at);
  return out;
}

const isHtmlField = (collection, path) => collection === 'lessons' && path === 'contentBody';

/**
 * The plan for one collection: [{ collection, _id, label, changes: [{ path,
 * before, after }], unresolved: [{ path, text }] }], only for documents that
 * have a change or a dash left.
 */
export function planDashFix(collection, docs) {
  const plan = [];
  for (const doc of docs) {
    const changes = [];
    const unresolved = [];
    for (const { path, value } of stringFields(doc)) {
      if (!/[–—]|\w--\w|\w - \w/.test(value)) continue;
      const html = isHtmlField(collection, path);
      const after = html ? rewriteHtml(value) : /[–—]/.test(value) ? rewriteText(value) : value;
      if (after !== value) changes.push({ path, before: value, after });
      for (const text of leftover(after, html)) unresolved.push({ path, text });
    }
    if (changes.length || unresolved.length) {
      plan.push({ collection, _id: doc._id, label: doc.title ?? doc.scenarioData?.title ?? doc.sectionName ?? doc.message ?? String(doc._id), changes, unresolved });
    }
  }
  return plan;
}

/** Restore rows from a backup: put `before` back where the value is still the `after` written by --apply. */
export function planDashRestore(current, backup) {
  const rows = [];
  for (const entry of backup.changes ?? []) {
    const doc = current.find((d) => d.collection === entry.collection && String(d._id) === String(entry._id));
    for (const c of entry.changes) {
      const now = doc ? valueAt(doc.doc, c.path) : undefined;
      let action = 'restore';
      if (!doc) action = 'gone';
      else if (now === c.before) action = 'already';
      else if (now !== c.after) action = 'changed-since';
      rows.push({ collection: entry.collection, _id: entry._id, path: c.path, before: c.before, action });
    }
  }
  return rows;
}

export const valueAt = (obj, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), obj);
