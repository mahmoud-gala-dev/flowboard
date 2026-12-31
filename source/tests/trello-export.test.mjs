import test from 'node:test';
import assert from 'node:assert/strict';
import {
  labelName, cardLabelsForExport, boardLabelsForExport, trelloExportDoc,
  trelloImportDoc, trelloImportBoard,
} from '../src/shared/trello.js';
import { seedBoard } from '../src/board/seed.js';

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

/* ------------------------------------------------------------------ import */

function trelloBoard() {
  return {
    name: 'Imported',
    desc: 'from Trello',
    labels: [{ id: 't1', name: 'Work', color: '#1f6fd0' }],
    members: [{ id: 'u1', name: 'Sara', initials: 'S' }],
    lists: [
      {
        name: 'To do',
        cards: [
          {
            name: 'Ship it',
            desc: 'd',
            due: '2026-12-31T00:00:00.000Z',
            dueComplete: true,
            labels: [{ id: 't1', name: 'Work', color: '#1f6fd0' }, { id: 't2', name: 'Urgent', color: '#d03535' }],
            idMembers: ['u1'],
            checklists: [{ name: 'Checklist', checkItems: [{ name: 'one', state: 'complete' }, { name: 'two', state: 'incomplete' }] }],
            attachments: [{ name: 'spec.pdf', url: 'https://example.com/spec.pdf' }],
            cover: { color: '#5b5bd6' },
          },
          { name: 'Bare card' },
        ],
      },
    ],
  };
}

test('import turns incoming labels into board labels', () => {
  const [board] = trelloImportDoc({ boards: [trelloBoard()] }, 'ar');
  assert.deepEqual(board.labels.map((l) => l.name.ar), ['Work', 'Urgent']);
  assert.deepEqual(board.labels.map((l) => l.color), ['#1f6fd0', '#d03535']);
});

test('import points cards at board labels through labelIds', () => {
  const [board] = trelloImportDoc({ boards: [trelloBoard()] }, 'ar');
  const card = board.lists[0].cards[0];
  assert.equal(card.labelIds.length, 2);
  card.labelIds.forEach((id) => assert.ok(board.labels.some((l) => l.id === id)));
  assert.deepEqual(card.labelIds.map((id) => board.labels.find((l) => l.id === id).name.ar), ['Work', 'Urgent']);
  assert.deepEqual(card.labels, undefined);
});

test('imported labels are named in both languages', () => {
  const [board] = trelloImportDoc({ boards: [trelloBoard()] }, 'en');
  assert.deepEqual(board.labels[0].name, { ar: 'Work', en: 'Work' });
});

test('duplicate label names collapse into one board label', () => {
  const b = trelloBoard();
  b.lists[0].cards[1].labels = ['Work', { name: 'work' }, { name: 'Work', color: '#000000' }];
  const [board] = trelloImportDoc({ boards: [b] }, 'ar');
  assert.equal(board.labels.length, 2);
  assert.equal(board.lists[0].cards[1].labelIds.length, 1);
});

test('plain string labels import too', () => {
  const board = trelloImportBoard({ name: 'x', lists: [{ name: 'l', cards: [{ name: 'c', labels: ['Idea'] }] }] }, 'ar');
  assert.equal(board.labels.length, 1);
  assert.equal(board.lists[0].cards[0].labelIds[0], board.labels[0].id);
});

test('a board with no labels keeps the default label set', () => {
  const board = trelloImportBoard({ name: 'x', lists: [{ name: 'l', cards: [{ name: 'c' }] }] }, 'ar');
  assert.equal(board.labels.length, 5);
  assert.deepEqual(board.lists[0].cards[0].labelIds, []);
});

test('import keeps checklist items in the app shape', () => {
  const [board] = trelloImportDoc({ boards: [trelloBoard()] }, 'ar');
  const items = board.lists[0].cards[0].checklist;
  assert.deepEqual(items.map((i) => [i.text, i.done]), [['one', true], ['two', false]]);
  assert.ok(items.every((i) => typeof i.id === 'string' && i.id.length > 0));
});

test('import keeps due, dueComplete, closed, cover, attachments and members', () => {
  const [board] = trelloImportDoc({ boards: [trelloBoard()] }, 'ar');
  const card = board.lists[0].cards[0];
  assert.equal(card.due, '2026-12-31');
  assert.equal(card.dueComplete, true);
  assert.equal(card.done, true);
  assert.equal(card.cover, '#5b5bd6');
  assert.deepEqual(card.attachments.map((a) => [a.name, a.url]), [['spec.pdf', 'https://example.com/spec.pdf']]);
  assert.deepEqual(card.memberIds, ['u1']);
  assert.equal(board.members[0].name.ar, 'Sara');
});

test('import gives every card the full card shape', () => {
  const [board] = trelloImportDoc({ boards: [trelloBoard()] }, 'ar');
  const card = board.lists[0].cards[1];
  for (const key of ['id', 'title', 'desc', 'labelIds', 'memberIds', 'checklist', 'due', 'done', 'cover', 'attachments', 'fields', 'actions', 'createdAt']) {
    assert.ok(key in card, 'missing ' + key);
  }
  assert.deepEqual(card.labelIds, []);
  assert.deepEqual(card.checklist, []);
});

test('import keeps list and card order', () => {
  const [board] = trelloImportDoc({ boards: [trelloBoard()] }, 'ar');
  assert.deepEqual(board.lists.map((l) => l.name), ['To do']);
  assert.deepEqual(board.lists[0].cards.map((c) => c.title), ['Ship it', 'Bare card']);
});

test('import gives a board with no lists one starter list', () => {
  const board = trelloImportBoard({ name: 'empty' }, 'ar');
  assert.equal(board.lists.length, 1);
});

test('import handles several boards and skips junk', () => {
  const boards = trelloImportDoc({ boards: [trelloBoard(), trelloBoard()] }, 'ar');
  assert.equal(boards.length, 2);
  assert.notEqual(boards[0].id, boards[1].id);
  assert.deepEqual(trelloImportDoc(null, 'ar'), []);
  assert.deepEqual(trelloImportDoc({}, 'ar'), []);
});

/* ------------------------------------------------------------------ round trip */

test('round trip: export then import keeps every label on every card', () => {
  const doc = seedBoard();
  const srcBoard = doc.boards[0];
  const srcCards = srcBoard.lists.flatMap((l) => l.cards);
  const [board] = trelloImportDoc(trelloExportDoc(doc, 'ar'), 'ar');
  const importedCards = board.lists.flatMap((l) => l.cards);

  assert.equal(importedCards.length, srcCards.length);
  const nameOf = (b, id) => (b.labels.find((l) => l.id === id) || {}).name;
  srcCards.forEach((src, i) => {
    const expected = src.labelIds.map((id) => (nameOf(srcBoard, id) || {}).ar).filter(Boolean).sort();
    const got = importedCards[i].labelIds.map((id) => (nameOf(board, id) || {}).ar).sort();
    assert.deepEqual(got, expected, 'card ' + i + ' (' + src.title + ')');
    assert.ok(got.length > 0, 'card ' + i + ' lost its labels');
  });
});

test('round trip: export then import keeps due dates, checklists and attachments', () => {
  const doc = seedBoard();
  const srcCards = doc.boards[0].lists.flatMap((l) => l.cards);
  const [board] = trelloImportDoc(trelloExportDoc(doc, 'ar'), 'ar');
  const importedCards = board.lists.flatMap((l) => l.cards);
  srcCards.forEach((src, i) => {
    const got = importedCards[i];
    assert.equal(got.title, src.title);
    assert.equal(got.due, src.due);
    assert.equal(got.checklist.length, (src.checklist || []).length);
    assert.equal(got.attachments.length, (src.attachments || []).length);
  });
});

test('round trip: labels keep their colour', () => {
  const doc = seedBoard();
  const [board] = trelloImportDoc(trelloExportDoc(doc, 'ar'), 'ar');
  const src = doc.boards[0].labels;
  const got = board.labels;
  assert.deepEqual(got.map((l) => l.color), src.map((l) => l.color));
});
