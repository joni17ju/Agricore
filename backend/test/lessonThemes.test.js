/**
 * Lesson themes: the key is stored, validated (unknown → Classic) and
 * returned; old lessons without one read as Classic. Also checks that the
 * frontend theme list matches the server's keys, and that every theme's text
 * meets WCAG AA contrast. Runs on an in-memory MongoDB only (see helpers.js).
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { LESSON_THEME_KEYS } from '../constants/lessonThemes.js';
import { seedFixture, startTestServer } from './helpers.js';

let ctx;
let fx;

before(async () => {
  ctx = await startTestServer();
  fx = await seedFixture(ctx);
});
after(async () => {
  await ctx?.stop();
});

describe('lesson theme field', () => {
  test('a lesson without a theme reads as Classic', async () => {
    // Remove the field entirely, as on lessons saved before themes existed.
    await ctx.models.Lesson.collection.updateOne({ _id: fx.lesson._id }, { $unset: { theme: '' } });
    const one = await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana });
    assert.equal(one.body.theme, 'classic');
    const all = await ctx.call('GET', `/lessons?moduleId=${fx.module._id}`, { token: fx.tokens.ana });
    assert.equal(all.body[0].theme, 'classic');
    const outline = await ctx.call('GET', `/lessons?moduleId=${fx.module._id}&fields=summary`, { token: fx.tokens.ana });
    assert.equal(outline.body[0].theme, 'classic');
  });

  test('an instructor saves a theme and it is returned', async () => {
    const saved = await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.teachA, body: { theme: 'night-lab' } });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.theme, 'night-lab');
    const read = await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana });
    assert.equal(read.body.theme, 'night-lab');
  });

  test('an unknown theme falls back to Classic', async () => {
    for (const bad of ['neon', 42, null, '<script>']) {
      const saved = await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.teachA, body: { theme: bad } });
      assert.equal(saved.status, 200);
      assert.equal(saved.body.theme, 'classic', String(bad));
    }
  });

  test('a new lesson takes the requested theme, or Classic', async () => {
    const a = await ctx.call('POST', '/lessons', { token: fx.tokens.teachA, body: { moduleId: fx.module._id, title: 'Themed', theme: 'meadow' } });
    assert.equal(a.body.theme, 'meadow');
    const b = await ctx.call('POST', '/lessons', { token: fx.tokens.teachA, body: { moduleId: fx.module._id, title: 'Plain' } });
    assert.equal(b.body.theme, 'classic');
  });

  test('students cannot change a theme', async () => {
    const r = await ctx.call('PATCH', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana, body: { theme: 'sunrise' } });
    assert.equal(r.status, 403);
  });
});

describe('theme definitions', async () => {
  const themes = await import('../../frontend/src/constants/lessonThemes.js');

  test('the frontend and server list the same 12 keys, in order', () => {
    assert.deepEqual([...themes.LESSON_THEME_KEYS], [...LESSON_THEME_KEYS]);
    assert.equal(LESSON_THEME_KEYS.length, 12);
    assert.equal(themes.DEFAULT_LESSON_THEME, 'classic');
  });

  // WCAG 2 relative luminance and contrast ratio; rgba colours are blended over their background.
  const parse = (color) => {
    const hex = /^#([0-9a-f]{6})$/i.exec(color);
    if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1);
    const rgba = /^rgba?\(([^)]+)\)$/.exec(color);
    const parts = rgba[1].split(',').map((p) => Number(p.trim()));
    return [parts[0], parts[1], parts[2], parts[3] ?? 1];
  };
  const over = (top, bottom) => {
    const [r, g, b, a] = parse(top);
    const [R, G, B] = parse(bottom);
    return `#${[r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  };
  const lum = (color) => {
    const [r, g, b] = parse(color).map((v) => v / 255);
    const lin = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  const ratio = (fg, bg) => {
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  };

  for (const theme of themes.LESSON_THEMES) {
    test(`${theme.name}: text meets WCAG AA (4.5:1)`, () => {
      const c = theme.colors;
      const pairs = [
        ['body text on the sheet', c.ink, c.surface],
        ['secondary text on the sheet', c.inkSoft, c.surface],
        ['small labels on the sheet', c.inkMuted, c.surface],
        ['headings on the sheet', c.heading, c.surface],
        ['links and labels on the sheet', c.accent, c.surface],
        ['list markers on the sheet', c.accentMuted, c.surface],
        ['text on the page background', c.ink, c.paper],
        ['muted text on the page background', c.inkMuted, c.paper],
        ['objectives text', c.ink, c.objectivesBg],
        ['objective numbers', c.number, c.objectivesBg],
        ['objectives label', c.accent, c.objectivesBg],
        ['table header text', c.ink, c.tableHead],
        ['callout text', c.inkSoft, c.calloutBg],
        ['callout label', c.accent, c.calloutBg],
        ['boxed heading', c.heading, c.headingBox],
        ['bold term on its highlighter', c.ink, over(c.highlight, c.surface)],
        ['warning label', c.warning, c.warningBg],
        ['warning text', c.ink, c.warningBg],
        ['figure caption', c.inkMuted, c.figureBg],
      ];
      const failing = pairs.map(([what, fg, bg]) => [what, ratio(fg, bg)]).filter(([, r]) => r < 4.5);
      assert.deepEqual(failing.map(([what, r]) => `${what} ${r.toFixed(2)}`), []);
    });
  }
});
