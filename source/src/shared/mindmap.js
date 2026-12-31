/* Mind-map layout: the board as a tree — board → lists → cards. Deterministic, pure. */

export function mindMapLayout(board, opts = {}) {
  const listGap = opts.listGap || 34;
  const cardH = opts.cardH || 26;
  const cardGap = opts.cardGap || 8;
  const listW = opts.listW || 210;
  const cardW = opts.cardW || 210;
  const rootW = opts.rootW || 190;
  const pad = opts.pad || 40;
  const lists = (board && board.lists) || [];
  const nodes = [];
  const edges = [];
  let y = pad;
  const rootY = pad + Math.max(60, lists.reduce((n, l) => n + Math.max(1, (l.cards || []).length), 0) * (cardH + cardGap) / 2);
  nodes.push({ id: 'root', kind: 'root', label: (board && board.title) || '', x: pad, y: rootY, w: rootW, h: 54 });
  lists.forEach((list, li) => {
    const cards = list.cards || [];
    const height = Math.max(cardH, cards.length * (cardH + cardGap) - cardGap);
    const listY = y;
    nodes.push({ id: 'list:' + list.id, kind: 'list', label: list.name, color: list.color, x: pad + rootW + 70, y: listY, w: listW, h: height + 18, listId: list.id });
    edges.push({ from: 'root', to: 'list:' + list.id });
    cards.forEach((card, ci) => {
      const id = 'card:' + card.id;
      nodes.push({
        id, kind: 'card', label: card.title || '—', x: pad + rootW + 70 + listW + 70,
        y: listY + 12 + ci * (cardH + cardGap), w: cardW, h: cardH,
        cardId: card.id, listId: list.id, done: !!(card.done || card.dueComplete), due: card.due || null,
      });
      edges.push({ from: 'list:' + list.id, to: id });
    });
    y += height + listGap;
  });
  const width = pad * 2 + rootW + 70 + listW + 70 + cardW;
  const height = Math.max(260, y + pad);
  return { nodes, edges, width, height };
}

export function nodeAt(nodes, x, y) {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h) return n;
  }
  return null;
}

/** Map view helpers: project lat/lng onto an equirectangular box. */
export function project(lat, lng, box) {
  const w = box && box.width ? box.width : 1000;
  const h = box && box.height ? box.height : 500;
  return { x: ((Number(lng) + 180) / 360) * w, y: ((90 - Number(lat)) / 180) * h };
}

export function unproject(x, y, box) {
  const w = box && box.width ? box.width : 1000;
  const h = box && box.height ? box.height : 500;
  return { lng: (x / w) * 360 - 180, lat: 90 - (y / h) * 180 };
}

export function mapCards(board) {
  const out = [];
  ((board && board.lists) || []).forEach(list => (list.cards || []).forEach(card => {
    const loc = card.location;
    if (loc && typeof loc.lat === 'number' && typeof loc.lng === 'number') out.push({ card, list, lat: loc.lat, lng: loc.lng, label: loc.label || card.title });
  }));
  return out;
}
