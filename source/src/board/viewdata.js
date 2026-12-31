/* Pure helpers behind the calendar / timeline / dashboard views (no React). */

const pad2 = (n) => String(n).padStart(2, '0');

export const isoOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const parseISO = (s) => {
  const [y, m, d] = String(s || '').split('-').map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1);
};

export const addDays = (iso, n) => {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return isoOf(d);
};

export const diffDays = (a, b) => Math.round((parseISO(a) - parseISO(b)) / 86400000);

export const todayISOv = () => isoOf(new Date());

/** A card counts as completed when it is marked done or its due date is completed. */
export const isDone = (c) => !!(c && (c.done || c.dueComplete));

/** When a card was completed: the recorded moment, else its due date, else when it was created. */
export const doneOn = (c) => (c && (c.completedAt || c.due || c.createdAt)) || null;

/** A card's timeline span. A card with only a due date is a one-day bar, like Trello. */
export const cardSpan = (c) => {
  if (!c) return null;
  const a = c.start || c.due;
  const b = c.due || c.start;
  if (!a || !b) return null;
  return a <= b ? { start: a, due: b } : { start: b, due: a };
};

/** Cards grouped by due date, sorted by title. */
export function cardsByDay(items) {
  const map = new Map();
  items.forEach((item) => {
    const { card } = item;
    if (!card.due) return;
    const arr = map.get(card.due) || [];
    arr.push(item);
    map.set(card.due, arr);
  });
  map.forEach((arr) => arr.sort((x, y) => String(x.card.title).localeCompare(String(y.card.title))));
  return map;
}

export function listCounts(board, matches = () => true) {
  return (board.lists || []).map((l) => {
    const cards = (l.cards || []).filter((c) => matches(c));
    return { id: l.id, name: l.name, color: l.color, total: cards.length, done: cards.filter(isDone).length };
  });
}

export function labelCounts(board, lang, matches = () => true) {
  const all = (board.lists || []).flatMap((l) => (l.cards || []).filter((c) => matches(c)));
  return {
    labels: (board.labels || []).map((lb) => {
      const withLabel = all.filter((c) => (c.labelIds || []).includes(lb.id));
      return { id: lb.id, name: lb.name[lang] || lb.name.ar, color: lb.color, total: withLabel.length, done: withLabel.filter(isDone).length };
    }),
    none: all.filter((c) => !(c.labelIds || []).length).length,
  };
}

/** Open cards due within the next `days` days, and open cards already overdue. */
export function dueBuckets(items, today, days = 7) {
  const open = items.filter(({ card }) => card.due && !isDone(card));
  const soon = open
    .filter(({ card }) => card.due >= today && diffDays(card.due, today) <= days - 1)
    .sort((a, b) => a.card.due.localeCompare(b.card.due));
  const overdue = open
    .filter(({ card }) => card.due < today)
    .sort((a, b) => a.card.due.localeCompare(b.card.due));
  return { soon, overdue };
}

/** Sunday-start weeks, oldest first, counting cards completed inside each one. */
export function weekBuckets(cards, today, count = 8) {
  const sunday = parseISO(today);
  sunday.setDate(sunday.getDate() - sunday.getDay());
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const from = new Date(sunday);
    from.setDate(from.getDate() - i * 7);
    const to = new Date(from);
    to.setDate(to.getDate() + 6);
    out.push({ from: isoOf(from), to: isoOf(to), n: 0 });
  }
  cards.forEach((c) => {
    if (!isDone(c)) return;
    const at = doneOn(c);
    if (!at) return;
    const day = String(at).slice(0, 10);
    const bucket = out.find((w) => day >= w.from && day <= w.to);
    if (bucket) bucket.n += 1;
  });
  return out;
}

export function findCard(doc, cardId) {
  for (const b of doc.boards || []) {
    for (const l of b.lists || []) {
      const c = (l.cards || []).find((x) => x.id === cardId);
      if (c) return c;
    }
  }
  return null;
}
