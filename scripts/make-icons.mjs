// Renders the PNG app icons from the SVG sources. Run: npm run icons (needs Playwright).
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';

const { chromium } = createRequire(import.meta.url)('playwright');

const jobs = [
  // purpose "any": rounded square on transparent (Firefox, desktop installs, Chrome fallback).
  ['icons/setto.svg', 'icons/setto-192.png', 192],
  ['icons/setto.svg', 'icons/setto-512.png', 512],
  // purpose "maskable": full bleed, the launcher cuts its own shape (Android Chrome, Firefox).
  ['icons/setto-maskable.svg', 'icons/setto-maskable-192.png', 192],
  ['icons/setto-maskable.svg', 'icons/setto-maskable-512.png', 512],
  // iOS rounds the corners itself and shows transparency as black.
  ['icons/setto-maskable.svg', 'icons/setto-apple-touch-180.png', 180],
  ['icons/setto.svg', 'icons/setto-favicon-32.png', 32],
];
const browser = await chromium.launch();
const page = await browser.newPage();
async function render(src, size) {
  const svg = await readFile(src, 'utf8');
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{width:${size}px;height:${size}px;display:block}</style>${svg}`);
  return page.screenshot({ omitBackground: true });
}
for (const [src, out, size] of jobs) {
  await writeFile(out, await render(src, size));
  console.log('wrote', out);
}

await browser.close();
