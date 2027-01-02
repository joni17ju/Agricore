/**
 * The short instruction of a practice step (Activity, Analysis, Application).
 * It is stored as simple paragraphs, like all lesson text, and edited in a
 * small plain box: one line for each paragraph.
 */
export const INSTRUCTION_LENGTH = 300;

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, ' ');

/** The stored text for what was typed. Empty lines are left out. */
export const instructionHtml = (text) => String(text ?? '').split('\n').map((line) => line.trim()).filter(Boolean).map((line) => `<p>${escape(line)}</p>`).join('');

/**
 * The plain text of an instruction, or isPlain false when plain text would lose
 * something: a list, a picture, a heading, bold or colored words, a link, a box.
 */
export function readInstruction(html) {
  const template = document.createElement('template');
  template.innerHTML = html ?? '';
  const lines = [];
  for (const node of template.content.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.nodeValue.trim()) lines.push(node.nodeValue.replace(/\s+/g, ' ').trim());
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.tagName !== 'P' || node.attributes.length || node.children.length) return { isPlain: false, text: '' };
    const line = node.textContent.replace(/\s+/g, ' ').trim();
    if (line) lines.push(line);
  }
  return { isPlain: true, text: lines.join('\n') };
}
