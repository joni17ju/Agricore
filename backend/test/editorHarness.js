/**
 * The lesson editor in a browser page, for the editor tests: the real
 * RichTextEditor, with helpers to load, select, copy, paste and read it back.
 */
import { FRONTEND } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
export const EDITOR_SOURCE = `import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { prepareLessonContent, renderLessonContent } from '${SRC}/components/common/lesson/lessonContent.jsx';
import RichTextEditor from '${SRC}/components/instructor/RichTextEditor.jsx';
import { ToastProvider } from '${SRC}/context/ToastContext.jsx';
import { sanitizeRichHtml } from '${SRC}/utils/richText.js';
import { editorHtml } from '${SRC}/components/instructor/editorBlocks.jsx';
const root = createRoot(document.getElementById('root'));
window.html = '';
window.show = (html, props = {}) => {
  window.html = html;
  root.render(<ToastProvider><div className="doc-page"><RichTextEditor key={Math.random()} documentKey="t" initialHtml={html} allowFullscreen={false} onChange={(h) => { window.html = h; }} {...props} /></div></ToastProvider>);
};
window.ed = () => document.querySelector('.ProseMirror').editor;
/** Select the given words (first match) inside the editor. */
window.selectWords = (words) => {
  const editor = window.ed();
  let from = null;
  editor.state.doc.descendants((node, pos) => {
    if (from !== null || !node.isText) return;
    const at = node.text.indexOf(words);
    if (at > -1) from = pos + at;
  });
  if (from === null) throw new Error('not found: ' + words);
  editor.commands.focus();
  editor.commands.setTextSelection({ from, to: from + words.length });
  return [from, from + words.length];
};
// The HTML as it is saved: the editor's output through the same allow-list the server applies.
window.getHtml = () => sanitizeRichHtml(editorHtml(window.ed()));
// The Preview: the student page's markup for some stored HTML.
window.preview = (html) => {
  const box = document.createElement('div');
  box.className = 'lesson-prose';
  document.body.append(box);
  flushSync(() => createRoot(box).render(<>{renderLessonContent(prepareLessonContent(html).root, { onZoom: () => {} })}</>));
  return box;
};
/** Paste the given clipboard data into the editor, as the browser would. */
window.pasteData = (data, shift = false) => {
  const view = window.ed().view;
  view.focus();
  const transfer = new DataTransfer();
  for (const [type, value] of Object.entries(data)) transfer.setData(type, value);
  if (shift) view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', shiftKey: true, bubbles: true }));
  view.dom.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
  if (shift) view.dom.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', bubbles: true }));
};
/** Copy the editor's selection, as the browser would; returns what went on the clipboard. */
window.copyData = () => {
  const view = window.ed().view;
  const transfer = new DataTransfer();
  view.dom.dispatchEvent(new ClipboardEvent('copy', { clipboardData: transfer, bubbles: true, cancelable: true }));
  return { html: transfer.getData('text/html'), text: transfer.getData('text/plain') };
};
`;
export const EDITOR_SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/instructor/instructor.css', 'components/common/lesson/lesson.css', 'components/instructor/docEditor.css', 'components/common/lesson/watch-card.css', 'components/instructor/videoCard.css'];
export const pause = (ms = 120) => new Promise((r) => setTimeout(r, ms));

