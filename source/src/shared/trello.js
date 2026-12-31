/* Trello JSON export helpers.
 *
 * Cards store labels as `labelIds` (ids into `board.labels`), so the exporter
 * has to resolve them against the board. Trello's own export shape keeps card
 * labels as objects with `id`, `name` and `color`; the app's Trello importer
 * reads `name` back, so this shape round-trips.
 */

export function labelName(label, lang = 'ar') {
  if (!label) return '';
  const n = label.name;
  if (typeof n === 'string') return n;
  if (n && typeof n === 'object') return n[lang] || n.ar || n.en || '';
  return label.title || '';
}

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

export function trelloExportDoc(doc, lang = 'ar') {
  const boards = Array.isArray(doc && doc.boards) ? doc.boards : [];
  return {
    boards: boards.map((b) => ({
      name: b.title || b.name || '',
      desc: b.desc || '',
      labels: boardLabelsForExport(b, lang),
      lists: (Array.isArray(b.lists) ? b.lists : []).map((l) => ({
        name: l.name || '',
        cards: (Array.isArray(l.cards) ? l.cards : []).map((c) => ({
          name: c.title || c.name || '',
          desc: c.desc || '',
          due: c.due || null,
          labels: cardLabelsForExport(b, c, lang),
        })),
      })),
    })),
  };
}
