import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isoOf, parseISO, addDays, diffDays, isDone, doneOn, cardSpan, cardsByDay,
  listCounts, labelCounts, dueBuckets, weekBuckets, findCard,
} from '../src/board/viewdata.js';

test('date helpers survive month, year and leap boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(diffDays('2026-01-31', '2026-01-01'), 30);
  assert.equal(diffDays('2027-01-01', '2026-12-25'), 7);
  assert.equal(isoOf(parseISO('2026-07-04')), '2026-07-04');
  assert.equal(parseISO('2026-07-04').getMonth(), 6);
});

test('a card is completed by done or by dueComplete', () => {
  assert.equal(isDone({ done: true }), false === false);
  assert.equal(isDone({ done: true }), true);
  assert.equal(isDone({ dueComplete: true }), true);
  assert.equal(isDone({}), false);
  assert.equal(isDone(null), false);
});

test('completion date prefers completedAt, then due, then createdAt', () => {
  assert.equal(doneOn({ completedAt: '2026-12-20T10:00:00Z', due: '2026-12-01', createdAt: '2026-11-01' }), '2026-12-20T10:00:00Z');
  assert.equal(doneOn({ due: '2026-12-01', createdAt: '2026-11-01' }), '2026-12-01');
  assert.equal(doneOn({ createdAt: '2026-11-01' }), '2026-11-01');
});

test('timeline spans: due-only is one day, reversed dates are swapped, no dates is null', () => {
  assert.deepEqual(cardSpan({ due: '2026-12-10' }), { start: '2026-12-10', due: '2026-12-10' });
  assert.deepEqual(cardSpan({ start: '2026-12-01', due: '2026-12-05' }), { start: '2026-12-01', due: '2026-12-05' });
  assert.deepEqual(cardSpan({ start: '2026-12-09', due: '2026-12-02' }), { start: '2026-12-02', due: '2026-12-09' });
  assert.equal(cardSpan({ title: 'x' }), null);
  assert.equal(cardSpan({ start: '2026-12-01' }).start, '2026-12-01');
});

test('calendar buckets cards by due date and sorts them', () => {
  const map = cardsByDay([
    { card: { id: 'b', title: 'ب', due: '2026-12-10' } },
    { card: { id: 'a', title: 'أ', due: '2026-12-10' } },
    { card: { id: 'c', title: 'c', due: null } },
  ]);
  assert.equal(map.size, 1);
  assert.equal(map.get('2026-12-10').length, 2);
  assert.equal(map.get('2026-12-10')[0].card.id, 'a');
});

test('per-list counts respect the active filter', () => {
  const board = {
    lists: [
      { id: 'l1', name: 'To do', color: '#111', cards: [{ id: 'c1' }, { id: 'c2', done: true }, { id: 'c3' }] },
      { id: 'l2', name: 'Done', color: '#222', cards: [{ id: 'c4', done: true }] },
    ],
  };
  const all = listCounts(board);
  assert.deepEqual(all.map((x) => x.total), [3, 1]);
  assert.deepEqual(all.map((x) => x.done), [1, 1]);
  const filtered = listCounts(board, (c) => c.id !== 'c3');
  assert.deepEqual(filtered.map((x) => x.total), [2, 1]);
});

test('per-label counts add up and count unlabelled cards separately', () => {
  const board = {
    labels: [
      { id: 'lb1', name: { ar: 'عاجل', en: 'Urgent' }, color: '#f00' },
      { id: 'lb2', name: { ar: 'شغل', en: 'Work' }, color: '#00f' },
    ],
    lists: [{ id: 'l1', name: 'L', cards: [
      { id: 'c1', labelIds: ['lb1', 'lb2'] },
      { id: 'c2', labelIds: ['lb1'], done: true },
      { id: 'c3', labelIds: [] },
    ] }],
  };
  const { labels, none } = labelCounts(board, 'en');
  assert.deepEqual(labels.map((x) => x.total), [2, 1]);
  assert.deepEqual(labels.map((x) => x.done), [1, 0]);
  assert.equal(labels[0].name, 'Urgent');
  assert.equal(none, 1);
});

test('due soon covers today through six days out; overdue is strictly before today', () => {
  const today = '2026-12-31';
  const items = [
    { card: { id: 'today', due: '2026-12-31' } },
    { card: { id: 'plus6', due: '2027-01-06' } },
    { card: { id: 'plus7', due: '2027-01-07' } },
    { card: { id: 'late', due: '2026-12-24' } },
    { card: { id: 'lateDone', due: '2026-12-20', done: true } },
    { card: { id: 'nodate' } },
  ];
  const { soon, overdue } = dueBuckets(items, today, 7);
  assert.deepEqual(soon.map((x) => x.card.id), ['today', 'plus6']);
  assert.deepEqual(overdue.map((x) => x.card.id), ['late']);
});

test('weekly completions land in the right Sunday-start bucket', () => {
  const today = '2026-12-31'; // Thursday
  const cards = [
    { id: 'a', done: true, completedAt: '2026-12-30T09:00:00Z' },
    { id: 'b', done: true, completedAt: '2026-12-17T09:00:00Z' },
    { id: 'c', dueComplete: true, due: '2026-12-20' },
    { id: 'd', done: true, due: '2026-06-01' },
    { id: 'e' },
  ];
  const weeks = weekBuckets(cards, today, 8);
  assert.equal(weeks.length, 8);
  assert.equal(weeks[7].from, '2026-12-27');
  assert.equal(weeks[7].n, 1);          // a
  assert.equal(weeks[5].n, 1);          // c (due date fallback)
  assert.equal(weeks[6].n, 1);          // b
  assert.equal(weeks.reduce((n, w) => n + w.n, 0), 3); // d is older than 8 weeks, e is open
});

test('findCard looks a card up across boards and lists', () => {
  const doc = { boards: [{ lists: [{ cards: [{ id: 'c1' }, { id: 'c2', title: 'hit' }] }] }] };
  assert.equal(findCard(doc, 'c2').title, 'hit');
  assert.equal(findCard(doc, 'nope'), null);
});
