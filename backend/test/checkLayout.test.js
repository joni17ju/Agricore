/**
 * check:layout finds what it should: a small page with one known layout
 * problem per check, and a tidy page with none.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CHROME, FRONTEND } from '../scripts/check-responsive.js';
import { LAYOUT } from '../scripts/check-layout.js';

const BASE = `<style>
  body { font: 16px sans-serif; margin: 20px; }
  .row { display: flex; gap: 8px; align-items: center; margin-bottom: 20px; }
  input { height: 48px; box-sizing: border-box; width: 200px; }
  button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 48px; padding: 0 16px; box-sizing: border-box; }
</style>`;

let browser;
const run = async (html, width = 1024) => {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 768 });
  await page.setContent(BASE + html);
  const found = await page.evaluate(`(${LAYOUT})()`);
  await page.close();
  return found;
};
const checks = (found) => [...new Set(found.map((f) => f.check))].sort();

describe('check:layout', { skip: !CHROME && 'Chrome was not found' }, () => {
  before(async () => {
    const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
    browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  });
  after(async () => { await browser?.close(); });

  test('a tidy page has no problems', async () => {
    const found = await run(`
      <form class="row"><input aria-label="Name"><button class="btn btn--primary">Save</button></form>
      <div class="row"><button>One</button><button>Two</button><button>Three</button></div>`);
    assert.deepEqual(found, []);
  });

  test('a button lower and shorter than its field is a row problem', async () => {
    const found = await run('<div class="row" style="align-items:flex-start"><input aria-label="Name"><button style="height:36px;margin-top:10px">Go</button></div>');
    assert.deepEqual(checks(found), ['row']);
    assert.ok(found.some((f) => /off center/.test(f.problem)) && found.some((f) => /36px tall/.test(f.problem)));
  });

  test('a label pushed to one side is a center problem', async () => {
    const found = await run('<button style="width:200px"><span style="margin-left:40px">Off</span></button>');
    assert.deepEqual(checks(found), ['center']);
  });

  test('uneven gaps and heights in a button group are a group problem', async () => {
    const found = await run('<div style="display:flex;align-items:center"><button>A</button><button style="margin-left:8px;height:40px">B</button><button style="margin-left:20px">C</button></div>');
    assert.deepEqual(checks(found), ['group']);
    assert.ok(found.some((f) => /heights differ/.test(f.problem)) && found.some((f) => /gaps differ/.test(f.problem)));
  });

  test('cut off text and controls on top of each other are overflow problems', async () => {
    const cut = await run('<button style="width:60px;overflow:hidden;justify-content:flex-start">A very long label</button>');
    assert.ok(cut.some((f) => f.check === 'overflow' && /cut off/.test(f.problem)));
    const covered = await run('<div class="row"><button>First</button><button style="margin-left:-30px">Second</button></div>');
    assert.ok(covered.some((f) => f.check === 'overflow'));
  });

  test('a form button far from its one field is a distance problem', async () => {
    const found = await run('<form class="row" style="justify-content:space-between;width:900px"><input aria-label="Name"><button>Send</button></form>');
    assert.deepEqual(checks(found), ['distance']);
  });

  test('a header with its title and actions off center is a header problem', async () => {
    const found = await run('<header style="display:flex;align-items:flex-start;justify-content:space-between;width:900px"><div><h1 style="margin:0">Title</h1><p style="margin:0">A longer subtitle line under it</p><p style="margin:0">and one more</p></div><div class="row" style="margin:0"><button>Refresh</button></div></header>');
    assert.deepEqual(checks(found), ['header']);
  });

  test('status text beside buttons and off their center is a status problem', async () => {
    const found = await run('<div class="row" style="align-items:flex-start"><span>Data refreshed at 12:08 PM</span><button>Refresh</button></div>');
    assert.deepEqual(checks(found), ['status']);
  });

  test('a button alone on a second row is an alone problem', async () => {
    const found = await run('<div style="display:flex;flex-wrap:wrap;gap:8px;width:300px"><button style="width:140px">One</button><button style="width:140px">Two</button><button style="width:140px">Three</button></div>');
    assert.deepEqual(checks(found), ['alone']);
  });

  test('a popover that opens off the screen is an overflow problem', async () => {
    const found = await run('<div style="position:relative;margin-left:20px"><div role="note" style="position:absolute;left:-200px;width:240px;height:60px;background:#eee">Help</div></div>', 360);
    assert.ok(found.some((f) => f.check === 'overflow' && /sticks out/.test(f.problem)));
  });

  test('a small primary button or icon button is a size problem', async () => {
    const found = await run('<button class="btn btn--primary" style="height:36px">Save</button> <button class="icon-btn" aria-label="Close" style="width:32px;height:32px"></button>');
    assert.equal(found.filter((f) => f.check === 'size').length, 2);
  });
});
