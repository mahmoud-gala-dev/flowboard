import React, { useMemo, useRef, useState } from 'react';
import { Icon, cls, Progress, EmptyState } from '../shared/ui';
import { memberLoads } from '../shared/workload';
import { mindMapLayout, nodeAt, mapCards, project, unproject } from '../shared/mindmap';
import { sprintCards, sprintStats, burndown, activeSprint, newSprint } from '../shared/sprint';
import { todayISO } from '../shared/store';
import { fmtDate } from '../shared/store';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);

function patchBoard(update, boardId, fn) {
  update(d => { const b = d.boards.find(x => x.id === boardId); if (b) fn(b); });
}

/* ================================================================= WORKLOAD */
export function WorkloadView({ board, lang, t, matches, onOpen, update }) {
  const today = todayISO();
  const data = useMemo(() => memberLoads(board, { today }), [board, today]);
  const [pick, setPick] = useState(null);
  const all = board.lists.flatMap(l => l.cards.filter(matches).map(card => ({ card, list: l })));
  const cardsOf = (ids) => all.filter(({ card }) => ids.includes(card.id));
  const setCapacity = (id, v) => patchBoard(update, board.id, b => {
    b.members = (b.members || []).map(m => (m.id === id ? { ...m, capacity: Math.max(1, Number(v) || 1) } : m));
  });
  const maxPct = Math.max(100, ...data.rows.map(r => r.pct));

  return (
    <div className="xview workload">
      <div className="xview-head">
        <h3>{L(lang, 'توزيع الشغل', 'Workload')}</h3>
        <span className="chip">{data.totalPoints} {L(lang, 'نقطة', 'points')}</span>
        <span className="chip">{L(lang, 'السعة', 'Capacity')} {data.totalCapacity}</span>
        {data.overloadedCount > 0 && <span className="chip chip-danger">{data.overloadedCount} {L(lang, 'فوق الطاقة', 'over capacity')}</span>}
      </div>
      <div className="wl-grid">
        {data.rows.map(r => (
          <div key={r.id} className={cls('wl-card', r.overloaded && 'is-over', pick === r.id && 'is-on')} onClick={() => setPick(pick === r.id ? null : r.id)}>
            <div className="wl-top">
              <span className="avatar" style={{ background: r.color }}>{r.initials}</span>
              <div className="grow">
                <div className="small bold">{r.name ? (r.name[lang] || r.name.ar) : '—'}</div>
                <div className="tiny muted">{r.cards} {L(lang, 'كارت', 'cards')} · {r.overdue} {L(lang, 'متأخر', 'overdue')}</div>
              </div>
              <span className={cls('wl-pct', r.overloaded && 'is-over')}>{r.pct}%</span>
            </div>
            <div className="wl-track">
              <span className="wl-fill" style={{ width: Math.min(100, (r.points / Math.max(1, maxPct)) * 100) + '%', background: r.overloaded ? 'var(--danger)' : r.color }} />
              <span className="wl-cap" style={{ insetInlineStart: Math.min(100, (r.capacity / Math.max(1, maxPct)) * 100) + '%' }} title={L(lang, 'الطاقة', 'Capacity')} />
            </div>
            <div className="row-between tiny muted">
              <span>{r.points} / {r.capacity}</span>
              <span>{r.overloaded ? L(lang, 'زود ', 'over by ') + (r.points - r.capacity) : L(lang, 'فاضي ', 'free ') + r.free}</span>
            </div>
            <div className="row" style={{ gap: 6, marginTop: 6 }} onClick={e => e.stopPropagation()}>
              <span className="tiny muted">{L(lang, 'طاقته', 'Capacity')}</span>
              <input className="input input-sm" type="number" min="1" style={{ width: 74 }} value={r.capacity}
                onChange={e => setCapacity(r.id, e.target.value)} />
            </div>
          </div>
        ))}
        <div className={cls('wl-card', 'is-unassigned', pick === 'none' && 'is-on')} onClick={() => setPick(pick === 'none' ? null : 'none')}>
          <div className="wl-top">
            <span className="avatar" style={{ background: '#8590A2' }}>?</span>
            <div className="grow">
              <div className="small bold">{L(lang, 'من غير مسؤول', 'Unassigned')}</div>
              <div className="tiny muted">{data.unassigned.cards} {L(lang, 'كارت', 'cards')}</div>
            </div>
            <span className="wl-pct">{data.unassigned.points}</span>
          </div>
        </div>
      </div>
      {pick && (
        <div className="wl-list">
          <div className="xview-sub">{L(lang, 'كروت ', 'Cards for ')}{pick === 'none' ? L(lang, 'من غير مسؤول', 'unassigned') : ((data.rows.find(r => r.id === pick) || {}).name || {})[lang] || ''}</div>
          {cardsOf(pick === 'none' ? all.filter(({ card }) => !(card.memberIds || []).length).map(({ card }) => card.id) : ((data.rows.find(r => r.id === pick) || {}).cardIds || [])).map(({ card, list }) => (
            <button key={card.id} className="row xrow" onClick={() => onOpen(list.id, card.id)}>
              <Icon name="list" size={14} />
              <span className="grow truncate small">{card.title}</span>
              <span className="tiny muted">{list.name}</span>
              {card.due && <span className={cls('tiny', card.due < today && !card.done && 'text-danger')}>{fmtDate(card.due, lang)}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ================================================================= MIND MAP */
export function MindMapView({ board, lang, t, onOpen }) {
  const layout = useMemo(() => mindMapLayout(board), [board]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);
  const start = (e) => { dragRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }; };
  const move = (e) => { if (!dragRef.current) return; setPan({ x: e.clientX - dragRef.current.x, y: e.clientY - dragRef.current.y }); };
  const end = () => { dragRef.current = null; };
  const byId = new Map(layout.nodes.map(n => [n.id, n]));
  return (
    <div className="xview mindmap">
      <div className="xview-head">
        <h3>{L(lang, 'خريطة ذهنية', 'Mind map')}</h3>
        <span className="chip">{board.lists.length} {L(lang, 'قوايم', 'lists')}</span>
        <div className="grow" />
        <button className="btn btn-sm" onClick={() => setZoom(z => Math.min(1.8, z + 0.15))}><Icon name="plus" size={13} /></button>
        <button className="btn btn-sm" onClick={() => setZoom(z => Math.max(0.4, z - 0.15))}><Icon name="x" size={13} /></button>
        <button className="btn btn-sm" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>{L(lang, 'تمركز', 'Reset')}</button>
      </div>
      <div className="mm-canvas" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerLeave={end}>
        <svg width={layout.width * zoom} height={layout.height * zoom} style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}>
          <g transform={`scale(${zoom})`}>
            {layout.edges.map((e, i) => {
              const a = byId.get(e.from); const b = byId.get(e.to);
              if (!a || !b) return null;
              const x1 = a.x + a.w; const y1 = a.y + a.h / 2;
              const x2 = b.x; const y2 = b.y + b.h / 2;
              const mx = (x1 + x2) / 2;
              return <path key={i} d={`M${x1} ${y1} C${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`} className="mm-edge" />;
            })}
            {layout.nodes.map(n => (
              <g key={n.id} className={cls('mm-node', 'mm-' + n.kind, n.done && 'is-done')}
                onClick={() => { if (n.kind === 'card') onOpen(n.listId, n.cardId); }}
                onDoubleClick={() => { if (n.kind === 'list') onOpen(n.listId, (board.lists.find(l => l.id === n.listId) || { cards: [{}] }).cards[0]?.id); }}>
                <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={n.kind === 'root' ? 14 : 9} />
                {n.kind === 'list' && <rect x={n.x} y={n.y} width={5} height={n.h} rx={3} fill={n.color || '#8b93a1'} />}
                <text x={n.x + n.w - 12} y={n.y + (n.kind === 'root' ? 32 : 17)} textAnchor="end">{String(n.label || '').slice(0, n.kind === 'card' ? 20 : n.kind === 'list' ? 18 : 22)}</text>
              </g>
            ))}
          </g>
        </svg>
      </div>
      <div className="tiny muted">{L(lang, 'اسحب للتنقل، واضغط أي كارت تفتحه.', 'Drag to pan, click a card to open it.')}</div>
    </div>
  );
}

/* ================================================================= MAP */
const WORLD = 'M40 150 L120 120 L170 135 L210 110 L250 120 L300 100 L360 110 L420 95 L470 105 L520 90 L600 95 L660 110 L720 100 L780 115 L840 105 L900 120 L950 140 L940 190 L880 200 L820 190 L760 205 L700 200 L640 215 L580 205 L520 220 L460 210 L400 225 L340 215 L280 230 L220 220 L160 210 L100 200 L50 185 Z M180 250 L240 240 L300 255 L320 300 L300 360 L260 400 L230 360 L210 300 Z M700 230 L760 235 L790 280 L780 340 L740 390 L700 350 L680 300 Z M820 330 L880 325 L900 360 L870 400 L830 395 Z';
export function MapView({ board, lang, t, onOpen, update }) {
  const pins = mapCards(board);
  const [sel, setSel] = useState(null);
  const box = { width: 1000, height: 460 };
  const place = (e) => {
    if (!sel) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * box.width;
    const y = ((e.clientY - r.top) / r.height) * box.height;
    const { lat, lng } = unproject(x, y, box);
    patchBoard(update, board.id, b => {
      b.lists.forEach(l => l.cards.forEach(c => {
        if (c.id === sel.cardId) c.location = { lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100, label: c.title };
      }));
    });
    setSel(null);
  };
  const plain = board.lists.flatMap(l => l.cards.filter(c => !c.location).map(card => ({ card, list: l })));
  return (
    <div className="xview mapview">
      <div className="xview-head">
        <h3>{L(lang, 'الخريطة', 'Map')}</h3>
        <span className="chip">{pins.length} {L(lang, 'على الخريطة', 'pinned')}</span>
        {sel && <span className="chip chip-accent">{L(lang, 'اضغط على الخريطة تثبت: ', 'Click the map to place: ')}{sel.title}</span>}
      </div>
      <div className="map-wrap">
        <svg viewBox={`0 0 ${box.width} ${box.height}`} className="map-svg" onClick={place}>
          <rect x="0" y="0" width={box.width} height={box.height} className="map-sea" />
          <path d={WORLD} className="map-land" />
          {[0, 1, 2, 3, 4, 5].map(i => <line key={'h' + i} x1="0" y1={(i * box.height) / 5} x2={box.width} y2={(i * box.height) / 5} className="map-grid" />)}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => <line key={'v' + i} x1={(i * box.width) / 9} y1="0" x2={(i * box.width) / 9} y2={box.height} className="map-grid" />)}
          {pins.map(({ card, list, lat, lng }) => {
            const p = project(lat, lng, box);
            return (
              <g key={card.id} className="map-pin" onClick={(e) => { e.stopPropagation(); onOpen(list.id, card.id); }}>
                <circle cx={p.x} cy={p.y} r="7" />
                <text x={p.x + 10} y={p.y + 4}>{String(card.title || '').slice(0, 22)}</text>
              </g>
            );
          })}
        </svg>
        <div className="map-side">
          <div className="tiny muted">{L(lang, 'كروت من غير موقع — اضغط واحد وبعدها اضغط على الخريطة.', 'Cards without a location — pick one, then click the map.')}</div>
          {plain.slice(0, 30).map(({ card, list }) => (
            <button key={card.id} className={cls('row xrow', sel && sel.cardId === card.id && 'is-on')}
              onClick={() => setSel(sel && sel.cardId === card.id ? null : { cardId: card.id, title: card.title })}>
              <Icon name="flag" size={13} /><span className="grow truncate small">{card.title}</span>
            </button>
          ))}
          {plain.length === 0 && <div className="tiny muted">{L(lang, 'كل الكروت ليها موقع.', 'Every card has a location.')}</div>}
        </div>
      </div>
    </div>
  );
}

/* ================================================================= GALLERY */
export function GalleryView({ board, lang, t, matches, onOpen }) {
  const cards = board.lists.flatMap(l => l.cards.filter(matches).map(card => ({ card, list: l })));
  if (!cards.length) return <EmptyState icon="image" title={L(lang, 'مفيش كروت', 'No cards')} />;
  return (
    <div className="xview gallery">
      <div className="xview-head"><h3>{L(lang, 'معرض', 'Gallery')}</h3><span className="chip">{cards.length}</span></div>
      <div className="gal-grid">
        {cards.map(({ card, list }) => (
          <button key={card.id} className="gal-card" onClick={() => onOpen(list.id, card.id)}>
            <span className="gal-img" style={card.coverImage ? { backgroundImage: `url(${card.coverImage})` } : { background: card.cover || 'linear-gradient(135deg,#0C66E4,#5b5bd6)' }}>
              {(card.stickers || []).length > 0 && <span className="gal-stickers">{card.stickers.slice(0, 3).join(' ')}</span>}
            </span>
            <span className="gal-body">
              <span className="small bold truncate">{card.title || '—'}</span>
              <span className="tiny muted">{list.name}{card.due ? ' · ' + fmtDate(card.due, lang) : ''}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ================================================================= EMBED */
export function EmbedView({ board, lang, t, matches, onOpen, update }) {
  const cards = board.lists.flatMap(l => l.cards.filter(matches).map(card => ({ card, list: l })));
  const withEmbed = cards.filter(({ card }) => card.embed && card.embed.url);
  const [url, setUrl] = useState('');
  const [target, setTarget] = useState('');
  const save = () => {
    if (!target || !url.trim()) return;
    const u = url.trim().startsWith('http') ? url.trim() : 'https://' + url.trim();
    patchBoard(update, board.id, b => b.lists.forEach(l => l.cards.forEach(c => { if (c.id === target) c.embed = { url: u, at: new Date().toISOString() }; })));
    setUrl(''); setTarget('');
  };
  return (
    <div className="xview embedview">
      <div className="xview-head"><h3>{L(lang, 'تضمين', 'Embed')}</h3><span className="chip">{withEmbed.length}</span></div>
      <div className="row wrap" style={{ gap: 8, marginBottom: 10 }}>
        <select className="select input-sm" value={target} onChange={e => setTarget(e.target.value)} style={{ minWidth: 180 }}>
          <option value="">{L(lang, 'اختار كارت…', 'Pick a card…')}</option>
          {cards.map(({ card }) => <option key={card.id} value={card.id}>{card.title}</option>)}
        </select>
        <input className="input input-sm grow" placeholder="https://www.youtube.com/embed/…" value={url} onChange={e => setUrl(e.target.value)} />
        <button className="btn btn-sm btn-primary" onClick={save}>{L(lang, 'ضمّن', 'Embed')}</button>
      </div>
      <div className="emb-grid">
        {withEmbed.map(({ card, list }) => (
          <div key={card.id} className="emb-card">
            <div className="row-between">
              <button className="small bold truncate grow" style={{ textAlign: 'start' }} onClick={() => onOpen(list.id, card.id)}>{card.title}</button>
              <button className="icon-btn" onClick={() => patchBoard(update, board.id, b => b.lists.forEach(l => l.cards.forEach(c => { if (c.id === card.id) c.embed = null; })))}><Icon name="x" size={12} /></button>
            </div>
            <iframe title={card.title} src={card.embed.url} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" />
          </div>
        ))}
        {withEmbed.length === 0 && <div className="tiny muted">{L(lang, 'مفيش كروت متضمنة بعد.', 'Nothing embedded yet.')}</div>}
      </div>
    </div>
  );
}

/* ================================================================= SHEET */
export function SheetView({ board, lang, t, matches, onOpen, update }) {
  const rows = board.lists.flatMap(l => l.cards.filter(matches).map(card => ({ card, list: l })));
  const patch = (listId, cardId, p) => patchBoard(update, board.id, b => {
    const l = b.lists.find(x => x.id === listId); const c = l && l.cards.find(x => x.id === cardId);
    if (c) Object.assign(c, p);
  });
  return (
    <div className="xview sheetview">
      <div className="xview-head"><h3>{L(lang, 'شيت', 'Sheet')}</h3><span className="chip">{rows.length}</span><span className="tiny muted">{L(lang, 'كل خانة قابلة للتعديل', 'Every cell is editable')}</span></div>
      <div className="sheet-scroll">
        <table className="sheet-table">
          <thead><tr>
            <th>{L(lang, 'الكارت', 'Card')}</th><th>{L(lang, 'القايمة', 'List')}</th><th>{L(lang, 'المسؤول', 'Owner')}</th>
            <th>{L(lang, 'الاستحقاق', 'Due')}</th><th>{L(lang, 'نقاط', 'Points')}</th><th>{L(lang, 'تم', 'Done')}</th>
          </tr></thead>
          <tbody>
            {rows.map(({ card, list }) => (
              <tr key={card.id} className={cls(card.done && 'is-done')}>
                <td><input className="cell-input" value={card.title} onChange={e => patch(list.id, card.id, { title: e.target.value })} onDoubleClick={() => onOpen(list.id, card.id)} /></td>
                <td>
                  <select className="select input-sm" value={list.id} onChange={e => {
                    const to = e.target.value;
                    update(d => {
                      const b = d.boards.find(x => x.id === board.id);
                      const from = b.lists.find(x => x.id === list.id); const dest = b.lists.find(x => x.id === to);
                      if (!from || !dest) return;
                      const i = from.cards.findIndex(x => x.id === card.id);
                      if (i < 0) return;
                      const [c] = from.cards.splice(i, 1); dest.cards.push(c);
                    });
                  }}>
                    {board.lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </td>
                <td>
                  <select className="select input-sm" value={(card.memberIds || [])[0] || ''} onChange={e => patch(list.id, card.id, { memberIds: e.target.value ? [e.target.value] : [] })}>
                    <option value="">—</option>
                    {(board.members || []).map(m => <option key={m.id} value={m.id}>{m.initials}</option>)}
                  </select>
                </td>
                <td><input type="date" className="cell-input" value={card.due || ''} onChange={e => patch(list.id, card.id, { due: e.target.value || null })} /></td>
                <td><input type="number" className="cell-input" style={{ width: 64 }} value={card.points || ''} onChange={e => patch(list.id, card.id, { points: Number(e.target.value) || null })} /></td>
                <td><input type="checkbox" checked={!!card.done} onChange={e => patch(list.id, card.id, { done: e.target.checked, completedAt: e.target.checked ? new Date().toISOString() : null })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ================================================================= SPRINT */
export function SprintView({ board, lang, t, matches, onOpen, update, toasts }) {
  const today = todayISO();
  const sprints = board.sprints || [];
  const [pickId, setPickId] = useState(() => (activeSprint(board, today) || {}).id || (sprints[0] || {}).id || '');
  const sprint = sprints.find(s => s.id === pickId) || null;
  const stats = sprint ? sprintStats(board, sprint, today) : null;
  const burn = sprint ? burndown(board, sprint, { today }) : null;
  const backlog = board.lists.flatMap(l => l.cards.filter(c => !c.sprintId && matches(c)).map(card => ({ card, list: l })));
  const inSprint = sprint ? sprintCards(board, sprint) : [];

  const addSprint = () => patchBoard(update, board.id, b => {
    const s = newSprint(L(lang, 'سبرنت', 'Sprint') + ' ' + (((b.sprints || []).length) + 1), today, 14);
    b.sprints = [...(b.sprints || []), s];
    setPickId(s.id);
  });
  const setStatus = (status) => patchBoard(update, board.id, b => { const s = (b.sprints || []).find(x => x.id === sprint.id); if (s) s.status = status; });
  const assign = (cardId, on) => patchBoard(update, board.id, b => b.lists.forEach(l => l.cards.forEach(c => { if (c.id === cardId) c.sprintId = on ? sprint.id : null; })));

  const W = 640; const H = 200;
  const pts = burn ? burn.rows.map(r => r.ideal) : [];
  const maxY = Math.max(1, ...pts, ...(burn ? burn.rows.map(r => r.remaining || 0) : [0]));
  const px = (i) => (burn && burn.rows.length > 1 ? (i / (burn.rows.length - 1)) * (W - 40) + 30 : 30);
  const py = (v) => H - 24 - (v / maxY) * (H - 44);
  const idealPath = burn ? burn.rows.map((r, i) => `${i ? 'L' : 'M'}${px(i)} ${py(r.ideal)}`).join(' ') : '';
  const realPts = burn ? burn.rows.map((r, i) => (r.remaining === null ? null : `${px(i)} ${py(r.remaining)}`)).filter(Boolean) : [];
  const realPath = realPts.length ? 'M' + realPts.join(' L') : '';

  return (
    <div className="xview sprintview">
      <div className="xview-head">
        <h3>{L(lang, 'السبرنتات', 'Sprints')}</h3>
        <select className="select input-sm" value={pickId} onChange={e => setPickId(e.target.value)} style={{ minWidth: 160 }}>
          {sprints.map(s => <option key={s.id} value={s.id}>{s.name} · {s.start} → {s.end}</option>)}
          {sprints.length === 0 && <option value="">{L(lang, 'مفيش سبرنت', 'No sprint yet')}</option>}
        </select>
        <button className="btn btn-sm" onClick={addSprint}><Icon name="plus" size={13} />{L(lang, 'سبرنت جديد', 'New sprint')}</button>
        {sprint && <>
          <button className={cls('btn btn-sm', sprint.status === 'active' && 'btn-primary')} onClick={() => setStatus('active')}>{L(lang, 'شغّال', 'Active')}</button>
          <button className="btn btn-sm" onClick={() => setStatus('closed')}>{L(lang, 'اقفله', 'Close')}</button>
        </>}
      </div>
      {!sprint ? <EmptyState icon="timeline" title={L(lang, 'ابدأ سبرنت', 'Start a sprint')} sub={L(lang, 'اضغط «سبرنت جديد» ويبقى عندك burndown وحساب.', 'Create one to get a burndown and stats.')} /> : (
        <>
          <div className="sp-stats">
            <div className="sp-stat"><span className="tiny muted">{L(lang, 'كروت', 'Cards')}</span><b>{stats.done}/{stats.total}</b></div>
            <div className="sp-stat"><span className="tiny muted">{L(lang, 'نقاط', 'Points')}</span><b>{stats.donePoints}/{stats.points}</b></div>
            <div className="sp-stat"><span className="tiny muted">{L(lang, 'متبقي', 'Left')}</span><b>{stats.isLate ? L(lang, 'متأخر', 'late') : stats.left + ' ' + L(lang, 'يوم', 'days')}</b></div>
            <div className="sp-stat"><span className="tiny muted">{L(lang, 'الإنجاز', 'Progress')}</span><b>{stats.pct}%</b></div>
          </div>
          <div className="sp-burn">
            <svg viewBox={`0 0 ${W} ${H}`} className="burn-svg">
              <line x1="30" y1={H - 24} x2={W - 10} y2={H - 24} className="burn-axis" />
              <line x1="30" y1="12" x2="30" y2={H - 24} className="burn-axis" />
              <path d={idealPath} className="burn-ideal" />
              {realPath && <path d={realPath} className="burn-real" />}
              {burn.rows.map((r, i) => (r.today ? <line key={r.date} x1={px(i)} y1="12" x2={px(i)} y2={H - 24} className="burn-today" /> : null))}
            </svg>
            <div className="row" style={{ gap: 14 }}>
              <span className="tiny"><span className="lg-ideal" />{L(lang, 'المثالي', 'Ideal')}</span>
              <span className="tiny"><span className="lg-real" />{L(lang, 'الفعلي', 'Actual')}</span>
            </div>
          </div>
          <div className="sp-cols">
            <div className="sp-col">
              <div className="xview-sub">{L(lang, 'داخل السبرنت', 'In the sprint')} ({inSprint.length})</div>
              {inSprint.map(({ card, list }) => (
                <div key={card.id} className="row xrow">
                  <button className="grow truncate small" style={{ textAlign: 'start' }} onClick={() => onOpen(list.id, card.id)}>{card.title}</button>
                  <span className="tiny muted">{card.points || 1}p</span>
                  <button className="icon-btn" onClick={() => assign(card.id, false)}><Icon name="x" size={12} /></button>
                </div>
              ))}
              {inSprint.length === 0 && <div className="tiny muted">{L(lang, 'ضيف كروت من الـbacklog.', 'Add cards from the backlog.')}</div>}
            </div>
            <div className="sp-col">
              <div className="xview-sub">{L(lang, 'Backlog', 'Backlog')} ({backlog.length})</div>
              {backlog.slice(0, 40).map(({ card, list }) => (
                <div key={card.id} className="row xrow">
                  <button className="grow truncate small" style={{ textAlign: 'start' }} onClick={() => onOpen(list.id, card.id)}>{card.title}</button>
                  <button className="icon-btn" onClick={() => assign(card.id, true)}><Icon name="plus" size={12} /></button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
