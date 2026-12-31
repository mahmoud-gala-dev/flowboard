import React, { useMemo, useState } from 'react';
import { Icon, cls, Modal, EmptyState } from '../shared/ui';
import { boardTileStyle, boardTextColor } from './backgrounds';
import { uid } from '../shared/store';

const TILE_BG = (b) => ({ ...boardTileStyle(b), color: boardTextColor(b) });

export default function HomePage({
  doc, boards, update, t, lang, toasts, confirm, menu,
  onOpenBoard, onNewBoard, onOpenSettings, onExportTrello, onExportJSON, onImportJSON,
  onOpenProfile, onOpenActivity, onOpenCards, onOpenApps, onOpenLabs,
  onOpenCollections, onOpenChat, onOpenWhiteboards,
}) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('recent');
  const [filter, setFilter] = useState('all');
  const [closedOpen, setClosedOpen] = useState(false);
  const [wsOpen, setWsOpen] = useState(false);
  const [wsName, setWsName] = useState(doc.workspace?.name || '');

  const all = boards || [];
  const open = all.filter(b => !b.closed);
  const closed = all.filter(b => b.closed);

  const shown = useMemo(() => {
    let list = open.filter(b => !q.trim() || (b.title || '').toLowerCase().includes(q.trim().toLowerCase()));
    if (filter === 'starred') list = list.filter(b => b.starred);
    const cmp = {
      recent: (a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')),
      alpha: (a, b) => (a.title || '').localeCompare(b.title || '', lang === 'ar' ? 'ar' : 'en'),
      new: (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
    }[sort];
    return [...list].sort(cmp);
  }, [open, q, filter, sort, lang]);

  const starred = shown.filter(b => b.starred);
  const rest = shown.filter(b => !b.starred);

  const setWs = () => {
    update(d => { d.workspace = { ...(d.workspace || {}), name: wsName.trim() || d.workspace?.name }; });
    setWsOpen(false);
  };

  const closeBoard = (b) => update(d => { const x = d.boards.find(y => y.id === b.id); if (x) x.closed = true; });
  const reopenBoard = (b) => update(d => { const x = d.boards.find(y => y.id === b.id); if (x) x.closed = false; });
  const deleteBoard = async (b) => {
    const ok = await confirm.ask({ title: t('confirm_delete_board'), body: t('confirm_delete_body'), confirmText: t('yes_delete'), cancelText: t('cancel') });
    if (ok) update(d => { d.boards = d.boards.filter(y => y.id !== b.id); });
  };

  const Tile = ({ b }) => {
    const cards = b.lists.reduce((n, l) => n + l.cards.length, 0);
    return (
      <div className="board-tile" style={TILE_BG(b)} onClick={() => onOpenBoard(b.id)}
        onContextMenu={(e) => menu.open(e, [
          { label: b.title },
          { label: t('open'), icon: 'board', onClick: () => onOpenBoard(b.id) },
          { label: b.starred ? t('unstar') : t('star'), icon: 'star', onClick: () => update(d => { const x = d.boards.find(y => y.id === b.id); x.starred = !x.starred; }) },
          { label: t('duplicate'), icon: 'copy', onClick: () => update(d => {
            const src = d.boards.find(y => y.id === b.id);
            const copy = JSON.parse(JSON.stringify(src));
            copy.id = uid('b'); copy.title = src.title + (lang === 'ar' ? ' (نسخة)' : ' (copy)'); copy.starred = false; copy.closed = false;
            d.boards.unshift(copy);
          }) },
          '-',
          { label: t('close_board'), icon: 'archive', onClick: () => closeBoard(b) },
          { label: t('delete'), icon: 'trash', danger: true, onClick: () => deleteBoard(b) },
        ])}>
        <button className={cls('icon-btn board-tile-star', b.starred && 'is-on')}
          onClick={(e) => { e.stopPropagation(); update(d => { const x = d.boards.find(y => y.id === b.id); x.starred = !x.starred; }); }}>
          <Icon name="star" size={16} />
        </button>
        <div className="board-tile-title">{b.title}</div>
        <div className="board-tile-meta">
          <span>{b.lists.length} {t('lists')}</span>
          <span>·</span>
          <span>{cards} {lang === 'ar' ? 'كارت' : 'cards'}</span>
        </div>
      </div>
    );
  };

  const NewTile = () => (
    <button className="tile-new" onClick={onNewBoard}>
      <Icon name="plus" size={20} />
      <span>{t('create_new_board')}</span>
    </button>
  );

  return (
    <div className="home">
      <aside className="home-side">
        <div className="side-block">
          <div className="side-title">{t('personal_settings')}</div>
          <button className="side-item" onClick={onOpenProfile}><Icon name="home" size={15} />{t('profile_visibility')}</button>
          <button className="side-item" onClick={onOpenActivity}><Icon name="clock" size={15} />{t('activity')}</button>
          <button className="side-item" onClick={onOpenCards}><Icon name="board" size={15} />{t('cards_nav')}</button>
          <button className="side-item" onClick={onOpenSettings}><Icon name="settings" size={15} />{t('settings')}</button>
          <button className="side-item" onClick={onOpenApps}><Icon name="layers" size={15} />{t('applications')}</button>
          <button className="side-item" onClick={onOpenLabs}><Icon name="sparkle" size={15} />{t('labs')}</button>
          <button className="side-item" onClick={onOpenCollections}><Icon name="layers" size={15} />{lang === 'ar' ? 'المجموعات والـviews' : 'Collections and views'}</button>
          <button className="side-item" onClick={onOpenChat}><Icon name="inbox" size={15} />{lang === 'ar' ? 'المحادثات وSyncUps' : 'Chat and SyncUps'}</button>
          <button className="side-item" onClick={onOpenWhiteboards}><Icon name="image" size={15} />{lang === 'ar' ? 'وايت بورد' : 'Whiteboards'}</button>
        </div>

        <div className="side-block">
          <div className="side-title">{t('workspace')}</div>
          <button className="side-ws" onClick={() => { setWsName(doc.workspace?.name || ''); setWsOpen(true); }}>
            <span className="side-ws-avatar">{(doc.workspace?.name || 'W').trim().charAt(0).toUpperCase()}</span>
            <span className="side-ws-name truncate">{doc.workspace?.name || t('workspace')}</span>
          </button>
          <button className="side-item is-on"><Icon name="board" size={15} />{t('boards')}</button>
          <button className="side-item" onClick={onOpenProfile}><Icon name="home" size={15} />{t('members')}</button>
          <button className="side-item" onClick={() => { setWsName(doc.workspace?.name || ''); setWsOpen(true); }}><Icon name="settings" size={15} />{t('workspace_settings')}</button>
          <button className="side-item" onClick={() => setWsOpen(true)}><Icon name="arrowUp" size={15} />{t('upgrade_workspace')}</button>
        </div>
      </aside>

      <main className="home-main">
        <div className="home-head">
          <h1 className="home-title">{t('boards')}</h1>
          <div className="home-search">
            <Icon name="search" size={16} />
            <input value={q} placeholder={t('search_boards')} onChange={e => setQ(e.target.value)} aria-label={t('search_boards')} />
          </div>
        </div>

        <div className="home-bar">
          <label className="home-field">
            <span className="home-field-label">{t('sort_by_label')}</span>
            <select className="select input-sm" value={sort} onChange={e => setSort(e.target.value)}>
              <option value="recent">{t('sort_recent')}</option>
              <option value="alpha">{t('sort_alpha')}</option>
              <option value="new">{t('sort_new')}</option>
            </select>
          </label>
          <label className="home-field">
            <span className="home-field-label">{t('filter_by_label')}</span>
            <select className="select input-sm" value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="all">{t('filter_all')}</option>
              <option value="starred">{t('filter_starred')}</option>
            </select>
          </label>
        </div>

        {open.length === 0 ? (
          <EmptyState icon="board" title={t('empty_boards')} sub={t('empty_boards_sub')}
            action={<button className="btn btn-primary" onClick={onNewBoard}><Icon name="plus" />{t('new_board')}</button>} />
        ) : (
          <>
            {starred.length > 0 && (
              <section className="home-section">
                <div className="home-section-head"><Icon name="star" size={15} />{t('starred_boards')}</div>
                <div className="board-grid">
                  {starred.map(b => <Tile key={b.id} b={b} />)}
                  <NewTile />
                </div>
              </section>
            )}
            {(rest.length > 0 || starred.length === 0) && (
              <section className="home-section">
                <div className="home-section-head"><Icon name="board" size={15} />{starred.length > 0 ? t('your_boards') : t('boards')}</div>
                <div className="board-grid">
                  {rest.map(b => <Tile key={b.id} b={b} />)}
                  {starred.length === 0 && <NewTile />}
                </div>
              </section>
            )}
            {shown.length === 0 && <div className="home-empty-filter">{t('no_results')}</div>}
          </>
        )}

        {(doc.collections || []).length > 0 && (
          <div className="home-collections">
            {(doc.collections || []).map(c => {
              const list = open.filter(b => (c.boardIds || []).includes(b.id));
              if (!list.length) return null;
              return (
                <section className="home-section" key={c.id}>
                  <div className="home-section-head" style={{ color: c.color }}><Icon name="layers" size={15} />{c.name}</div>
                  <div className="board-grid">
                    {list.map(b => <Tile key={b.id} b={b} />)}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        <button className="home-link" onClick={() => setClosedOpen(true)}>{t('view_closed_boards')}</button>
        <div className="row small muted mt-4"><Icon name="dots" size={14} />{t('right_click_hint')}</div>
      </main>

      <Modal open={closedOpen} onClose={() => setClosedOpen(false)} title={t('view_closed_boards')} size="modal-lg">
        {closed.length === 0 ? <EmptyState icon="archive" title={t('closed_boards_empty')} sub={t('closed_boards_sub')} /> : (
          <div className="col" style={{ gap: 8, paddingBottom: 12 }}>
            {closed.map(b => (
              <div key={b.id} className="row-between" style={{ padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8 }}>
                <div className="grow">
                  <div className="small bold truncate">{b.title}</div>
                  <div className="tiny muted">{b.lists.length} {t('lists')} · {b.lists.reduce((n, l) => n + l.cards.length, 0)} {lang === 'ar' ? 'كارت' : 'cards'}</div>
                </div>
                <button className="btn btn-sm" onClick={() => reopenBoard(b)}>{t('reopen_board')}</button>
                <button className="icon-btn" title={t('delete')} onClick={() => deleteBoard(b)}><Icon name="trash" size={15} /></button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal open={wsOpen} onClose={() => setWsOpen(false)} title={t('workspace_settings')}
        footer={<>
          <button className="btn btn-ghost" onClick={() => setWsOpen(false)}>{t('cancel')}</button>
          <button className="btn btn-primary" onClick={setWs}>{t('save')}</button>
        </>}>
        <div className="col" style={{ gap: 14, paddingBottom: 12 }}>
          <div className="field">
            <label className="label">{t('workspace_name')}</label>
            <input className="input" value={wsName} autoFocus onChange={e => setWsName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') setWs(); }} />
          </div>
          <div className="small muted">{t('upgrade_body')}</div>
        </div>
      </Modal>
    </div>
  );
}
