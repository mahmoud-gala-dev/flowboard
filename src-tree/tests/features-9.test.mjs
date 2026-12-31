import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseChecklist, parseBoardSpec, parseCoverSpec, coverCSS, fallbackCoverSpec, localSummary, localChecklist,
  cardContext, extractJSON, svgCover,
} from '../src/shared/ai.js';
import { memberLoads, cardPoints, suggestOwner, cardAgingLevel } from '../src/shared/workload.js';
import { burndown, sprintStats, sprintDays, newSprint } from '../src/shared/sprint.js';
import { mindMapLayout, project, unproject } from '../src/shared/mindmap.js';
import { collectMirrors, mirrorsFor, proxyCard, mirrorCount } from '../src/shared/mirror.js';
import { matchItem, runView, collectionStats, viewLabel } from '../src/shared/collections.js';

const board = () => ({
  id: 'b1', title: 'B', members: [{ id: 'm1', name: { ar: 'أ', en: 'A' }, initials: 'أ', color: '#111', capacity: 4 }, { id: 'm2', name: { ar: 'ب', en: 'B' }, initials: 'ب', color: '#222' }],
  customFields: [{ id: 'cf', name: { ar: 'الجهد', en: 'Effort' }, type: 'number' }],
  labels: [{ id: 'l1', name: { ar: 'عاجل', en: 'Urgent' }, color: '#f00' }],
  lists: [
    { id: 'l1', name: 'Todo', color: '#888', cards: [
      { id: 'c1', title: 'one', memberIds: ['m1'], fields: { cf: 3 }, due: '2026-01-01', labelIds: ['l1'] },
      { id: 'c2', title: 'two', memberIds: ['m1', 'm2'], done: true },
      { id: 'c3', title: 'three', memberIds: [] },
    ] },
  ],
});

test('AI: checklist parsing strips bullets and numbering', () => {
  assert.deepEqual(parseChecklist('- a\n2) b\n• c\n\n```'), ['a', 'b', 'c']);
});

test('AI: board spec parsing keeps title, lists and cards; bad JSON returns null', () => {
  const spec = parseBoardSpec('```json\n{"title":"T","lists":[{"name":"L","cards":[{"title":"C","desc":"d"}]}]}\n```');
  assert.equal(spec.title, 'T');
  assert.equal(spec.lists[0].name, 'L');
  assert.equal(spec.lists[0].cards[0].title, 'C');
  assert.equal(parseBoardSpec('no json here'), null);
  assert.equal(extractJSON('x {"a":1} y').a, 1);
});

test('AI: cover spec accepts only valid hex pairs and known patterns', () => {
  const s = parseCoverSpec('{"colors":["#112233","#445566"],"pattern":"dots","emoji":"🌊"}');
  assert.deepEqual(s.colors, ['#112233', '#445566']);
  assert.equal(s.pattern, 'dots');
  assert.equal(parseCoverSpec('{"colors":["red","blue"]}'), null);
  assert.match(coverCSS(fallbackCoverSpec('sea')), /linear-gradient/);
  assert.match(svgCover(fallbackCoverSpec('sea')), /^data:image\/svg\+xml/);
});

test('AI: local fallbacks work without a key', () => {
  const card = { title: 'مراجعة التقرير', desc: 'أراجع الأرقام. وأبعت PDF', checklist: [{ text: 'a', done: true }, { text: 'b' }], due: '2026-01-02' };
  assert.match(localSummary(card, 'ar'), /مراجعة التقرير/);
  assert.ok(localChecklist(card, 'ar').length >= 1);
  const ctx = cardContext(card, board(), board().lists[0], 'ar');
  assert.match(ctx, /\[x\] a/);
  assert.match(ctx, /\[ \] b/);
});

test('workload: points come from the effort field, then the type, then 1', () => {
  const b = board();
  assert.equal(cardPoints({ fields: { cf: 5 } }, b), 5);
  assert.equal(cardPoints({ type: 'bug' }, b), 3);
  assert.equal(cardPoints({}, b), 1);
});

test('workload: open cards only, split across assignees, capacity and overload flagged', () => {
  const b = board();
  const res = memberLoads(b, { today: '2026-06-01' });
  const m1 = res.rows.find(r => r.id === 'm1');
  const m2 = res.rows.find(r => r.id === 'm2');
  assert.equal(m1.points, 3); // c1 only: c2 is done and excluded
  assert.equal(res.unassigned.cards, 1);
  assert.equal(m2.points, 0);
  assert.equal(m1.overloaded, false);
  const res2 = memberLoads(b, { today: '2026-06-01', includeDone: true });
  assert.ok(res2.rows.find(r => r.id === 'm1').points > m1.points);
  const s = suggestOwner(b);
  assert.ok(s && (s.id === 'm2' || s.id === 'm1'));
});

test('sprints: day count, burndown line and stats', () => {
  const b = board();
  const sp = { id: 'sp1', name: 'S1', start: '2026-01-01', end: '2026-01-10', status: 'active' };
  b.lists[0].cards.forEach(c => { c.sprintId = 'sp1'; c.points = 2; });
  b.lists[0].cards[1].completedAt = '2026-01-03T10:00:00Z';
  assert.equal(sprintDays(sp), 10);
  const burn = burndown(b, sp, { today: '2026-01-05' });
  assert.equal(burn.total, 6);
  assert.equal(burn.rows[0].remaining, 6);
  assert.equal(burn.rows[2].remaining, 4);
  assert.equal(burn.rows[8].remaining, null);
  const st = sprintStats(b, sp, '2026-01-05');
  assert.equal(st.total, 3);
  assert.equal(st.done, 1);
  assert.equal(newSprint('x', '2026-01-01', 5).end, '2026-01-05');
});

test('mind map: one root, one node per list and card, edges connect them', () => {
  const b = board();
  const layout = mindMapLayout(b);
  assert.equal(layout.nodes.filter(n => n.kind === 'root').length, 1);
  assert.equal(layout.nodes.filter(n => n.kind === 'list').length, 1);
  assert.equal(layout.nodes.filter(n => n.kind === 'card').length, 3);
  assert.equal(layout.edges.length, 4);
  assert.ok(layout.width > 0 && layout.height > 0);
});

test('map projection round-trips a coordinate', () => {
  const box = { width: 1000, height: 500 };
  const p = project(30.04, 31.24, box);
  const back = unproject(p.x, p.y, box);
  assert.ok(Math.abs(back.lat - 30.04) < 0.01);
  assert.ok(Math.abs(back.lng - 31.24) < 0.01);
});

test('mirrors: collected per target list, proxied with a stable id, counted', () => {
  const doc = { boards: [
    { id: 'b1', title: 'Source', lists: [{ id: 'l1', cards: [{ id: 'c1', title: 'shared', mirrors: [{ id: 'mir1', boardId: 'b2', listId: 'l2' }] }] }] },
    { id: 'b2', title: 'Target', lists: [{ id: 'l2', cards: [] }] },
  ] };
  const list = mirrorsFor(doc, 'b2', 'l2');
  assert.equal(list.length, 1);
  const proxy = proxyCard(list[0]);
  assert.equal(proxy.id, 'mir-mir1');
  assert.equal(proxy._mirror.sourceBoardId, 'b1');
  assert.equal(proxy._mirror.sourceCardId, 'c1');
  assert.equal(mirrorCount(doc), 1);
  assert.equal(collectMirrors(doc).size, 1);
});

test('collections: views filter across boards and saved searches match text', () => {
  const doc = { boards: [{ ...board(), closed: false }], collections: [{ id: 'col1', boardIds: ['b1'] }] };
  const all = runView(doc, {});
  assert.equal(all.length, 3);
  assert.equal(runView(doc, { query: 'one' }).length, 1);
  assert.equal(runView(doc, { f: { done: 'done' } }).length, 1);
  assert.equal(runView(doc, { f: { labels: ['l1'] } }).length, 1);
  assert.equal(runView(doc, { f: { due: 'none' } }).length, 2);
  assert.equal(matchItem({ board: doc.boards[0], list: doc.boards[0].lists[0], card: { title: 'zzz' } }, { query: 'one' }), false);
  const st = collectionStats(doc, doc.collections[0]);
  assert.equal(st.boards, 1);
  assert.equal(st.cards, 3);
  assert.match(viewLabel({ query: 'x', f: { labels: ['l1'] } }, 'en'), /x/);
});

test('card aging: level follows the setting and the days untouched', () => {
  const now = Date.parse('2026-03-01T00:00:00Z');
  const old = { updatedAt: '2026-02-01T00:00:00Z' };
  assert.equal(cardAgingLevel(old, { cardAging: 'off' }, now), 0);
  assert.equal(cardAgingLevel(old, { cardAging: 'week' }, now), 3);
  assert.equal(cardAgingLevel({ updatedAt: '2026-02-20T00:00:00Z' }, { cardAging: 'week' }, now), 1);
  assert.equal(cardAgingLevel({ updatedAt: '2026-02-28T00:00:00Z' }, { cardAging: 'week' }, now), 0);
  assert.equal(cardAgingLevel({ updatedAt: '2026-02-12T00:00:00Z' }, { cardAging: 'week' }, now), 2);
  assert.equal(cardAgingLevel({ updatedAt: '2026-02-20T00:00:00Z' }, { cardAging: 'month' }, now), 0);
});
