/**
 * The checks of check:mission-fit, run inside the page (see that script).
 * Returns { problems: [{ check, detail }], stage: { w, h, x, y } | null, panels: [] }.
 *
 * - "scroll": the page (or the whole play area) scrolls. Only panels inside a game may scroll;
 *   the intro and the result (`reading`) scroll inside their frame.
 * - "outside": a button, field or text sticks out of the screen.
 * - "cut": text or a button is cut off by its box, and cannot be scrolled to.
 * - "covered": something lies over a button. While a dialog is open only its own buttons count.
 *   `popSel` is a list that opens over the game on purpose.
 * - "text covered": a button or a picture lies over words.
 * - "small tap": a button or field under 44 px (see EXEMPT). "small text": under 14 px on screen.
 * - "header": the bar at the top of the page is over 56 px.
 * - "panels": on a small phone, more than one side panel beside the main work area.
 */
export function fitChecks({ stageSel, panelSel, sheetSel, popSel, pictureSel = '.mi__pic', scrollOk, reading, phone }) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const problems = [];
  const add = (check, el, extra = '') => {
    const name = el ? `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 3).join('.')}` : el.getAttribute?.('class') ? `.${el.getAttribute('class').split(/\s+/)[0]}` : ''}` : '';
    const text = el ? (el.innerText || el.getAttribute?.('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) : '';
    problems.push({ check, detail: `${name}${text ? ` "${text}"` : ''}${extra ? ` ${extra}` : ''}` });
  };
  const root = document.querySelector('.mission-page') ?? document.body;
  const styles = new Map();
  const cs = (el) => { let s = styles.get(el); if (!s) { s = getComputedStyle(el); styles.set(el, s); } return s; };
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    // Inside a closed <details>.
    if (el.checkVisibility && !el.checkVisibility()) return false;
    for (let p = el; p && p !== document.documentElement; p = p.parentElement) {
      const s = cs(p);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return false;
      if (s.clipPath && s.clipPath.startsWith('inset(50%')) return false;
      // Text for screen readers only.
      if (s.position === 'absolute' && s.overflow === 'hidden' && p.offsetWidth <= 1 && p.offsetHeight <= 1) return false;
    }
    return true;
  };
  /** The part of a rect left after every box that clips it; also whether a scroll box did the clipping. */
  const clip = (el, rect) => {
    let { left, top, right, bottom } = rect;
    let scrolled = false;
    let by = null;
    const fixed = cs(el).position === 'fixed';
    for (let p = el.parentElement, pos = cs(el).position; p && p !== document.documentElement && !fixed; p = p.parentElement) {
      const s = cs(p);
      if (pos === 'absolute' && s.position === 'static' && s.transform === 'none') continue;
      const cx = s.overflowX !== 'visible';
      const cy = s.overflowY !== 'visible';
      if ((cx || cy) && p !== document.body) {
        const b = p.getBoundingClientRect();
        const scrolls = (/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1) || (/auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1);
        const before = [left, top, right, bottom].join();
        if (cx) { left = Math.max(left, b.left); right = Math.min(right, b.right); }
        if (cy) { top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); }
        if ([left, top, right, bottom].join() !== before) { if (scrolls) scrolled = true; else by = by ?? p; }
      }
      pos = s.position;
      if (pos === 'fixed') break;
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top, scrolled, by };
  };

  /* The page itself. */
  const de = document.documentElement;
  if (de.scrollWidth > W + 1 || document.body.scrollWidth > W + 1) add('scroll', null, `sideways: ${Math.max(de.scrollWidth, document.body.scrollWidth)} px in ${W}`);
  if (!scrollOk) {
    if (de.scrollHeight > H + 1) add('scroll', null, `the page is ${de.scrollHeight} px high in ${H}`);
    const main = document.querySelector('.mission-main');
    if (main && !reading && /auto|scroll/.test(cs(main).overflowY) && main.scrollHeight > main.clientHeight + 1) add('scroll', main, `the play area is ${main.scrollHeight} px high in ${main.clientHeight}`);
  }
  const bar = document.querySelector('.mission-topbar');
  if (bar && shown(bar) && bar.getBoundingClientRect().height > 56.5) add('header', bar, `${Math.round(bar.getBoundingClientRect().height)} px high`);

  /* Only the top dialog counts while one is open. */
  const dialogs = [...document.querySelectorAll('dialog[open], [aria-modal="true"]')].filter(shown);
  // A sheet over the game (or a drawer) works like a dialog: what is under it waits.
  const sheet = sheetSel ? [...document.querySelectorAll(sheetSel)].filter((el) => shown(el) && /fixed|absolute/.test(cs(el).position)).at(-1) : null;
  const scope = dialogs.at(-1) ?? sheet ?? root;
  const modal = scope !== root;

  const isTap = 'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=radio], [role=tab], [role=checkbox], [role=slider], [role=switch], summary';
  const taps = [...scope.querySelectorAll(isTap)].filter((el) => shown(el) && cs(el).pointerEvents !== 'none' && !el.closest('[aria-hidden="true"], [inert]') && !el.matches('.is-final .lab-card:disabled') && !el.closest(pictureSel));
  for (const el of taps) {
    // A field inside its label is as big as the label.
    const target = el.matches('input[type=radio], input[type=checkbox], input[type=range]') ? el.closest('label') ?? el : el;
    const r = target.getBoundingClientRect();
    const c = clip(target, r);
    const inline = el.matches('a') && cs(el).display === 'inline';
    // The hit area of a small round button may be larger than its drawing (a ring drawn before or after it).
    const ring = ['::after', '::before'].map((p) => getComputedStyle(target, p)).find((s) => s.content !== 'none' && s.position === 'absolute' && parseFloat(s.top) < 0) ?? getComputedStyle(target, '::after');
    const extra = ring.content !== 'none' && ring.position === 'absolute' ? Math.max(0, -parseFloat(ring.top) || 0) + Math.max(0, -parseFloat(ring.bottom) || 0) : 0;
    const extraX = extra ? Math.max(0, -parseFloat(ring.left) || 0) + Math.max(0, -parseFloat(ring.right) || 0) : 0;
    if (!inline && (r.width + extraX < 43.5 || r.height + extra < 43.5)) add('small tap', target, `${Math.round(r.width + extraX)}x${Math.round(r.height + extra)}`);
    if (!c.scrolled) {
      if (r.left < -1 || r.right > W + 1 || r.top < -1 || (!scrollOk && r.bottom > H + 1)) add('outside', target, `at ${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)}`);
      else if (c.by && (c.width < r.width - 3 || c.height < r.height - 3)) add('cut', target, `by .${String(c.by.className).split(' ')[0]}`);
      else if (!el.disabled && r.bottom <= H + 1) {
        const x = r.left + r.width / 2; const y = r.top + r.height / 2;
        const hit = document.elementFromPoint(x, y);
        // A reading page scrolls under its pinned button bar.
        const pinned = reading && hit && [...(function* up(n) { for (let p = n; p; p = p.parentElement) yield p; }(hit))].some((p) => cs(p).position === 'sticky');
        if (hit && !pinned && !(popSel && hit.closest(popSel)) && hit !== el && !target.contains(hit) && !el.contains(hit) && !hit.contains(el) && !(hit.closest('label') && hit.closest('label') === el.closest('label'))) add('covered', el, `by ${hit.tagName.toLowerCase()}.${String(hit.getAttribute('class') ?? '').split(' ')[0]}`);
      }
    }
  }

  /* Text. */
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.textContent.trim() || !el || seen.has(el) || el.closest('script, style, option, title, desc')) continue;
    seen.add(el);
    // The small moving picture of the game on the intro: its words are not for reading.
    if (el.closest(pictureSel) || !shown(el)) continue;
    const svg = el instanceof SVGElement;
    // Words that belong to a drawing (a sign in the scenery) are not reading text.
    if (svg && el.closest('[aria-hidden="true"]')) continue;
    let size = parseFloat(cs(el).fontSize);
    if (svg) { const m = el.getScreenCTM?.(); if (m) size *= Math.hypot(m.a, m.b); } else if (el.offsetHeight) {
      const block = el.offsetWidth ? el : el.parentElement;
      // A scaled drawing: compare the size on screen with the size in the layout (small boxes round too much to tell).
      const scale = block.offsetWidth ? block.getBoundingClientRect().width / block.offsetWidth : 1;
      if (Math.abs(scale - 1) * block.offsetWidth > 2) size *= scale;
    }
    if (size < 13.9) add('small text', el, `${size.toFixed(1)} px`);
    const range = document.createRange();
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    if (r.width < 1) continue;
    const s = cs(el);
    const own = el.getBoundingClientRect();
    const c = clip(node.parentElement, r);
    const selfCut = s.overflowX === 'hidden' && (el.scrollWidth > el.clientWidth + 1) && !svg;
    // Words under a button or a picture that is not part of them.
    // (A message that lets taps through lies on top, so the test for what is under a point does not see it.)
    if (!svg && !reading && s.pointerEvents !== 'none' && !c.scrolled && c.width > 20 && c.height > 8) {
      const lines = [...range.getClientRects()].filter((l) => l.width > 12 && l.height > 6).slice(0, 4);
      const over = lines.flatMap((l) => [0.1, 0.35, 0.65, 0.9].map((f) => document.elementFromPoint(l.left + l.width * f, l.top + l.height / 2))).find((hit) => hit && hit !== el && !hit.contains(el) && !el.contains(hit) && hit.closest('button, img, canvas') && !hit.closest('button')?.contains(el) && !(popSel && hit.closest(popSel)) && cs(hit).opacity !== '0');
      if (over) add('text covered', el, `by ${over.tagName.toLowerCase()}.${String(over.getAttribute('class') ?? '').split(' ')[0]}`);
    }
    if (selfCut || (s.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 1)) add('cut', el, 'text shortened');
    else if (!c.scrolled) {
      if (r.left < -1 || r.right > W + 1 || r.top < -2 || (!scrollOk && r.bottom > H + 2)) add('outside', el, `text at ${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)}`);
      else if (c.by && (c.width < r.width - 2 || c.height < Math.min(r.height, own.height || r.height) - 5)) add('cut', el, `by .${String(c.by.className?.baseVal ?? c.by.className).split(' ')[0]}`);
    }
  }

  const stageEl = stageSel ? [...document.querySelectorAll(stageSel)].find(shown) : null;
  let stage = null;
  if (stageEl) {
    const r = stageEl.getBoundingClientRect();
    stage = { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top) };
    if (!modal && (r.bottom > H + 1 || r.right > W + 1 || r.left < -1)) add('outside', stageEl, `the work area ends at ${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  const panels = panelSel ? [...document.querySelectorAll(panelSel)].filter(shown).map((el) => String(el.getAttribute('class')).split(' ').slice(0, 2).join('.')) : [];
  if (phone && !modal && panels.length > 1) add('panels', null, panels.join(' + '));
  const unique = new Map(problems.map((p) => [`${p.check}|${p.detail}`, p]));
  return { problems: [...unique.values()], stage, panels };
}
