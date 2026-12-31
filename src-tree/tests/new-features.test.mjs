import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAutomations, conditionOk, dueValue, triggerMatches } from '../src/shared/butler.js';
import { cardsToCSV, csvToCards, parseCSV } from '../src/shared/csv.js';
import { parseICS, parseICSDate } from '../src/shared/icsimport.js';
import { reminderAt, collectDueReminders, dueDateTime, normalizeReminder } from '../src/shared/notify.js';
import { hashDoc, shouldSnapshot, pickWinner, stripSecrets, docStats } from '../src/shared/backup.js';

const card = (extra = {}) => ({ id: 'c1', title: 'Card', labelIds: [], memberIds: [], checklist: [], checklists: [], comments: [], ...extra });
const board = (extra = {}) => ({
  id: 'b1',
  labels: [{ id: 'lb1', name: { ar: 'عاجل', en: 'Urgent' } }, { id: 'lb2', name: { ar: 'شغل', en: 'Work' } }],
  members: [{ id: 'm1', name: { ar: 'محمود', en: 'Mahmoud' }, initials: 'م' }],
  lists: [
    { id: 'l1', name: 'To do', cards: [card()] },
    { id: 'l2', name: 'Done', cards: [] },
  ],
  ...extra,
});

test('butler: conditions match the card state', () => {
  const c = card({ labelIds: ['lb1'], due: '2026-01-01', done: false });
  assert.equal(conditionOk(c, 'l1', { field: 'label', op: 'is', value: 'lb1' }), true);
  assert.equal(conditionOk(c, 'l1', { field: 'label', op: 'isNot', value: 'lb1' }), false);
  assert.equal(conditionOk(c, 'l1', { field: 'list', op: 'is', value: 'l2' }), false);
  assert.equal(conditionOk(c, 'l1', { field: 'due', op: 'is', value: 'overdue' }, '2026-02-01'), true);
  assert.equal(conditionOk(c, 'l1', { field: 'done', op: 'is', value: true }), false);
  assert.equal(conditionOk(c, 'l1', { field: 'title', op: 'is', value: 'ard' }), true);
});

test('butler: a rule runs several actions and logs once', () => {
  const b = board({
    automations: [{
      id: 'r1', name: 'Urgent', enabled: true,
      trigger: { type: 'cardAdded', listId: 'l1' },
      conditions: [],
      actions: [
        { type: 'addLabel', value: 'lb1' },
        { type: 'setDue', value: 'today' },
        { type: 'moveToList', value: 'l2' },
        { type: 'addChecklist', value: 'follow up' },
      ],
    }],
  });
  const log = applyAutomations(b, { type: 'cardAdded', card: b.lists[0].cards[0], listId: 'l1' }, '2026-05-05T10:00:00.000Z');
  assert.equal(log.length, 1);
  assert.equal(b.lists[0].cards.length, 0);
  const moved = b.lists[1].cards[0];
  assert.deepEqual(moved.labelIds, ['lb1']);
  assert.equal(moved.due, '2026-05-05');
  assert.equal(moved.checklist.length, 1);
  assert.equal(b.automationLog.length, 1);
  assert.equal(log[0].acts.length, 4);
});

test('butler: disabled rules and failed conditions do not run', () => {
  const b = board({
    automations: [
      { id: 'r1', enabled: false, trigger: { type: 'cardAdded' }, conditions: [], actions: [{ type: 'markDone' }] },
      { id: 'r2', enabled: true, trigger: { type: 'cardAdded' }, conditions: [{ field: 'label', op: 'is', value: 'lb2' }], actions: [{ type: 'markDone' }] },
    ],
  });
  const log = applyAutomations(b, { type: 'cardAdded', card: b.lists[0].cards[0], listId: 'l1' });
  assert.equal(log.length, 0);
  assert.equal(b.lists[0].cards[0].done, undefined);
});

test('butler: due helpers and trigger filters', () => {
  assert.equal(dueValue('today', '2026-07-04'), '2026-07-04');
  assert.equal(dueValue('+3', '2026-07-04'), '2026-07-07');
  assert.equal(dueValue('clear'), null);
  const rule = { enabled: true, trigger: { type: 'cardAdded', listId: 'l1' }, conditions: [] };
  assert.equal(triggerMatches(board(), rule, { type: 'cardAdded', listId: 'l1', card: card() }), true);
  assert.equal(triggerMatches(board(), rule, { type: 'cardAdded', listId: 'l2', card: card() }), false);
  assert.equal(triggerMatches(board(), rule, { type: 'cardMoved', listId: 'l1', card: card() }), false);
});

test('csv: round trip keeps lists, labels, dates and checklists', () => {
  const b = board();
  b.lists[0].cards[0] = card({ title: 'عنوان, بفاصلة', desc: 'سطر\nجديد', labelIds: ['lb1'], due: '2026-09-09', done: true, checklist: [{ id: 'k1', text: 'خطوة', done: true }] });
  const csv = cardsToCSV(b, 'ar');
  const back = csvToCards(csv, b);
  assert.equal(back.cards.length, 1);
  assert.equal(back.cards[0].card.title, 'عنوان, بفاصلة');
  assert.equal(back.cards[0].card.desc, 'سطر\nجديد');
  assert.equal(back.cards[0].listName, 'To do');
  assert.deepEqual(back.cards[0].card.labelIds, ['lb1']);
  assert.equal(back.cards[0].card.due, '2026-09-09');
  assert.equal(back.cards[0].card.done, true);
  assert.equal(back.cards[0].card.checklist[0].done, true);
});

test('csv: parser handles quotes and blank rows', () => {
  const rows = parseCSV('a,b\n"x, y","line1\nline2"\n\n');
  assert.equal(rows.length, 2);
  assert.equal(rows[1][0], 'x, y');
  assert.equal(rows[1][1], 'line1\nline2');
});

test('ics: all-day and timed events parse', () => {
  assert.deepEqual(parseICSDate('20270102', 'VALUE=DATE'), { iso: '2027-01-02', time: null, utc: false, allDay: true });
  assert.deepEqual(parseICSDate('20270103T120000Z'), { iso: '2027-01-03', time: '12:00', utc: true, allDay: false });
  const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:1', 'SUMMARY:Meeting\\, room 2', 'DTSTART;VALUE=DATE:20270102', 'END:VEVENT',
    'BEGIN:VEVENT', 'SUMMARY:Lunch', 'DTSTART:20270103T120000Z', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const events = parseICS(ics);
  assert.equal(events.length, 2);
  assert.equal(events[0].summary, 'Meeting, room 2');
  assert.equal(events[0].start.iso, '2027-01-02');
  assert.equal(events[1].start.time, '12:00');
});

test('reminders: offsets, explicit times and due collection', () => {
  const c = card({ due: '2026-06-10', dueTime: '18:00', reminder: { kind: 'offset', offset: '1h' } });
  const hhmm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  assert.equal(hhmm(dueDateTime(c)), '18:00');
  assert.equal(hhmm(reminderAt(c)), '17:00');
  assert.equal(hhmm(reminderAt(card({ due: '2026-06-10', reminder: '1d' }))), '09:00');
  const explicit = card({ reminder: { kind: 'at', at: '2026-06-10T08:30:00' } });
  assert.equal(hhmm(reminderAt(explicit)), '08:30');
  assert.equal(normalizeReminder('2d').offset, '2d');
  const b = board();
  b.lists[0].cards[0] = card({ due: '2026-06-10', dueTime: '10:00', reminder: { kind: 'offset', offset: 'at' } });
  const due = collectDueReminders([b], new Date('2026-06-10T10:05:00'), new Set());
  assert.equal(due.length, 1);
  const fired = new Set([due[0].key]);
  assert.equal(collectDueReminders([b], new Date('2026-06-10T10:05:00'), fired).length, 0);
});

test('backup: hashes, snapshot decisions and conflict rule', () => {
  const doc = { boards: [{ lists: [{ cards: [{}, {}] }] }], updatedAt: '2026-01-01T00:00:00.000Z' };
  assert.equal(hashDoc(doc), hashDoc(JSON.parse(JSON.stringify(doc))));
  assert.equal(docStats(doc).cards, 2);
  assert.equal(shouldSnapshot(null, doc, 'edit', '2026-01-01T10:00:00Z'), true);
  const latest = { hash: hashDoc(doc), kind: 'edit', at: '2026-01-01T09:00:00Z' };
  assert.equal(shouldSnapshot(latest, doc, 'edit', '2026-01-01T10:00:00Z'), false);
  assert.equal(shouldSnapshot({ ...latest, kind: 'daily' }, { ...doc, updatedAt: '2026-01-02' }, 'daily', '2026-01-01T11:00:00Z'), false);
  const newer = { updatedAt: '2026-02-01T00:00:00.000Z' };
  assert.equal(pickWinner(doc, newer).winner, 'remote');
  assert.equal(pickWinner(doc, { updatedAt: '2025-01-01T00:00:00.000Z' }).winner, 'local');
  const stripped = stripSecrets({ settings: { sync: { token: 'secret', gistId: 'g1' } } });
  assert.equal(stripped.settings.sync.token, undefined);
  assert.equal(stripped.settings.sync.gistId, 'g1');
});
