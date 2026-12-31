/* Sprints and burndown. Pure date/points math, no React. */
import { addDays, diffDays, todayISOv, isDone, doneOn } from '../board/viewdata.js';

export function sprintDays(sprint) {
  if (!sprint || !sprint.start || !sprint.end) return 0;
  return Math.max(1, diffDays(sprint.end, sprint.start) + 1);
}

export function sprintCards(board, sprint) {
  if (!board || !sprint) return [];
  const out = [];
  (board.lists || []).forEach(list => (list.cards || []).forEach(card => {
    if (card.sprintId === sprint.id) out.push({ card, list });
  }));
  return out;
}

export function sprintPoints(board, sprint) {
  return sprintCards(board, sprint).reduce((n, { card }) => n + (Number(card.points) || 1), 0);
}

export function activeSprint(board, today = todayISOv()) {
  const list = (board && board.sprints) || [];
  const running = list.find(s => s.status === 'active' && s.start <= today && s.end >= today);
  if (running) return running;
  const upcoming = list.filter(s => s.start > today).sort((a, b) => a.start.localeCompare(b.start))[0];
  return upcoming || null;
}

/** One point per day: remaining points at the end of that day plus the ideal line. */
export function burndown(board, sprint, opts = {}) {
  const today = opts.today || todayISOv();
  const days = sprintDays(sprint);
  if (!days) return { rows: [], total: 0, idealPerDay: 0 };
  const items = sprintCards(board, sprint);
  const total = items.reduce((n, { card }) => n + (Number(card.points) || 1), 0);
  const doneBy = (iso) => items.reduce((n, { card }) => {
    if (!isDone(card)) return n;
    const when = String(doneOn(card) || '').slice(0, 10);
    return when && when <= iso ? n + (Number(card.points) || 1) : n;
  }, 0);
  const rows = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(sprint.start, i);
    const future = date > today;
    rows.push({
      date,
      ideal: Math.round((total - (total / Math.max(1, days - 1)) * i) * 10) / 10,
      remaining: future ? null : Math.max(0, total - doneBy(date)),
      done: future ? null : doneBy(date),
      today: date === today,
    });
  }
  const last = rows.filter(r => r.remaining !== null).slice(-1)[0];
  return {
    rows,
    total,
    days,
    idealPerDay: Math.round((total / Math.max(1, days - 1)) * 10) / 10,
    remaining: last ? last.remaining : total,
    elapsed: rows.filter(r => r.remaining !== null).length,
    left: Math.max(0, diffDays(sprint.end, today)),
    isLate: today > sprint.end,
  };
}

export function sprintStats(board, sprint, today = todayISOv()) {
  const items = sprintCards(board, sprint);
  const total = items.length;
  const done = items.filter(({ card }) => isDone(card)).length;
  const points = items.reduce((n, { card }) => n + (Number(card.points) || 1), 0);
  const donePoints = items.filter(({ card }) => isDone(card)).reduce((n, { card }) => n + (Number(card.points) || 1), 0);
  const b = burndown(board, sprint, { today });
  return {
    total,
    done,
    open: total - done,
    points,
    donePoints,
    pct: total ? Math.round((done / total) * 100) : 0,
    days: b.days,
    left: b.left,
    isLate: b.isLate,
    state: sprint && sprint.status === 'closed' ? 'closed' : (sprint && sprint.start > today ? 'planned' : 'active'),
  };
}

export function newSprint(name, start, days = 14) {
  const s = start || todayISOv();
  return {
    id: 'sp-' + Math.random().toString(36).slice(2, 8),
    name: name || 'Sprint',
    start: s,
    end: addDays(s, Math.max(1, days) - 1),
    goal: '',
    status: 'planned',
    createdAt: new Date().toISOString(),
  };
}
