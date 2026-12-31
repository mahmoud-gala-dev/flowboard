import React, { useState } from 'react';
import { Icon, cls, Modal, EmptyState } from '../shared/ui';
import { uid } from '../shared/store';
import { collectionBoards, collectionStats, runView, viewLabel } from '../shared/collections';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);
const COLORS = ['#0C66E4', '#AF59E1', '#2ABB7F', '#F5A623', '#E2483D', '#626F86'];

export default function CollectionsPanel({ open, onClose, doc, update, t, lang, toasts, onOpenCard, onCreateBoard }) {
  const [tab, setTab] = useState('collections');
  const [results, setResults] = useState(null);
  const [resultsName, setResultsName] = useState('');
  const [form, setForm] = useState({ name: '', query: '', boardId: '', done: '', due: '' });
  const [search, setSearch] = useState({ name: '', query: '' });
  const boards = (doc.boards || []).filter(b => !b.closed);
  const collections = doc.collections || [];
  const views = doc.workspaceViews || [];
  const tpls = doc.workspaceTemplates || [];
  const searches = doc.savedSearches || [];

  const show = (name, items) => { setResultsName(name); setResults(items); };

  const addCollection = () => {
    const c = { id: uid('col'), name: L(lang, 'مجموعة', 'Collection') + ' ' + (collections.length + 1), color: COLORS[collections.length % COLORS.length], boardIds: [] };
    update(d => { d.collections = [...(d.collections || []), c]; });
  };
  const patchCollection = (id, p) => update(d => { d.collections = (d.collections || []).map(c => (c.id === id ? { ...c, ...p } : c)); });
  const delCollection = (id) => update(d => { d.collections = (d.collections || []).filter(c => c.id !== id); });

  const addView = () => {
    if (!form.name.trim()) return;
    const v = { id: uid('wv'), name: form.name.trim(), query: form.query, boardId: form.boardId || null, f: { done: form.done || null, due: form.due || null }, createdAt: new Date().toISOString() };
    update(d => { d.workspaceViews = [...(d.workspaceViews || []), v]; });
    setForm({ name: '', query: '', boardId: '', done: '', due: '' });
  };
  const addSearch = () => {
    if (!search.name.trim() || !search.query.trim()) return;
    const s = { id: uid('ss'), name: search.name.trim(), query: search.query.trim(), createdAt: new Date().toISOString() };
    update(d => { d.savedSearches = [...(d.savedSearches || []), s]; });
    setSearch({ name: '', query: '' });
  };

  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'المجموعات والـviews', 'Collections and views')} size="modal-lg">
      <div className="segmented" style={{ alignSelf: 'flex-start', marginBottom: 10 }}>
        <button className={cls(tab === 'collections' && 'is-active')} onClick={() => setTab('collections')}>{L(lang, 'مجموعات', 'Collections')}</button>
        <button className={cls(tab === 'views' && 'is-active')} onClick={() => setTab('views')}>{L(lang, 'views', 'Views')}</button>
        <button className={cls(tab === 'templates' && 'is-active')} onClick={() => setTab('templates')}>{L(lang, 'قوالب', 'Templates')}</button>
        <button className={cls(tab === 'searches' && 'is-active')} onClick={() => setTab('searches')}>{L(lang, 'بحث محفوظ', 'Saved searches')}</button>
      </div>

      {tab === 'collections' && (
        <div className="col" style={{ gap: 10, paddingBottom: 12 }}>
          <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={addCollection}><Icon name="plus" size={13} />{L(lang, 'مجموعة', 'Collection')}</button>
          {collections.map(c => {
            const st = collectionStats(doc, c);
            return (
              <div key={c.id} className="col-panel" style={{ borderInlineStart: `4px solid ${c.color}` }}>
                <div className="row" style={{ gap: 8 }}>
                  <input className="input input-sm grow" value={c.name} onChange={e => patchCollection(c.id, { name: e.target.value })} />
                  <div className="row" style={{ gap: 4 }}>
                    {COLORS.map(col => <button key={col} className={cls('dot-swatch', c.color === col && 'is-on')} style={{ background: col, width: 16, height: 16 }} onClick={() => patchCollection(c.id, { color: col })} />)}
                  </div>
                  <button className="icon-btn" onClick={() => delCollection(c.id)}><Icon name="trash" size={13} /></button>
                </div>
                <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                  {boards.map(b => (
                    <button key={b.id} className={cls('chip', (c.boardIds || []).includes(b.id) && 'chip-accent')}
                      onClick={() => patchCollection(c.id, { boardIds: (c.boardIds || []).includes(b.id) ? c.boardIds.filter(x => x !== b.id) : [...(c.boardIds || []), b.id] })}>
                      {b.title}
                    </button>
                  ))}
                </div>
                <div className="tiny muted" style={{ marginTop: 4 }}>{st.boards} {L(lang, 'بورد', 'boards')} · {st.cards} {L(lang, 'كارت', 'cards')} · {st.done} {L(lang, 'تم', 'done')}{st.overdue ? ' · ' + st.overdue + ' ' + L(lang, 'متأخر', 'overdue') : ''}</div>
              </div>
            );
          })}
          {collections.length === 0 && <EmptyState icon="layers" title={L(lang, 'مفيش مجموعات', 'No collections')} sub={L(lang, 'المجموعة بتجمع بوردات في مكان واحد.', 'A collection groups boards together.')} />}
        </div>
      )}

      {tab === 'views' && (
        <div className="col" style={{ gap: 10, paddingBottom: 12 }}>
          <div className="row wrap" style={{ gap: 6 }}>
            <input className="input input-sm" placeholder={L(lang, 'اسم الـview', 'View name')} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} style={{ maxWidth: 150 }} />
            <input className="input input-sm" placeholder={L(lang, 'بحث نصي', 'Text search')} value={form.query} onChange={e => setForm({ ...form, query: e.target.value })} style={{ maxWidth: 150 }} />
            <select className="select input-sm" value={form.boardId} onChange={e => setForm({ ...form, boardId: e.target.value })}>
              <option value="">{L(lang, 'كل البوردات', 'All boards')}</option>
              {boards.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
            </select>
            <select className="select input-sm" value={form.done} onChange={e => setForm({ ...form, done: e.target.value })}>
              <option value="">{L(lang, 'مفتوح ومقفول', 'Open and done')}</option>
              <option value="open">{L(lang, 'مفتوح', 'Open')}</option>
              <option value="done">{L(lang, 'تم', 'Done')}</option>
            </select>
            <select className="select input-sm" value={form.due} onChange={e => setForm({ ...form, due: e.target.value })}>
              <option value="">{L(lang, 'أي استحقاق', 'Any due')}</option>
              <option value="overdue">{L(lang, 'متأخر', 'Overdue')}</option>
              <option value="week">{L(lang, 'خلال أسبوع', 'Next 7 days')}</option>
              <option value="none">{L(lang, 'بدون تاريخ', 'No date')}</option>
            </select>
            <button className="btn btn-sm btn-primary" onClick={addView}><Icon name="plus" size={13} />{L(lang, 'حفظ', 'Save')}</button>
          </div>
          {views.map(v => (
            <div key={v.id} className="row" style={{ gap: 8, border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px' }}>
              <div className="grow"><div className="small bold">{v.name}</div><div className="tiny muted">{viewLabel(v, lang) || L(lang, 'كل الكروت', 'everything')}</div></div>
              <button className="btn btn-sm" onClick={() => show(v.name, runView(doc, v))}>{L(lang, 'افتح', 'Open')}</button>
              <button className="icon-btn" onClick={() => update(d => { d.workspaceViews = (d.workspaceViews || []).filter(x => x.id !== v.id); })}><Icon name="x" size={12} /></button>
            </div>
          ))}
          {views.length === 0 && <div className="tiny muted">{L(lang, 'اعمل view يجمّع كروت من كل البوردات.', 'Create a view across all boards.')}</div>}
        </div>
      )}

      {tab === 'templates' && (
        <div className="col" style={{ gap: 10, paddingBottom: 12 }}>
          <div className="row wrap" style={{ gap: 6 }}>
            <select className="select input-sm" id="wstpl-src">
              {boards.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
            </select>
            <button className="btn btn-sm" onClick={() => {
              const sel = document.getElementById('wstpl-src');
              const b = boards.find(x => x.id === (sel && sel.value));
              if (!b) return;
              update(d => { d.workspaceTemplates = [...(d.workspaceTemplates || []), { id: uid('wt'), name: b.title, board: JSON.parse(JSON.stringify(b)), createdAt: new Date().toISOString() }]; });
              toasts.push(L(lang, 'اتحفظ كقالب', 'Saved as a template'));
            }}><Icon name="copy" size={13} />{L(lang, 'احفظ البورد كقالب', 'Save board as template')}</button>
          </div>
          {tpls.map(tp => (
            <div key={tp.id} className="row" style={{ gap: 8, border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px' }}>
              <div className="grow"><div className="small bold">{tp.name}</div><div className="tiny muted">{(tp.board.lists || []).length} {L(lang, 'قوايم', 'lists')}</div></div>
              <button className="btn btn-sm btn-primary" onClick={() => {
                const copy = JSON.parse(JSON.stringify(tp.board));
                copy.id = uid('b'); copy.title = tp.name + ' ' + L(lang, '(نسخة)', '(copy)'); copy.closed = false; copy.starred = false;
                copy.lists = copy.lists.map(l => ({ ...l, id: uid('l'), cards: l.cards.map(c => ({ ...c, id: uid('c') })) }));
                update(d => { d.boards.unshift(copy); });
                toasts.push(L(lang, 'اتعمل بورد من القالب', 'Board created from template'));
                if (onCreateBoard) onCreateBoard(copy.id);
              }}>{L(lang, 'بورد جديد', 'New board')}</button>
              <button className="icon-btn" onClick={() => update(d => { d.workspaceTemplates = (d.workspaceTemplates || []).filter(x => x.id !== tp.id); })}><Icon name="trash" size={13} /></button>
            </div>
          ))}
          {tpls.length === 0 && <div className="tiny muted">{L(lang, 'مفيش قوالب على مستوى الـworkspace.', 'No workspace templates yet.')}</div>}
        </div>
      )}

      {tab === 'searches' && (
        <div className="col" style={{ gap: 10, paddingBottom: 12 }}>
          <div className="row wrap" style={{ gap: 6 }}>
            <input className="input input-sm" placeholder={L(lang, 'الاسم', 'Name')} value={search.name} onChange={e => setSearch({ ...search, name: e.target.value })} style={{ maxWidth: 140 }} />
            <input className="input input-sm" placeholder={L(lang, 'كلمات البحث', 'Search words')} value={search.query} onChange={e => setSearch({ ...search, query: e.target.value })} style={{ maxWidth: 180 }} />
            <button className="btn btn-sm btn-primary" onClick={addSearch}><Icon name="plus" size={13} />{L(lang, 'حفظ', 'Save')}</button>
          </div>
          {searches.map(s => (
            <div key={s.id} className="row" style={{ gap: 8, border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px' }}>
              <div className="grow"><div className="small bold">{s.name}</div><div className="tiny muted">"{s.query}"</div></div>
              <button className="btn btn-sm" onClick={() => show(s.name, runView(doc, { query: s.query }))}>{L(lang, 'افتح', 'Open')}</button>
              <button className="icon-btn" onClick={() => update(d => { d.savedSearches = (d.savedSearches || []).filter(x => x.id !== s.id); })}><Icon name="x" size={12} /></button>
            </div>
          ))}
          {searches.length === 0 && <div className="tiny muted">{L(lang, 'احفظ بحث تتكرر عليه.', 'Save a search you repeat.')}</div>}
        </div>
      )}

      {results && (
        <div className="view-results">
          <div className="row-between"><b className="small">{resultsName}</b><span className="tiny muted">{results.length}</span>
            <button className="icon-btn" onClick={() => setResults(null)}><Icon name="x" size={13} /></button></div>
          {results.slice(0, 60).map(({ board, list, card }) => (
            <button key={board.id + card.id} className="row xrow" onClick={() => onOpenCard(board.id, card.id)}>
              <Icon name="list" size={13} />
              <span className="grow truncate small">{card.title}</span>
              <span className="tiny muted">{board.title} · {list.name}</span>
              {card.due && <span className="tiny muted">{card.due}</span>}
            </button>
          ))}
          {results.length === 0 && <div className="tiny muted">{L(lang, 'مفيش نتايج', 'No matches')}</div>}
        </div>
      )}
    </Modal>
  );
}
