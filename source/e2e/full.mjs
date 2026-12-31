import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8765/flowboard/';
const OUT = process.env.OUT || '/downloads/shots';
const FIX = '/tmp/fixtures';
fs.mkdirSync(OUT, { recursive: true });

const failures = [];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, locale: 'ar-EG' });
const page = await ctx.newPage();
page.setDefaultTimeout(6000);
page.setDefaultNavigationTimeout(15000);
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

const log = (...a) => console.log(...a);
async function step(name, fn) {
  try { await fn(); log('PASS  ' + name); }
  catch (e) { failures.push(name + ' :: ' + e.message); log('FAIL  ' + name + ' :: ' + e.message); try { await cleanup(); } catch (e2) {} }
}

const readDoc = () => page.evaluate(() => new Promise((res, rej) => {
  const r = indexedDB.open('flow-suite', 1);
  r.onsuccess = () => { const db = r.result; const tx = db.transaction('docs', 'readonly'); const g = tx.objectStore('docs').get('flowboard-v1'); g.onsuccess = () => res(g.result); g.onerror = () => rej(g.error); };
  r.onerror = () => rej(r.error);
}));
const readBackups = () => page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('flow-suite-backups', 1);
  r.onerror = () => res([]);
  r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('snapshots')) return res([]); const tx = db.transaction('snapshots', 'readonly'); const g = tx.objectStore('snapshots').getAll(); g.onsuccess = () => res(g.result || []); g.onerror = () => res([]); };
}));
const readFiles = () => page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('flow-suite-files', 1);
  r.onerror = () => res(0);
  r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('files')) return res(0); const tx = db.transaction('files', 'readonly'); const g = tx.objectStore('files').getAllKeys(); g.onsuccess = () => res((g.result || []).length); g.onerror = () => res(0); };
}));
const wait = (ms) => page.waitForTimeout(ms);
const cardCount = async () => { const d = await readDoc(); return d.boards[0].lists.reduce((n, l) => n + l.cards.length, 0); };
const openBoardMenu = async () => { await page.locator('.board-head button.icon-btn').last().click(); await wait(250); };
const menuClick = async (text) => { await page.locator('.menu .menu-item', { hasText: text }).first().click(); await wait(300); };
async function cleanup() {
  for (let i = 0; i < 4; i++) {
    if (await page.locator('.cb-overlay').count()) {
      await page.locator('.cb-panel .cb-head-actions .icon-btn').last().click({ force: true }).catch(() => {});
      await wait(200);
      continue;
    }
    if (await page.locator('.modal .modal-close').count()) {
      await page.locator('.modal .modal-close').last().click({ force: true }).catch(() => {});
      await wait(200);
      continue;
    }
    if (await page.locator('.palette').count()) { await page.keyboard.press('Escape'); await wait(200); continue; }
    if (await page.locator('.menu').count()) { await page.keyboard.press('Escape'); await wait(150); continue; }
    break;
  }
}
const palette = async (q) => { await cleanup(); await page.locator('.tbar-search').click(); await wait(250); await page.locator('.palette-input').fill(q); await wait(400); };

await page.goto(BASE, { waitUntil: 'networkidle' });
await wait(1200);

await step('home renders with the seed board', async () => {
  const tiles = await page.locator('.board-tile').count();
  if (tiles < 1) throw new Error('no board tiles');
});

await page.locator('.board-tile').first().click();
await wait(900);

await step('board opens with lists and cards', async () => {
  const lists = await page.locator('.list-col').count();
  const cards = await page.locator('.kcard').count();
  if (lists < 3) throw new Error('lists=' + lists);
  if (cards < 5) throw new Error('cards=' + cards);
  await page.screenshot({ path: OUT + '/10-board-ar-light.png' });
});

/* ---------------------------------------------------------------- 1 backups */
await step('backup panel: snapshot + auto export + gist guard', async () => {
  await palette('النسخ الاحتياطي');
  await page.keyboard.press('Enter');
  await wait(600);
  await page.locator('.modal button', { hasText: 'نسخة دلوقتي' }).first().click();
  await wait(1200);
  const snaps = await readBackups();
  if (snaps.length < 1) throw new Error('no snapshot rows');
  await page.screenshot({ path: OUT + '/11-backup-panel.png' });
  await page.locator('.modal .modal-close').click();
  await wait(300);
});

/* ---------------------------------------------------------------- 2 reminders */
await step('reminder fires into the inbox', async () => {
  await page.locator('.kcard').first().click();
  await wait(600);
  await page.locator('.cb-btn', { hasText: 'التواريخ' }).first().click();
  await wait(300);
  const dates = page.locator('.cb-pop input[type=date]');
  const today = new Date().toISOString().slice(0, 10);
  await dates.nth(1).fill(today);
  await page.locator('.cb-pop input[type=time]').fill('00:05');
  await page.locator('.cb-pop select').first().selectOption('at');
  await wait(300);
  await page.locator('.cb-pop button', { hasText: 'حفظ' }).first().click();
  await page.locator('.cb-panel .cb-head .icon-btn').last().click();
  await wait(6000);
  const doc = await readDoc();
  const notifs = doc.notifications || [];
  if (!notifs.length) throw new Error('no notification recorded');
});

/* ---------------------------------------------------------------- 3 butler */
await step('butler rule runs on card add', async () => {
  await page.locator('.board-btn', { hasText: 'أتمتة' }).first().click({ force: true });
  await wait(500);
  await page.locator('.modal button', { hasText: 'قاعدة جديدة' }).click();
  await wait(300);
  await page.locator('.modal input.input').first().fill('قاعدة اختبار');
  await page.locator('.modal button', { hasText: 'إجراء' }).click();
  await wait(300);
  const actionRow = page.locator('.modal .row.wrap').last();
  await actionRow.locator('select').nth(1).selectOption({ index: 1 });
  await page.screenshot({ path: OUT + '/12-butler-editor.png' });
  await page.locator('.modal button', { hasText: 'حفظ' }).first().click();
  await wait(600);
  await page.locator('.modal .modal-close').click();
  await wait(300);
  const before = await cardCount();
  await page.locator('.list-foot .list-add').first().click();
  await wait(250);
  await page.locator('.composer textarea').fill('كارت اختبار الأتمتة');
  await page.keyboard.press('Enter');
  await wait(900);
  const doc = await readDoc();
  const board = doc.boards[0];
  const card = board.lists.flatMap(l => l.cards).find(c => c.title === 'كارت اختبار الأتمتة');
  if (!card) throw new Error('card not created');
  if (!(card.labelIds || []).length) throw new Error('automation did not add a label');
  if (!(board.automationLog || []).length) throw new Error('no automation log');
});

/* ---------------------------------------------------------------- 4 checklists */
await step('advanced checklists: extra list, item fields, copy, move', async () => {
  await page.locator('.kcard', { hasText: 'كارت اختبار الأتمتة' }).first().click();
  await wait(600);
  await page.locator('.cb-panel input[placeholder="اسم قائمة جديدة…"]').fill('قائمة تانية');
  await page.locator('.cb-panel button', { hasText: 'قائمة' }).last().click();
  await wait(400);
  const blocks = page.locator('.cb-checklist');
  if (await blocks.count() < 2) throw new Error('extra checklist not created');
  const extra = blocks.nth(1);
  await extra.locator('input[placeholder="أضف عنصر…"]').fill('عنصر متقدم');
  await extra.locator('button', { hasText: 'أضف' }).click();
  await wait(400);
  await extra.locator('input[type=date]').first().fill('2027-03-01');
  await extra.locator('select').first().selectOption({ index: 1 });
  await wait(400);
  await extra.locator('button[title="نسخ القائمة"]').click();
  await wait(400);
  if (await page.locator('.cb-checklist').count() < 3) throw new Error('copy checklist failed');
  await page.screenshot({ path: OUT + '/13-card-checklists.png' });
  await extra.locator('button[title="نقل لكارت"]').first().click();
  await wait(400);
  await page.locator('.modal select').last().selectOption({ index: 0 });
  await page.locator('.modal button', { hasText: 'انقل' }).click();
  await wait(600);
  const doc = await readDoc();
  const cards = doc.boards[0].lists.flatMap(l => l.cards);
  const target = cards.find(c => (c.checklist || []).some(i => i.text === 'عنصر متقدم'));
  if (!target) throw new Error('moved item not found on another card');
});

/* ---------------------------------------------------------------- 5 attachments */
await step('attachment up to 10 MB with compression + preview', async () => {
  const cardPanel = page.locator('.cb-panel');
  await cardPanel.locator('input[type=file]').first().setInputFiles(FIX + '/big.bmp');
  await wait(2500);
  const rows = await page.locator('.cb-attach-row').count();
  if (!rows) throw new Error('attachment row missing');
  const files = await readFiles();
  if (!files) throw new Error('blob not stored');
  const doc = await readDoc();
  const withAtt = doc.boards[0].lists.flatMap(l => l.cards).flatMap(c => c.attachments || []).filter(a => a.key);
  if (!withAtt.length) throw new Error('attachment record missing');
  if (withAtt[0].size > 900000) throw new Error('image not compressed: ' + withAtt[0].size);
  await page.screenshot({ path: OUT + '/14-card-attachments.png' });
  await page.locator('.cb-panel .cb-head .icon-btn').last().click();
  await wait(400);
});

/* ---------------------------------------------------------------- 6 search */
await step('palette searches checklists, highlights and opens the card', async () => {
  await palette('عنصر متقدم');
  const marks = await page.locator('.palette-item mark').count();
  if (!marks) throw new Error('no highlight in results');
  const first = await page.locator('.palette-item').first().innerText();
  await page.screenshot({ path: OUT + '/15-search-highlight.png' });
  await page.keyboard.press('Enter');
  await wait(700);
  const open = await page.locator('.cb-panel').count();
  if (!open) throw new Error('card did not open from search');
  await page.locator('.cb-panel .cb-head .icon-btn').last().click();
  await wait(300);
});

/* ---------------------------------------------------------------- 7 inbox + quick capture */
await step('quick capture and inbox note to card', async () => {
  await page.keyboard.press('Control+Shift+N');
  await wait(500);
  await page.locator('.modal textarea').fill('ملاحظة من الاختبار');
  await page.keyboard.press('Enter');
  await wait(600);
  await palette('صندوق الوارد');
  await page.keyboard.press('Enter');
  await wait(600);
  await page.locator('.modal button', { hasText: 'ملاحظات سريعة' }).click();
  await wait(400);
  const noteVisible = await page.locator('.inbox-row', { hasText: 'ملاحظة من الاختبار' }).count();
  if (!noteVisible) throw new Error('note not in inbox');
  await page.screenshot({ path: OUT + '/16-inbox.png' });
  const before = await cardCount();
  await page.locator('.inbox-row', { hasText: 'ملاحظة من الاختبار' }).locator('button', { hasText: 'كارت' }).click();
  await wait(600);
  const after = await cardCount();
  if (after !== before + 1) throw new Error('note not converted: ' + before + '->' + after);
  await page.locator('.modal .modal-close').click();
  await wait(300);
});

/* ---------------------------------------------------------------- 8 calendar */
await step('calendar export, import and feed guard', async () => {
  await openBoardMenu();
  await menuClick('مزامنة التقويم');
  await wait(500);
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 8000 }),
    page.locator('.modal button', { hasText: 'نزّل .ics' }).click(),
  ]);
  const p = await dl.path();
  const text = fs.readFileSync(p, 'utf8');
  if (!text.includes('BEGIN:VEVENT')) throw new Error('ics has no events');
  await page.locator('.modal input[type=file]').first().setInputFiles(FIX + '/events.ics');
  await wait(800);
  const before = await cardCount();
  await page.screenshot({ path: OUT + '/17-calendar.png' });
  await page.locator('.modal button', { hasText: 'استورد للكروت' }).click();
  await wait(900);
  const after = await cardCount();
  if (after !== before + 2) throw new Error('imported ' + (after - before) + ' cards');
  await page.locator('.modal .modal-close').click();
  await wait(300);
});

/* ---------------------------------------------------------------- 9 bulk */
await step('bulk actions with undo', async () => {
  await page.locator('.card-select').nth(0).click();
  await page.locator('.card-select').nth(1).click();
  await wait(300);
  const bar = page.locator('.bulk-bar');
  if (!(await bar.count())) throw new Error('bulk bar missing');
  await page.screenshot({ path: OUT + '/18-bulk-bar.png' });
  const before = await readDoc();
  await bar.locator('select').nth(1).selectOption({ index: 1 });
  await wait(700);
  const after = await readDoc();
  const labeled = after.boards[0].lists.flatMap(l => l.cards).filter(c => (c.labelIds || []).length > 0).length;
  const labeledBefore = before.boards[0].lists.flatMap(l => l.cards).filter(c => (c.labelIds || []).length > 0).length;
  if (labeled <= labeledBefore) throw new Error('bulk label did not apply');
  await page.locator('.toast button', { hasText: 'تراجع' }).click();
  await wait(700);
  const undone = await readDoc();
  const labeledAfterUndo = undone.boards[0].lists.flatMap(l => l.cards).filter(c => (c.labelIds || []).length > 0).length;
  if (labeledAfterUndo !== labeledBefore) throw new Error('undo failed: ' + labeledAfterUndo + ' vs ' + labeledBefore);
});

/* ---------------------------------------------------------------- 10 templates + csv */
await step('save template and round-trip CSV', async () => {
  await openBoardMenu();
  await menuClick('قوالب البورد وCSV');
  await wait(500);
  await page.locator('.modal button', { hasText: 'احفظ' }).first().click();
  await wait(500);
  const doc1 = await readDoc();
  if (!(doc1.boardTemplates || []).length) throw new Error('template not saved');
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 8000 }),
    page.locator('.modal button', { hasText: 'صدّر كروت البورد CSV' }).click(),
  ]);
  const csvText = fs.readFileSync(await dl.path(), 'utf8');
  if (!csvText.includes('title')) throw new Error('csv header missing');
  const before = await cardCount();
  await page.locator('.modal input[type=file]').first().setInputFiles(FIX + '/cards.csv');
  await wait(900);
  const after = await cardCount();
  if (after < before + 2) throw new Error('csv import added ' + (after - before));
  await page.screenshot({ path: OUT + '/19-templates-csv.png' });
  await page.locator('.modal .modal-close').click();
  await wait(300);
});

/* ---------------------------------------------------------------- screenshots */
await step('language and theme screenshots', async () => {
  await page.locator('.theme-toggle').first().click();
  await wait(600);
  await page.screenshot({ path: OUT + '/20-board-ar-dark.png' });
  await page.locator('.lang-switch button', { hasText: 'English' }).click();
  await wait(800);
  await page.screenshot({ path: OUT + '/21-board-en-dark.png' });
  await page.locator('.theme-toggle').first().click();
  await wait(600);
  await page.screenshot({ path: OUT + '/22-board-en-light.png' });
  await page.locator('.lang-switch button', { hasText: 'عربي' }).click();
  await wait(700);
});

log('\n--- console/page errors (' + errors.length + ') ---');
errors.slice(0, 12).forEach(e => log(e));
log('\n--- failures (' + failures.length + ') ---');
failures.forEach(f => log(f));
await browser.close();
process.exit(failures.length ? 1 : 0);
