/* Collections, workspace-level views and saved searches. Pure helpers. */

export function ensureCollections(doc) {
  return Array.isArray(doc && doc.collections) ? doc.collections : [];
}

export function collectionBoards(doc, collection) {
  const ids = (collection && collection.boardIds) || [];
  return ((doc && doc.boards) || []).filter(b => ids.includes(b.id));
}

export function boardCards(board) {
  return ((board && board.lists) || []).flatMap(list => (list.cards || []).map(card => ({ board, list, card })));
}

export function collectionStats(doc, collection) {
  const boards = collectionBoards(doc, collection);
  const items = boards.flatMap(boardCards);
  return {
    boards: boards.length,
    cards: items.length,
    done: items.filter(({ card }) => card.done || card.dueComplete).length,
    overdue: items.filter(({ card }) => !card.done && card.due && card.due < new Date().toISOString().slice(0, 10)).length,
  };
}

/** A workspace view is a saved cross-board query. */
export function matchItem(item, view) {
  const { card } = item;
  const f = (view && view.f) || {};
  const q = String((view && view.query) || '').trim().toLowerCase();
  if (view && view.boardId && item.board.id !== view.boardId) return false;
  if (q) {
    const items = [...(card.checklist || []), ...((card.checklists || []).flatMap(cl => cl.items || []))].map(i => i.text).join(' ');
    const hay = [card.title, card.desc, items, ...(card.comments || []).map(c => c.text)].join(' ').toLowerCase();
    if (!hay.includes(q)) return false;
  }
  if ((f.labels || []).length && !(card.labelIds || []).some(id => f.labels.includes(id))) return false;
  if ((f.members || []).length && !(card.memberIds || []).some(id => f.members.includes(id))) return false;
  if (f.done === 'open' && (card.done || card.dueComplete)) return false;
  if (f.done === 'done' && !(card.done || card.dueComplete)) return false;
  const today = new Date().toISOString().slice(0, 10);
  if (f.due === 'overdue' && !(card.due && card.due < today && !card.done)) return false;
  if (f.due === 'week') {
    const soon = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    if (!(card.due && card.due >= today && card.due <= soon)) return false;
  }
  if (f.due === 'none' && card.due) return false;
  if (f.type && (card.typeId || card.type) !== f.type) return false;
  return true;
}

export function runView(doc, view) {
  const boards = view && view.collectionId
    ? collectionBoards(doc, { boardIds: (ensureCollections(doc).find(c => c.id === view.collectionId) || {}).boardIds })
    : ((doc && doc.boards) || []);
  return boards
    .filter(b => !b.closed)
    .flatMap(boardCards)
    .filter(item => matchItem(item, view))
    .sort((a, b) => String(a.card.due || '9999').localeCompare(String(b.card.due || '9999')));
}

export function runSearch(doc, query) {
  return runView(doc, { query });
}

export function viewLabel(view, lang) {
  if (!view) return '';
  const parts = [];
  if (view.query) parts.push('"' + view.query + '"');
  const f = view.f || {};
  if ((f.labels || []).length) parts.push((lang === 'ar' ? 'ملصقات ' : 'labels ') + f.labels.length);
  if ((f.members || []).length) parts.push((lang === 'ar' ? 'أعضاء ' : 'members ') + f.members.length);
  if (f.due) parts.push(f.due);
  if (f.done) parts.push(f.done);
  return parts.join(' · ');
}
