/**
 * Layout audit: are buttons and fields lined up, centered and evenly sized?
 *
 *   npm run check:layout                              every page, 5 sizes, all roles
 *   npm run check:layout -- --pages admin-batches     only pages whose name starts with this
 *   npm run check:layout -- --viewports 360x740       other sizes
 *   npm run check:layout -- --reuse-build             skip the frontend build
 *
 * Uses the same throwaway app as check:responsive (in-memory MongoDB, the
 * course seed, the real API, a fresh build, a seeded student, instructor and
 * administrator signed in by token, no password) and the same page list and
 * page actions (open panels, filters). Game pages are left out: their screens
 * are drawn on purpose and check:responsive measures them.
 *
 * Checks per page and size:
 *   row       a field and the controls on its row: centers within 3 px, heights within 4 px
 *   center    a button's icon and label centered within 2 px; a label that wraps while its neighbors don't
 *   group     buttons side by side: equal heights and gaps (and widths for icon buttons)
 *   overflow  text clipped or spilling out of a button or chip; controls on top of each other;
 *             a button, popover, menu or tooltip that sticks out of the screen
 *   header    a page or card header whose title block and actions sit on one line but are not
 *             centered on each other (more than 6 px)
 *   status    short text beside buttons ("Data refreshed", counts) more than 3 px off their center
 *   alone     a button alone on a row while the buttons of its group sit two or more to a row
 *   distance  a form's one button more than 300 px from its field
 *   size      primary buttons and icon buttons under 44 px
 *
 * Prints a table (page, role, size, selector, problem), writes
 * reports/layout.json (git-ignored) and exits 1 when a problem is found.
 * Known, checked exceptions are in ALLOW below and in docs/layout-polish.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CHROME, FRONTEND, REPORTS, act, buildFrontend, checkClinicForm, pageList, serveBuild, startApp, wait } from './check-responsive.js';

export const LAYOUT_VIEWPORTS = ['360x740', '412x915', '768x1024', '1024x768', '1366x768'];

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > -1 ? process.argv[at + 1] : undefined;
};
const viewports = arg('viewports')?.split(',').map((v) => v.trim()).filter(Boolean) ?? LAYOUT_VIEWPORTS;
const ROLE = { student: 'student', instructor: 'instructor', admin: 'admin', locked: 'instructor (read only)' };

/*
 * Problems that were looked at and are fine as they are. Each entry matches
 * the selector and the problem text (regular expressions); `page` is optional.
 * Keep the reason short and in docs/layout-polish.md as well.
 */
export const ALLOW = [
  // The 4 A's step dots: 24px wide with a tap area that overlaps the next dot by 3px, on purpose (four-a-steps.css).
  { selector: /four-a-dot|four-a-stepbar__step/, problem: /^covers button\.four-a-(dot|stepbar)/, why: 'step dots share 3px of tap area by design' },
  // The text editor toolbar: buttons sit in groups (wider gap between groups), like any word processor.
  { selector: /^div\.rte__toolbar/, problem: /^gaps differ/, why: 'toolbar buttons are grouped on purpose' },
];

/* ── The checks, run inside the page. Returns [{ check, selector, problem }]. ── */
export const LAYOUT = String(function layoutChecks() {
  const W = window.innerWidth;
  const out = [];
  const seen = new Set();
  const nameOf = (el) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 3) : [];
    const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls.length ? `.${cls.join('.')}` : ''}${text ? ` "${text}"` : ''}`;
  };
  const add = (check, el, problem) => {
    const selector = nameOf(el);
    const key = `${check}|${selector}|${problem.replace(/\d+/g, '#')}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ check, selector, problem });
  };
  const px = (n) => Math.round(n * 10) / 10;

  // Only the top dialog when one is open; the page under it does not count.
  const dialogs = [...document.querySelectorAll('[role="dialog"][aria-modal="true"], dialog[open]')].filter((d) => d.getBoundingClientRect().width > 0);
  const scope = dialogs.at(-1) ?? document.body;

  // Drawn on screen (an aria-hidden icon is drawn too; a visually hidden label is not).
  const drawn = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) !== 0 && !el.matches('.visually-hidden, .sr-only');
  };
  // The part of an element left after every scroll box and clipping parent cuts it.
  const seenRect = new Map();
  const visibleRect = (el) => {
    if (seenRect.has(el)) return seenRect.get(el);
    const r = el.getBoundingClientRect();
    let { left, top, right, bottom } = r;
    for (let n = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const c = n.getBoundingClientRect();
        left = Math.max(left, c.left); right = Math.min(right, c.right);
        top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom);
      }
      if (cs.position === 'fixed') break;
    }
    const out = { left, top, right, bottom, width: right - left, height: bottom - top };
    seenRect.set(el, out);
    return out;
  };
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.right <= 0 || r.left >= W) return false;
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      if (n.matches('.visually-hidden, .sr-only, [aria-hidden="true"], [inert]')) return false;
      // Inside a closed <details> (other than its summary): not drawn, even if it still has a box.
      if (n.parentElement?.tagName === 'DETAILS' && !n.parentElement.open && n.tagName !== 'SUMMARY') return false;
    }
    const v = visibleRect(el);
    // Mostly cut away (scrolled out of a box, a closed panel): not on screen.
    return v.width >= Math.min(r.width, 20) * 0.9 && v.height >= r.height * 0.9;
  };
  const placed = (el) => ['absolute', 'fixed', 'sticky'].includes(getComputedStyle(el).position);
  // Menus, sticky bars and fixed headers sit on their own layer over the page.
  const layerOf = (el) => {
    for (let n = el; n && n !== scope; n = n.parentElement) if (placed(n)) return n;
    return scope;
  };
  const isRowBox = (n) => {
    const cs = getComputedStyle(n);
    return (cs.display.includes('flex') && cs.flexDirection.startsWith('row')) || cs.display.includes('grid');
  };
  const commonBox = (a, b) => {
    let n = a.parentElement;
    for (let level = 0; n && level < 4; level += 1, n = n.parentElement) if (n.contains(b)) return n;
    return null;
  };
  const depth = (el, up) => { let d = 0; for (let n = el; n && n !== up; n = n.parentElement) d += 1; return d; };
  const FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=range]):not([type=file]):not([type=color]), select';
  const BUTTON = 'button, a.btn, [role="button"]';
  const fields = [...scope.querySelectorAll(FIELD)].filter(shown);
  const buttons = [...scope.querySelectorAll(BUTTON)].filter((b) => shown(b) && !b.closest('canvas, svg'));
  const controls = [...fields, ...buttons];
  const rect = (el) => el.getBoundingClientRect();
  const midY = (r) => r.top + r.height / 2;
  const sameLine = (a, b) => {
    const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return overlap >= Math.min(a.height, b.height) * 0.5;
  };
  const gapX = (a, b) => Math.max(a.left - b.right, b.left - a.right);
  const textBox = (el) => {
    // The box of a button's icon and label, measured on what is drawn (text, svg, img).
    const boxes = [];
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3 && child.textContent.trim()) {
          const range = document.createRange();
          range.selectNodeContents(child);
          for (const r of range.getClientRects()) if (r.width > 0) boxes.push(r);
        } else if (child.nodeType === 1 && drawn(child) && !placed(child)) {
          const box = getComputedStyle(node).display;
          // An svg or img, or a text-only item of a flex or grid button, counts as its box (that is what gets centered).
          if (child.matches('svg, img') || (/flex|grid/.test(box) && ((!child.children.length && child.textContent.trim()) || (child.children.length === 1 && child.firstElementChild.matches('svg, img') && !child.textContent.trim())))) boxes.push(child.getBoundingClientRect());
          else walk(child);
        }
      }
    };
    walk(el);
    if (!boxes.length) return null;
    const top = Math.min(...boxes.map((b) => b.top));
    const bottom = Math.max(...boxes.map((b) => b.bottom));
    const left = Math.min(...boxes.map((b) => b.left));
    const right = Math.max(...boxes.map((b) => b.right));
    const texts = boxes.filter((b) => !(b instanceof DOMRect) || b.height > 4);
    const tall = boxes.reduce((a, b) => (b.height > a.height ? b : a));
    return {
      top, bottom, left, right,
      // Everything on one line (an icon beside a label), not stacked.
      oneRow: boxes.every((b) => Math.min(b.bottom, tall.bottom) - Math.max(b.top, tall.top) > Math.min(b.height, tall.height) * 0.5),
      lines: new Set(texts.filter((b) => b.height > 4).map((b) => Math.round(b.top / 4))).size,
    };
  };
  const textLines = (el) => {
    // Lines of drawn label text only (a visually hidden label does not count).
    const tops = new Set();
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3 && child.textContent.trim()) {
          const range = document.createRange();
          range.selectNodeContents(child);
          for (const r of range.getClientRects()) if (r.width > 0 && r.height > 4) tops.add(Math.round(r.top / 4));
        } else if (child.nodeType === 1 && drawn(child) && !placed(child) && !child.matches('svg')) walk(child);
      }
    };
    walk(el);
    return tops.size;
  };

  // 1 row and 5 distance: a field and the controls next to it.
  for (const f of fields) {
    const fr = rect(f);
    const near = controls.filter((c) => c !== f && !f.contains(c) && !c.contains(f));
    for (const c of near) {
      if (placed(c) || layerOf(c) !== layerOf(f)) continue; // a button drawn inside the field, or on another layer
      const box = commonBox(f, c);
      if (!box || depth(c, box) > 3 || !isRowBox(box)) continue; // not one row of controls
      const cr = rect(c);
      if (!sameLine(fr, cr) || gapX(fr, cr) < 0) continue;
      const form = f.closest('form, .field-row');
      if (c.matches(BUTTON) && form && form.contains(c) && form.querySelectorAll(FIELD).length === 1 && gapX(fr, cr) > 300) {
        add('distance', c, `${px(gapX(fr, cr))}px from its field ${nameOf(f)}`);
      }
      if (gapX(fr, cr) > 600) continue; // far apart on a wide screen: not one row of controls
      const dy = midY(cr) - midY(fr);
      const dh = cr.height - fr.height;
      if (Math.abs(dy) > 3) add('row', c, `off center by ${px(Math.abs(dy))}px from ${nameOf(f)}`);
      if (Math.abs(dh) > 4) add('row', c, `${px(cr.height)}px tall next to ${nameOf(f)} (${px(fr.height)}px)`);
    }
  }

  // 2 center: the icon and label in the middle of each button.
  for (const b of buttons) {
    if (b.matches('select, input')) continue;
    const cs = getComputedStyle(b);
    const tb = textBox(b);
    if (!tb) continue;
    const r = rect(b);
    const top = r.top + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop);
    const bottom = r.bottom - parseFloat(cs.borderBottomWidth) - parseFloat(cs.paddingBottom);
    const dy = (tb.top + tb.bottom) / 2 - (top + bottom) / 2;
    const flexy = cs.display.includes('flex') || cs.display.includes('grid');
    const across = cs.display.includes('grid') || cs.flexDirection.startsWith('row');
    if (flexy && across && (cs.alignItems === 'center' || cs.placeItems.startsWith('center')) && tb.oneRow && tb.lines <= 1 && Math.abs(dy) > 2) add('center', b, `label ${px(Math.abs(dy))}px off the middle (up and down)`);
    const centered = (cs.display.includes('flex') && cs.justifyContent === 'center') || (cs.display.includes('grid') && (cs.justifyItems === 'center' || cs.justifyContent === 'center') && cs.gridTemplateColumns.split(' ').length === 1) || (!flexy && cs.textAlign === 'center');
    if (centered && tb.right - tb.left < r.width - 8) {
      const left = r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
      const right = r.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
      const dx = (tb.left + tb.right) / 2 - (left + right) / 2;
      if (Math.abs(dx) > 2) add('center', b, `label ${px(Math.abs(dx))}px off the middle (left and right)`);
    }
  }

  // 3 group: buttons side by side in one parent.
  const parents = new Set(buttons.map((b) => b.parentElement).filter(Boolean));
  for (const p of parents) {
    // Runs of buttons next to each other; a divider or other item between them starts a new run.
    const lines = [];
    let run = [];
    for (const k of p.children) {
      if (buttons.includes(k) && !placed(k)) {
        if (run.length && !sameLine(rect(run[0]), rect(k))) { lines.push(run); run = []; }
        run.push(k);
      } else if (drawn(k) && !placed(k)) { lines.push(run); run = []; }
    }
    lines.push(run);
    for (const line of lines) {
      if (line.length < 2) continue;
      line.sort((a, b) => rect(a).left - rect(b).left);
      const rs = line.map(rect);
      const hs = rs.map((r) => r.height);
      if (Math.max(...hs) - Math.min(...hs) > 2) add('group', p, `button heights differ: ${hs.map(px).join(', ')}px`);
      const gaps = rs.slice(1).map((r, i) => r.left - rs[i].right);
      if (gaps.length > 1 && Math.max(...gaps) - Math.min(...gaps) > 2) add('group', p, `gaps differ: ${gaps.map(px).join(', ')}px`);
      if (gaps.some((g) => g < -1)) add('overflow', p, 'buttons on top of each other');
      const iconOnly = line.every((k) => textLines(k) === 0);
      const ws = rs.map((r) => r.width);
      if (iconOnly && Math.max(...ws) - Math.min(...ws) > 2) add('group', p, `icon button widths differ: ${ws.map(px).join(', ')}px`);
      const wraps = line.map((k) => textLines(k));
      if (wraps.some((n) => n > 1) && wraps.some((n) => n === 1)) add('center', line[wraps.findIndex((n) => n > 1)], 'label wraps to two lines while the buttons next to it do not');
    }
  }

  // 4 overflow: clipped or spilling text in buttons, chips and labels; controls on top of each other.
  const chips = [...scope.querySelectorAll('.chip, .badge, .pill, .status-pill, [class*="__chip"], [class*="-chip"], label')].filter(shown);
  for (const el of [...buttons, ...chips]) {
    const cs = getComputedStyle(el);
    if (cs.textOverflow === 'ellipsis' || el.matches('label') && el.querySelector(FIELD)) continue;
    if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible' && el.clientWidth > 0) add('overflow', el, `text cut off (${el.scrollWidth}px in ${el.clientWidth}px)`);
    const tb = textBox(el);
    const r = rect(el);
    if (tb && cs.overflowX === 'visible' && (tb.right > r.right + 1 || tb.left < r.left - 1)) add('overflow', el, 'text spills out of its box');
  }
  const solid = controls.filter((c) => !placed(c));
  const layers = new Map(solid.map((c) => [c, layerOf(c)]));
  for (let i = 0; i < solid.length; i += 1) {
    const a = visibleRect(solid[i]);
    for (let j = i + 1; j < solid.length; j += 1) {
      if (solid[i].contains(solid[j]) || solid[j].contains(solid[i]) || layers.get(solid[i]) !== layers.get(solid[j])) continue;
      const b = visibleRect(solid[j]);
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 2 && h > 2) add('overflow', solid[j], `covers ${nameOf(solid[i])} (${px(w)}x${px(h)}px)`);
    }
  }

  // 4b off screen: buttons, popovers, menus and tooltips that stick out of the window (not inside a scroll box).
  const floating = [...scope.querySelectorAll('[role="menu"], [role="listbox"], [role="tooltip"], [role="note"], [class*="popover"], [class*="__pop"], [class*="menu__list"], .ex-menu')]
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none'; });
  for (const el of [...buttons, ...floating]) {
    const r = el.getBoundingClientRect();
    const v = visibleRect(el);
    const clipped = v.width < r.width - 1; // inside a sideways scroll box on purpose
    if (!clipped && (r.left < -1 || r.right > W + 1)) add('overflow', el, `sticks out of the screen (${px(r.left)} to ${px(r.right)}px of ${W}px)`);
  }

  // 5 header: a title block and an action group on one line, centered on each other.
  const headers = [...scope.querySelectorAll('header, .page-header, [class*="__head"], [class*="-head"]')].filter((h) => shown(h) && !h.closest('[class*="editor"], .rte'));
  for (const h of headers) {
    const kids = [...h.children].filter((k) => drawn(k) && !placed(k));
    const title = kids.find((k) => k.matches('h1, h2, h3') || k.querySelector('h1, h2, h3'));
    const actions = kids.find((k) => k !== title && (k.matches(BUTTON) || [...k.querySelectorAll(BUTTON)].some((b) => buttons.includes(b))));
    if (!title || !actions) continue;
    // A dialog or panel header with only a close (icon) button keeps it in the top corner on purpose.
    const actionButtons = actions.matches(BUTTON) ? [actions] : [...actions.querySelectorAll(BUTTON)].filter((b) => buttons.includes(b));
    if (actionButtons.every((b) => textLines(b) === 0)) continue;
    const tr = rect(title);
    const ar = rect(actions);
    if (ar.left < tr.right - 1 || ar.top >= tr.bottom - 1 || tr.top >= ar.bottom - 1) continue; // wrapped under or not side by side
    const dy = midY(ar) - midY(tr);
    if (Math.abs(dy) > 6) add('header', h, `title and actions ${px(Math.abs(dy))}px off center`);
  }

  // 6 status: short text beside buttons in the same row, centered with them.
  const rowsWithButtons = new Set(buttons.map((b) => b.parentElement).filter((p) => p && isRowBox(p)));
  for (const p of rowsWithButtons) {
    const kids = [...p.children].filter((k) => drawn(k) && !placed(k));
    // Buttons with a label (not a close X), and one line of short text that is not a title or a picture.
    const btns = kids.filter((k) => buttons.includes(k) && textLines(k) > 0);
    const texts = kids.filter((k) => !k.matches(`${BUTTON}, [class*="avatar"]`) && !k.querySelector(`${BUTTON}, ${FIELD}, svg, img, h1, h2, h3`) && (k.innerText || '').trim() && (k.innerText || '').trim().length <= 60 && textLines(k) === 1);
    for (const t of texts) {
      const tr = rect(t);
      const b = btns.find((x) => sameLine(rect(x), tr));
      if (!b) continue;
      const dy = midY(tr) - midY(rect(b));
      if (Math.abs(dy) > 3) add('status', t, `${px(Math.abs(dy))}px off the center of ${nameOf(b)}`);
    }
  }

  // 7 alone: an action button by itself on a row while its group sits two or more to a row.
  // Filter chips and toggles (aria-pressed, tabs, chips) wrap freely like words and are left out.
  const isToggle = (b) => b.hasAttribute('aria-pressed') || b.matches('[role="tab"], [role="radio"], [class*="chip"], [class*="-key"]');
  for (const p of parents) {
    const kids = [...p.children].filter((k) => buttons.includes(k) && !placed(k) && !isToggle(k));
    if (kids.length < 3) continue;
    const lines = [];
    for (const k of kids) {
      const line = lines.find((l) => sameLine(rect(l[0]), rect(k)));
      if (line) line.push(k); else lines.push([k]);
    }
    if (lines.length < 2 || !lines.some((l) => l.length >= 2)) continue;
    const pr = rect(p);
    for (const line of lines) {
      if (line.length === 1 && rect(line[0]).width < pr.width * 0.75) add('alone', line[0], `alone on its row while the others sit ${Math.max(...lines.map((l) => l.length))} to a row`);
    }
  }

  // 6 size: primary buttons and icon buttons at least 44 px.
  for (const b of buttons) {
    const r = rect(b);
    if (b.matches('.btn--primary') && r.height < 43.5) add('size', b, `primary button ${px(r.height)}px tall (needs 44)`);
    if (b.matches('.icon-btn') && (r.height < 43.5 || r.width < 43.5)) add('size', b, `icon button ${px(r.width)}x${px(r.height)}px (needs 44 square)`);
  }
  return out;
});

const allowed = (row) => ALLOW.some((a) => (!a.page || a.page.test(row.page)) && a.selector.test(row.selector) && a.problem.test(row.problem));

async function main() {
  if (!CHROME) {
    console.log('check:layout skipped: Chrome was not found.');
    return;
  }
  fs.mkdirSync(REPORTS, { recursive: true });
  const started = Date.now();
  const app = await startApp();
  await buildFrontend(app.apiUrl);
  const web = await serveBuild(app.web);
  const origin = `http://127.0.0.1:${app.web}`;
  const { list, tokens } = await pageList(app.models);
  // Game screens only where they opt in (the Plant Clinic levels: shelf, request and the filled diagnosis page).
  const pages = list.filter((p) => p.path && (!p.game || p.layoutPrep));
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--hide-scrollbars'] });
  const rows = [];
  const quiet = [];
  let views = 0;
  try {
    for (const page of pages) {
      for (const vp of viewports) {
        const [width, height] = vp.split('x').map(Number);
        const tab = await browser.newPage();
        await tab.setViewport({ width, height, isMobile: width < 1024, hasTouch: width < 1024 });
        await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
        await tab.evaluateOnNewDocument((token) => {
          try { localStorage.clear(); if (token) localStorage.setItem('agricore.token', token); } catch { /* storage off */ }
        }, page.as ? tokens[page.as] : null);
        const role = page.as ? ROLE[page.as] ?? page.as : 'guest';
        try {
          if (page.setup) await page.setup();
          await tab.goto(origin + page.path, { waitUntil: 'load', timeout: 30000 });
          await tab.waitForNetworkIdle({ idleTime: 500, timeout: 6000 }).catch(() => {});
          await wait(400);
          if (page.action) await act(tab, page.action);
          if (page.layoutPrep) {
            await tab.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^(start|let's go!?|play|open the clinic)$/i.test(b.innerText.trim()))?.click());
            await wait(1500);
            await checkClinicForm(tab, width, height);
          }
          // Toasts come and go; they are not part of the page layout.
          await tab.evaluate(() => document.querySelectorAll('.toast-region').forEach((t) => { t.style.display = 'none'; }));
          const found = await tab.evaluate(`(${LAYOUT})()`);
          views += 1;
          for (const f of found) {
            const row = { page: page.name, role, viewport: vp, ...f };
            (allowed(row) ? quiet : rows).push(row);
          }
        } catch (error) {
          rows.push({ page: page.name, role, viewport: vp, check: 'load', selector: '', problem: String(error.message).slice(0, 120) });
        }
        await tab.close();
      }
    }
  } finally {
    await browser.close();
    web.close();
    app.api.close();
    await app.mongoose.disconnect();
    await app.mongo.stop();
  }
  const byCheck = {};
  const byRole = {};
  for (const r of rows) {
    byCheck[r.check] = (byCheck[r.check] ?? 0) + 1;
    byRole[r.role] = (byRole[r.role] ?? 0) + 1;
  }
  fs.writeFileSync(path.join(REPORTS, 'layout.json'), JSON.stringify({ at: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), views, viewports, byCheck, byRole, problems: rows, allowed: quiet }, null, 2));
  if (rows.length) {
    const cols = [['page', 30], ['role', 12], ['viewport', 9], ['selector', 48], ['problem', 70]];
    const cut = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s)).padEnd(n);
    console.log(cols.map(([c, n]) => cut(c, n)).join(' '));
    for (const r of rows) console.log(cols.map(([c, n]) => cut(c === 'problem' ? `${r.check}: ${r.problem}` : r[c], n)).join(' '));
  }
  console.log(`check:layout: ${views} page views (${pages.length} pages x ${viewports.length} sizes), ${rows.length} problems${quiet.length ? `, ${quiet.length} allowed` : ''}. ${JSON.stringify(byCheck)} ${JSON.stringify(byRole)}`);
  console.log('Report: backend/reports/layout.json');
  if (rows.length) process.exitCode = 1;
}

// Run only as a script (test/checkLayout.test.js imports the checks).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`check:layout failed to run: ${error.message}`);
    process.exitCode = 2;
  }).finally(() => setTimeout(() => process.exit(process.exitCode ?? 0), 500));
}
