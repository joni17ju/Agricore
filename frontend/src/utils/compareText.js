/**
 * A simple paragraph-level comparison of two versions: each paragraph (or
 * heading, list item) is plain text, and the longest common run of
 * paragraphs is kept as "same"; the rest is "removed" (only in the old one)
 * or "added" (only in the new one). Small and dependency free.
 */
const BLOCK = /<\/(p|h[1-6]|li|blockquote|figcaption|td|th|pre)>|<br\s*\/?>/gi;

const decode = (text) => text
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'");

/** The readable paragraphs of some lesson HTML (or plain text). */
export function paragraphsOf(html) {
  return decode(String(html ?? '').replace(BLOCK, '\n').replace(/<[^>]+>/g, ''))
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** [{ type: 'same' | 'added' | 'removed', text }] from old to new. */
export function compareParagraphs(oldHtml, newHtml) {
  const a = paragraphsOf(oldHtml);
  const b = paragraphsOf(newHtml);
  // Longest common subsequence table (lessons are a few hundred paragraphs at most).
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table = Array.from({ length: rows }, () => new Uint16Array(cols));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      out.push({ type: 'removed', text: a[i] });
      i += 1;
    } else {
      out.push({ type: 'added', text: b[j] });
      j += 1;
    }
  }
  while (i < a.length) out.push({ type: 'removed', text: a[i++] });
  while (j < b.length) out.push({ type: 'added', text: b[j++] });
  return out;
}
