import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:8765/flowboard/';
const OUT = process.env.OUT || '/downloads/shots';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ar-EG' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
console.log('title:', await page.title());
console.log('splash gone:', await page.locator('#splash').count() === 0);
console.log('lists:', await page.locator('.list-col').count());
console.log('cards:', await page.locator('.kcard').count());
await page.screenshot({ path: OUT + '/01-board.png' });
console.log('errors:', JSON.stringify(errors, null, 1));
await browser.close();
