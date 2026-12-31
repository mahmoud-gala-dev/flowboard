/* Trello JSON export/import helpers.
 *
 * Cards store labels as `labelIds` (ids into `board.labels`), so the exporter
 * has to resolve them against the board, and the importer has to turn an
 * incoming Trello label list back into board labels plus card `labelIds`.
 * Trello's own export shape keeps card labels as objects with `id`, `name` and
 * `color`, and members as `idMembers`, so both directions use that shape.
 */

import { uid } from './ids.js';
import { newBoard, newList, newCard } from '../board/seed.js';

const LABEL_COLOR_FALLBACK = '#0079BF';
const MEMBER_COLORS = ['#0C66E4', '#AF59E1', '#2ABB7F', '#E774BB', '#F38A3F', '#6E5DC6'];

export function labelName(label, lang = 'ar') {
  if (!label) return '';
  const n = label.name;
  if (typeof n === 'string') return n;
  if (n && typeof n === 'object') return n[lang] || n.ar || n.en || '';
  return label.title || '';
}

/* ---------------------------------------------------------------- export */

export function cardLabelsForExport(board, card, lang = 'ar') {
  const ids = Array.isArray(card && card.labelIds) ? card.labelIds : [];
  const all = Array.isArray(board && board.labels) ? board.labels : [];
  const seen = new Set();
  const out = [];
  ids.forEach((id) => {
    const lb = all.find((l) => l && l.id === id);
    if (!lb || seen.has(lb.id)) return;
    seen.add(lb.id);
    out.push({ id: lb.id, name: labelName(lb, lang), color: lb.color || null });
  });
  return out;
}

export function boardLabelsForExport(board, lang = 'ar') {
  const all = Array.isArray(board && board.labels) ? board.labels : [];
  return all
    .filter((l) => l && l.id)
    .map((l) => ({ id: l.id, name: labelName(l, lang), color: l.color || null }));
}

export function boardMembersForExport(board, lang = 'ar') {
  const all = Array.isArray(board && board.members) ? board.members : [];
  return all
    .filter((m) => m && m.id)
    .map((m) => ({ id: m.id, name: labelName(m, lang), initials: m.initials || '', color: m.color || null }));
}

function checklistForExport(card) {
  const items = Array.isArray(card && card.checklist) ? card.checklist : [];
  if (!items.length) return [];
  return [{
    name: 'Checklist',
    checkItems: items.map((it) => ({
      name: it.text || it.name || '',
      state: it.done ? 'complete' : 'incomplete',
    })),
  }];
}

function attachmentsForExport(card) {
  const list = Array.isArray(card && card.attachments) ? card.attachments : [];
  return list
    .filter((a) => a && (a.name || a.url))
    .map((a) => ({ name: a.name || a.url || '', url: a.url || '' }));
}

export function trelloExportDoc(doc, lang = 'ar') {
  const boards = Array.isArray(doc && doc.boards) ? doc.boards : [];
  return {
    boards: boards.map((b) => ({
      name: b.title || b.name || '',
      desc: b.desc || '',
      labels: boardLabelsForExport(b, lang),
      members: boardMembersForExport(b, lang),
      lists: (Array.isArray(b.lists) ? b.lists : []).map((l) => ({
        name: l.name || '',
        cards: (Array.isArray(l.cards) ? l.cards : []).map((c) => ({
          name: c.title || c.name || '',
          desc: c.desc || '',
          due: c.due || null,
          dueComplete: !!c.dueComplete,
          closed: !!c.done,
          labels: cardLabelsForExport(b, c, lang),
          idMembers: Array.isArray(c.memberIds) ? c.memberIds.slice() : [],
          checklists: checklistForExport(c),
          attachments: attachmentsForExport(c),
          cover: c.cover || null,
          coverImage: c.coverImage || null,
        })),
      })),
    })),
  };
}

/* ---------------------------------------------------------------- import */

function importedLabelName(raw) {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    const n = raw.name;
    if (typeof n === 'string') return n.trim();
    if (n && typeof n === 'object') return String(n.ar || n.en || '').trim();
    return String(raw.title || '').trim();
  }
  return '';
}

function importedChecklist(card) {
  const out = [];
  const push = (rawName, done) => {
    const text = String(rawName == null ? '' : rawName).trim();
    if (!text) return;
    out.push({ id: uid('k'), text, done: !!done });
  };
  if (Array.isArray(card.checklist)) {
    card.checklist.forEach((it) => {
      if (!it) return;
      push(it.text != null ? it.text : it.name, it.done != null ? it.done : it.state === 'complete');
    });
  }
  if (Array.isArray(card.checklists)) {
    card.checklists.forEach((cl) => {
      const items = Array.isArray(cl && cl.checkItems) ? cl.checkItems : [];
      items.forEach((it) => {
        if (!it) return;
        push(it.name != null ? it.name : it.text, it.state === 'complete' || it.done === true);
      });
    });
  }
  return out;
}

function importedMemberIds(card) {
  const ids = [];
  const take = (m) => {
    const id = typeof m === 'string' ? m : (m && m.id);
    if (id && !ids.includes(id)) ids.push(id);
  };
  if (Array.isArray(card.memberIds)) card.memberIds.forEach(take);
  if (Array.isArray(card.idMembers)) card.idMembers.forEach(take);
  if (Array.isArray(card.members)) card.members.forEach(take);
  return ids;
}

function importedAttachments(card) {
  const list = Array.isArray(card.attachments) ? card.attachments : [];
  return list
    .map((a) => {
      if (typeof a === 'string') return { id: uid('at'), name: a, url: a };
      if (!a) return null;
      const url = a.url || a.link || '';
      const name = a.name || a.fileName || url;
      if (!name && !url) return null;
      return { id: a.id || uid('at'), name, url };
    })
    .filter(Boolean);
}

/* Turn one Trello board object into the app's board model. Incoming labels are
 * deduplicated by name into board labels, and every card points at them through
 * labelIds, which is what the board view renders from. */
export function trelloImportBoard(b, lang = 'ar') {
  const nb = newBoard(b.name || b.title || (lang === 'ar' ? 'بورد مستورد' : 'Imported board'), b.desc || '', 'indigo');

  const labels = [];
  const byName = new Map();
  const addLabel = (raw) => {
    const name = importedLabelName(raw);
    if (!name) return null;
    const key = name.toLowerCase();
    if (byName.has(key)) return byName.get(key);
    const color = (raw && typeof raw === 'object' && typeof raw.color === 'string' && raw.color) || LABEL_COLOR_FALLBACK;
    const lb = { id: uid('lb'), name: { ar: name, en: name }, color };
    byName.set(key, lb);
    labels.push(lb);
    return lb;
  };
  (Array.isArray(b.labels) ? b.labels : []).forEach(addLabel);

  const members = [];
  const memberIds = new Set();
  (Array.isArray(b.members) ? b.members : []).forEach((m) => {
    if (!m) return;
    const id = typeof m === 'string' ? m : m.id;
    if (!id || memberIds.has(id)) return;
    const name = importedLabelName(m) || String(m.fullName || m.username || id);
    memberIds.add(id);
    members.push({ id, name: { ar: name, en: name }, initials: (m.initials || name.slice(0, 1) || '?'), color: m.color || MEMBER_COLORS[members.length % MEMBER_COLORS.length] });
  });
  if (members.length) nb.members = members;

  nb.lists = (Array.isArray(b.lists) ? b.lists : []).map((l, i) => {
    const nl = newList(l.name || ('List ' + (i + 1)), '#8b93a1');
    nl.cards = (Array.isArray(l.cards) ? l.cards : []).map((c) => {
      const labelIds = [];
      (Array.isArray(c.labels) ? c.labels : []).forEach((raw) => {
        const lb = addLabel(raw);
        if (lb && !labelIds.includes(lb.id)) labelIds.push(lb.id);
      });
      return newCard(c.name || c.title || '', {
        desc: c.desc || '',
        labelIds,
        checklist: importedChecklist(c),
        due: c.due ? String(c.due).slice(0, 10) : null,
        dueComplete: !!(c.dueComplete || c.done),
        done: !!(c.done || c.dueComplete || c.closed),
        cover: typeof c.cover === 'string' ? c.cover : (c.cover && c.cover.color) || null,
        coverImage: c.coverImage || null,
        memberIds: importedMemberIds(c),
        attachments: importedAttachments(c),
        fields: (c.fields && typeof c.fields === 'object') ? { ...c.fields } : {},
      });
    });
    return nl;
  });

  if (!nb.lists.length) nb.lists = [newList(lang === 'ar' ? 'للتنفيذ' : 'To do', '#8b93a1')];
  if (labels.length) nb.labels = labels;
  return nb;
}

export function trelloImportDoc(data, lang = 'ar') {
  const boards = Array.isArray(data && data.boards) ? data.boards : [];
  return boards.map((b) => trelloImportBoard(b, lang));
}
