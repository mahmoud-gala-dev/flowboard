import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFlowDoc, downloadJSON, readJSONFile, uid } from '../shared/store';
import { makeT } from '../shared/i18n';
import {
  Icon, cls, I18nProvider, useTheme, useLang, useToasts, useConfirm, useMenu,
  CommandPalette, Modal, EmptyState, ThemeToggle, LangToggle,
} from '../shared/ui';
import BoardView from './BoardView';
import { seedBoard, newBoard, BOARD_COLORS, newList } from './seed';

export default function BoardApp() {
  const [theme, setTheme] = useTheme();
  const [lang, setLang] = useLang();
  const t = useMemo(() => makeT(lang), [lang]);
  const { doc, ready, update, replace, undo, redo, canUndo, canRedo } = useFlowDoc('flowboard-v1', seedBoard);
  const [route, setRoute] = useState(() => localStorage.getItem('flowboard-route') || '');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [draft, setDraft] = useState({ title: '', desc: '', color: BOARD_COLORS[0].id });
  const fileRef = useRef(null);
  const toasts = useToasts();
  const confirm = useConfirm();
  const menu = useMenu();

  useEffect(() => { localStorage.setItem('flowboard-route', route); }, [route]);

  const boards = doc?.boards || [];
  const board = boards.find(b => b.id === route) || null;

  useEffect(() => {
    const onKey = (e) => {
      const meta = e.ctrlKey || e.metaKey;
      if (meta && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen(v => !v); }
      else if (meta && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault(); undo(); toasts.push(t('undo_done'));
      } else if (meta && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault(); redo();
      } else if (e.key === '?' && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) {
        setHelpOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, toasts, t]);

  const paletteItems = useMemo(() => {
    const items = [];
    boards.forEach(b => {
      items.push({ id: b.id, label: b.title, hint: t('boards'), icon: 'board', run: () => setRoute(b.id) });
      b.lists.forEach(l => l.cards.forEach(c => {
        items.push({
          id: c.id, label: c.title || '—', hint: `${b.title} · ${l.name}`, icon: 'list',
          run: () => setRoute(b.id),
        });
      }));
    });
    return items;
  }, [boards, t]);

  
function normalizeDoc(raw) {
  const data = raw && Array.isArray(raw.boards) ? raw : (raw && Array.isArray(raw.lists) ? { version: 1, boards: [raw] } : raw);
  if (!data || !Array.isArray(data.boards)) return data;
  data.boards = data.boards.map((b) => ({
    id: b.id || 'b-' + Math.random().toString(36).slice(2, 9),
    title: b.title || b.name || 'بورد',
    desc: b.desc || '',
    color: b.color || 'indigo',
    starred: !!b.starred,
    labels: Array.isArray(b.labels) ? b.labels : [],
    rules: b.rules || {},
    archive: b.archive && Array.isArray(b.archive.cards) ? { cards: b.archive.cards, lists: b.archive.lists || [] } : { cards: [], lists: [] },
    templates: Array.isArray(b.templates) ? b.templates : [],
    lists: (Array.isArray(b.lists) ? b.lists : []).map((l) => ({
      id: l.id || 'l-' + Math.random().toString(36).slice(2, 9),
      name: l.name || 'قايمة',
      color: l.color || '#8b93a1',
      collapsed: !!l.collapsed,
      cards: (Array.isArray(l.cards) ? l.cards : []).map((c) => ({
        desc: '', labelIds: [], checklist: [], due: null, done: false, cover: null, stickers: [], customFields: {}, comments: [], attachments: [], activity: [],
        ...c,
        id: c.id || 'c-' + Math.random().toString(36).slice(2, 9),
        title: c.title || c.name || '',
        labelIds: Array.isArray(c.labelIds) ? c.labelIds : [],
        checklist: Array.isArray(c.checklist) ? c.checklist : [],
      })),
    })),
  }));
  if (!data.version) data.version = 1;
  return data;
}

  const createBoard = () => {
    const nb = newBoard(draft.title.trim() || (lang === 'ar' ? 'بورد جديد' : 'Untitled board'), draft.desc.trim(), draft.color);
    nb.lists = [newList(lang === 'ar' ? 'للتنفيذ' : 'To do', '#8b93a1')];
    update(d => { d.boards.unshift(nb); });
    setCreating(false);
    setDraft({ title: '', desc: '', color: BOARD_COLORS[0].id });
    setRoute(nb.id);
  };

  const onImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = await readJSONFile(file);
      if (!data || !Array.isArray(data.boards)) throw new Error('bad');
      if (data.boards[0] && Array.isArray(data.boards[0].lists) && !('color' in data.boards[0])) { trelloImport(data); return; }
      replace(normalizeDoc(data));
      toasts.push(t('import_done'));
      setRoute(data.boards[0]?.id || '');
    } catch (err) {
      toasts.push(t('import_failed'));
    }
  };

  const trelloExport = () => {
    const out = {
      boards: (doc.boards || []).map(b => ({
        name: b.title, desc: b.desc || '',
        lists: (b.lists || []).map(l => ({
          name: l.name,
          cards: (l.cards || []).map(c => ({ name: c.title, desc: c.desc || '', due: c.due || null, labels: (c.labels || []).map(x => (typeof x === 'string' ? x : x.name || x.title || '')) })),
        })),
      })),
    };
    downloadJSON(out, 'trello-export.json');
    toasts.push(t('export_done'));
  };

  const trelloImport = (data) => {
    if (!data || !Array.isArray(data.boards)) return false;
    const boards = data.boards.map(b => {
      const nb = newBoard(b.name || b.title || (lang === 'ar' ? 'بورد مستورد' : 'Imported board'), b.desc || '', BOARD_COLORS[0].id);
      nb.lists = (b.lists || []).map((l, i) => {
        const nl = newList(l.name || ('List ' + (i + 1)), '#8b93a1');
        nl.cards = (l.cards || []).map(c => ({
          id: 'c-' + Math.random().toString(36).slice(2, 9),
          title: c.name || c.title || '',
          desc: c.desc || '',
          labels: (c.labels || []).map(x => (typeof x === 'string' ? x : x.name || x.title || '')).filter(Boolean).map(n => ({ id: 'lb-' + n, name: n, color: '#0079BF' })),
          due: c.due ? String(c.due).slice(0, 10) : null,
          checklist: [], comments: [], attachments: [], customFields: {}, activity: [],
        }));
        return nl;
      });
      if (!nb.lists.length) nb.lists = [newList(lang === 'ar' ? 'للتنفيذ' : 'To do', '#8b93a1')];
      return nb;
    });
    update(d => { d.boards = [...boards, ...(d.boards || [])]; });
    setRoute(boards[0]?.id || '');
    toasts.push(t('import_done'));
    return true;
  };

  const dataMenu = (e) => menu.open(e, [
    { label: t('data'), },
    { label: lang === 'ar' ? 'تصدير Trello JSON' : 'Export Trello JSON', icon: 'download', onClick: trelloExport },
    { label: t('export_json'), icon: 'download', onClick: () => { downloadJSON(doc, 'flowboard-backup.json'); toasts.push(t('export_done')); } },
    { label: t('import_json'), icon: 'upload', onClick: () => fileRef.current?.click() },
    { label: lang === 'ar' ? 'قوالب البوردات' : 'Board templates', icon: 'copy', onClick: () => setTplOpen(true) },
    '-',
    { label: t('shortcuts'), icon: 'command', onClick: () => setHelpOpen(true) },
  ]);

  if (!ready || !doc) {
    return <div className="app"><div className="empty"><div className="empty-title">{t('loading')}</div></div></div>;
  }

  return (
    <I18nProvider lang={lang} setLang={setLang} t={t}>
      <div className="app">
        <header className="topbar">
          <button className="brand" onClick={() => setRoute('')} title={t('boards')}>
            <span className="brand-mark">F</span>
            <span>
              <span style={{ display: 'block', lineHeight: 1.1 }}>{t('app_board')}</span>
              <span className="brand-sub">{t('tagline_board')}</span>
            </span>
          </button>
          <div className="topbar-spacer" />
          <div className="topbar-tools">
            <button className="icon-btn hide-mobile" title={t('undo')} disabled={!canUndo} onClick={undo} style={{ opacity: canUndo ? 1 : .35 }}><Icon name="undo" /></button>
            <button className="icon-btn hide-mobile" title={t('redo')} disabled={!canRedo} onClick={redo} style={{ opacity: canRedo ? 1 : .35 }}><Icon name="redo" /></button>
            <button className="icon-btn" title={t('search')} onClick={() => setPaletteOpen(true)}><Icon name="search" /></button>
            <ThemeToggle theme={theme} setTheme={setTheme} lang={lang} />
            <LangToggle lang={lang} setLang={setLang} />
            <button className="icon-btn" title={t('menu')} onClick={dataMenu}><Icon name="more" /></button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onImport} />
          </div>
        </header>

        {board ? (
          <BoardView
            key={board.id}
            board={board}
            doc={doc}
            update={update}
            t={t}
            lang={lang}
            toasts={toasts}
            confirm={confirm}
            menu={menu}
            onBack={() => setRoute('')}
            onSearch={() => setPaletteOpen(true)}
            onHelp={() => setHelpOpen(true)}
          />
        ) : (
          <div className="main">
            <div className="main-scroll">
              <div className="page">
                <div className="page-head">
                  <div>
                    <h1 className="page-title">{t('boards')}</h1>
                    <div className="page-sub">{t('boards_sub')}</div>
                  </div>
                  <button className="btn btn-primary" onClick={() => setCreating(true)}><Icon name="plus" />{t('new_board')}</button>
                </div>
                {boards.length === 0 ? (
                  <EmptyState icon="board" title={t('empty_boards')} sub={t('empty_boards_sub')}
                    action={<button className="btn btn-primary" onClick={() => setCreating(true)}><Icon name="plus" />{t('new_board')}</button>} />
                ) : (
                  <div className="board-grid">
                    {boards.map(b => {
                      const cards = b.lists.reduce((n, l) => n + l.cards.length, 0);
                      return (
                        <div key={b.id} className="board-tile" style={{ background: b.color }}
                          onClick={() => setRoute(b.id)}
                          onContextMenu={(e) => menu.open(e, [
                            { label: b.title, },
                            { label: t('open'), icon: 'board', onClick: () => setRoute(b.id) },
                            { label: b.starred ? t('unstar') : t('star'), icon: 'star', onClick: () => update(d => { const x = d.boards.find(y => y.id === b.id); x.starred = !x.starred; }) },
                            { label: t('duplicate'), icon: 'copy', onClick: () => update(d => {
                              const src = d.boards.find(y => y.id === b.id);
                              const copy = JSON.parse(JSON.stringify(src));
                              copy.id = uid('b'); copy.title = src.title + ' (copy)'; copy.starred = false;
                              d.boards.unshift(copy);
                            }) },
                            '-',
                            { label: t('delete'), icon: 'trash', danger: true, onClick: async () => {
                              const ok = await confirm.ask({ title: t('confirm_delete_board'), body: t('confirm_delete_body'), confirmText: t('yes_delete'), cancelText: t('cancel') });
                              if (ok) update(d => { d.boards = d.boards.filter(y => y.id !== b.id); });
                            } },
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
                    })}
                    <button className="tile-add" onClick={() => setCreating(true)}><Icon name="plus" size={22} />{t('new_board')}</button>
                  </div>
                )}
                <div className="row small muted mt-4"><Icon name="dots" size={14} />{t('right_click_hint')}</div>
              </div>
            </div>
          </div>
        )}

        <Modal open={creating} onClose={() => setCreating(false)} title={t('new_board')}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setCreating(false)}>{t('cancel')}</button>
            <button className="btn btn-primary" onClick={createBoard}>{t('create')}</button>
          </>}>
          <div className="col" style={{ gap: 14 }}>
            <div className="field">
              <label className="label">{t('board_name')}</label>
              <input className="input" autoFocus value={draft.title} placeholder={lang === 'ar' ? 'مثال: شغل ديسمبر' : 'e.g. December work'}
                onChange={e => setDraft({ ...draft, title: e.target.value })}
                onKeyDown={e => { if (e.key === 'Enter') createBoard(); }} />
            </div>
            <div className="field">
              <label className="label">{t('board_desc')}</label>
              <input className="input" value={draft.desc} onChange={e => setDraft({ ...draft, desc: e.target.value })} />
            </div>
            <div className="field">
              <label className="label">{t('board_color')}</label>
              <div className="row wrap">
                {BOARD_COLORS.map(c => (
                  <button key={c.id} onClick={() => setDraft({ ...draft, color: c.id })}
                    style={{ width: 40, height: 28, borderRadius: 8, background: c.css, border: draft.color === c.id ? '2px solid var(--text)' : '2px solid transparent' }} />
                ))}
              </div>
            </div>
          </div>
        </Modal>

        <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title={t('shortcuts_title')}>
          <div className="col" style={{ gap: 10 }}>
            {[['Ctrl / ⌘ + K', t('sc_search')], ['N', t('sc_new_card')], ['L', t('sc_new_list')], ['Space + ' + (lang === 'ar' ? 'سحب' : 'drag'), t('sc_pan')],
              ['Ctrl + Z', t('sc_undo')], ['Ctrl + Shift + Z', t('sc_redo')], ['Esc', t('sc_close')], ['?', t('sc_help')]].map(([k, v]) => (
              <div key={k} className="row-between">
                <span className="small">{v}</span>
                <span className="kbd">{k}</span>
              </div>
            ))}
            <div className="divider" />
            <div className="small muted">{t('data_note')}</div>
          </div>
        </Modal>

        <Modal open={tplOpen} onClose={() => setTplOpen(false)} title={lang === 'ar' ? 'قوالب البوردات' : 'Board templates'} size="sm"
          footer={<>
            <button className="btn" onClick={() => { setTplOpen(false); }}>{t('close')}</button>
            <button className="btn btn-primary" onClick={() => {
              if (!doc.boards?.length) return;
              update(d => { d.boardTemplates = [...(d.boardTemplates || []), { id: 'bt-' + Math.random().toString(36).slice(2, 8), name: d.boards[0].title, board: JSON.parse(JSON.stringify(d.boards[0])) }]; });
              toasts.push(lang === 'ar' ? 'اتحفظ كقالب' : 'Saved as template');
            }}>{lang === 'ar' ? 'احفظ البورد الحالي كقالب' : 'Save current board as template'}</button>
          </>}>
          <div className="col" style={{ gap: 8 }}>
            {!(doc.boardTemplates || []).length && <div className="small muted">{lang === 'ar' ? 'مفيش قوالب لسه.' : 'No templates yet.'}</div>}
            {(doc.boardTemplates || []).map(tp => (
              <div key={tp.id} className="row-between">
                <span className="small">{tp.name}</span>
                <span className="row" style={{ gap: 6 }}>
                  <button className="btn btn-sm" onClick={() => {
                    const nb = JSON.parse(JSON.stringify(tp.board));
                    nb.id = 'b-' + Math.random().toString(36).slice(2, 9);
                    nb.title = tp.name + ' ' + (lang === 'ar' ? 'نسخة' : 'copy');
                    nb.lists = (nb.lists || []).map(l => ({ ...l, id: 'l-' + Math.random().toString(36).slice(2, 9), cards: (l.cards || []).map(c => ({ ...c, id: 'c-' + Math.random().toString(36).slice(2, 9) })) }));
                    update(d => { d.boards.unshift(nb); });
                    setTplOpen(false); setRoute(nb.id);
                  }}>{lang === 'ar' ? 'بورد جديد' : 'New board'}</button>
                  <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => update(d => { d.boardTemplates = d.boardTemplates.filter(x => x.id !== tp.id); })}><Icon name="x" size={12} /></button>
                </span>
              </div>
            ))}
          </div>
        </Modal>

        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={paletteItems}
          placeholder={t('search_ph')} emptyText={t('no_results')} />
        {menu.node}
        {toasts.node}
        {confirm.node}
      </div>
    </I18nProvider>
  );
}
