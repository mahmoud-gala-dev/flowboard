import React, { useRef, useState } from 'react';
import { Icon, cls, Modal } from '../shared/ui';
import { uid } from '../shared/store';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);
const W = 1600; const H = 900;
const COLORS = ['#1f2937', '#0C66E4', '#12894f', '#d03535', '#b26a00', '#5b5bd6'];

export default function WhiteboardPanel({ open, onClose, doc, update, lang, toasts }) {
  const boards = doc.whiteboards || [];
  const [curId, setCurId] = useState('');
  const cur = boards.find(b => b.id === curId) || boards[0] || null;
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState(COLORS[0]);
  const [sel, setSel] = useState(null);
  const svgRef = useRef(null);
  const drawRef = useRef(null);

  const patch = (p) => update(d => { d.whiteboards = (d.whiteboards || []).map(w => (w.id === cur.id ? { ...w, ...p, updatedAt: new Date().toISOString() } : w)); });

  const addBoard = () => {
    const w = { id: uid('wb'), name: L(lang, 'وايت بورد', 'Whiteboard') + ' ' + (boards.length + 1), items: [], updatedAt: new Date().toISOString() };
    update(d => { d.whiteboards = [...(d.whiteboards || []), w]; });
    setCurId(w.id);
  };

  const point = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)];
  };

  const down = (e) => {
    if (!cur) return;
    const p = point(e);
    if (tool === 'pen') {
      const stroke = { id: uid('st'), type: 'stroke', color, width: 4, points: [p] };
      drawRef.current = stroke.id;
      patch({ items: [...cur.items, stroke] });
    } else if (tool === 'note') {
      const note = { id: uid('nt'), type: 'note', x: p[0], y: p[1], text: L(lang, 'ملاحظة', 'Note'), color: '#F5CD47' };
      patch({ items: [...cur.items, note] });
      setSel(note.id);
      setTool('select');
    } else if (tool === 'text') {
      const t0 = { id: uid('tx'), type: 'text', x: p[0], y: p[1], text: L(lang, 'نص', 'Text'), color };
      patch({ items: [...cur.items, t0] });
      setSel(t0.id);
      setTool('select');
    } else if (tool === 'erase') {
      const hit = [...cur.items].reverse().find(it => (it.type === 'stroke'
        ? it.points.some(([x, y]) => Math.abs(x - p[0]) < 18 && Math.abs(y - p[1]) < 18)
        : Math.abs((it.x || 0) - p[0]) < 120 && Math.abs((it.y || 0) - p[1]) < 70));
      if (hit) patch({ items: cur.items.filter(i => i.id !== hit.id) });
    } else {
      const hit = [...cur.items].reverse().find(it => (it.type !== 'stroke' && Math.abs((it.x || 0) - p[0]) < 130 && Math.abs((it.y || 0) - p[1]) < 80));
      setSel(hit ? hit.id : null);
    }
  };
  const move = (e) => {
    if (!drawRef.current || !cur) return;
    const p = point(e);
    patch({ items: cur.items.map(it => (it.id === drawRef.current ? { ...it, points: [...it.points, p] } : it)) });
  };
  const up = () => { drawRef.current = null; };

  const selected = cur && sel ? cur.items.find(i => i.id === sel) : null;
  const setItem = (p) => patch({ items: cur.items.map(i => (i.id === sel ? { ...i, ...p } : i)) });

  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'وايت بورد', 'Whiteboards')} size="modal-xl">
      <div className="wb-wrap">
        <aside className="chat-side">
          <button className="btn btn-sm" onClick={addBoard}><Icon name="plus" size={13} />{L(lang, 'جديد', 'New')}</button>
          {boards.map(w => (
            <button key={w.id} className={cls('chat-item', cur && cur.id === w.id && 'is-on')} onClick={() => { setCurId(w.id); setSel(null); }}>
              <Icon name="image" size={13} /><span className="grow truncate small">{w.name}</span>
            </button>
          ))}
          {boards.length === 0 && <div className="tiny muted">{L(lang, 'اعمل وايت بورد الأول.', 'Create a whiteboard first.')}</div>}
        </aside>
        <section className="wb-main">
          {cur ? (
            <>
              <div className="wb-bar">
                <input className="input input-sm" value={cur.name} onChange={e => patch({ name: e.target.value })} style={{ maxWidth: 200 }} />
                <div className="segmented">
                  {[['pen', 'edit'], ['note', 'flag'], ['text', 'list'], ['select', 'grip'], ['erase', 'trash']].map(([id, icon]) => (
                    <button key={id} className={cls(tool === id && 'is-active')} onClick={() => setTool(id)} title={id}><Icon name={icon} size={13} /></button>
                  ))}
                </div>
                <div className="row" style={{ gap: 4 }}>
                  {COLORS.map(c => (
                    <button key={c} className={cls('dot-swatch', color === c && 'is-on')} style={{ background: c, width: 18, height: 18 }} onClick={() => setColor(c)} />
                  ))}
                </div>
                <div className="grow" />
                <button className="btn btn-sm" onClick={() => patch({ items: [] })}>{L(lang, 'امسح الكل', 'Clear')}</button>
              </div>
              <div className="wb-canvas">
                <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up}>
                  <rect width={W} height={H} fill="var(--surface)" />
                  {Array.from({ length: Math.floor(W / 40) }).map((_, i) => <line key={'v' + i} x1={i * 40} y1="0" x2={i * 40} y2={H} className="wb-grid" />)}
                  {Array.from({ length: Math.floor(H / 40) }).map((_, i) => <line key={'h' + i} x1="0" y1={i * 40} x2={W} y2={i * 40} className="wb-grid" />)}
                  {cur.items.map(it => {
                    if (it.type === 'stroke') {
                      return <polyline key={it.id} points={it.points.map(p => p.join(',')).join(' ')} fill="none" stroke={it.color} strokeWidth={it.width} strokeLinecap="round" />;
                    }
                    if (it.type === 'note') {
                      return (
                        <g key={it.id} className={cls(sel === it.id && 'is-sel')}>
                          <rect x={it.x - 110} y={it.y - 60} width={220} height={120} rx={10} fill={it.color} opacity=".95" />
                          <foreignObject x={it.x - 100} y={it.y - 50} width={200} height={100}>
                            <div xmlns="http://www.w3.org/1999/xhtml" className="wb-note-text">{it.text}</div>
                          </foreignObject>
                        </g>
                      );
                    }
                    return <text key={it.id} x={it.x} y={it.y} fill={it.color} className={cls('wb-text', sel === it.id && 'is-sel')}>{it.text}</text>;
                  })}
                </svg>
              </div>
              {selected && selected.type !== 'stroke' && (
                <div className="row" style={{ gap: 8 }}>
                  <input className="input input-sm grow" value={selected.text} onChange={e => setItem({ text: e.target.value })} />
                  {selected.type === 'note' && (
                    <div className="row" style={{ gap: 4 }}>
                      {['#F5CD47', '#4BCE97', '#FEA362', '#9F8FEF', '#579DFF'].map(c => (
                        <button key={c} className={cls('dot-swatch', selected.color === c && 'is-on')} style={{ background: c, width: 18, height: 18 }} onClick={() => setItem({ color: c })} />
                      ))}
                    </div>
                  )}
                  <button className="btn btn-sm" onClick={() => { patch({ items: cur.items.filter(i => i.id !== sel) }); setSel(null); }}>{L(lang, 'امسح', 'Delete')}</button>
                </div>
              )}
            </>
          ) : <div className="tiny muted">{L(lang, 'مفيش وايت بورد.', 'No whiteboard yet.')}</div>}
        </section>
      </div>
    </Modal>
  );
}
