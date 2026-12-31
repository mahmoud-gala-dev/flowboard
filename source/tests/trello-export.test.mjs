import test from 'node:test';
import assert from 'node:assert/strict';
import {
  labelName, cardLabelsForExport, boardLabelsForExport, trelloExportDoc,
} from '../src/shared/trello.js';

/* Fixture mirrors the shape the app stores: labels live on the board, cards
 * only carry labelIds. This is the case the old exporter got wrong. */
const LABELS = [
  { id: 'lb-urgent', name: { ar: 'عاجل', en: 'Urgent' }, color: '#d03535' },
  { id: 'lb-work', name: { ar: 'شغل', en: 'Work' }, color: '#1f6fd0' },
  { id: 'lb-personal', name: { ar: 'شخصي', en: 'Personal' }, color: '#0f9b8e' },
];

function makeDoc() {
  return {
    version: 1,
    boards: [
      {
        id: 'b-1',
        title: 'خطة الأسبوع',
        desc: 'بورد تجريبي',
        labels: LABELS.map((l) => ({ ...l })),
        lists: [
          {
            id: 'l-1',
            name: 'للتنفيذ',
            cards: [
              { id: 'c-1', title: 'مراجعة تقرير العميل', desc: '', due: '2026-12-31', labelIds: ['lb-work', 'lb-urgent'] },
              { id: 'c-2', title: 'حجز موعد dentist', desc: '', due: null, labelIds: ['lb-personal'] },
              { id: 'c-3', title: 'بدون ملصقات', desc: '', due: null, labelIds: [] },
            ],
          },
          {
            id: 'l-2',
            name: 'شغال عليه',
            cards: [
              { id: 'c-4', title: 'تحسين أداء صفحة المشروع', desc: 'بطيئة', due: null, labelIds: ['lb-work'] },
            ],
          },
        ],
      },
    ],
  };
}

test('exports one entry per board, list and card', () => {
  const out = trelloExportDoc(makeDoc(), 'ar');
  assert.equal(out.boards.length, 1);
  assert.equal(out.boards[0].lists.length, 2);
  assert.equal(out.boards[0].lists[0].cards.length, 3);
  assert.equal(out.boards[0].lists[1].cards.length, 1);
});

test('card labels are resolved from the board, not read off the card', () => {
  const out = trelloExportDoc(makeDoc(), 'ar');
  const card = out.boards[0].lists[0].cards[0];
  assert.deepEqual(card.labels, [
    { id: 'lb-work', name: 'شغل', color: '#1f6fd0' },
    { id: 'lb-urgent', name: 'عاجل', color: '#d03535' },
  ]);
});

test('label names follow the active language', () => {
  const ar = trelloExportDoc(makeDoc(), 'ar');
  const en = trelloExportDoc(makeDoc(), 'en');
  assert.equal(ar.boards[0].lists[0].cards[1].labels[0].name, 'شخصي');
  assert.equal(en.boards[0].lists[0].cards[1].labels[0].name, 'Personal');
});

test('every labeled card in the fixture keeps its labels', () => {
  const out = trelloExportDoc(makeDoc(), 'ar');
  const cards = out.boards[0].lists.flatMap((l) => l.cards);
  const withLabels = cards.filter((c) => c.labels.length > 0);
  assert.equal(withLabels.length, 3);
  assert.deepEqual(cards.map((c) => c.labels.length), [2, 1, 0, 1]);
});

test('a card with no labelIds exports an empty labels array', () => {
  const out = trelloExportDoc(makeDoc(), 'ar');
  assert.deepEqual(out.boards[0].lists[0].cards[2].labels, []);
});

test('unknown label ids are dropped instead of exporting nulls', () => {
  const doc = makeDoc();
  doc.boards[0].lists[0].cards[0].labelIds = ['lb-work', 'lb-missing'];
  const out = trelloExportDoc(doc, 'ar');
  assert.deepEqual(out.boards[0].lists[0].cards[0].labels.map((l) => l.id), ['lb-work']);
});

test('duplicate label ids appear once', () => {
  const doc = makeDoc();
  doc.boards[0].lists[0].cards[1].labelIds = ['lb-work', 'lb-work', 'lb-work'];
  const out = trelloExportDoc(doc, 'ar');
  assert.equal(out.boards[0].lists[0].cards[1].labels.length, 1);
});

test('board labels are exported so card label ids are self-describing', () => {
  const out = trelloExportDoc(makeDoc(), 'en');
  assert.deepEqual(out.boards[0].labels, [
    { id: 'lb-urgent', name: 'Urgent', color: '#d03535' },
    { id: 'lb-work', name: 'Work', color: '#1f6fd0' },
    { id: 'lb-personal', name: 'Personal', color: '#0f9b8e' },
  ]);
});

test('label with a plain string name (imported label) still exports', () => {
  const board = { labels: [{ id: 'lb-x', name: 'Imported', color: '#0079BF' }] };
  const card = { title: 'x', labelIds: ['lb-x'] };
  assert.deepEqual(cardLabelsForExport(board, card, 'ar'), [
    { id: 'lb-x', name: 'Imported', color: '#0079BF' },
  ]);
});

test('label name falls back when the language is missing', () => {
  assert.equal(labelName({ name: { ar: 'عاجل' } }, 'en'), 'عاجل');
  assert.equal(labelName({ name: { en: 'Urgent' } }, 'ar'), 'Urgent');
  assert.equal(labelName({ name: {} }, 'ar'), '');
});

test('label name handles title-shaped and empty labels', () => {
  assert.equal(labelName({ title: 'Legacy' }, 'ar'), 'Legacy');
  assert.equal(labelName(null, 'ar'), '');
  assert.equal(labelName({}, 'ar'), '');
});

test('missing label colour exports null rather than undefined', () => {
  const board = { labels: [{ id: 'lb-x', name: { ar: 'س', en: 'S' } }] };
  assert.deepEqual(cardLabelsForExport(board, { labelIds: ['lb-x'] }, 'ar'), [
    { id: 'lb-x', name: 'س', color: null },
  ]);
});

test('card label resolution tolerates a board without labels', () => {
  assert.deepEqual(cardLabelsForExport({}, { labelIds: ['lb-work'] }, 'ar'), []);
  assert.deepEqual(cardLabelsForExport(null, { labelIds: ['lb-work'] }, 'ar'), []);
});

test('card label resolution tolerates a card without labelIds', () => {
  const board = { labels: LABELS };
  assert.deepEqual(cardLabelsForExport(board, { title: 'x' }, 'ar'), []);
  assert.deepEqual(cardLabelsForExport(board, {}, 'ar'), []);
});

test('a card that only has a legacy labels array exports no labels', () => {
  const board = { labels: LABELS };
  const card = { title: 'x', labels: ['Work'] };
  assert.deepEqual(cardLabelsForExport(board, card, 'ar'), []);
});

test('board labels export skips entries without an id', () => {
  const board = { labels: [{ name: { ar: 'بلا معرف' } }, { id: 'lb-ok', name: 'ok' }] };
  assert.deepEqual(boardLabelsForExport(board, 'ar'), [{ id: 'lb-ok', name: 'ok', color: null }]);
});

test('export keeps card name, desc and due', () => {
  const out = trelloExportDoc(makeDoc(), 'ar');
  const card = out.boards[0].lists[0].cards[0];
  assert.equal(card.name, 'مراجعة تقرير العميل');
  assert.equal(card.desc, '');
  assert.equal(card.due, '2026-12-31');
  assert.equal(out.boards[0].lists[1].cards[0].desc, 'بطيئة');
});

test('export keeps list and board names', () => {
  const out = trelloExportDoc(makeDoc(), 'ar');
  assert.equal(out.boards[0].name, 'خطة الأسبوع');
  assert.equal(out.boards[0].desc, 'بورد تجريبي');
  assert.deepEqual(out.boards[0].lists.map((l) => l.name), ['للتنفيذ', 'شغال عليه']);
});

test('exported JSON survives a round trip through JSON.stringify', () => {
  const out = trelloExportDoc(makeDoc(), 'ar');
  const parsed = JSON.parse(JSON.stringify(out));
  assert.deepEqual(parsed, out);
  assert.equal(parsed.boards[0].lists[0].cards[0].labels[0].name, 'شغل');
});

test('an empty document exports an empty boards array', () => {
  assert.deepEqual(trelloExportDoc({ boards: [] }, 'ar'), { boards: [] });
  assert.deepEqual(trelloExportDoc(null, 'ar'), { boards: [] });
  assert.deepEqual(trelloExportDoc({}, 'ar'), { boards: [] });
});

test('boards without lists or cards do not throw', () => {
  const out = trelloExportDoc({ boards: [{ title: 'فاضي' }] }, 'ar');
  assert.equal(out.boards[0].name, 'فاضي');
  assert.deepEqual(out.boards[0].lists, []);
  assert.deepEqual(out.boards[0].labels, []);
});

test('language defaults to Arabic when none is passed', () => {
  const out = trelloExportDoc(makeDoc());
  assert.equal(out.boards[0].lists[0].cards[0].labels[0].name, 'شغل');
});
