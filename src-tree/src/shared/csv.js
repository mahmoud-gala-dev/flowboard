/* Cards <-> CSV, no dependencies. Pure so it can be tested. */
import { newCard } from '../board/seed.js';

export const CSV_HEADERS = ['list', 'title', 'description', 'labels', 'members', 'due', 'start', 'done', 'checklist', 'comments'];

function cell(value) {
  const s = value == null ? '' : String(value);
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

const labelName = (l, lang) => (l && l.name ? (l.name[lang] || l.name.ar || l.name.en || '') : '');

export function cardsToCSV(board, lang = 'ar') {
  const rows = [CSV_HEADERS.join(',')];
  (board.lists || []).forEach((list) => {
    (list.cards || []).forEach((card) => {
      const labels = (card.labelIds || []).map(id => labelName((board.labels || []).find(l => l.id === id), lang)).filter(Boolean);
      const members = (card.memberIds || []).map(id => {
        const m = (board.members || []).find(x => x.id === id);
        return m ? (m.name[lang] || m.name.ar || m.initials) : '';
      }).filter(Boolean);
      const checks = (card.checklist || []).map(c => (c.done ? '[x] ' : '[ ] ') + c.text).join(' | ');
      const comments = (card.comments || []).map(c => c.text).join(' | ');
      rows.push([
        cell(list.name), cell(card.title), cell(card.desc), cell(labels.join('|')), cell(members.join('|')),
        cell(card.due || ''), cell(card.start || ''), cell(card.done ? 'yes' : 'no'), cell(checks), cell(comments),
      ].join(','));
    });
  });
  return '\ufeff' + rows.join('\r\n');
}

/** RFC4180-ish parser: quotes, escaped quotes, embedded newlines. */
export function parseCSV(text) {
  const src = String(text || '').replace(/^\ufeff/, '');
  const rows = [];
  let row = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cur += '"'; i++; } else { quoted = false; }
      } else cur += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cur); cur = '';
    } else if (ch === '\n') {
      row.push(cur); cur = ''; rows.push(row); row = [];
    } else if (ch === '\r') {
      /* skip */
    } else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}

function norm(s) {
  return String(s || '').trim().toLowerCase();
}

function parseChecklist(value) {
  return String(value || '').split('|').map(s => s.trim()).filter(Boolean).map((raw) => {
    const done = /^\[x\]/i.test(raw);
    const text = raw.replace(/^\[[ x]\]\s*/i, '').trim();
    return text ? { id: 'k-' + Math.random().toString(36).slice(2, 8), text, done } : null;
  }).filter(Boolean);
}

/** Turns CSV text into cards for a board. Unknown labels/members are skipped. */
export function csvToCards(text, board, opts = {}) {
  const rows = parseCSV(text);
  if (!rows.length) return { cards: [], skipped: 0 };
  const header = rows[0].map(norm);
  const idx = (name) => header.indexOf(name);
  const hasHeader = idx('title') >= 0;
  const col = {
    list: hasHeader ? idx('list') : -1,
    title: hasHeader ? idx('title') : 1,
    description: hasHeader ? idx('description') : 2,
    labels: hasHeader ? idx('labels') : 3,
    members: hasHeader ? idx('members') : 4,
    due: hasHeader ? idx('due') : 5,
    start: hasHeader ? idx('start') : 6,
    done: hasHeader ? idx('done') : 7,
    checklist: hasHeader ? idx('checklist') : 8,
    comments: hasHeader ? idx('comments') : 9,
  };
  const body = hasHeader ? rows.slice(1) : rows;
  const labels = board.labels || [];
  const members = board.members || [];
  const out = [];
  let skipped = 0;
  body.forEach((r) => {
    const title = String(r[col.title] || '').trim();
    if (!title) { skipped += 1; return; }
    const labelIds = String(r[col.labels] || '').split('|').map(norm).filter(Boolean)
      .map(name => (labels.find(l => norm(l.name.ar) === name || norm(l.name.en) === name) || {}).id).filter(Boolean);
    const memberIds = String(r[col.members] || '').split('|').map(norm).filter(Boolean)
      .map(name => (members.find(m => norm(m.name.ar) === name || norm(m.name.en) === name || norm(m.initials) === name) || {}).id).filter(Boolean);
    const due = /^\d{4}-\d{2}-\d{2}$/.test(String(r[col.due] || '').trim()) ? String(r[col.due]).trim() : null;
    const start = /^\d{4}-\d{2}-\d{2}$/.test(String(r[col.start] || '').trim()) ? String(r[col.start]).trim() : null;
    const done = /^(yes|true|1|done|تم)$/i.test(String(r[col.done] || '').trim());
    const card = newCard(title, {
      desc: String(r[col.description] || ''),
      labelIds,
      memberIds,
      due,
      start,
      done,
      completedAt: done ? new Date().toISOString() : null,
      checklist: parseChecklist(r[col.checklist]),
      comments: String(r[col.comments] || '').split('|').map(s => s.trim()).filter(Boolean)
        .map(s => ({ id: 'cm-' + Math.random().toString(36).slice(2, 8), text: s, at: new Date().toISOString(), by: 'csv' })),
    });
    const listName = col.list >= 0 ? String(r[col.list] || '').trim() : '';
    out.push({ card, listName: listName || opts.defaultListName || '' });
  });
  return { cards: out, skipped };
}
