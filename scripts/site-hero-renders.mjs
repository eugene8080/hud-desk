// Local before/after page renders of the hero at 1280 and 360 CSS px (Playwright).
// Usage: node scripts/site-hero-renders.mjs [before|after]
import { mkdir, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const label = process.argv[2] === 'before' ? 'before' : 'after';
const out = join('.local', 'site-hero-renders', label);
const base = process.env.SITE_HERO_URL || 'http://127.0.0.1:8805/';
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
for (const { name, width, height, mobile } of [
  { name: 'hero-1280.png', width: 1280, height: 900, mobile: false },
  { name: 'hero-360.png', width: 360, height: 740, mobile: true },
]) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
  });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  // Pause the hero rotator on the Messaging slide (index 3) for the readability check.
  await page.evaluate(() => {
    const root = document.querySelector('.hero-rotator');
    const pause = root?.querySelector('.play');
    if (pause && pause.textContent === 'Pause') pause.click();
    const dots = [...(root?.querySelectorAll('.dot') || [])];
    if (dots[3]) dots[3].click();
  });
  await page.waitForTimeout(400);
  const metrics = await page.evaluate(() => {
    const img = document.querySelector('.hero-rotator .slide.is-active img') || document.querySelector('.hero-rotator img');
    const r = img.getBoundingClientRect();
    return {
      w: Math.round(r.width), h: Math.round(r.height),
      naturalW: img.naturalWidth, rendering: getComputedStyle(img).imageRendering,
      maxWidth: getComputedStyle(img).maxWidth, widthCSS: getComputedStyle(img).width,
    };
  });
  const path = join(out, name);
  await page.screenshot({ path, fullPage: false });
  console.log(name, metrics);
  await page.close();
}
await browser.close();
console.log('wrote', out);
