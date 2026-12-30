import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MissionPauseContext } from '../exit/missionPause.js';
import { EditModeProvider } from './editMode.js';
import './editStage.css';

/** Events the game must not see in edit mode: nothing runs, whatever is pressed. */
const BLOCKED = ['click', 'dblclick', 'auxclick', 'contextmenu', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'dragstart', 'submit', 'input', 'change', 'keyup', 'keypress'];
/** Parts of the editor itself inside the game screen (the text box, circle and pin handles). */
const TOOL = '[data-edit-tool]';

/** Scrolls a part to the middle, inside the game screen and its box only: the editor around it stays still. */
function bringIntoView(el, box) {
  const view = el.ownerDocument.defaultView;
  for (let up = el.parentElement; up; up = up.parentElement) {
    if (up.scrollHeight <= up.clientHeight + 1) continue;
    const root = up === el.ownerDocument.scrollingElement;
    if (!root && !/auto|scroll/.test(view.getComputedStyle(up).overflowY)) continue;
    const at = el.getBoundingClientRect();
    const top = root ? 0 : up.getBoundingClientRect().top;
    up.scrollTop += at.top - top - Math.max(0, (up.clientHeight - at.height) / 2);
  }
  if (box.classList.contains('is-scroll')) {
    const at = el.getBoundingClientRect();
    box.scrollTop = at.top - Math.max(8, (box.clientHeight - at.height) / 2);
  }
}

/** Keeps the inner page's styles the same as this page's, also for style files that load later. */
function useSameStyles(doc) {
  useEffect(() => {
    if (!doc) return undefined;
    const copies = new Map();
    const sync = () => {
      const now = new Set(document.head.querySelectorAll('style, link[rel="stylesheet"]'));
      for (const [node, copy] of copies) if (!now.has(node)) { copy.remove(); copies.delete(node); }
      let after = null;
      for (const node of now) {
        let copy = copies.get(node);
        if (!copy) {
          copy = doc.importNode(node, true);
          if (after) after.after(copy); else doc.head.prepend(copy);
          copies.set(node, copy);
        } else if (node.tagName === 'STYLE' && copy.textContent !== node.textContent) copy.textContent = node.textContent;
        after = copy;
      }
    };
    sync();
    const watch = new MutationObserver(sync);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [doc]);
}

/**
 * The real game screen in edit mode.
 *
 * The game is drawn in an inner page (a frame) as large as this window, then
 * made smaller to fit. So its layout rules, sizes and measurements are the
 * ones a student gets on this screen. The frame catches every click and key:
 * a part that can be edited is selected, everything else does nothing. The
 * pause context stops every clock of the game.
 *
 * fit: 'width' makes the whole screen fit the space; 'scroll' keeps full size
 * and scrolls (phones).
 */
export default function EditStage({ children, overlay = null, keys, correct = null, selected, onSelect, fit = 'width', label, screenKey, context: more = null }) {
  const boxRef = useRef(null);
  const frameRef = useRef(null);
  const [doc, setDoc] = useState(null);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight, scale: 1 });

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const d = frame.contentDocument;
    d.open();
    d.write('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Game screen</title></head><body></body></html>');
    d.close();
    for (const { name, value } of document.documentElement.attributes) d.documentElement.setAttribute(name, value);
    d.documentElement.classList.add('is-edit-stage');
    d.body.className = document.body.className;
    setDoc(d);
  }, []);
  useSameStyles(doc);

  useLayoutEffect(() => {
    const measure = () => {
      const box = boxRef.current;
      if (!box) return;
      const w = Math.max(320, fit === 'scroll' ? box.clientWidth : window.innerWidth);
      const h = window.innerHeight;
      const scale = fit === 'scroll' ? 1 : Math.min(1, box.clientWidth / w, box.clientHeight / h);
      setSize((s) => (s.w === w && s.h === h && Math.abs(s.scale - scale) < 0.001 ? s : { w, h, scale }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(boxRef.current);
    window.addEventListener('resize', measure);
    return () => { watch.disconnect(); window.removeEventListener('resize', measure); };
  }, [fit]);

  const select = useRef(onSelect);
  useEffect(() => { select.current = onSelect; }, [onSelect]);
  useEffect(() => {
    if (!doc) return undefined;
    const stop = (event) => {
      if (event.target.closest?.(TOOL)) return;
      event.stopPropagation();
      if (event.type !== 'touchstart') event.preventDefault();
      // A press on the game screen also closes what is open around it (the XP form).
      if (event.type === 'pointerdown') document.dispatchEvent(new Event('pointerdown'));
      if (event.type === 'click') {
        const el = event.target.closest?.('[data-edit]');
        if (el) {
          el.focus({ preventScroll: true });
          select.current(el.dataset.edit, el);
        }
      }
    };
    const onKey = (event) => {
      if (event.target.closest?.(TOOL)) return;
      // Tab moves between the parts, the page keys scroll. Every other key is for the editor, never for the game.
      if (['Tab', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(event.key)) { event.stopPropagation(); return; }
      event.stopPropagation();
      if ((event.key === 'Enter' || event.key === ' ') && event.target.dataset?.edit) {
        event.preventDefault();
        select.current(event.target.dataset.edit, event.target);
      } else if (event.ctrlKey || event.metaKey) {
        // Undo and redo work here too.
        document.dispatchEvent(new KeyboardEvent('keydown', { key: event.key, ctrlKey: true, shiftKey: event.shiftKey, bubbles: true }));
        event.preventDefault();
      }
    };
    BLOCKED.forEach((name) => doc.addEventListener(name, stop, { capture: true, passive: false }));
    doc.addEventListener('keydown', onKey, true);
    return () => {
      BLOCKED.forEach((name) => doc.removeEventListener(name, stop, { capture: true }));
      doc.removeEventListener('keydown', onKey, true);
    };
  }, [doc]);

  // The selected part gets a solid frame and comes into view (also when it was picked in the list).
  useEffect(() => {
    if (!doc) return undefined;
    const mark = () => {
      const all = [...doc.querySelectorAll('[data-edit]')];
      for (const el of all) {
        el.classList.toggle('is-edit-selected', el.dataset.edit === selected);
        el.classList.toggle('is-edit-correct', Boolean(correct?.has(el.dataset.edit)));
      }
      return all.find((el) => el.dataset.edit === selected);
    };
    const box = boxRef.current;
    const found = mark();
    if (found) bringIntoView(found, box);
    // The game may draw a part a moment later (a lazy file, a new screen).
    let scrolled = Boolean(found);
    const watch = new MutationObserver(() => {
      const el = mark();
      if (el && !scrolled) { scrolled = true; bringIntoView(el, box); }
    });
    watch.observe(doc.body, { childList: true, subtree: true });
    // On a phone the box gets smaller or larger while the form scrolls: the part stays in its middle.
    let height = box.clientHeight;
    const resized = new ResizeObserver(() => {
      if (box.clientHeight === height) return;
      height = box.clientHeight;
      const el = mark();
      if (el && box.classList.contains('is-scroll')) bringIntoView(el, box);
    });
    resized.observe(box);
    return () => { watch.disconnect(); resized.disconnect(); };
  }, [doc, selected, correct, screenKey]);

  const mark = useCallback((key) => (keys.has(key) ? { 'data-edit': key, tabIndex: 0 } : undefined), [keys]);
  const context = { ...more, mark, keys, doc };
  return (
    <div ref={boxRef} className={`edit-stage is-${fit}`}>
      <div className="edit-stage__frame" style={{ width: size.w * size.scale, height: size.h * size.scale }}>
        <iframe ref={frameRef} title={label} width={size.w} height={size.h} style={{ transform: size.scale === 1 ? undefined : `scale(${size.scale})` }} />
      </div>
      {doc && createPortal(
        <EditModeProvider value={context}>
          <MissionPauseContext.Provider value>
            <Suspense fallback={<p className="edit-stage__wait">Loading the game screen…</p>}>
              <div key={screenKey} className="edit-stage__screen">{children}</div>
            </Suspense>
            {overlay?.(doc)}
          </MissionPauseContext.Provider>
        </EditModeProvider>,
        doc.body,
      )}
    </div>
  );
}
