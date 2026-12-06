/**
 * Renders the approval email with sample data, to look at it before it is
 * sent to anyone:
 *
 *   npm run email:preview                 (from backend/)
 *
 * Writes to backend/email-preview/ (never committed):
 *   approval.html, approval.txt           the email as it is sent
 *   approval-600.png, approval-375.png    screenshots, desktop and phone width
 *   approval-dark.png                     a dark colour scheme
 *   approval-dark-forced.png              colours inverted the way some mail apps do
 *   approval-no-images.png                images blocked
 *
 * The screenshots need Chrome (CHROME_PATH, or the usual install places).
 * The logo images are read from frontend/public, so this works before they are
 * deployed. Nothing is sent and the database is not used.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { approvalEmail } from '../mail/approvalEmail.js';
import { siteUrlFrom } from '../mail/layout.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../email-preview');
const publicDir = path.resolve(here, '../../frontend/public');
fs.mkdirSync(out, { recursive: true });

const siteUrl = siteUrlFrom();
const mail = approvalEmail({ firstName: 'Rosa', instructorName: 'Prof. Ana Reyes', sectionName: 'BSA 1-A', siteUrl });
fs.writeFileSync(path.join(out, 'approval.html'), mail.html);
fs.writeFileSync(path.join(out, 'approval.txt'), `Subject: ${mail.subject}\n\n${mail.text}\n`);
console.log(`Subject: ${mail.subject}`);
console.log(`HTML: ${(Buffer.byteLength(mail.html) / 1024).toFixed(1)} KB, written to email-preview/approval.html and approval.txt`);

const chrome = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && fs.existsSync(p));
let puppeteer = null;
try {
  puppeteer = createRequire(path.resolve(here, '../../frontend/package.json'))('puppeteer-core');
} catch {
  puppeteer = null;
}
if (!chrome || !puppeteer) {
  console.log('No screenshots: Chrome or puppeteer-core (frontend dev dependency) was not found. Open approval.html in a browser instead.');
  process.exit(0);
}

const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
const shots = [
  { name: 'approval-600.png', width: 640 },
  { name: 'approval-375.png', width: 375 },
  { name: 'approval-dark.png', width: 640, dark: true },
  { name: 'approval-dark-forced.png', width: 640, forced: true },
  { name: 'approval-no-images.png', width: 640, noImages: true },
];
try {
  for (const shot of shots) {
    const page = await browser.newPage();
    await page.setViewport({ width: shot.width, height: 900, deviceScaleFactor: 1 });
    if (shot.dark) await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const url = request.url();
      // The logos are answered from frontend/public; nothing else is fetched.
      if (url.startsWith(`${siteUrl}/images/email/`) && !shot.noImages) {
        const file = path.join(publicDir, 'images/email', path.basename(new URL(url).pathname));
        if (fs.existsSync(file)) return request.respond({ status: 200, contentType: 'image/png', body: fs.readFileSync(file) });
      }
      if (url.startsWith('data:') || url === 'about:blank') return request.continue();
      return request.abort();
    });
    await page.setContent(mail.html, { waitUntil: 'load' });
    if (shot.forced) {
      // Roughly what a mail app's forced dark mode does: invert, but keep pictures.
      await page.addStyleTag({ content: 'html { filter: invert(1) hue-rotate(180deg); background: #fff; } img { filter: invert(1) hue-rotate(180deg); }' });
    }
    await page.screenshot({ path: path.join(out, shot.name), fullPage: true });
    console.log(`Screenshot: email-preview/${shot.name}`);
    await page.close();
  }
} finally {
  await browser.close();
}
