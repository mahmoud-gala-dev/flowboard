import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, cls, Modal, EmptyState, Checkbox, Progress } from '../shared/ui';
import { useDnd } from '../shared/dnd';
import { newCard, newList, LIST_COLORS, COVERS, dueState, REMINDERS } from './seed';
import {
  backgroundStyle, boardTextColor, boardTextMode, allBackgrounds, backgroundName,
  resolveBoardBackground, TRELLO_PHOTOS, TRELLO_SOLIDS, TRELLO_GRADIENTS,
} from './backgrounds';
import { uid, fmtDate, downloadJSON, todayISO } from '../shared/store';

const TODAY = () => todayISO();

export default function BoardView({ board, update, t, lang, toasts, confirm, menu, onBack, onSearch, onHelp }) {
  const dnd = useDnd();
  const [openCard, setOpenCard] = useState(null);
  const [composer, setComposer] = useState(null);
  const [addingList, setAddingList] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [info, setInfo] = useState(null);            // 'background' | 'share' | 'automation' | 'powerups' | 'filters' | 'templates'
  const [bgTab, setBgTab] = useState('colors');      // 'colors' | 'photos' | 'custom'
  const bgFileRef = useRef(null);
  const [view, setView] = useState('board');         // 'board' | 'table'
  const [query, setQuery] = useState('');
  const [fLabels, setFLabels] = useState([]);
  const [fMembers, setFMembers] = useState([]);
  const [fDue, setFDue] = useState(null);
  const [selected, setSelected] = useState([]);
  const dragged = useRef(false);
  const canvasRef = useRef(null);
  const spaceHeld = useRef(false);

  const B = (d) => d.boards.find(b => b.id === board.id);
  const me = board.members?.[0];

  /* ---------------- background ---------------- */
  const bgStyle = backgroundStyle(board);
  const bgFg = boardTextColor(board);
  const bgMode = boardTextMode(board);
  const bg = resolveBoardBackground(board);
  const setBackground = (id, extra = {}) => patchBoard({ background: id, backgroundImage: null, ...extra });
  const onBgUpload = (file) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { toasts.push(lang === 'ar' ? 'الصورة أكبر من 4 ميجا' : 'Image is larger than 4 MB'); return; }
    const fr = new FileReader();
    fr.onload = () => {
      patchBoard({ background: 'custom', backgroundImage: String(fr.result), backgroundText: board.backgroundText || 'light', backgroundTile: false });
      toasts.push(lang === 'ar' ? 'الخلفية اتغيّرت' : 'Background updated');
    };
    fr.readAsDataURL(file);
  };

  /* ---------------- board ops ---------------- */
  const patchBoard = (patch, opts) => update(d => { Object.assign(B(d), patch); }, opts);
  const addList = (name) => update(d => { B(d).lists.push(newList(name, LIST_COLORS[B(d).lists.length % LIST_COLORS.length])); });
  const patchList = (listId, patch) => update(d => { const l = B(d).lists.find(x => x.id === listId); if (l) Object.assign(l, patch); });
  const sortCards = (listId, mode) => update(d => {
    const l = B(d).lists.find(x => x.id === listId);
    if (!l) return;
    const cmp = {
      due: (a, b) => (a.due || '9999').localeCompare(b.due || '9999'),
      name: (a, b) => (a.title || '').localeCompare(b.title || ''),
      created: (a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''),
    }[mode];
    l.cards = [...l.cards].sort(cmp);
  });
  const deleteList = async (listId) => {
    const l = board.lists.find(x => x.id === listId);
    const ok = await confirm.ask({ title: t('confirm_delete_list'), body: l?.name, confirmText: t('yes_delete'), cancelText: t('cancel') });
    if (ok) update(d => { B(d).lists = B(d).lists.filter(x => x.id !== listId); });
  };
  const moveList = (from, to) => update(d => {
    const lists = B(d).lists;
    if (to < 0 || to > lists.length || from === to) return;
    const [item] = lists.splice(from, 1);
    lists.splice(to > from ? to - 1 : to, 0, item);
  });

  /* ---------------- card ops ---------------- */
  const addCard = (listId, title) => {
    if (!title.trim()) return;
    update(d => {
      const b = B(d);
      const l = b.lists.find(x => x.id === listId);
      const card = newCard(title.trim());
      if (b.rules?.autoDue && /اليوم|today/i.test(l.name)) card.due = TODAY();
      l.cards.push(card);
    });
  };
  const patchCard = (listId, cardId, patch, opts) => update(d => {
    const b = B(d);
    const l = b.lists.find(x => x.id === listId);
    const c = l?.cards.find(x => x.id === cardId);
    if (!c) return;
    Object.assign(c, patch);
    if (opts?.log) {
      c.actions = [{ id: uid('a'), at: new Date().toISOString(), text: opts.log }, ...(c.actions || [])].slice(0, 40);
    }
    if (b.rules?.autoMoveDone && patch.done === true) {
      const doneList = b.lists.find(x => /خلص|done|complete/i.test(x.name)) || b.lists[b.lists.length - 1];
      if (doneList && doneList.id !== l.id) {
        const i = l.cards.findIndex(x => x.id === cardId);
        const [moved] = l.cards.splice(i, 1);
        moved.actions = [{ id: uid('a'), at: new Date().toISOString(), text: (lang === 'ar' ? 'نُقل تلقائيًا إلى ' : 'Automoved to ') + doneList.name }, ...(moved.actions || [])];
        doneList.cards.push(moved);
      }
    }
  }, opts);
  const deleteCard = (listId, cardId) => update(d => {
    const l = B(d).lists.find(x => x.id === listId);
    l.cards = l.cards.filter(x => x.id !== cardId);
  });
  const archiveCard = (listId, cardId) => {
    update(d => {
      const l = B(d).lists.find(x => x.id === listId);
      const i = l.cards.findIndex(x => x.id === cardId);
      if (i < 0) return;
      const [c] = l.cards.splice(i, 1);
      B(d).archive.cards.unshift({ ...c, fromList: listId, fromListName: l.name, archivedAt: new Date().toISOString() });
    });
    setOpenCard(null);
    toasts.push(t('card_archived'));
  };
  const duplicateCard = (listId, cardId) => update(d => {
    const l = B(d).lists.find(x => x.id === listId);
    const i = l.cards.findIndex(x => x.id === cardId);
    if (i < 0) return;
    const copy = JSON.parse(JSON.stringify(l.cards[i]));
    copy.id = uid('c');
    copy.title = copy.title + ' (copy)';
    l.cards.splice(i + 1, 0, copy);
  });
  const moveCard = (cardId, fromListId, toListId, index) => {
    if (!toListId) return;
    update(d => {
      const from = B(d).lists.find(x => x.id === fromListId);
      const to = B(d).lists.find(x => x.id === toListId);
      if (!from || !to) return;
      const i = from.cards.findIndex(x => x.id === cardId);
      if (i < 0) return;
      const [c] = from.cards.splice(i, 1);
      let at = index;
      if (from === to && i < index) at = index - 1;
      to.cards.splice(Math.max(0, Math.min(at, to.cards.length)), 0, c);
    });
  };

  /* ---------------- bulk ---------------- */
  const toggleSel = (id) => setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  const bulk = async (kind) => {
    if (kind === 'archive') {
      update(d => {
        const b = B(d);
        b.lists.forEach(l => {
          const keep = [];
          l.cards.forEach(c => {
            if (selected.includes(c.id)) b.archive.cards.unshift({ ...c, fromList: l.id, fromListName: l.name, archivedAt: new Date().toISOString() });
            else keep.push(c);
          });
          l.cards = keep;
        });
      });
    } else if (kind === 'done') {
      update(d => { B(d).lists.forEach(l => l.cards.forEach(c => { if (selected.includes(c.id)) c.done = true; })); });
    }
    setSelected([]);
  };

  /* ---------------- panning ---------------- */
  const pan = useRef(null);
  const onCanvasDown = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const isBg = e.target === canvas || e.target.dataset.pan === '1';
    if (!isBg && !spaceHeld.current) return;
    pan.current = { x: e.clientX, y: e.clientY, sl: canvas.scrollLeft, st: canvas.scrollTop };
    canvas.classList.add('panning');
    const move = (ev) => {
      if (!pan.current) return;
      canvas.scrollLeft = pan.current.sl - (ev.clientX - pan.current.x);
      canvas.scrollTop = pan.current.st - (ev.clientY - pan.current.y);
    };
    const up = () => { pan.current = null; canvas.classList.remove('panning'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  useEffect(() => {
    const down = (e) => { if (e.code === 'Space' && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) spaceHeld.current = true; };
    const up = (e) => { if (e.code === 'Space') spaceHeld.current = false; };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  /* ---------------- keyboard ---------------- */
  useEffect(() => {
    const onKey = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (e.key === 'Escape' && selected.length) { setSelected([]); return; }
      if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey) {
        const last = board.lists[board.lists.length - 1];
        if (last) { e.preventDefault(); setComposer(last.id); }
      } else if (e.key.toLowerCase() === 'l' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault(); setAddingList(true);
      } else if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault(); setInfo('filters');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [board.lists, selected]);

  /* ---------------- filtering ---------------- */
  const matches = (card) => {
    const q = query.trim().toLowerCase();
    if (q && !(card.title + ' ' + (card.desc || '')).toLowerCase().includes(q)) return false;
    if (fLabels.length && !card.labelIds.some(id => fLabels.includes(id))) return false;
    if (fMembers.length && !(card.memberIds || []).some(id => fMembers.includes(id))) return false;
    if (fDue === 'overdue' && !(card.due && card.due < TODAY() && !card.done)) return false;
    if (fDue === 'week' && !(card.due && card.due <= addDays(7) && card.due >= TODAY())) return false;
    if (fDue === 'none' && card.due) return false;
    return true;
  };
  const activeFilters = fLabels.length + fMembers.length + (fDue ? 1 : 0);

  const card = openCard ? board.lists.find(l => l.id === openCard.listId)?.cards.find(c => c.id === openCard.cardId) : null;
  const listOfCard = openCard ? board.lists.find(l => l.id === openCard.listId) : null;
  const totalCards = board.lists.reduce((n, l) => n + l.cards.length, 0);

  return (
    <div className={cls('main', 'board-text-' + bgMode, (bg.type === 'photo' || bg.type === 'custom') && 'board-has-photo')}
      style={{ ...bgStyle, '--board-fg': bgFg }}>
      <div className="board-head">
        <button className="icon-btn" onClick={onBack} title={t('boards')}><Icon name="chevron" style={{ transform: lang === 'ar' ? 'rotate(180deg)' : 'none' }} /></button>
        <input className="board-title-input" value={board.title} onChange={e => patchBoard({ title: e.target.value }, { noHistory: true })} />
        <button className={cls('icon-btn', board.starred && 'is-active')} onClick={() => patchBoard({ starred: !board.starred })} title={t('star')}><Icon name="star" /></button>
        <span className="chip hide-mobile">{board.lists.length} {t('lists')}</span>
        <span className="chip hide-mobile">{totalCards} {lang === 'ar' ? 'كارت' : 'cards'}</span>

        <div className="topbar-spacer" />

        <div className="board-members hide-mobile">
          {(board.members || []).slice(0, 4).map(m => <span key={m.id} className="avatar avatar-sm" title={m.name[lang] || m.name.ar} style={{ background: m.color }}>{m.initials}</span>)}
        </div>
        <div className="search-box hide-mobile" style={{ width: 190 }}>
          <Icon name="search" />
          <input className="input input-sm board-search" value={query} placeholder={t('search_ph')} onChange={e => setQuery(e.target.value)} />
        </div>
        <button className={cls('board-btn', activeFilters && 'is-on')} onClick={() => setInfo('filters')} title={t('filters')}>
          <Icon name="filter" size={15} /><span className="hide-mobile">{t('filters')}{activeFilters ? ` (${activeFilters})` : ''}</span>
        </button>
        <button className="board-btn hide-mobile" onClick={() => setInfo('share')}><Icon name="link" size={15} />{lang === 'ar' ? 'مشاركة' : 'Share'}</button>
        <button className="board-btn hide-mobile" onClick={() => setInfo('automation')}><Icon name="sparkle" size={15} />{lang === 'ar' ? 'أتمتة' : 'Automation'}</button>
        <button className="board-btn hide-mobile" onClick={() => setInfo('powerups')}><Icon name="layers" size={15} />Power-Ups</button>
        <div className="segmented hide-mobile" style={{ marginInlineStart: 4 }}>
          <button className={cls(view === 'board' && 'is-active')} onClick={() => setView('board')}><Icon name="board" size={14} /></button>
          <button className={cls(view === 'table' && 'is-active')} onClick={() => setView('table')}><Icon name="list" size={14} /></button>
        </div>
        <button className="icon-btn" title={t('archived_items')} onClick={() => setArchiveOpen(true)}><Icon name="archive" /></button>
        <button className="icon-btn" title={t('menu')} onClick={(e) => menu.open(e, [
          { label: board.title },
          { label: t('add_list'), icon: 'plus', onClick: () => setAddingList(true) },
          { label: t('change_background'), icon: 'image', onClick: () => setInfo('background') },
          { label: lang === 'ar' ? 'قوالب الكروت' : 'Card templates', icon: 'copy', onClick: () => setInfo('templates') },
          { label: t('archived_items'), icon: 'archive', onClick: () => setArchiveOpen(true) },
          '-',
          { label: t('export_json'), icon: 'download', onClick: () => { downloadJSON(board, board.title + '.json'); toasts.push(t('export_done')); } },
          { label: t('shortcuts'), icon: 'command', onClick: onHelp },
          '-',
          { label: t('delete'), icon: 'trash', danger: true, onClick: async () => {
            const ok = await confirm.ask({ title: t('confirm_delete_board'), body: t('confirm_delete_body'), confirmText: t('yes_delete'), cancelText: t('cancel') });
            if (ok) { update(d => { d.boards = d.boards.filter(b => b.id !== board.id); }); onBack(); }
          } },
        ])}><Icon name="more" /></button>
      </div>

      {selected.length > 0 && (
        <div className="bulk-bar">
          <span className="small bold">{selected.length} {lang === 'ar' ? 'محدد' : 'selected'}</span>
          <button className="btn btn-sm" onClick={() => bulk('done')}><Icon name="check" size={14} />{t('mark_done')}</button>
          <button className="btn btn-sm" onClick={() => bulk('archive')}><Icon name="archive" size={14} />{t('archive')}</button>
          <button className="btn btn-sm btn-ghost" onClick={() => setSelected([])}>{t('cancel')}</button>
        </div>
      )}

      {view === 'board' ? (
        <div className="board-canvas" ref={canvasRef} data-scroller onPointerDown={onCanvasDown}>
          {board.lists.map((list, li) => {
            const hintIndex = dnd.hintFor('cards', list.id);
            const listHint = dnd.hintFor('lists', 'lists');
            const visible = list.cards.filter(matches);
            return (
              <React.Fragment key={list.id}>
                {listHint === li && <div className="drop-line-v" />}
                <section className={cls('list-col', list.collapsed && 'is-collapsed')} data-zone="lists" data-zone-id="lists" data-item={list.id}>
                  <div className="list-head"
                    onPointerDown={(e) => {
                      if (e.target.closest('button')) return;
                      dragged.current = false;
                      dnd.begin(e, { axis: 'x', accepts: (z) => z === 'lists', onDrop: ({ index }) => { dragged.current = true; moveList(li, index); }, onCancel: () => { dragged.current = true; } });
                    }}
                    onContextMenu={(e) => menu.open(e, [
                      { label: list.name },
                      { label: t('add_card'), icon: 'plus', onClick: () => { setComposer(list.id); patchList(list.id, { collapsed: false }); } },
                      { label: t('rename'), icon: 'edit', onClick: () => { const name = window.prompt(t('list_name'), list.name); if (name != null) patchList(list.id, { name }); } },
                      { label: list.collapsed ? t('expand') : t('collapse'), icon: 'panel', onClick: () => patchList(list.id, { collapsed: !list.collapsed }) },
                      { label: lang === 'ar' ? 'ترتيب الكروت' : 'Sort cards' },
                      { label: lang === 'ar' ? 'بالاستحقاق' : 'By due date', icon: 'arrowDown', onClick: () => sortCards(list.id, 'due') },
                      { label: lang === 'ar' ? 'بالاسم' : 'By name', icon: 'arrowDown', onClick: () => sortCards(list.id, 'name') },
                      { label: lang === 'ar' ? 'بالتاريخ' : 'By created', icon: 'arrowDown', onClick: () => sortCards(list.id, 'created') },
                      '-',
                      { label: t('delete'), icon: 'trash', danger: true, onClick: () => deleteList(list.id) },
                    ])}>
                    <span className="list-color" style={{ background: list.color }} />
                    {!list.collapsed && <span className="list-name">{list.name}</span>}
                    {!list.collapsed && <span className="list-count">{visible.length}</span>}
                    <button className="icon-btn" style={{ width: 26, height: 26 }} title={list.collapsed ? t('expand') : t('collapse')}
                      onClick={() => patchList(list.id, { collapsed: !list.collapsed })}>
                      <Icon name="chevronDown" size={15} style={{ transform: list.collapsed ? (lang === 'ar' ? 'rotate(90deg)' : 'rotate(-90deg)') : 'none' }} />
                    </button>
                  </div>

                  {!list.collapsed && (
                    <>
                      <div className="list-cards" data-zone="cards" data-zone-id={list.id}
                        onDoubleClick={(e) => { if (e.target === e.currentTarget) setComposer(list.id); }}>
                        {visible.map((c, i) => (
                          <React.Fragment key={c.id}>
                            {hintIndex === i && <div className="drop-line" />}
                            <CardTile card={c} list={list} board={board} t={t} lang={lang} selected={selected.includes(c.id)}
                              onSelect={() => toggleSel(c.id)}
                              onOpen={() => { if (dragged.current) { dragged.current = false; return; } setOpenCard({ listId: list.id, cardId: c.id }); }}
                              onBeginDrag={(e) => {
                                dragged.current = false;
                                dnd.begin(e, { axis: 'y', accepts: (z) => z === 'cards', onDrop: ({ zoneId, index }) => { dragged.current = true; moveCard(c.id, list.id, zoneId, index); }, onCancel: () => { dragged.current = true; } });
                              }}
                              onContextMenu={(e) => menu.open(e, [
                                { label: t('open_task'), icon: 'edit', onClick: () => setOpenCard({ listId: list.id, cardId: c.id }) },
                                { label: c.done ? t('mark_undone') : t('mark_done'), icon: 'check', onClick: () => patchCard(list.id, c.id, { done: !c.done }, { log: lang === 'ar' ? (c.done ? 'ألغى الإتمام' : 'علّم الكارت تم') : 'toggled complete' }) },
                                ...board.lists.filter(l => l.id !== list.id).map(l => ({ label: '↦ ' + l.name, icon: 'list', onClick: () => moveCard(c.id, list.id, l.id, l.cards.length) })),
                                '-',
                                { label: lang === 'ar' ? 'استيكر' : 'Sticker', icon: 'sparkle', onClick: () => patchCard(list.id, c.id, { stickers: [...(c.stickers || []), ['⭐', '🔥', '✅', '❗', '💡'][(c.stickers || []).length % 5]] }) },
                                { label: lang === 'ar' ? 'نوع الكارت: ' + (c.type || '—') : 'Card type: ' + (c.type || '—') },
                                ...['story', 'bug', 'task'].map(ty => ({ label: '  ' + ty, icon: 'flag', onClick: () => patchCard(list.id, c.id, { type: c.type === ty ? null : ty }) })),
                                { label: lang === 'ar' ? 'حفظ كقالب' : 'Save as template', icon: 'copy', onClick: () => update(d => {
                                  B(d).templates.push({ id: uid('tpl'), name: c.title, card: { ...JSON.parse(JSON.stringify(c)), id: undefined } });
                                }) },
                                { label: t('duplicate'), icon: 'copy', onClick: () => duplicateCard(list.id, c.id) },
                                { label: t('archive'), icon: 'archive', onClick: () => archiveCard(list.id, c.id) },
                                { label: t('delete'), icon: 'trash', danger: true, onClick: async () => {
                                  const ok = await confirm.ask({ title: t('confirm_delete_card'), body: c.title, confirmText: t('yes_delete'), cancelText: t('cancel') });
                                  if (ok) deleteCard(list.id, c.id);
                                } },
                              ])}
                            />
                          </React.Fragment>
                        ))}
                        {hintIndex === visible.length && visible.length > 0 && <div className="drop-line" />}
                        {visible.length === 0 && (
                          <div className="empty" style={{ padding: '16px 8px' }}>
                            <div className="small muted">{activeFilters || query ? t('no_results') : t('empty_cards')}</div>
                            {!activeFilters && !query && <div className="tiny muted">{t('empty_cards_hint')}</div>}
                          </div>
                        )}
                        {composer === list.id && <Composer t={t} onCancel={() => setComposer(null)} onSubmit={(title) => addCard(list.id, title)} />}
                      </div>
                      <div className="list-foot">
                        <button className="btn btn-ghost btn-sm list-add" onClick={() => setComposer(list.id)}><Icon name="plus" size={15} />{t('add_card')}</button>
                        <button className="icon-btn" style={{ width: 28, height: 28 }} title={t('menu')} onClick={(e) => menu.open(e, [
                          { label: list.name },
                          { label: t('add_card'), icon: 'plus', onClick: () => setComposer(list.id) },
                          { label: t('rename'), icon: 'edit', onClick: () => { const name = window.prompt(t('list_name'), list.name); if (name != null) patchList(list.id, { name }); } },
                          '-',
                          ...LIST_COLORS.map(c => ({ label: (lang === 'ar' ? 'لون ' : 'Colour ') + c, icon: 'tag', checked: list.color === c, onClick: () => patchList(list.id, { color: c }) })),
                          '-',
                          { label: t('delete'), icon: 'trash', danger: true, onClick: () => deleteList(list.id) },
                        ])}><Icon name="more" size={15} /></button>
                      </div>
                    </>
                  )}
                </section>
              </React.Fragment>
            );
          })}
          {dnd.hintFor('lists', 'lists') === board.lists.length && <div className="drop-line-v" />}
          <div style={{ flex: '0 0 272px' }}>
            {addingList ? (
              <div className="list-col" style={{ padding: 10 }}>
                <input className="input" autoFocus placeholder={t('list_name')} onKeyDown={(e) => {
                  if (e.key === 'Enter') { addList(e.target.value || (lang === 'ar' ? 'قايمة' : 'List')); setAddingList(false); }
                  if (e.key === 'Escape') setAddingList(false);
                }} onBlur={(e) => { if (e.target.value.trim()) addList(e.target.value.trim()); setAddingList(false); }} />
              </div>
            ) : (
              <button className="tile-add" style={{ width: '100%', minHeight: 52 }} onClick={() => setAddingList(true)}><Icon name="plus" />{t('add_list')}</button>
            )}
          </div>
        </div>
      ) : (
        <div className="board-table">
          <table>
            <thead>
              <tr>
                <th>{t('card_title')}</th><th>{t('lists')}</th><th>{t('labels')}</th><th>{t('due')}</th><th>{t('checklist')}</th>
              </tr>
            </thead>
            <tbody>
              {board.lists.flatMap(l => l.cards.filter(matches).map(c => (
                <tr key={c.id} onClick={() => setOpenCard({ listId: l.id, cardId: c.id })}>
                  <td className="bold">{c.title}</td>
                  <td>{l.name}</td>
                  <td>{c.labelIds.map(id => board.labels.find(x => x.id === id)).filter(Boolean).map(lb => (
                    <span key={lb.id} className="tag" style={{ background: lb.color, marginInlineEnd: 4 }}>{lb.name[lang] || lb.name.ar}</span>
                  ))}</td>
                  <td>{c.due ? fmtDate(c.due, lang) : '—'}</td>
                  <td>{c.checklist.length ? `${c.checklist.filter(x => x.done).length}/${c.checklist.length}` : '—'}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      )}

      {card && (
        <CardModal card={card} list={listOfCard} board={board} t={t} lang={lang}
          onClose={() => setOpenCard(null)}
          onChange={(patch, opts) => patchCard(listOfCard.id, card.id, patch, opts)}
          onArchive={() => archiveCard(listOfCard.id, card.id)}
          onDelete={async () => {
            const ok = await confirm.ask({ title: t('confirm_delete_card'), body: card.title, confirmText: t('yes_delete'), cancelText: t('cancel') });
            if (ok) { deleteCard(listOfCard.id, card.id); setOpenCard(null); }
          }}
          onDuplicate={() => duplicateCard(listOfCard.id, card.id)}
          onMove={(toListId) => { moveCard(card.id, listOfCard.id, toListId, 9999); setOpenCard({ listId: toListId, cardId: card.id }); }}
        />
      )}

      {/* archive */}
      <Modal open={archiveOpen} onClose={() => setArchiveOpen(false)} title={t('archived_items')} size="modal-lg">
        {(board.archive?.cards || []).length === 0 ? <EmptyState icon="archive" title={t('archived_empty')} /> : (
          <div className="col" style={{ gap: 8, paddingBottom: 12 }}>
            {(board.archive?.cards || []).map(a => (
              <div key={a.id} className="row-between" style={{ padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8 }}>
                <div className="grow">
                  <div className="small bold truncate">{a.title}</div>
                  <div className="tiny muted">{a.fromListName} · {new Date(a.archivedAt).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB')}</div>
                </div>
                <button className="btn btn-sm" onClick={() => update(d => {
                  const b = B(d);
                  const item = b.archive.cards.find(x => x.id === a.id);
                  b.archive.cards = b.archive.cards.filter(x => x.id !== a.id);
                  const l = b.lists.find(x => x.id === item.fromList) || b.lists[0];
                  if (l) l.cards.push({ ...item, fromList: undefined, fromListName: undefined, archivedAt: undefined });
                })}>{t('restore')}</button>
                <button className="icon-btn" onClick={() => update(d => { B(d).archive.cards = B(d).archive.cards.filter(x => x.id !== a.id); })}><Icon name="trash" /></button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* filters */}
      <Modal open={info === 'filters'} onClose={() => setInfo(null)} title={t('filters')}
        footer={<>
          <button className="btn btn-ghost" onClick={() => { setFLabels([]); setFMembers([]); setFDue(null); setQuery(''); }}>{t('clear_filters')}</button>
          <button className="btn btn-primary" onClick={() => setInfo(null)}>{t('close')}</button>
        </>}>
        <div className="col" style={{ gap: 16, paddingBottom: 12 }}>
          <div className="field">
            <label className="label">{t('labels')}</label>
            <div className="row wrap">
              {board.labels.map(l => (
                <button key={l.id} className={cls('chip', fLabels.includes(l.id) && 'chip-accent')}
                  onClick={() => setFLabels(s => s.includes(l.id) ? s.filter(x => x !== l.id) : [...s, l.id])}>
                  <span className="dot" style={{ background: l.color }} />{l.name[lang] || l.name.ar}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label className="label">{lang === 'ar' ? 'الأعضاء' : 'Members'}</label>
            <div className="row wrap">
              {(board.members || []).map(m => (
                <button key={m.id} className={cls('chip', fMembers.includes(m.id) && 'chip-accent')}
                  onClick={() => setFMembers(s => s.includes(m.id) ? s.filter(x => x !== m.id) : [...s, m.id])}>
                  <span className="avatar avatar-sm" style={{ background: m.color, width: 18, height: 18, fontSize: 9 }}>{m.initials}</span>{m.name[lang] || m.name.ar}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label className="label">{t('due')}</label>
            <div className="row wrap">
              {[['overdue', t('overdue')], ['week', lang === 'ar' ? 'خلال أسبوع' : 'Next 7 days'], ['none', t('no_date')]].map(([id, label]) => (
                <button key={id} className={cls('chip', fDue === id && 'chip-accent')} onClick={() => setFDue(fDue === id ? null : id)}>{label}</button>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* share */}
      <Modal open={info === 'share'} onClose={() => setInfo(null)} title={lang === 'ar' ? 'مشاركة البورد' : 'Share board'}>
        <div className="col" style={{ gap: 12, paddingBottom: 14 }}>
          <div className="small muted">{lang === 'ar'
            ? 'البورد ده أداة شخصية — بياناته في متصفحك على جهازك. اللينك بيحمّل نفس النسخة، وكل جهاز بيفضل لوحده.'
            : 'This board is a personal tool — its data lives in your browser. The link loads the same app; each device keeps its own data.'}</div>
          <div className="row">
            <input className="input" readOnly value={typeof location !== 'undefined' ? location.origin + location.pathname : ''} />
            <button className="btn" onClick={() => { try { navigator.clipboard.writeText(location.href); toasts.push(t('copied')); } catch (e) {} }}>{t('copy')}</button>
          </div>
          <div className="field">
            <label className="label">{lang === 'ar' ? 'الأعضاء' : 'Members'}</label>
            {(board.members || []).map(m => (
              <div key={m.id} className="row" style={{ padding: '4px 0' }}>
                <span className="avatar avatar-sm" style={{ background: m.color }}>{m.initials}</span>
                <span className="small grow">{m.name[lang] || m.name.ar}</span>
                <span className="tiny muted">{m.id === 'm-me' ? (lang === 'ar' ? 'أنت' : 'You') : (lang === 'ar' ? 'عضو' : 'Member')}</span>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* automation */}
      <Modal open={info === 'automation'} onClose={() => setInfo(null)} title={lang === 'ar' ? 'الأتمتة (Butler)' : 'Automation (Butler)'}
        sub={lang === 'ar' ? 'قواعد بسيطة شغالة فعليًا' : 'Simple rules that actually run'}>
        <div className="col" style={{ gap: 14, paddingBottom: 14 }}>
          {[
            ['autoDue', lang === 'ar' ? 'لما أضيف كارت في قايمة اسمها «اليوم»، حدّد تاريخ الاستحقاق النهارده' : 'When a card is added to a list named "Today", set due date to today'],
            ['autoMoveDone', lang === 'ar' ? 'لما أعلّم كارت «تم»، انقله لقايمة «خلص» تلقائيًا' : 'When a card is marked complete, move it to the "Done" list'],
          ].map(([key, label]) => (
            <div key={key} className="row-between">
              <span className="small" style={{ maxWidth: 340 }}>{label}</span>
              <button className={cls('switch', board.rules?.[key] && 'on')} onClick={() => patchBoard({ rules: { ...board.rules, [key]: !board.rules?.[key] } })} />
            </div>
          ))}
        </div>
      </Modal>

      {/* power-ups */}
      <Modal open={info === 'powerups'} onClose={() => setInfo(null)} title="Power-Ups">
        <div className="col" style={{ gap: 10, paddingBottom: 14 }}>
          {[[lang === 'ar' ? 'الحقول المخصصة' : 'Custom Fields', lang === 'ar' ? 'مدمجة — موجودة جوه الكارت' : 'Built in — inside every card'],
            [lang === 'ar' ? 'التقويم' : 'Calendar', lang === 'ar' ? 'مدمجة — عرض الجدول بيعرض الاستحقاقات' : 'Built in — the table view shows due dates'],
            [lang === 'ar' ? 'الأتمتة' : 'Automation', lang === 'ar' ? 'مدمجة — قاعدتين شغالين' : 'Built in — two live rules'],
            ['Google Drive / Slack / Jira', lang === 'ar' ? 'مش متاح — محتاج سيرفر وتكاملات خارجية' : 'Not available — needs a server and external integrations']].map(([name, desc]) => (
            <div key={name} className="row" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <div className="grow"><div className="small bold">{name}</div><div className="tiny muted">{desc}</div></div>
            </div>
          ))}
        </div>
      </Modal>

      {/* templates */}
      <Modal open={info === 'templates'} onClose={() => setInfo(null)} title={lang === 'ar' ? 'قوالب الكروت' : 'Card templates'}>
        {(board.templates || []).length === 0 ? <EmptyState icon="copy" title={lang === 'ar' ? 'مفيش قوالب بعد' : 'No templates yet'}
          sub={lang === 'ar' ? 'كليك يمين على أي كارت ← «حفظ كقالب».' : 'Right-click any card → "Save as template".'} /> : (
          <div className="col" style={{ gap: 8, paddingBottom: 12 }}>
            {board.templates.map(tpl => (
              <div key={tpl.id} className="row-between" style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px' }}>
                <span className="small bold truncate grow">{tpl.name}</span>
                <button className="btn btn-sm" onClick={() => {
                  const first = board.lists[0];
                  if (!first) return;
                  update(d => {
                    const b = B(d);
                    const copy = { ...JSON.parse(JSON.stringify(tpl.card)), id: uid('c'), createdAt: new Date().toISOString(), actions: [] };
                    b.lists[0].cards.unshift(copy);
                  });
                  setInfo(null);
                }}>{t('add')}</button>
                <button className="icon-btn" onClick={() => update(d => { B(d).templates = B(d).templates.filter(x => x.id !== tpl.id); })}><Icon name="trash" /></button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* settings */}
      {/* change background */}
      <Modal open={info === 'background'} onClose={() => setInfo(null)} title={t('change_background')} size="lg">
        <div className="col" style={{ gap: 14, paddingBottom: 16 }}>
          <div className="segmented" style={{ alignSelf: 'flex-start' }}>
            {[['colors', t('bg_colors')], ['photos', t('bg_photos')], ['custom', t('bg_custom')]].map(([id, label]) => (
              <button key={id} className={cls(bgTab === id && 'is-active')} onClick={() => setBgTab(id)}>{label}</button>
            ))}
          </div>

          {bgTab === 'colors' && (
            <>
              <div>
                <div className="label mb-2">{t('bg_gradients')}</div>
                <div className="bg-pick-grid">
                  {TRELLO_GRADIENTS.map(c => (
                    <button key={c.id} title={backgroundName(c.id, lang)} onClick={() => setBackground(c.id)}
                      className={cls('bg-swatch', board.background === c.id && 'is-on')}
                      style={{ background: `linear-gradient(180deg, ${c.top}, ${c.bottom})` }} />
                  ))}
                </div>
              </div>
              <div>
                <div className="label mb-2">{t('bg_solids')}</div>
                <div className="bg-pick-grid">
                  {TRELLO_SOLIDS.map(c => (
                    <button key={c.id} title={backgroundName(c.id, lang)} onClick={() => setBackground(c.id)}
                      className={cls('bg-swatch', board.background === c.id && 'is-on')}
                      style={{ background: c.hex }} />
                  ))}
                </div>
              </div>
            </>
          )}

          {bgTab === 'photos' && (
            <div className="bg-photo-grid">
              {TRELLO_PHOTOS.map(p => (
                <button key={p.id} title={backgroundName(p.id, lang)} onClick={() => setBackground(p.id)}
                  className={cls('bg-photo', board.background === p.id && 'is-on')}
                  style={{ backgroundImage: `url(${p.thumb || p.src})` }}>
                  <span className="bg-photo-name">{backgroundName(p.id, lang)}</span>
                </button>
              ))}
            </div>
          )}

          {bgTab === 'custom' && (
            <div className="col" style={{ gap: 12 }}>
              <div className="small muted">{t('bg_custom_hint')}</div>
              <div className="row wrap">
                <button className="btn" onClick={() => bgFileRef.current?.click()}><Icon name="upload" size={15} />{t('bg_upload')}</button>
                <input ref={bgFileRef} type="file" accept="image/*" hidden onChange={e => { onBgUpload(e.target.files?.[0]); e.target.value = ''; }} />
                {board.background === 'custom' && (
                  <button className="btn btn-ghost" onClick={() => setBackground('blue')}><Icon name="trash" size={15} />{t('bg_remove')}</button>
                )}
              </div>
              {board.background === 'custom' && board.backgroundImage && (
                <div className="bg-preview" style={{ backgroundImage: `url(${board.backgroundImage})` }} />
              )}
            </div>
          )}

          {(bg.type === 'photo' || bg.type === 'custom') && (
            <div className="bg-options">
              <div className="row-between">
                <span className="small">{t('bg_fill')}</span>
                <div className="segmented">
                  <button className={cls(!board.backgroundTile && 'is-active')} onClick={() => patchBoard({ backgroundTile: false })}>{t('bg_cover_mode')}</button>
                  <button className={cls(board.backgroundTile && 'is-active')} onClick={() => patchBoard({ backgroundTile: true })}>{t('bg_tile')}</button>
                </div>
              </div>
              <div className="row-between">
                <span className="small">{t('bg_text')}</span>
                <div className="segmented">
                  <button className={cls(bgMode === 'light' && 'is-active')} onClick={() => patchBoard({ backgroundText: 'light' })}>{t('bg_light_text')}</button>
                  <button className={cls(bgMode === 'dark' && 'is-active')} onClick={() => patchBoard({ backgroundText: 'dark' })}>{t('bg_dark_text')}</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

function addDays(n) {
  const d = new Date(TODAY() + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ card tile */
function CardTile({ card, list, board, t, lang, onOpen, onBeginDrag, onContextMenu, selected, onSelect }) {
  const state = dueState(card);
  const doneChecks = card.checklist.filter(c => c.done).length;
  const labels = card.labelIds.map(id => board.labels.find(l => l.id === id)).filter(Boolean);
  const members = (card.memberIds || []).map(id => (board.members || []).find(m => m.id === id)).filter(Boolean);
  const hasCover = !!(card.cover || card.coverImage);
  const fullCover = hasCover && card.coverSize === 'full';
  const fullCoverStyle = !fullCover ? undefined : (card.coverImage
    ? { backgroundImage: `linear-gradient(180deg, rgba(9,30,66,0) 30%, rgba(9,30,66,.75) 100%), url(${card.coverImage})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { background: card.cover });
  return (
    <article className={cls('kcard', card.done && 'is-done', selected && 'is-selected', fullCover && 'is-cover-full')} data-item={card.id} style={fullCoverStyle}
      onPointerDown={onBeginDrag} onClick={onOpen} onContextMenu={onContextMenu}>
      <button className={cls('card-select', selected && 'is-on')} title={t('select')}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); onSelect(); }}>
        <Icon name="check" size={11} />
      </button>
      {!fullCover && (card.coverImage ? <div className="kcard-cover" style={{ backgroundImage: `url(${card.coverImage})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
        : card.cover ? <div className="kcard-cover" style={{ background: card.cover }} /> : null)}
      {labels.length > 0 && (
        <div className="kcard-labels">
          {labels.map(l => <span key={l.id} className="tag" style={{ background: l.color }}>{l.name[lang] || l.name.ar}</span>)}
        </div>
      )}
      {(card.stickers || []).length > 0 && <div className="kcard-stickers">{card.stickers.map((st, i) => <span key={i}>{st}</span>)}</div>}
      {card.type && <span className={cls('kcard-type', 'type-' + card.type)}>{card.type}</span>}
      <div className="kcard-title">{card.title || '—'}</div>
      <div className="kcard-foot">
        {card.due ? (
          <span className={cls('ico', state === 'overdue' && 'overdue', state === 'soon' && 'soon', state === 'done' && 'done', card.dueComplete && 'due-done')}>
            <Icon name={card.dueComplete ? 'calendarCheck' : 'calendar'} />{fmtDate(card.due, lang)}
          </span>
        ) : null}
        {card.reminder ? <span className="ico" title="reminder"><Icon name="clock" /></span> : null}
        {(card.attachments || []).length > 0 ? <span className="ico"><Icon name="link" />{card.attachments.length}</span> : null}
        {card.checklist.length > 0 ? <span className="ico"><Icon name="check" />{doneChecks}/{card.checklist.length}</span> : null}
        {card.desc ? <span className="ico"><Icon name="list" /></span> : null}
        {members.length > 0 && <span className="kcard-members">{members.slice(0, 3).map(m => (
          <span key={m.id} className="avatar avatar-sm" style={{ background: m.color, width: 20, height: 20, fontSize: 9 }}>{m.initials}</span>
        ))}</span>}
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ composer */
function Composer({ t, onSubmit, onCancel }) {
  const [value, setValue] = useState('');
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const submit = () => {
    if (!value.trim()) { onCancel(); return; }
    onSubmit(value.trim());
    setValue('');
    ref.current?.focus();
  };
  return (
    <div className="composer">
      <textarea ref={ref} className="textarea" value={value} placeholder={t('card_title_ph')}
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
          if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
        }} />
      <div className="row">
        <button className="btn btn-primary btn-sm" onClick={submit}>{t('add')}</button>
        <button className="btn btn-ghost btn-sm" onClick={onCancel}>{t('cancel')}</button>
        <span className="tiny muted" style={{ marginInlineStart: 'auto' }}>Enter ↵</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ card back */
function CardModal({ card, list, board, t, lang, onClose, onChange, onArchive, onDelete, onDuplicate, onMove }) {
  const [checkText, setCheckText] = useState('');
  const [attUrl, setAttUrl] = useState('');
  const [attName, setAttName] = useState('');
  const [commentText, setCommentText] = useState('');
  const [imgUrl, setImgUrl] = useState(card.coverImage || '');
  const doneChecks = card.checklist.filter(c => c.done).length;
  const pct = card.checklist.length ? Math.round((doneChecks / card.checklist.length) * 100) : 0;
  const L = (ar, en) => (lang === 'ar' ? ar : en);

  const addCheck = () => {
    if (!checkText.trim()) return;
    onChange({ checklist: [...card.checklist, { id: uid('k'), text: checkText.trim(), done: false }] }, { log: L('أضاف عنصر تشيك ليست', 'added a checklist item') });
    setCheckText('');
  };
  const addComment = () => {
    const v = commentText.trim();
    if (!v) return;
    onChange({ comments: [{ id: uid('cm'), text: v, at: new Date().toISOString(), by: 'م' }, ...(card.comments || [])] }, { log: L('أضاف تعليق', 'commented') });
    setCommentText('');
  };
  const addFile = (file) => {
    if (!file) return;
    if (file.size > 700 * 1024) { alert(L('الملف كبير — الحد 700 كيلوبايت', 'File too large — 700KB max')); return; }
    const fr = new FileReader();
    fr.onload = () => onChange({ attachments: [...(card.attachments || []), { id: uid('at'), name: file.name, url: String(fr.result), inline: true }] }, { log: L('رفع ملف صغير', 'uploaded a small file') });
    fr.readAsDataURL(file);
  };
  const addAttachment = () => {
    if (!attUrl.trim()) return;
    const url = attUrl.trim().startsWith('http') ? attUrl.trim() : 'https://' + attUrl.trim();
    onChange({ attachments: [...(card.attachments || []), { id: uid('at'), name: attName.trim() || url, url }] }, { log: L('أضاف مرفق', 'added an attachment') });
    setAttUrl(''); setAttName('');
  };

  return (
    <Modal open onClose={onClose} size="modal-lg" title={card.title || t('card_title')} sub={list?.name}
      footer={<>
        <button className="btn btn-ghost" onClick={onDuplicate}><Icon name="copy" size={15} />{t('duplicate')}</button>
        <button className="btn btn-ghost" onClick={onArchive}><Icon name="archive" size={15} />{t('archive')}</button>
        <button className="btn btn-ghost btn-danger" onClick={onDelete}><Icon name="trash" size={15} />{t('delete')}</button>
        <div className="grow" />
        <button className="btn btn-primary" onClick={onClose}>{t('save')}</button>
      </>}>
      <div className="col card-back" style={{ gap: 18, paddingBottom: 14 }}>
        {card.coverImage ? <div className="card-detail-cover" style={{ backgroundImage: `url(${card.coverImage})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
          : card.cover ? <div className="card-detail-cover" style={{ background: card.cover }} /> : null}
        <input className="input" style={{ fontSize: 16, fontWeight: 700 }} value={card.title}
          onChange={e => onChange({ title: e.target.value }, { noHistory: true })} />

        <div className="card-section">
          <div className="card-section-title"><Icon name="tag" />{t('labels')}</div>
          <div className="label-picker">
            {board.labels.map(l => {
              const on = card.labelIds.includes(l.id);
              return (
                <button key={l.id} className={cls('label-opt', on && 'is-on')} style={{ background: l.color }}
                  onClick={() => onChange({ labelIds: on ? card.labelIds.filter(x => x !== l.id) : [...card.labelIds, l.id] }, { log: L('عدّل الملصقات', 'changed labels') })}>
                  {l.name[lang] || l.name.ar}
                </button>
              );
            })}
          </div>
        </div>

        <div className="card-section">
          <div className="card-section-title"><Icon name="home" />{L('الأعضاء', 'Members')}</div>
          <div className="row wrap">
            {(board.members || []).map(m => {
              const on = (card.memberIds || []).includes(m.id);
              return (
                <button key={m.id} className={cls('member-opt', on && 'is-on')}
                  onClick={() => onChange({ memberIds: on ? card.memberIds.filter(x => x !== m.id) : [...(card.memberIds || []), m.id] }, { log: L('عدّل الأعضاء', 'changed members') })}>
                  <span className="avatar avatar-sm" style={{ background: m.color }}>{m.initials}</span>
                  <span className="small">{m.name[lang] || m.name.ar}</span>
                  {on ? <Icon name="check" size={13} /> : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="field-grid">
          <div className="field">
            <label className="label"><Icon name="calendar" size={13} />{t('due')}</label>
            <input type="date" className="input input-sm" value={card.due || ''}
              onChange={e => onChange({ due: e.target.value || null }, { log: L('حدّد تاريخ الاستحقاق', 'set a due date') })} />
          </div>
          <div className="field">
            <label className="label"><Icon name="clock" size={13} />{L('تنبيه', 'Reminder')}</label>
            <select className="select input-sm" value={card.reminder || ''}
              onChange={e => onChange({ reminder: e.target.value || null }, { log: L('حدّد تنبيه', 'set a reminder') })}>
              <option value="">{t('none')}</option>
              {REMINDERS.map(r => <option key={r.id} value={r.id}>{lang === 'ar' ? r.ar : r.en}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label"><Icon name="check" size={13} />{L('تم الاستحقاق', 'Due complete')}</label>
            <button className={cls('btn btn-sm', card.dueComplete && 'btn-primary')}
              onClick={() => onChange({ dueComplete: !card.dueComplete }, { log: L('غيّر حالة الاستحقاق', 'toggled due complete') })}>
              <Icon name="check" size={14} />{card.dueComplete ? L('مكتمل', 'Complete') : L('لسه', 'Mark complete')}
            </button>
          </div>
          <div className="field">
            <label className="label"><Icon name="check" size={13} />{t('mark_done')}</label>
            <button className={cls('btn btn-sm', card.done && 'btn-primary')} onClick={() => onChange({ done: !card.done }, { log: L('غيّر الإتمام', 'toggled done') })}>
              <Icon name="check" size={14} />{card.done ? t('mark_undone') : t('mark_done')}
            </button>
          </div>
          <div className="field">
            <label className="label"><Icon name="link" size={13} />{L('نسخة مرتبطة', 'Mirror')}</label>
            <button className={cls('btn btn-sm', card.mirrorOf && 'btn-primary')}
              onClick={() => onChange({ mirrorOf: card.mirrorOf ? null : { title: card.title, at: new Date().toISOString() } }, { log: L('ربط الكارت بنسخة', 'linked a mirror') })}>
              <Icon name="link" size={14} />{card.mirrorOf ? L('مرتبط', 'Mirrored') : L('اربط', 'Link')}
            </button>
          </div>
          <div className="field">
            <label className="label"><Icon name="subtask" size={13} />{t('move_to')}</label>
            <select className="select input-sm" value={list?.id || ''} onChange={e => onMove(e.target.value)}>
              {board.lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
        </div>

        <div className="card-section">
          <div className="card-section-title"><Icon name="list" />{t('card_desc')}</div>
          <textarea className="textarea" value={card.desc} placeholder={t('card_desc_ph')}
            onChange={e => onChange({ desc: e.target.value }, { noHistory: true })} />
        </div>

        <div className="card-section">
          <div className="card-section-title"><Icon name="check" />{t('checklist')} {card.checklist.length > 0 && <span className="tiny muted">{doneChecks}/{card.checklist.length}</span>}</div>
          {card.checklist.length > 0 && <div className="mb-2"><Progress value={pct} /></div>}
          {card.checklist.map(item => (
            <div key={item.id} className={cls('check-row', item.done && 'is-done')}>
              <Checkbox checked={item.done} onChange={(v) => onChange({ checklist: card.checklist.map(x => x.id === item.id ? { ...x, done: v } : x) })} />
              <span className="check-text">{item.text}</span>
              <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => onChange({ checklist: card.checklist.filter(x => x.id !== item.id) })}><Icon name="x" size={14} /></button>
            </div>
          ))}
          <div className="row mt-2">
            <input className="input input-sm" placeholder={t('checklist_ph')} value={checkText}
              onChange={e => setCheckText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCheck(); } }} />
            <button className="btn btn-sm" onClick={addCheck}><Icon name="plus" size={15} />{t('add')}</button>
          </div>
        </div>

        <div className="card-section">
          <div className="card-section-title"><Icon name="link" />{L('المرفقات', 'Attachments')}</div>
          {(card.attachments || []).map(a => (
            <div key={a.id} className="row" style={{ padding: '4px 0' }}>
              <Icon name="link" size={14} />
              <a className="small grow truncate" href={a.url} target="_blank" rel="noreferrer">{a.name}</a>
              <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => onChange({ attachments: card.attachments.filter(x => x.id !== a.id) })}><Icon name="x" size={13} /></button>
            </div>
          ))}
          <div className="row mt-2">
            <input className="input input-sm" placeholder="https://…" value={attUrl} onChange={e => setAttUrl(e.target.value)} />
            <input className="input input-sm" placeholder={L('اسم الرابط', 'Link name')} value={attName} onChange={e => setAttName(e.target.value)} style={{ maxWidth: 140 }} />
            <button className="btn btn-sm" onClick={addAttachment}><Icon name="plus" size={14} /></button>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              <Icon name="upload" size={14} />
              <input type="file" hidden onChange={e => { addFile(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>
        </div>

        <div className="card-section">
          <div className="card-section-title"><Icon name="board" />{t('cover')}</div>
          <div className="row wrap">
            <button className="chip" onClick={() => onChange({ cover: null, coverImage: null })}>{t('none')}</button>
            {COVERS.map(c => (
              <button key={c} onClick={() => onChange({ cover: c, coverImage: null })} style={{ width: 26, height: 22, borderRadius: 6, background: c, border: card.cover === c ? '2px solid var(--text)' : '2px solid transparent' }} />
            ))}
          </div>
          <div className="bg-photo-grid mt-2">
            {TRELLO_PHOTOS.map(p => (
              <button key={p.id} className={cls('bg-photo bg-photo-sm', card.coverImage === p.src && 'is-on')}
                title={backgroundName(p.id, lang)} style={{ backgroundImage: `url(${p.thumb || p.src})` }}
                onClick={() => onChange({ coverImage: p.src, cover: null }, { log: L('غيّر الغلاف', 'changed cover') })} />
            ))}
          </div>
          <div className="row wrap mt-2">
            <input className="input input-sm" placeholder={L('رابط صورة', 'Image URL')} value={imgUrl} onChange={e => setImgUrl(e.target.value)} style={{ width: 190 }} />
            <button className="btn btn-sm" onClick={() => onChange({ coverImage: imgUrl.trim() || null, cover: null }, { log: L('غيّر الغلاف', 'changed cover') })}>{t('save')}</button>
          </div>
          <div className="row-between mt-2">
            <span className="small muted">{t('bg_size')}</span>
            <div className="segmented">
              <button className={cls((card.coverSize || 'half') === 'half' && 'is-active')} onClick={() => onChange({ coverSize: 'half' })}>{t('cover_half')}</button>
              <button className={cls(card.coverSize === 'full' && 'is-active')} onClick={() => onChange({ coverSize: 'full' })}>{t('cover_full')}</button>
            </div>
          </div>
        </div>

        {(board.customFields || []).length > 0 && (
          <div className="card-section">
            <div className="card-section-title"><Icon name="settings" />{L('حقول مخصصة', 'Custom fields')}</div>
            <div className="field-grid">
              {board.customFields.map(f => {
                const val = (card.fields || {})[f.id];
                const setVal = (v) => onChange({ fields: { ...(card.fields || {}), [f.id]: v } }, { noHistory: true });
                return (
                  <div className="field" key={f.id}>
                    <label className="label">{f.name[lang] || f.name.ar}</label>
                    {f.type === 'dropdown' ? (
                      <select className="select input-sm" value={val || ''} onChange={e => setVal(e.target.value)}>
                        <option value="">{t('none')}</option>
                        {((f.options && (f.options[lang] || f.options.ar)) || []).map(o => <option key={o} value={o}>{o}</option>)}
                      </select>
                    ) : f.type === 'checkbox' ? (
                      <button className={cls('btn btn-sm', val && 'btn-primary')} onClick={() => setVal(!val)}>
                        <Icon name="check" size={14} />{val ? L('أيوه', 'Yes') : L('لأ', 'No')}
                      </button>
                    ) : (
                      <input className="input input-sm" type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                        value={val || ''} onChange={e => setVal(e.target.value)} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="card-section">
          <div className="card-section-title"><Icon name="edit" />{L('تعليقات', 'Comments')}</div>
          {(card.comments || []).map(c => (
            <div key={c.id} className="comment-row">
              <span className="avatar avatar-sm">{c.by || 'م'}</span>
              <div className="grow">
                <div className="small">{renderMentions(c.text)}</div>
                <div className="tiny muted">{new Date(c.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</div>
              </div>
              <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => onChange({ comments: card.comments.filter(x => x.id !== c.id) })}><Icon name="x" size={11} /></button>
            </div>
          ))}
          <div className="row mt-2">
            <input className="input input-sm" value={commentText} placeholder={L('اكتب تعليق… اكتب @ للإشارة', 'Write a comment… type @ to mention')}
              onChange={e => setCommentText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addComment(); } }} />
            <button className="btn btn-sm" onClick={() => setCommentText(v => v + '@' + ((board.members?.[1]?.name?.[lang]) || 'محمود') + ' ')}>@</button>
            <button className="btn btn-sm" onClick={addComment}><Icon name="plus" size={14} /></button>
          </div>
        </div>

        <div className="card-section">
          <div className="card-section-title"><Icon name="clock" />{L('النشاط', 'Activity')}</div>
          {(card.actions || []).length === 0 ? <div className="tiny muted">{L('مفيش نشاط لسه', 'No activity yet')}</div> : (
            <div className="activity">
              {(card.actions || []).slice(0, 12).map(a => (
                <div key={a.id} className="act">
                  <Icon name="check" size={13} />
                  <span className="grow">{a.text}</span>
                  <span className="tiny muted">{new Date(a.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

function renderMentions(text) {
  const parts = String(text || '').split(/(@[\w\u0600-\u06FF]+)/g);
  return parts.map((p, i) => p.startsWith('@')
    ? <span key={i} className="mention">{p}</span>
    : <span key={i}>{p}</span>);
}

/* ------------------------------------------------------------------ board calendar */
function BoardCalendar({ board, t, lang, onOpen, matches }) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const year = cursor.getFullYear(), month = cursor.getMonth();
  const startDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push({ date: new Date(year, month, i - startDow + 1), out: true });
  for (let i = 1; i <= daysInMonth; i++) cells.push({ date: new Date(year, month, i), out: false });
  while (cells.length % 7 !== 0) cells.push({ date: new Date(year, month + 1, cells.length - daysInMonth - startDow + 1), out: true });
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const dows = lang === 'ar' ? ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const label = cursor.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric' });
  const cards = board.lists.flatMap(l => l.cards.filter(matches).map(c => ({ card: c, list: l })));

  return (
    <div className="board-cal">
      <div className="cal-head">
        <button className="icon-btn" onClick={() => setCursor(new Date(year, month - 1, 1))}><Icon name="chevron" style={{ transform: lang === 'ar' ? 'rotate(180deg)' : 'none' }} /></button>
        <div className="cal-month">{label}</div>
        <button className="icon-btn" onClick={() => setCursor(new Date(year, month + 1, 1))}><Icon name="chevron" /></button>
        <div className="grow" />
        <button className="btn btn-sm" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>{t('today')}</button>
      </div>
      <div className="cal-grid">
        {dows.map(d => <div className="cal-dow" key={d}>{d}</div>)}
        {cells.map((cell, i) => {
          const key = iso(cell.date);
          const day = cards.filter(({ card }) => card.due === key);
          const isToday = key === TODAY();
          return (
            <div key={i} className={cls('cal-cell', cell.out && 'is-out', isToday && 'is-today')}>
              <div className="cal-num">{cell.date.getDate()}</div>
              {day.slice(0, 3).map(({ card, list }) => (
                <div className="cal-task" key={card.id} onClick={() => onOpen(list.id, card.id)} title={list.name}>
                  <span className="dot" style={{ background: list.color }} />
                  <span>{card.title}</span>
                </div>
              ))}
              {day.length > 3 && <div className="tiny muted">+{day.length - 3}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
