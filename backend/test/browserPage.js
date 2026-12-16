/**
 * Builds a small React page from the real frontend components and opens it in
 * headless Chrome, for tests of what students tap. No server is needed.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

export const FRONTEND = fs.realpathSync.native(path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
export const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));

/** source is the entry module; imports from the app start with '../../../src/'. */
export async function openPage(name, source, sheets = []) {
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, `${name}-entry.jsx`);
  fs.writeFileSync(entry, source);
  const out = path.join(os.tmpdir(), `agricore-${name}-${process.pid}.js`);
  await build({
    input: entry,
    platform: 'browser',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '""', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'iife', codeSplitting: false },
  });
  const script = fs.readFileSync(out, 'utf8');
  fs.rmSync(out, { force: true });
  const styles = sheets.map((file) => `<style>${fs.readFileSync(path.join(FRONTEND, 'src', file), 'utf8')}</style>`).join('\n');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${styles}<style>body { margin: 0; padding: 0 16px; }</style></head><body><div id="root"></div><script>${script.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  return {
    browser,
    async tab({ width = 360, reduced = false } = {}) {
      const tab = await browser.newPage();
      await tab.setViewport({ width, height: 800 });
      await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }]);
      await tab.setContent(html, { waitUntil: 'domcontentloaded' });
      return tab;
    },
  };
}
