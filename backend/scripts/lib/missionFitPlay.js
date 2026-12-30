/**
 * How check:mission-fit plays each game: the selectors of the work area and of
 * the side panels, and a walk through its states (tools, panels, questions,
 * dialogs, the end). Nothing here knows an answer key: wrong answers are fine.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CONTENT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../content');

/** stageSel: the work area. panelSel: what counts as a side panel beside it. sheetSel: layers that work like a dialog. popSel: lists that open over the game. */
export const GAMES = {
  1: { stageSel: '.sg, .pop-game__field, .m3d__stage', panelSel: '.sg-audio__panel, .pop-panel', popSel: '.sg-audio__panel, .sg-hand, .sg-pick' },
  2: { stageSel: '.pc-stage', panelSel: '.pc-pane, .pcp, .pc-drawer', sheetSel: '.pcp, .pc-sheet' },
  3: { stageSel: '.pid-stagebox', panelSel: '.pid-side [data-sec], .pid-sheet', sheetSel: '.pid-sheet, .pid-start-wrap' },
  4: { stageSel: '.lab-photo', panelSel: '.lab-side, .lab-dialog', popSel: '.lab-top__intro.is-over' },
  5: { stageSel: '.ipm-field', panelSel: '.ipm-panel, .ipm-plots, .ipm-checklist:not(.is-closed) ul', sheetSel: '.ipm-panel, .ipm-coach', popSel: '.ipm-checklist ul' },
};

function helpers({ tab, wait }) {
  const visible = 'const see = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden"; };';
  /** Presses the first visible, enabled match (n: the nth). False when there is none. */
  const press = async (sel, n = 0, ms = 350) => {
    const ok = await tab.evaluate(new Function('sel', 'n', `${visible} const b = [...document.querySelectorAll(sel)].filter((e) => see(e) && !e.disabled)[n]; b?.click(); return Boolean(b);`), sel, n);
    if (ok) await wait(ms);
    return ok;
  };
  const text = async (re, sel = 'button, a.btn', ms = 350) => {
    const ok = await tab.evaluate(new Function('src', 'sel', `${visible} const re = new RegExp(src, 'i'); const b = [...document.querySelectorAll(sel)].filter((e) => see(e) && !e.disabled).find((e) => re.test((e.innerText || e.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim())); b?.click(); return Boolean(b);`), re.source, sel);
    if (ok) await wait(ms);
    return ok;
  };
  /** A real tap in the middle of the nth visible match (for things that listen to the pointer). */
  const tap = async (sel, n = 0, ms = 250) => {
    const at = await tab.evaluate(new Function('sel', 'n', `${visible} const e = [...document.querySelectorAll(sel)].filter(see)[n]; if (!e) return null; e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];`), sel, n);
    if (!at) return false;
    await tab.mouse.click(...at);
    await wait(ms);
    return true;
  };
  const count = (sel) => tab.evaluate(new Function('sel', `${visible} return [...document.querySelectorAll(sel)].filter(see).length;`), sel);
  const has = async (sel) => (await count(sel)) > 0;
  return { press, text, tap, count, has };
}

export async function playLevel(ctx) {
  const { tab, level, check, wait } = ctx;
  const h = helpers(ctx);
  await tab.waitForSelector('.mi__start', { timeout: 30000 });
  await tab.waitForNetworkIdle({ idleTime: 300, timeout: 6000 }).catch(() => {});
  await check('intro', { reading: true, newStage: true });
  await tab.evaluate(() => { document.querySelector('.mission-main').scrollTop = 99999; });
  await check('intro, end of the page', { reading: true });
  await h.press('.mi__start', 0, 1200);
  await tab.waitForNetworkIdle({ idleTime: 300, timeout: 6000 }).catch(() => {});
  await WALKS[level.m]({ ...ctx, ...h });
}

/** The result page or the end panel of a level. */
/** The buttons on screen, for a walk that got stuck. */
const onScreen = (tab) => tab.evaluate(() => [...document.querySelectorAll('button')].filter((b) => !b.disabled && b.getBoundingClientRect().width).map((b) => (b.innerText || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 24)).join(' | ').slice(0, 500));

/** Close the tutorial; on a slow computer it opens a moment after the game. */
const skipTutorial = async ({ text, wait }) => { for (let i = 0; i < 5; i += 1) { if (await text(/^skip( tutorial)?$/)) return; await wait(400); } };

const ending = async ({ tab, check, wait, has, text }) => {
  // The server refuses an attempt sent too soon after the start: press again.
  for (let i = 0; i < 40 && !(await has('.lab-act')); i += 1) { await wait(500); if (i % 5 === 4) await text(/^(see my results|submit)/); }
  if (!(await has('.lab-act'))) throw new Error(`the end of the level did not open (${await onScreen(tab)}; ${await tab.evaluate(() => document.querySelector('.mission-main')?.innerText.replace(/\s+/g, ' ').slice(0, 260))})`);
  await wait(900);
  await check('level end', { reading: true, newStage: true });
  await tab.evaluate(() => { document.querySelector('.mission-main').scrollTop = 99999; });
  await check('level end, end of the page', { reading: true });
};

/* ── Module 1, Spray or Wait: the field, its buttons and the end of the season. ── */
async function season(ctx) {
  const { check, text, wait } = ctx;
  await text(/^pause/);
  await check('the field', { newStage: true });
  if (await text(/^hide this tip/)) await check('without the tip');
  for (const [name, re] of [['after scouting', /^scout/], ['after a spray', /^spray/], ['after a day', /^wait a day/]]) if (await text(re, 'button', 600)) await check(name, { keepStage: true });
  await text(/^end the season now/, 'button', 800);
  await check('harvest', { keepStage: true });
  await text(/^see the result/, 'button', 500);
  await wait(300);
  await ending(ctx);
}

/* ── Module 1: scenes, bubbles, decision cards. ── */
async function scenes(ctx) {
  const { check, press, text, has, tab, wait } = ctx;
  await tab.waitForSelector('.sg, .pop-panel', { timeout: 15000 });
  if (await has('.pop-panel')) return season(ctx);
  await check('scene', { newStage: true });
  if (await press('.sg-audio button')) { await check('sound settings', { keepStage: true }); await press('.sg-audio button'); }
  const seen = new Set();
  for (let i = 0; i < 150 && !(await has('.lab-act')); i += 1) {
    const phase = await tab.evaluate(() => document.querySelector('.sg, .pop')?.className.replace(/is-calm|is-day/g, '').trim() ?? 'gone');
    if (phase === 'gone' && !(await has('.sg, .pop'))) break;
    if (!seen.has(phase)) { seen.add(phase); await check(phase.split(/\s+/).slice(1).join(' ') || 'scene', { keepStage: true }); }
    if (await text(/^(skip|show my choices|next|confirm|continue|finish|see my|play|start|got it|done)/)) continue;
    if (await press('.dc:not([aria-checked="true"]):not([aria-pressed="true"])')) { const k = 'card picked'; if (!seen.has(k)) { seen.add(k); await check(k, { keepStage: true }); } continue; }
    if (await press('.pop button:not([aria-pressed="true"])')) continue;
    await wait(500);
  }
  await ending(ctx);
}

/* ── Module 2: the Plant Clinic. ── */
async function clinic(ctx) {
  const { check, press, text, has, count, tab, wait } = ctx;
  await skipTutorial(ctx);
  await check('start', { newStage: true });
  await press('.pc-shelfplant');
  await check('a plant on the table', { newStage: true });
  const tools = await count('.pc-tool');
  for (let i = 0; i < tools; i += 1) if (await press('.pc-tool', i, 700)) await check(`tool ${i + 1}`, { keepStage: true });
  for (const [name, re] of [['requests', /request/], ['journal', /journal/]]) {
    if (!(await text(re, '.pc-dockbtn, .pc-topbtn, .pc-tab', 700))) continue;
    await check(name);
    if (name === 'journal' && await text(/plan|diagnos|next page|request/, '.pcp button, .pc-book button', 500)) await check('journal, next page');
    await text(/^close|^back to|^done/, 'button', 400);
    await tab.keyboard.press('Escape');
    await wait(400);
  }
  await check('back at the table');
  // One page per client (a clue, Sick, a symptom, a disease, the client, Submit), then the results.
  const total = await tab.evaluate(() => Number(/\/(\d+)/.exec(document.querySelector('.pc-progress__n')?.textContent ?? '')?.[1] ?? 0));
  for (let k = 0; k < total; k += 1) {
    await tab.keyboard.press('Escape');
    await wait(300);
    await press('.pc-shelfplant:not([data-tour])', k, 500);
    await press('[data-tour="tool-scope"]', 0, 0);
    await tab.waitForSelector('.ii__view .ii__img', { timeout: 8000 }).catch(() => null);
    await wait(400);
    await text(/^add to journal/, 'button', 1300);
    if (k === 0) await check('a clue in the journal');
    await tab.evaluate(() => { const b = document.querySelector('.pc-dockbtn[data-journal-target], .pc-book-closed, [data-tour="book"]'); if (b && !document.querySelector('.pc-page:has([data-tour="journal-status"])')) b.click(); });
    await wait(700);
    await tab.evaluate(() => document.querySelector('.pc-page:has([data-tour="journal-status"]) input[value="sick"]')?.click());
    await wait(300);
    await tab.evaluate(() => document.querySelector('.pc-check__input')?.click());
    if (k === 0) await check('diagnosis form');
    const sel = '.pc-page:has([data-tour="journal-status"]) .pc-select select';
    const value = await tab.evaluate((q) => document.querySelector(q)?.options[1]?.value ?? '', sel);
    if (value) await tab.select(sel, value);
    await tab.evaluate(() => [...document.querySelectorAll('.pc-page:has([data-tour="journal-status"]) .pc-reqopt input')].slice(1).find((i) => !i.disabled)?.click());
    await wait(300);
    if (k === 0) await check('diagnosis filled in');
    await text(/^submit diagnosis/, 'button', 500);
    if (k === 0 && await has('[data-confirm]')) await check('confirm the diagnosis');
    await tab.evaluate(() => document.querySelector('[data-confirm]')?.click());
    await wait(1500);
  }
  await tab.waitForSelector('[data-result-panel]', { timeout: 15000 });
  await wait(900);
  await check('results', { newStage: true });
}

/* ── Module 3: the Bug Lab. ── */
async function bugLab(ctx) {
  const { check, press, text, tap, count, has, tab, wait, level } = ctx;
  await skipTutorial(ctx);
  if (await has('.pid-start__actions')) { await check('briefing', { newStage: true }); await press('.pid-start__actions .pid-btn', 0, 900); }
  await tab.waitForSelector('.pid-ii .ii__view', { timeout: 10000 });
  await check('specimen', { newStage: true });
  await tab.evaluate(() => [...document.querySelectorAll('[aria-label="Zoom in"]')].find((b) => b.getBoundingClientRect().width)?.click());
  await check('zoomed in', { keepStage: true });
  await text(/^(fit|reset)/);
  const seen = new Set();
  const once = async (name, o) => { if (!seen.has(name)) { seen.add(name); await check(name, o); } };
  // Find the parts, answer, name the pest, defend the field, as far as it goes.
  let tries = 0;
  for (let i = 0; i < 260; i += 1) {
    if (await has('.lab-act, .mission-result, [data-result-panel]')) break;
    if (await text(/^skip tutorial$/) || await press('.pid-start__actions .pid-btn', 0, 700)) continue;
    if (i === 4) for (const n of ['card', 'dex']) if (await press(`[data-tour="dock-${n}"]`)) { await check(`${n} sheet`); await text(/^close/, 'button'); await tab.keyboard.press('Escape'); await wait(300); }
    if (await has('.pid-keyopt:not(:disabled)')) {
      await once('question');
      const right = await tab.evaluate(() => [...document.querySelectorAll('.pid-keyopt')].filter((b) => !b.disabled && !b.classList.contains('is-wrong')).length);
      await press('.pid-keyopt:not(.is-wrong)', Math.min(i % Math.max(1, right), right - 1), 500);
      await once('question answered');
      await text(/^try again|back to the photo|^next|^continue|^got it/, 'button', 400);
      continue;
    }
    // Name the pest, when its cards are open (tried before the hint: on phones they lie over the photo).
    if (await press('.pid-speciescard', i % 3, 600)) { await once('name the pest'); continue; }
    if (await text(/^(answer question|name the pest)/, 'button', 600)) continue;
    if (await text(/show me/, 'button', 500)) {
      await once('show me', { keepStage: true });
      const at = await tab.evaluate(() => { const r = document.querySelector('[data-hint]')?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null; });
      if (at) { await tab.mouse.click(...at); await wait(700); continue; }
    }
    if (await has('.pid-plot__pest:not(:disabled)')) {
      await once('field defence', { newStage: true });
      const cards = await count('.pid-traycard');
      if (cards && await tap('.pid-traycard', tries % cards, 150)) {
        // Card after card on the first pest that is still open, so the field always ends.
        await press('.pid-plot__pest:not(:disabled)', 0, 400);
        tries += 1;
        await once('a defence card placed'); continue; }
    }
    if (await press('.pid-finish', 0, 900)) continue;
    if (await press('.pid-thumb.is-field:not(.is-selected)', 0, 900)) { await once('field defence', { newStage: true }); continue; }
    if (await press('.pid-sheet .pid-iconbtn', 0, 500)) continue;
    if (await press('.pid-thumb.is-new, .pid-thumb.is-working:not(.is-selected)', 0, 700)) { await once('next specimen'); continue; }
    if (await text(/^(defend|finish|submit|see|continue|done|send)/, '.pid button:not([data-tour^="dock"]), [role="dialog"] button', 900)) { if (!(await has('.mission-result, [data-result-panel]'))) await once('after the last specimen'); continue; }
    if (await has('.mission-result, [data-result-panel]')) break;
    await wait(300);
    if (i > 250) throw new Error(`the Bug Lab level did not end (${await onScreen(tab)})`);
  }
  if (await has('.mission-result, [data-result-panel], .lab-act')) await ending(ctx);
  else throw new Error(`the end of the level did not open (${await onScreen(tab)})`);
}

/* ── Module 4: labels. ── */
async function labels(ctx) {
  const { check, press, text, tap, has, tab, wait } = ctx;
  await skipTutorial(ctx);
  await check('photo and labels', { newStage: true });
  if (await text(/^read more/)) { await check('read more', { keepStage: true }); await text(/^(read less|close|show less)/); }
  if (await press('.lab-photo__zoom', 0, 600)) { await check('photo enlarged'); await tab.keyboard.press('Escape'); await wait(400); }
  if (await tap('.lab-tray .lab-card')) { await check('card picked', { keepStage: true }); if (await press('.lab-box__empty')) await check('card placed', { keepStage: true }); }
  // Fill every box, check, try again, and go on photo by photo. Wrong labels are fine: a round ends after the last try.
  const seen = new Set();
  const once = async (name, opts = { keepStage: true }) => { if (!seen.has(name)) { seen.add(name); await check(name, opts); } };
  for (let i = 0; i < 400 && !(await has('.lab-final')); i += 1) {
    if (await has('.lab-fix')) { await once('after Check'); await press('.lab-fix .lab-act', 0, 400); continue; }
    if (await has('.lab-roundend')) { await once('round over', { newStage: true }); if (await press('.lab-roundend__facts', 0, 500)) { await once('did you know'); await tab.keyboard.press('Escape'); await wait(300); } if (await press('.lab-check.is-next', 0, 900)) continue; }
    if ((await has('.lab-box__empty')) && await tap('.lab-tray .lab-card', 0, 60)) { await press('.lab-box__empty', 0, 60); continue; }
    if (await press('.lab-check:not(.is-next)', 0, 700)) continue;
    await wait(200);
  }
  await ending(ctx);
}

/* ── Module 5: the farm. ── */
async function farm(ctx) {
  const { check, press, text, count, has, tab, wait, level } = ctx;
  if (level.key === '5.1' && await has('.ipm-coach')) {
    for (let i = 0; i < 4; i += 1) { await check(`tutorial ${i + 1}`); await text(/^(next|start)/, '.ipm-coach__btn'); }
  }
  await skipTutorial(ctx);
  await press('.ipm-panel__head .ipm-icon-btn');
  await check('farm', { newStage: true });
  const lists = await count('.ipm-checklist__toggle');
  for (let i = 0; i < lists; i += 1) { await press('.ipm-checklist__toggle', i); await check(`list ${i + 1}`, { keepStage: true }); }
  await tab.evaluate(() => document.querySelector('.ipm-checklist:not(.is-closed) .ipm-checklist__toggle')?.click());
  if (await press('[aria-label="More farm stats"]')) { await check('more stats', { keepStage: true }); await press('[aria-label="More farm stats"]'); }
  const tools = await count('.ipm-tool');
  for (let i = 0; i < tools; i += 1) {
    await press('.ipm-tool', i);
    await check(`tool ${i + 1}`, { keepStage: true });
    if (await press('.ipm-panel__head .ipm-icon-btn')) await wait(100);
  }
  await press('.ipm-plotchip', 0);
  const tabs = await count('.ipm-tab');
  for (let i = 0; i < tabs; i += 1) { await press('.ipm-tab', i); await check(`panel ${i + 1}`, { keepStage: true }); }
  if (await press('.ipm-panel__grip')) { await tab.evaluate(() => { const g = document.querySelector('.ipm-panel__grip'); for (const t of ['pointerdown', 'pointerup']) g.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1 })); }).catch(() => {}); await wait(300); await check('panel, full height', { keepStage: true }); }
  await press('.ipm-panel__head .ipm-icon-btn');
  await tab.keyboard.press('h');
  await wait(300);
  if (await has('.ipm-dialog')) { await check('hint'); await text(/^no, thanks/); }
  if (!(await has('button.ipm-box[class$="skip"]'))) await press('[aria-label="More farm stats"]');
  if (await press('button.ipm-box[class$="skip"]')) { await check('skip to harvest'); await text(/^skip to harvest/, '.ipm-dialog button', 1500); }
  if (await has('.ipm-end')) {
    await check('harvest');
    await text(/^look at the farm/);
    await check('season over', { keepStage: true });
    // The server refuses a season sent too soon after the start.
    for (let i = 0; i < 12 && !(await has('.lab-act')); i += 1) { await text(/^submit season/, 'button', 2500); }
    await ending(ctx);
  }
}

const WALKS = { 1: scenes, 2: clinic, 3: bugLab, 4: labels, 5: farm };
