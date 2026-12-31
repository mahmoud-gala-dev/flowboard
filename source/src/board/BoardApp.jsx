import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFlowDoc, downloadJSON, readJSONFile, uid, fmtDate } from '../shared/store';
import { trelloExportDoc, trelloImportDoc } from '../shared/trello';
import { makeT } from '../shared/i18n';
import {
  Icon, cls, I18nProvider, useTheme, useLang, useToasts, useConfirm, useMenu,
  CommandPalette, Modal, EmptyState, ThemeToggle, LangToggle,
} from '../shared/ui';
import BoardView from './BoardView';
import HomePage from './HomePage';
import { seedBoard, newBoard, newList } from './seed';
import { BUILTIN_TEMPLATES, boardFromTemplate } from './templates';
import { boardsToICS } from '../shared/ics';
import { allBackgrounds, boardTileStyle, boardTextColor, TRELLO_PHOTOS, backgroundName } from './backgrounds';

export default function BoardApp() {
  const [theme, setTheme] = useTheme();
  const [lang, setLang] = useLang();
  const t = useMemo(() => makeT(lang), [lang]);
  const { doc, ready, update, replace, undo, redo, canUndo, canRedo } = useFlowDoc('flowboard-v1', () => seedBoard(lang));
  const [route, setRoute] = useState(() => localStorage.getItem('flowboard-route') || '');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [cardsOpen, setCardsOpen] = useState(false);
  const [appsOpen, setAppsOpen] = useState(false);
  const [labsOpen, setLabsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prof, setProf] = useState(null);
  const [actBoard, setActBoard] = useState('all');
  const [actQuery, setActQuery] = useState('');
  const [installEvt, setInstallEvt] = useState(null);
  const [installHidden, setInstallHidden] = useState(() => {
    try { return localStorage.getItem('flow-install-hide') === '1'; } catch (e) { return false; }
  });
  const [draft, setDraft] = useState({ title: '', desc: '', background: 'grad-blue', template: '' });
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

  /* PWA: register the shell service worker and keep the install prompt */
  useEffect(() => {
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    const onPrompt = (e) => { e.preventDefault(); setInstallEvt(e); };
    const onInstalled = () => setInstallEvt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  /* in-app reminders while the tab is open: due today / overdue / watched */
  const notifiedRef = useRef(new Set());
  useEffect(() => {
    if (!ready || !doc) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem('flow-notified') || '[]');
      notifiedRef.current = new Set(saved);
    } catch (e) {}
    const tick = () => {
      const today = new Date().toISOString().slice(0, 10);
      (doc.boards || []).filter(b => !b.closed).forEach(b => (b.lists || []).forEach(l => (l.cards || []).forEach(c => {
        if (c.done || !c.due) return;
        const hit = c.due <= today || c.watching;
        if (!hit) return;
        const key = c.id + ':' + c.due;
        if (notifiedRef.current.has(key)) return;
        notifiedRef.current.add(key);
        toasts.push((c.due < today ? (lang === 'ar' ? 'متأخر: ' : 'Overdue: ') : (lang === 'ar' ? 'مستحق النهارده: ' : 'Due today: ')) + c.title);
      })));
      try { sessionStorage.setItem('flow-notified', JSON.stringify([...notifiedRef.current].slice(-300))); } catch (e) {}
    };
    const first = setTimeout(tick, 5000);
    const iv = setInterval(tick, 60000);
    return () => { clearTimeout(first); clearInterval(iv); };
  }, [ready, doc, toasts, lang]);

  /* splash: hide as soon as the document is ready */
  useEffect(() => {
    if (!ready) return;
    const el = document.getElementById('splash');
    if (!el) return;
    const a = setTimeout(() => {
      el.classList.add('is-hidden');
      const b = setTimeout(() => el.remove(), 520);
    }, 220);
    return () => clearTimeout(a);
  }, [ready]);

  const profile = doc?.profile || { name: 'محمود', initials: 'م', color: '#0C66E4' };
  const settings = doc?.settings || {};
  const dueSoon = useMemo(() => {
    const out = [];
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const soon = iso(new Date(today.getTime() + 3 * 86400000));
    (doc?.boards || []).filter(b => !b.closed).forEach(b => (b.lists || []).forEach(l => (l.cards || []).forEach(c => {
      if (c.done || !c.due) return;
      if (c.due <= soon) out.push({ id: c.id, title: c.title, due: c.due, boardId: b.id, board: b.title, list: l.name, overdue: c.due < iso(today) });
    })));
    return out.sort((a, b) => a.due.localeCompare(b.due));
  }, [doc]);

  const activityFeed = useMemo(() => {
    const out = [];
    (doc?.boards || []).forEach(b => (b.lists || []).forEach(l => (l.cards || []).forEach(c => (c.actions || []).forEach(a => out.push({
      id: a.id, at: a.at, text: a.text, card: c.title, list: l.name, board: b.title, boardId: b.id,
    })))));
    return out.sort((x, y) => String(y.at).localeCompare(String(x.at))).slice(0, 80);
  }, [doc]);

  const paletteItems = useMemo(() => {
    const items = [];
    boards.forEach(b => {
      items.push({ id: b.id, label: b.title, hint: t('boards'), icon: 'board', run: () => setRoute(b.id) });
      b.lists.forEach(l => l.cards.forEach(c => {
        const labelNames = (c.labelIds || []).map(id => (b.labels || []).find(x => x.id === id)).filter(Boolean)
          .map(x => x.name[lang] || x.name.ar).join(' ');
        const dueTag = !c.due ? 'due:none' : (c.due < new Date().toISOString().slice(0, 10) && !c.done ? 'due:overdue' : 'due:' + c.due);
        items.push({
          id: c.id, label: c.title || '—', hint: `${b.title} · ${l.name}`, icon: 'list',
          tags: [labelNames, 'list:' + l.name, 'board:' + b.title, c.done ? 'status:done' : 'status:open', dueTag].join(' '),
          run: () => { setRoute(b.id); setTimeout(() => {}, 0); },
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
    background: b.background || (b.color ? undefined : 'grad-blue'),
    backgroundText: b.backgroundText || null,
    backgroundTile: !!b.backgroundTile,
    backgroundImage: b.backgroundImage || null,
    color: b.color || undefined,
    starred: !!b.starred,
    closed: !!b.closed,
    updatedAt: b.updatedAt || null,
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
        desc: '', start: null, due: null, done: false, completedAt: null, cover: null, coverSize: 'half', stickers: [], customFields: {}, comments: [], attachments: [], activity: [],
        ...c,
        id: c.id || 'c-' + Math.random().toString(36).slice(2, 9),
        title: c.title || c.name || '',
        labelIds: Array.isArray(c.labelIds) ? c.labelIds : [],
        checklist: Array.isArray(c.checklist) ? c.checklist : [],
      })),
    })),
  }));
  if (!data.workspace) data.workspace = { name: 'مساحة العمل' };
  if (!data.profile) data.profile = { name: 'محمود', initials: 'م', color: '#0C66E4' };
  if (!data.settings) data.settings = { compactCards: false, showCounts: true, colorblind: false };
  if (!data.version) data.version = 1;
  return data;
}

  const createBoard = () => {
    let nb;
    if (draft.template) {
      nb = boardFromTemplate(draft.template, lang);
      if (draft.title.trim()) nb.title = draft.title.trim();
      if (draft.desc.trim()) nb.desc = draft.desc.trim();
      if (draft.background && draft.background !== 'grad-blue') nb.background = draft.background;
    } else {
      nb = newBoard(draft.title.trim() || (lang === 'ar' ? 'بورد جديد' : 'Untitled board'), draft.desc.trim(), draft.background);
      nb.lists = [newList(lang === 'ar' ? 'للتنفيذ' : 'To do', '#8b93a1')];
    }
    update(d => { d.boards.unshift(nb); });
    setCreating(false);
    setDraft({ title: '', desc: '', background: 'grad-blue', template: '' });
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
    downloadJSON(trelloExportDoc(doc, lang), 'trello-export.json');
    toasts.push(t('export_done'));
  };

  const trelloImport = (data) => {
    if (!data || !Array.isArray(data.boards)) return false;
    const boards = trelloImportDoc(data, lang);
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
        <header className="tbar">
          <button className="tbar-brand" onClick={() => setRoute('')} title={t('boards')}>
            <span className="tbar-logo" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20"><rect x="3" y="3" width="8" height="18" rx="2" fill="#fff" /><rect x="13" y="3" width="8" height="11" rx="2" fill="#fff" opacity=".82" /></svg>
            </span>
            <span className="tbar-word">Flowboard</span>
          </button>
          <button className="tbar-item" onClick={() => setAppsOpen(true)}><Icon name="layers" size={15} />{t('applications')}</button>

          <div className="tbar-spacer" />

          <button className="tbar-search" onClick={() => setPaletteOpen(true)} title={t('search')}>
            <Icon name="search" size={16} />
            <span className="truncate">{t('search')}</span>
          </button>
          <button className="tbar-create" onClick={() => setCreating(true)}><Icon name="plus" size={15} />{lang === 'ar' ? 'إنشاء' : 'Create'}</button>
          <button className="tbar-icon" title={t('notifications')} onClick={() => setNotifOpen(true)}>
            <Icon name="inbox" size={17} />
            {dueSoon.length > 0 && <span className="tbar-badge">{dueSoon.length}</span>}
          </button>
          <button className="tbar-avatar" title={t('profile')} style={{ background: profile.color }}
            onClick={(e) => menu.open(e, [
              { label: profile.name },
              { label: t('profile'), icon: 'home', onClick: () => { setProf({ ...profile }); setProfileOpen(true); } },
              { label: t('activity'), icon: 'clock', onClick: () => setActivityOpen(true) },
              { label: t('settings'), icon: 'settings', onClick: () => setSettingsOpen(true) },
              '-',
              { label: t('theme') + ': ' + (theme === 'dark' ? t('dark') : t('light')), icon: theme === 'dark' ? 'sun' : 'moon', onClick: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
              { label: t('language') + ': ' + (lang === 'ar' ? 'العربية' : 'English'), icon: 'globe', onClick: () => setLang(lang === 'ar' ? 'en' : 'ar') },
            ])}>{profile.initials}</button>

          <div className="tbar-tools">
            <button className="tbar-icon" title={t('undo')} disabled={!canUndo} onClick={undo} style={{ opacity: canUndo ? 1 : .4 }}><Icon name="undo" size={16} /></button>
            <button className="tbar-icon" title={t('redo')} disabled={!canRedo} onClick={redo} style={{ opacity: canRedo ? 1 : .4 }}><Icon name="redo" size={16} /></button>
            <ThemeToggle theme={theme} setTheme={setTheme} lang={lang} />
            <LangToggle lang={lang} setLang={setLang} />
            <button className="tbar-icon" title={t('menu')} onClick={dataMenu}><Icon name="more" size={17} /></button>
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
            settings={settings}
            onBack={() => setRoute('')}
            onSearch={() => setPaletteOpen(true)}
            onHelp={() => setHelpOpen(true)}
            onSettings={() => setSettingsOpen(true)}
          />
        ) : (
          <HomePage
            doc={doc}
            boards={boards}
            update={update}
            t={t}
            lang={lang}
            toasts={toasts}
            confirm={confirm}
            menu={menu}
            onOpenBoard={(id) => setRoute(id)}
            onNewBoard={() => setCreating(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenProfile={() => { setProf({ ...profile }); setProfileOpen(true); }}
            onOpenActivity={() => setActivityOpen(true)}
            onOpenCards={() => setCardsOpen(true)}
            onOpenApps={() => setAppsOpen(true)}
            onOpenLabs={() => setLabsOpen(true)}
          />
        )}

        {/* notifications */}
        <Modal open={notifOpen} onClose={() => setNotifOpen(false)} title={t('notifications')}>
          {dueSoon.length === 0 ? <EmptyState icon="inbox" title={t('no_notifications')} /> : (
            <div className="col" style={{ gap: 6, paddingBottom: 12 }}>
              <div className="tiny muted">{t('notifications_due')}</div>
              {dueSoon.slice(0, 12).map(c => (
                <button key={c.id} className="row" style={{ gap: 8, padding: '7px 8px', border: '1px solid var(--border)', borderRadius: 8, textAlign: 'start' }}
                  onClick={() => { setNotifOpen(false); setRoute(c.boardId); }}>
                  <Icon name="calendar" size={15} />
                  <span className="grow truncate small bold">{c.title}</span>
                  <span className={cls('tiny', c.overdue ? 'text-danger' : 'muted')}>{fmtDate(c.due, lang)}</span>
                </button>
              ))}
            </div>
          )}
        </Modal>

        {/* profile */}
        <Modal open={profileOpen} onClose={() => setProfileOpen(false)} title={t('profile')}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setProfileOpen(false)}>{t('cancel')}</button>
            <button className="btn btn-primary" onClick={() => {
              const next = { ...(prof || profile) };
              if (!next.initials) next.initials = (next.name || 'M').trim().charAt(0);
              update(d => { d.profile = next; });
              setProfileOpen(false); toasts.push(t('saved'));
            }}>{t('save')}</button>
          </>}>
          <div className="col" style={{ gap: 14, paddingBottom: 12 }}>
            <div className="row" style={{ gap: 12 }}>
              <span className="avatar" style={{ width: 52, height: 52, fontSize: 20, background: (prof || profile).color }}>{(prof || profile).initials}</span>
              <div className="grow">
                <div className="small bold">{(prof || profile).name}</div>
                <div className="tiny muted">{t('workspace')}: {doc.workspace?.name}</div>
              </div>
            </div>
            <div className="field">
              <label className="label">{t('full_name')}</label>
              <input className="input" value={(prof || profile).name} onChange={e => setProf({ ...(prof || profile), name: e.target.value })} />
            </div>
            <div className="row" style={{ gap: 12 }}>
              <div className="field grow">
                <label className="label">{t('initials')}</label>
                <input className="input" maxLength={2} value={(prof || profile).initials} onChange={e => setProf({ ...(prof || profile), initials: e.target.value })} />
              </div>
              <div className="field grow">
                <label className="label">{t('color')}</label>
                <div className="row wrap">
                  {['#0C66E4', '#AF59E1', '#2ABB7F', '#F5A623', '#E2483D', '#626F86'].map(c => (
                    <button key={c} onClick={() => setProf({ ...(prof || profile), color: c })}
                      className={cls('dot-swatch', (prof || profile).color === c && 'is-on')} style={{ background: c }} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Modal>

        {/* activity */}
        <Modal open={activityOpen} onClose={() => setActivityOpen(false)} title={t('activity')} size="modal-lg">
          <div className="row wrap" style={{ gap: 8, marginBottom: 10 }}>
            <select className="select input-sm" value={actBoard} onChange={e => setActBoard(e.target.value)} style={{ minWidth: 170 }}>
              <option value="all">{t('filter_all')}</option>
              {(doc.boards || []).map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
            </select>
            <input className="input input-sm grow" placeholder={t('search_ph')} value={actQuery} onChange={e => setActQuery(e.target.value)} />
          </div>
          {activityFeed.filter(a => (actBoard === 'all' || a.boardId === actBoard) && (!actQuery.trim() || (a.text + ' ' + a.card + ' ' + a.list).toLowerCase().includes(actQuery.trim().toLowerCase()))).length === 0 ? <EmptyState icon="clock" title={t('activity_empty')} /> : (
            <div className="col" style={{ gap: 2, paddingBottom: 12 }}>
              {activityFeed.filter(a => (actBoard === 'all' || a.boardId === actBoard) && (!actQuery.trim() || (a.text + ' ' + a.card + ' ' + a.list).toLowerCase().includes(actQuery.trim().toLowerCase()))).map(a => (
                <div key={a.id} className="row" style={{ gap: 8, padding: '7px 4px', borderBottom: '1px solid var(--border)' }}>
                  <span className="avatar avatar-sm" style={{ background: profile.color, width: 22, height: 22, fontSize: 10 }}>{profile.initials}</span>
                  <div className="grow">
                    <div className="small"><b>{a.card}</b> — {a.text}</div>
                    <div className="tiny muted">{a.board} · {a.list}</div>
                  </div>
                  <span className="tiny muted">{new Date(a.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span>
                </div>
              ))}
            </div>
          )}
        </Modal>

        {/* cards settings */}
        <Modal open={cardsOpen} onClose={() => setCardsOpen(false)} title={t('cards_nav')}>
          <div className="col" style={{ gap: 14, paddingBottom: 12 }}>
            <div className="row-between">
              <div>
                <div className="small bold">{t('labs_compact')}</div>
                <div className="tiny muted">{t('labs_compact_sub')}</div>
              </div>
              <button className={cls('switch', settings.compactCards && 'on')}
                onClick={() => update(d => { d.settings = { ...(d.settings || {}), compactCards: !settings.compactCards }; })} />
            </div>
            <div className="row-between">
              <div>
                <div className="small bold">{t('labs_counts')}</div>
                <div className="tiny muted">{t('labs_counts_sub')}</div>
              </div>
              <button className={cls('switch', settings.showCounts !== false && 'on')}
                onClick={() => update(d => { d.settings = { ...(d.settings || {}), showCounts: settings.showCounts === false }; })} />
            </div>
            <div className="small muted">{lang === 'ar'
              ? 'كل الكروت بتتحفظ في المتصفح على جهازك، وبتتصدّر من قايمة البيانات فوق.'
              : 'Every card lives in this browser. Export them any time from the data menu above.'}</div>
          </div>
        </Modal>

        {/* applications */}
        <Modal open={appsOpen} onClose={() => setAppsOpen(false)} title={t('applications')}>
          <div className="col" style={{ gap: 10, paddingBottom: 14 }}>
            {[[t('applications'), t('applications_built_in')],
              [lang === 'ar' ? 'التقويم والتايم لاين ولوحة المعلومات' : 'Calendar, Timeline and Dashboard', t('applications_built_in')],
              [lang === 'ar' ? 'الأتمتة' : 'Automations', t('applications_built_in')],
              ['Google Drive / Slack / Jira', t('applications_off')]].map(([name, state]) => (
              <div key={name} className="row-between" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                <span className="small">{name}</span>
                <span className="tiny muted">{state}</span>
              </div>
            ))}
          </div>
        </Modal>

        {/* labs */}
        <Modal open={labsOpen} onClose={() => setLabsOpen(false)} title={t('labs')}>
          <div className="col" style={{ gap: 14, paddingBottom: 12 }}>
            <div className="row-between">
              <div>
                <div className="small bold">{t('labs_compact')}</div>
                <div className="tiny muted">{t('labs_compact_sub')}</div>
              </div>
              <button className={cls('switch', settings.compactCards && 'on')}
                onClick={() => update(d => { d.settings = { ...(d.settings || {}), compactCards: !settings.compactCards }; })} />
            </div>
            <div className="row-between">
              <div>
                <div className="small bold">{t('colorblind_mode')}</div>
                <div className="tiny muted">{t('colorblind_on')}</div>
              </div>
              <button className={cls('switch', settings.colorblind && 'on')}
                onClick={() => update(d => { d.settings = { ...(d.settings || {}), colorblind: !settings.colorblind }; })} />
            </div>
          </div>
        </Modal>

        {/* settings */}
        <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t('settings')}>
          <div className="col" style={{ gap: 16, paddingBottom: 14 }}>
            <div className="row-between">
              <span className="small">{t('theme')}</span>
              <ThemeToggle theme={theme} setTheme={setTheme} lang={lang} />
            </div>
            <div className="row-between">
              <span className="small">{t('language')}</span>
              <LangToggle lang={lang} setLang={setLang} />
            </div>
            <div className="divider" />
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn btn-sm" onClick={() => {
                const ics = boardsToICS(doc.boards || [], lang);
                const blob = new Blob([ics], { type: 'text/calendar' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'flowboard.ics';
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 2000);
                toasts.push(lang === 'ar' ? 'اتصدّر تقويم .ics' : 'Calendar .ics exported');
              }}><Icon name="calendar" size={14} />{lang === 'ar' ? 'تصدير للتقويم (.ics)' : 'Export to calendar (.ics)'}</button>
              <button className="btn btn-sm" onClick={trelloExport}><Icon name="download" size={14} />{lang === 'ar' ? 'تصدير Trello JSON' : 'Export Trello JSON'}</button>
              <button className="btn btn-sm" onClick={() => { downloadJSON(doc, 'flowboard-backup.json'); toasts.push(t('export_done')); }}><Icon name="download" size={14} />{t('export_json')}</button>
              <button className="btn btn-sm" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} />{t('import_json')}</button>
            </div>
            <div className="small muted">{t('data_note')}</div>
          </div>
        </Modal>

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
              <label className="label">{t('board_templates')}</label>
              <div className="tpl-grid">
                {BUILTIN_TEMPLATES.map(tp => (
                  <button key={tp.id} className={cls('tpl-card', draft.template === tp.id && 'is-on')}
                    onClick={() => setDraft({ ...draft, template: draft.template === tp.id ? '' : tp.id })}>
                    <span className="tpl-card-name">{tp.name[lang] || tp.name.ar}</span>
                    <span className="tpl-card-desc">{tp.desc[lang] || tp.desc.ar}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label className="label">{t('board_background')}</label>
              <div className="bg-pick-grid">
                {allBackgrounds().map(c => (
                  <button key={c.id} title={backgroundName(c.id, lang)} onClick={() => setDraft({ ...draft, background: c.id })}
                    className={cls('bg-swatch', draft.background === c.id && 'is-on')} style={c.type === 'gradient' ? { background: `linear-gradient(180deg, ${c.top}, ${c.bottom})` } : { background: c.hex }} />
                ))}
              </div>
              <div className="bg-pick-grid mt-2">
                {TRELLO_PHOTOS.slice(0, 6).map(c => (
                  <button key={c.id} title={backgroundName(c.id, lang)} onClick={() => setDraft({ ...draft, background: c.id })}
                    className={cls('bg-swatch bg-swatch-photo', draft.background === c.id && 'is-on')}
                    style={{ backgroundImage: `url(${c.thumb || c.src})` }} />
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
            <div className="label">{t('board_templates')}</div>
            <div className="tpl-grid">
              {BUILTIN_TEMPLATES.map(tp => (
                <button key={tp.id} className="tpl-card" onClick={() => {
                  const nb = boardFromTemplate(tp.id, lang);
                  update(d => { d.boards.unshift(nb); });
                  setTplOpen(false); setRoute(nb.id);
                }}>
                  <span className="tpl-card-name">{tp.name[lang] || tp.name.ar}</span>
                  <span className="tpl-card-desc">{tp.desc[lang] || tp.desc.ar}</span>
                </button>
              ))}
            </div>
            <div className="label mt-2">{lang === 'ar' ? 'قوالبي' : 'My templates'}</div>
            {!(doc.boardTemplates || []).length && <div className="small muted">{lang === 'ar' ? 'مفيش قوالب محفوظة لسه.' : 'No saved templates yet.'}</div>}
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

        {installEvt && !installHidden && (
          <div className="install-banner" role="dialog" aria-label={t('install_app')}>
            <span className="install-logo" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22"><rect x="3" y="3" width="8" height="18" rx="2" fill="#fff" /><rect x="13" y="3" width="8" height="11" rx="2" fill="#fff" opacity=".85" /></svg>
            </span>
            <div className="grow">
              <div className="small bold">{t('install_app')}</div>
              <div className="tiny muted">{t('install_sub')}</div>
            </div>
            <button className="btn btn-primary btn-sm" onClick={async () => {
              try {
                installEvt.prompt();
                const choice = await installEvt.userChoice;
                if (choice?.outcome === 'accepted') setInstallEvt(null);
              } catch (e) {}
            }}>{t('install')}</button>
            <button className="icon-btn" title={t('close')} onClick={() => {
              setInstallHidden(true);
              try { localStorage.setItem('flow-install-hide', '1'); } catch (e) {}
            }}><Icon name="x" size={15} /></button>
          </div>
        )}

        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={paletteItems}
          placeholder={lang === 'ar' ? 'بحث… جرّب label:عاجل أو list:خلص أو due:overdue' : 'Search… try label:urgent, list:Done or due:overdue'} emptyText={t('no_results')} />
        {menu.node}
        {toasts.node}
        {confirm.node}
      </div>
    </I18nProvider>
  );
}