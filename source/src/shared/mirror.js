/* Card mirroring: one card shown in several boards/lists, edited in one place. */

export function mirrorList(card) {
  return Array.isArray(card && card.mirrors) ? card.mirrors : [];
}

/** Every mirror in the document, grouped by "boardId|listId" of the target. */
export function collectMirrors(doc) {
  const map = new Map();
  ((doc && doc.boards) || []).forEach(srcBoard => (srcBoard.lists || []).forEach(srcList => (srcList.cards || []).forEach(card => {
    mirrorList(card).forEach(m => {
      if (!m || !m.boardId || !m.listId) return;
      const key = m.boardId + '|' + m.listId;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push({ mirror: m, board: srcBoard, list: srcList, card });
    });
  })));
  return map;
}

export function mirrorsFor(doc, boardId, listId) {
  return collectMirrors(doc).get(boardId + '|' + listId) || [];
}

/** A read-only stand-in card the board renders where the mirror sits. */
export function proxyCard(entry) {
  const { mirror, card } = entry;
  return {
    ...card,
    id: 'mir-' + mirror.id,
    _mirror: { mirrorId: mirror.id, sourceBoardId: entry.board.id, sourceListId: entry.list.id, sourceCardId: card.id, sourceBoardTitle: entry.board.title },
  };
}

export function mirrorCount(doc) {
  let n = 0;
  ((doc && doc.boards) || []).forEach(b => (b.lists || []).forEach(l => (l.cards || []).forEach(c => { n += mirrorList(c).length; })));
  return n;
}
