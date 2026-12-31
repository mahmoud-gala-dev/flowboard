/* Workload: who is carrying what, measured in points against a capacity. Pure, testable. */

export const DEFAULT_CAPACITY = 10;

export function isOpen(card) {
  return !(card && (card.done || card.dueComplete));
}

export function cardPoints(card, board) {
  if (card && typeof card.points === 'number' && card.points > 0) return card.points;
  const fields = (board && board.customFields) || [];
  const effort = fields.find(f => f && f.name && /effort|جهد|نقاط|points/i.test(String(f.name.en || '') + ' ' + String(f.name.ar || '')));
  if (effort) {
    const v = Number(((card && card.fields) || {})[effort.id]);
    if (!isNaN(v) && v > 0) return v;
  }
  const typeWeights = { bug: 3, story: 2, feature: 3, task: 1 };
  if (card && card.type && typeWeights[card.type]) return typeWeights[card.type];
  const items = [...((card && card.checklist) || []), ...(((card && card.checklists) || []).flatMap(cl => cl.items || []))];
  if (items.length >= 6) return 2;
  return 1;
}

export function memberLoads(board, opts = {}) {
  const capacityDefault = Number(opts.capacity) || Number((board.workload || {}).capacity) || DEFAULT_CAPACITY;
  const today = opts.today || new Date().toISOString().slice(0, 10);
  const includeDone = !!opts.includeDone;
  const rows = ((board && board.members) || []).map(m => ({
    id: m.id,
    name: m.name,
    initials: m.initials,
    color: m.color,
    capacity: Number(m.capacity) || capacityDefault,
    cards: 0,
    points: 0,
    overdue: 0,
    cardIds: [],
  }));
  const byId = new Map(rows.map(r => [r.id, r]));
  const unassigned = { cards: 0, points: 0, cardIds: [] };
  ((board && board.lists) || []).forEach(list => (list.cards || []).forEach(card => {
    if (!includeDone && !isOpen(card)) return;
    const ids = (card.memberIds || []).filter(id => byId.has(id));
    const p = cardPoints(card, board);
    if (!ids.length) {
      unassigned.cards += 1;
      unassigned.points += p;
      unassigned.cardIds.push(card.id);
      return;
    }
    const share = p / ids.length;
    ids.forEach(id => {
      const row = byId.get(id);
      row.cards += 1;
      row.points += share;
      row.cardIds.push(card.id);
      if (card.due && card.due < today && isOpen(card)) row.overdue += 1;
    });
  }));
  rows.forEach(r => {
    r.points = Math.round(r.points * 10) / 10;
    r.pct = r.capacity ? Math.round((r.points / r.capacity) * 100) : 0;
    r.overloaded = r.points > r.capacity;
    r.free = Math.max(0, Math.round((r.capacity - r.points) * 10) / 10);
  });
  rows.sort((a, b) => b.pct - a.pct || b.points - a.points);
  const totalPoints = Math.round((rows.reduce((n, r) => n + r.points, 0) + unassigned.points) * 10) / 10;
  return {
    rows,
    unassigned,
    totalPoints,
    totalCapacity: rows.reduce((n, r) => n + r.capacity, 0),
    overloadedCount: rows.filter(r => r.overloaded).length,
  };
}

export function suggestOwner(board, card, opts = {}) {
  const loads = memberLoads(board, opts);
  const open = loads.rows.filter(r => !r.overloaded);
  const pool = open.length ? open : loads.rows;
  if (!pool.length) return null;
  return [...pool].sort((a, b) => a.pct - b.pct)[0];
}

/** Card aging level 0-3 from how long the card has gone untouched. */
export function cardAgingLevel(card, settings = {}, now = Date.now()) {
  const mode = settings.cardAging || 'off';
  if (mode === 'off') return 0;
  const base = card && (card.updatedAt || card.completedAt || card.createdAt);
  if (!base) return 0;
  const days = Math.max(0, Math.round((now - Date.parse(base)) / 86400000));
  const floor = mode === 'week' ? 7 : mode === '2weeks' ? 14 : mode === 'month' ? 30 : 7;
  if (days < floor) return 0;
  if (days >= floor * 4) return 3;
  if (days >= floor * 2) return 2;
  return 1;
}
