import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, cls, Modal, EmptyState, Checkbox, Progress } from '../shared/ui';
import { useDnd } from '../shared/dnd';
import { newCard, newList, LIST_COLORS, COVERS, dueState, REMINDERS } from './seed';
import {
  backgroundStyle, boardTextColor, boardTextMode, allBackgrounds, backgroundName,
  resolveBoardBackground, TRELLO_PHOTOS, TRELLO_SOLIDS, TRELLO_GRADIENTS,
} from './backgrounds';
import { uid, fmtDate, downloadJSON, todayISO } from '../shared/store';
import { CalendarView, TimelineView, DashboardView } from './views';
import CardBack from './CardBack';
import FieldsModal from './FieldsModal';
import ButlerPanel from './ButlerPanel';
import CalendarPanel from './CalendarPanel';
import TemplatesPanel from './TemplatesPanel';
import { applyAutomations } from '../shared/butler';
import { collectDueReminders } from '../shared/notify';
import { WorkloadView, MindMapView, MapView, GalleryView, EmbedView, SheetView, SprintView } from './ExtraViews';
import { mirrorsFor, proxyCard } from '../shared/mirror';
import { cardAgingLevel } from '../shared/workload';
import { DEFAULT_TASK_TYPES } from './seed';
import { aiChat, aiReady, PROMPTS, cardContext, localSummary } from '../shared/ai';

const TODAY = () => todayISO();

const BOARD_VIEWS = [
  { id: 'board', key: 'view_board', icon: 'board', label: ['بورد', 'Board'] },
  { id: 'table', key: 'view_table', icon: 'list', label: ['جدول', 'Table'] },
  { id: 'calendar', key: 'view_calendar', icon: 'calendar', label: ['تقويم', 'Calendar'] },
  { id: 'timeline', key: 'view_timeline', icon: 'timeline', label: ['تايم لاين', 'Timeline'] },
  { id: 'dashboard', key: 'view_dashboard', icon: 'chart', label: ['لوحة', 'Dashboard'] },
  { id: 'workload', key: 'view_workload', icon: 'home', label: ['الأحمال', 'Workload'] },
  { id: 'mindmap', key: 'view_mindmap', icon: 'layers', label: ['خريطة ذهنية', 'Mind map'] },
  { id: 'map', key: 'view_map', icon: 'flag', label: ['خريطة', 'Map'] },
  { id: 'sprint', key: 'view_sprint', icon: 'clock', label: ['سبرنت', 'Sprint'] },
  { id: 'gallery', key: 'view_gallery', icon: 'image', label: ['معرض', 'Gallery'] },
  { id: 'sheet', key: 'view_sheet', icon: 'panel', label: ['شيت', 'Sheet'] },
  { id: 'embed', key: 'view_embed', icon: 'link', label: ['تضمين', 'Embed'] },
];

export default function BoardView({ board, doc, update, t, lang, toasts, confirm, menu, onBack, onSearch, onHelp, settings = {}, onSettings, focusCard, onOpenBoard, onFocusCard, onAiSettings, onAskBoard, onAiBoard, onOpenChat, onOpenWhiteboards }) {
  const dnd = useDnd();
  const [openCard, setOpenCard] = useState(null);
  const [composer, setComposer] = useState(null);
  const [addingList, setAddingList] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveTab, setArchiveTab] = useState('cards');
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const [filterName, setFilterName] = useState('');
  const [membersOpen, setMembersOpen] = useState(false);
  const [ruleDraft, setRuleDraft] = useState({ listId: '', then: 'label', value: '' });
  const [info, setInfo] = useState(null);            // 'background' | 'share' | 'automation' | 'powerups' | 'filters' | 'templates'
  const [bgTab, setBgTab] = useState('colors');      // 'colors' | 'photos' | 'custom'
  const bgFileRef = useRef(null);
  const [view, setView] = useState('board');         // 'board' | 'table' | 'calendar' | 'timeline' | 'dashboard'
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [fLabels, setFLabels] = useState([]);
  const [fMembers, setFMembers] = useState([]);
  const [fDue, setFDue] = useState(null);
  const [selected, setSelected] = useState([]);
  const dragged = useRef(false);
  const canvasRef = useRef(null);
  const spaceHeld = useRef(false);

  const B = (d) => d.boards.find(b => b.id === board.id);

  /* open a card that was picked from the palette or the inbox */
  useEffect(() => {
    if (!focusCard || focusCard.boardId !== board.id) return;
    const list = board.lists.find(l => l.cards.some(c => c.id === focusCard.cardId));
    if (list) setOpenCard({ listId: list.id, cardId: focusCard.cardId });
  }, [focusCard, board.id]);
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
  const archiveList = async (listId) => {
    const l = board.lists.find(x => x.id === listId);
    const ok = await confirm.ask({ title: t('archive_list_q'), body: l?.name, confirmText: t('archive'), cancelText: t('cancel') });
    if (!ok) return;
    update(d => {
      const b = B(d);
      const item = b.lists.find(x => x.id === listId);
      if (!item) return;
      b.lists = b.lists.filter(x => x.id !== listId);
      b.archive.lists = [{ ...item, archivedAt: new Date().toISOString() }, ...(b.archive.lists || [])];
    });
    toasts.push(t('list_archived'));
  };

  const saveFilter = () => {
    const name = filterName.trim() || (lang === 'ar' ? 'فلتر' : 'Filter');
    update(d => {
      const b = B(d);
      b.savedFilters = [{ id: uid('sf'), name, f: { labels: fLabels, members: fMembers, due: fDue, query } }, ...(b.savedFilters || [])].slice(0, 12);
    });
    setFilterName('');
  };
  const applyFilter = (sf) => {
    setFLabels(sf.f.labels || []);
    setFMembers(sf.f.members || []);
    setFDue(sf.f.due || null);
    setQuery(sf.f.query || '');
  };

  const moveList = (from, to) => update(d => {
    const lists = B(d).lists;
    if (to < 0 || to > lists.length || from === to) return;
    const [item] = lists.splice(from, 1);
    lists.splice(to > from ? to - 1 : to, 0, item);
  });

  /* ---------------- card ops ---------------- */
  const addCard = (listId, title, due) => {
    if (!title.trim()) return;
    update(d => {
      const b = B(d);
      const l = b.lists.find(x => x.id === listId);
      if (!l) return;
      const card = newCard(title.trim());
      if (due) card.due = due;
      else if (b.rules?.autoDue && /اليوم|today/i.test(l.name)) card.due = TODAY();
      const rules = (b.rules?.custom || []).filter(r => r.when === 'cardAdded' && (!r.listId || r.listId === listId));
      let target = l;
      rules.forEach(r => {
        if (r.then === 'label' && r.value) card.labelIds = [...new Set([...card.labelIds, r.value])];
        if (r.then === 'done') card.done = true;
        if (r.then === 'move' && r.value) {
          const dest = b.lists.find(x => x.id === r.value);
          if (dest) target = dest;
        }
      });
      target.cards.push(card);
      applyAutomations(b, { type: 'cardAdded', card, listId: target.id });
    });
  };
  const patchCard = (listId, cardId, patch, opts) => update(d => {
    const b = B(d);
    const l = b.lists.find(x => x.id === listId);
    const c = l?.cards.find(x => x.id === cardId);
    if (!c) return;
    Object.assign(c, patch);
    if (Object.prototype.hasOwnProperty.call(patch, 'done')) c.completedAt = patch.done ? new Date().toISOString() : null;
    if (Object.prototype.hasOwnProperty.call(patch, 'dueComplete')) c.completedAt = patch.dueComplete ? (c.completedAt || new Date().toISOString()) : null;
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
    const cur = B(d).lists.flatMap(x => x.cards).find(x => x.id === cardId);
    const curList = B(d).lists.find(x => x.cards.some(x2 => x2.id === cardId));
    if (cur && curList) {
      const items = [...(cur.checklist || []), ...((cur.checklists || []).flatMap(cl => cl.items || []))];
      const allDone = items.length > 0 && items.every(x => x.done);
      if (allDone && (patch.checklist || patch.checklists)) {
        applyAutomations(B(d), { type: 'checklistComplete', card: cur, listId: curList.id });
      } else {
        applyAutomations(B(d), { type: 'cardUpdated', card: cur, listId: curList.id });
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
      applyAutomations(B(d), { type: 'cardMoved', card: c, listId: to.id });
    });
  };

  /* ---------------- checklist items across cards ---------------- */
  const moveChecklistItems = (fromListId, fromCardId, toListId, toCardId, itemIds, source) => update(d => {
    const b = B(d);
    const fromList = b.lists.find(l => l.id === fromListId);
    const toList = b.lists.find(l => l.id === toListId);
    if (!fromList || !toList) return;
    const from = fromList.cards.find(c => c.id === fromCardId);
    const to = toList.cards.find(c => c.id === toCardId);
    if (!from || !to) return;
    let moving = [];
    if (source === 'primary') {
      moving = (from.checklist || []).filter(i => itemIds.includes(i.id));
      from.checklist = (from.checklist || []).filter(i => !itemIds.includes(i.id));
    } else {
      const cl = (from.checklists || []).find(x => x.id === source);
      moving = ((cl && cl.items) || []).filter(i => itemIds.includes(i.id));
      from.checklists = (from.checklists || []).map(x => (x.id === source ? { ...x, items: (x.items || []).filter(i => !itemIds.includes(i.id)) } : x));
    }
    if (!moving.length) return;
    to.checklist = [...(to.checklist || []), ...moving.map(i => ({ ...i, id: uid('k'), done: false }))];
    to.actions = [{ id: uid('a'), at: new Date().toISOString(), text: (lang === 'ar' ? 'استلم ' : 'received ') + moving.length + (lang === 'ar' ? ' عنصر تشيك ليست' : ' checklist items') }, ...(to.actions || [])];
  });

  /* ---------------- bulk ---------------- */
  const toggleSel = (id) => setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  const bulkUndo = useRef(null);
  const bulkAll = () => setSelected(board.lists.flatMap(l => l.cards.map(c => c.id)));

  const bulkApply = (kind, value) => {
    if (!selected.length) return;
    bulkUndo.current = JSON.parse(JSON.stringify(board.lists));
    const count = selected.length;
    update(d => {
      const b = B(d);
      const isSel = (c) => selected.includes(c.id);
      if (kind === 'delete') {
        b.lists.forEach(l => { l.cards = l.cards.filter(c => !isSel(c)); });
      } else if (kind === 'archive') {
        b.lists.forEach(l => {
          const keep = [];
          l.cards.forEach(c => {
            if (isSel(c)) b.archive.cards.unshift({ ...c, fromList: l.id, fromListName: l.name, archivedAt: new Date().toISOString() });
            else keep.push(c);
          });
          l.cards = keep;
        });
      } else if (kind === 'done') {
        b.lists.forEach(l => l.cards.forEach(c => { if (isSel(c)) { c.done = true; c.completedAt = new Date().toISOString(); } }));
      } else if (kind === 'undone') {
        b.lists.forEach(l => l.cards.forEach(c => { if (isSel(c)) { c.done = false; c.completedAt = null; } }));
      } else if (kind === 'move' && value) {
        const dest = b.lists.find(l => l.id === value);
        if (!dest) return;
        b.lists.forEach(l => {
          if (l.id === dest.id) return;
          const moved = l.cards.filter(isSel);
          l.cards = l.cards.filter(c => !isSel(c));
          moved.forEach(c => dest.cards.push(c));
        });
      } else if (kind === 'label' && value) {
        b.lists.forEach(l => l.cards.forEach(c => { if (isSel(c) && !(c.labelIds || []).includes(value)) c.labelIds = [...(c.labelIds || []), value]; }));
      } else if (kind === 'unlabel' && value) {
        b.lists.forEach(l => l.cards.forEach(c => { if (isSel(c)) c.labelIds = (c.labelIds || []).filter(x => x !== value); }));
      } else if (kind === 'due') {
        b.lists.forEach(l => l.cards.forEach(c => { if (isSel(c)) c.due = value || null; }));
      }
    });
    setSelected([]);
    toasts.push((lang === 'ar' ? 'اتعمل على ' + count + ' كارت' : 'Applied to ' + count + ' cards'), {
      action: () => update(d => { B(d).lists = JSON.parse(JSON.stringify(bulkUndo.current)); }),
      actionLabel: lang === 'ar' ? 'تراجع' : 'Undo',
    });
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
    if (q) {
      const extra = [...(card.checklist || []), ...((card.checklists || []).flatMap(cl => cl.items || []))].map(x => x.text).join(' ');
      const comments = (card.comments || []).map(x => x.text).join(' ');
      const hay = [card.title, card.desc, extra, comments, ...(card.attachments || []).map(a => a.name)].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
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
    <div className={cls('main', 'board-text-' + bgMode, (bg.type === 'photo' || bg.type === 'custom') && 'board-has-photo', settings.compactCards && 'is-compact')}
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
        <div className="search-box hide-mobile">
          <Icon name="search" />
          <input className="input input-sm board-search" value={query} placeholder={t('search_ph')} onChange={e => setQuery(e.target.value)} />
        </div>
        <button className={cls('board-btn', activeFilters && 'is-on')} onClick={() => setInfo('filters')} title={t('filters')}>
          <Icon name="filter" size={15} /><span className="hide-mobile">{t('filters')}{activeFilters ? ` (${activeFilters})` : ''}</span>
        </button>
        <button className="board-btn hide-mobile" onClick={() => setInfo('share')}><Icon name="link" size={15} />{lang === 'ar' ? 'مشاركة' : 'Share'}</button>
        <button className="board-btn hide-mobile" onClick={() => setInfo('automation')}><Icon name="sparkle" size={15} />{lang === 'ar' ? 'أتمتة' : 'Automation'}</button>
        <button className="board-btn hide-mobile" onClick={() => setInfo('powerups')}><Icon name="layers" size={15} />Power-Ups</button>
        <div className="segmented views-switch" style={{ marginInlineStart: 4 }} title={t('views')}>
          {BOARD_VIEWS.map(v => (
            <button key={v.id} className={cls(view === v.id && 'is-active')} title={v.label ? v.label[lang === 'ar' ? 0 : 1] : t(v.key)} onClick={() => setView(v.id)}>
              <Icon name={v.icon} size={14} /><span className="view-name hide-mobile">{v.label ? v.label[lang === 'ar' ? 0 : 1] : t(v.key)}</span>
            </button>
          ))}
        </div>
        <button className="icon-btn" title={t('archived_items')} onClick={() => setArchiveOpen(true)}><Icon name="archive" /></button>
        <button className="icon-btn" title={t('menu')} onClick={(e) => menu.open(e, [
          { label: board.title },
          { label: t('views') },
          ...BOARD_VIEWS.map(v => ({ label: v.label ? v.label[lang === 'ar' ? 0 : 1] : t(v.key), icon: v.icon, checked: view === v.id, onClick: () => setView(v.id) })),
          '-',
          { label: lang === 'ar' ? 'اسأل البورد (AI)' : 'Ask the board (AI)', icon: 'sparkle', onClick: onAskBoard },
          { label: lang === 'ar' ? 'إعدادات الذكاء الاصطناعي' : 'AI settings', icon: 'sparkle', onClick: onAiSettings },
          { label: lang === 'ar' ? 'بورد من نص (AI)' : 'Board from text (AI)', icon: 'sparkle', onClick: onAiBoard },
          { label: lang === 'ar' ? 'المحادثات وSyncUps' : 'Chat and SyncUps', icon: 'inbox', onClick: onOpenChat },
          { label: lang === 'ar' ? 'وايت بورد' : 'Whiteboards', icon: 'image', onClick: onOpenWhiteboards },
          '-',
          { label: t('add_list'), icon: 'plus', onClick: () => setAddingList(true) },
          { label: t('change_background'), icon: 'image', onClick: () => setInfo('background') },
          { label: lang === 'ar' ? 'قوالب الكروت' : 'Card templates', icon: 'copy', onClick: () => setInfo('templates') },
          { label: lang === 'ar' ? 'قوالب البورد وCSV' : 'Board templates and CSV', icon: 'copy', onClick: () => setTemplatesOpen(true) },
          { label: lang === 'ar' ? 'مزامنة التقويم (.ics)' : 'Calendar sync (.ics)', icon: 'calendar', onClick: () => setCalendarOpen(true) },
          { label: t('custom_fields'), icon: 'settings', onClick: () => setFieldsOpen(true) },
          { label: t('members'), icon: 'home', onClick: () => setMembersOpen(true) },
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
          <button className="btn btn-sm" onClick={() => bulkApply('done')}><Icon name="check" size={14} />{t('mark_done')}</button>
          <button className="btn btn-sm" onClick={() => bulkApply('undone')}>{lang === 'ar' ? 'ألغِ الإتمام' : 'Reopen'}</button>
          <select className="select input-sm" value="" onChange={e => { if (e.target.value) bulkApply('move', e.target.value); }}>
            <option value="">{lang === 'ar' ? 'انقل لـ…' : 'Move to…'}</option>
            {board.lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <select className="select input-sm" value="" onChange={e => { if (e.target.value) bulkApply('label', e.target.value); }}>
            <option value="">{lang === 'ar' ? 'أضف ملصق…' : 'Add label…'}</option>
            {board.labels.map(l => <option key={l.id} value={l.id}>{l.name[lang] || l.name.ar}</option>)}
          </select>
          <input className="input input-sm" type="date" title={t('due')} style={{ width: 140 }}
            onChange={e => { if (e.target.value) bulkApply('due', e.target.value); }} />
          <button className="btn btn-sm" onClick={() => bulkApply('archive')}><Icon name="archive" size={14} />{t('archive')}</button>
          <button className="btn btn-sm" onClick={() => bulkAll()}>{lang === 'ar' ? 'حدّد الكل' : 'Select all'}</button>
          <button className="btn btn-sm btn-ghost" style={{ color: 'var(--danger)' }} onClick={async () => {
            const ok = await confirm.ask({ title: t('confirm_delete_card'), body: selected.length + ' ' + (lang === 'ar' ? 'كارت' : 'cards'), confirmText: t('yes_delete'), cancelText: t('cancel') });
            if (ok) bulkApply('delete');
          }}><Icon name="trash" size={14} />{t('delete')}</button>
          <button className="btn btn-sm btn-ghost" onClick={() => setSelected([])}>{t('cancel')}</button>
        </div>
      )}

      {view === 'board' && (
        <div className="board-canvas" ref={canvasRef} data-scroller onPointerDown={onCanvasDown}>
          {board.lists.map((list, li) => {
            const hintIndex = dnd.hintFor('cards', list.id);
            const listHint = dnd.hintFor('lists', 'lists');
            const mirrorCards = mirrorsFor(doc, board.id, list.id).map(proxyCard);
            const visible = [...list.cards.filter(matches), ...mirrorCards];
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
                      { label: t('archive_list'), icon: 'archive', onClick: () => archiveList(list.id) },
                      { label: t('delete'), icon: 'trash', danger: true, onClick: () => deleteList(list.id) },
                    ])}>
                    <span className="list-color" style={{ background: list.color }} />
                    {!list.collapsed && <span className="list-name">{list.name}</span>}
                    {!list.collapsed && settings.showCounts !== false && <span className="list-count">{visible.length}</span>}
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
                            <CardTile card={c} list={list} board={board} t={t} lang={lang} settings={settings} selected={selected.includes(c.id)}
                              mirror={c._mirror || null}
                              onSelect={() => toggleSel(c.id)}
                              onOpen={() => {
                                if (dragged.current) { dragged.current = false; return; }
                                if (c._mirror) { if (onFocusCard) onFocusCard(c._mirror.sourceBoardId, c._mirror.sourceCardId); return; }
                                setOpenCard({ listId: list.id, cardId: c.id });
                              }}
                              onBeginDrag={(e) => {
                                if (c._mirror) return;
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
                                '-',
                                { label: (lang === 'ar' ? 'تصويت' : 'Vote') + ' (' + (c.votes || []).length + ')', icon: 'star',
                                  onClick: () => patchCard(list.id, c.id, { votes: (c.votes || []).includes(me && me.id) ? (c.votes || []).filter(x => x !== (me && me.id)) : [...(c.votes || []), me && me.id].filter(Boolean) }, { log: lang === 'ar' ? 'صوّت على الكارت' : 'voted' }) },
                                { label: lang === 'ar' ? 'استيكر' : 'Sticker' },
                                ...['⭐', '🔥', '✅', '❗', '💡', '📌', '🎯', '🚀'].map(st => ({ label: '  ' + st, onClick: () => patchCard(list.id, c.id, { stickers: [...(c.stickers || []), st] }) })),
                                { label: lang === 'ar' ? 'الذكاء الاصطناعي' : 'AI', icon: 'sparkle' },
                                { label: '  ' + (lang === 'ar' ? 'لخّص الكارت' : 'Summarize'), onClick: async () => {
                                  try {
                                    const text = aiReady(doc) ? await aiChat({ doc, messages: PROMPTS.summary(cardContext(c, board, list, lang)), maxTokens: 320 }) : localSummary(c, lang);
                                    patchCard(list.id, c.id, { ai: { ...(c.ai || {}), summary: text, at: new Date().toISOString() } }, { log: lang === 'ar' ? 'لخّص بالـAI' : 'AI summary' });
                                    toasts.push(lang === 'ar' ? 'اتعمل تلخيص — افتح الكارت تشوفه' : 'Summary ready — open the card');
                                  } catch (e) { toasts.push((lang === 'ar' ? 'الـAI مش متاح: ' : 'AI failed: ') + e.message); }
                                } },
                                { label: '  ' + (lang === 'ar' ? 'ولّد تشيك ليست' : 'Generate checklist'), onClick: () => setOpenCard({ listId: list.id, cardId: c.id }) },
                                { label: lang === 'ar' ? 'ربط في بورد تاني…' : 'Mirror to another board…', icon: 'link' },
                                ...doc.boards.filter(b => b.id !== board.id && b.lists[0]).map(b => ({ label: '  ' + b.title, onClick: () => patchCard(list.id, c.id, { mirrors: [...(c.mirrors || []), { id: uid('mir'), boardId: b.id, listId: b.lists[0].id, at: new Date().toISOString() }] }, { log: lang === 'ar' ? 'اتربط في ' + b.title : 'mirrored to ' + b.title }) })),
                                ...((c.mirrors || []).length ? [{ label: lang === 'ar' ? '  شيل الربط' : '  Remove mirrors', onClick: () => patchCard(list.id, c.id, { mirrors: [] }) }] : []),
                                { label: lang === 'ar' ? 'نوع المهمة' : 'Task type', icon: 'flag' },
                                ...((board.taskTypes || DEFAULT_TASK_TYPES).map(tt => ({ label: '  ' + (tt.name[lang] || tt.name.ar), checked: c.typeId === tt.id, onClick: () => patchCard(list.id, c.id, { typeId: c.typeId === tt.id ? null : tt.id }) }))),
                                { label: lang === 'ar' ? 'السبرنت' : 'Sprint', icon: 'clock' },
                                ...((board.sprints || []).length ? (board.sprints.map(sp => ({ label: '  ' + sp.name, checked: c.sprintId === sp.id, onClick: () => patchCard(list.id, c.id, { sprintId: c.sprintId === sp.id ? null : sp.id }) }))) : [{ label: '  ' + (lang === 'ar' ? 'مفيش سبرنتات' : 'no sprints yet') }]),
                                '-',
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
      )}

      {view === 'table' && (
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
                  <td>{(() => { const it = [...(c.checklist || []), ...((c.checklists || []).flatMap(cl => cl.items || []))]; return it.length ? `${it.filter(x => x.done).length}/${it.length}` : '—'; })()}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      )}

      {view === 'calendar' && (
        <CalendarView board={board} lang={lang} t={t} matches={matches} update={update}
          onOpen={(listId, cardId) => setOpenCard({ listId, cardId })} onAddCard={addCard} />
      )}

      {view === 'timeline' && (
        <TimelineView board={board} lang={lang} t={t} matches={matches} update={update}
          onOpen={(listId, cardId) => setOpenCard({ listId, cardId })} />
      )}

      {view === 'dashboard' && (
        <DashboardView board={board} lang={lang} t={t} matches={matches}
          onOpen={(listId, cardId) => setOpenCard({ listId, cardId })} />
      )}

      {view === 'workload' && (
        <WorkloadView board={board} lang={lang} t={t} matches={matches} update={update}
          onOpen={(listId, cardId) => setOpenCard({ listId, cardId })} />
      )}

      {view === 'mindmap' && (
        <MindMapView board={board} lang={lang} t={t}
          onOpen={(listId, cardId) => setOpenCard({ listId, cardId })} />
      )}

      {view === 'map' && (
        <MapView board={board} lang={lang} t={t} update={update}
          onOpen={(listId, cardId) => setOpenCard({ listId, cardId })} />
      )}

      {view === 'sprint' && (
        <SprintView board={board} lang={lang} t={t} matches={matches} update={update} toasts={toasts}
          onOpen={(listId, cardId) => setOpenCard({ listId, cardId })} />
      )}

      {view === 'gallery' && (
        <GalleryView board={board} lang={lang} t={t} matches={matches}
          onOpen={(listId, cardId) => setOpenCard({ listId, cardId })} />
      )}

      {view === 'sheet' && (
        <SheetView board={board} lang={lang} t={t} matches={matches} update={update}
          onOpen={(listId, cardId) => setOpenCard({ listId, cardId })} />
      )}

      {view === 'embed' && (
        <EmbedView board={board} lang={lang} t={t} matches={matches} update={update}
          onOpen={(listId, cardId) => setOpenCard({ listId, cardId })} />
      )}

      {card && (
        <CardBack card={card} list={listOfCard} board={board} doc={doc} t={t} lang={lang} settings={settings} toasts={toasts}
          onClose={() => setOpenCard(null)}
          onChange={(patch, opts) => patchCard(listOfCard.id, card.id, patch, opts)}
          onArchive={() => archiveCard(listOfCard.id, card.id)}
          onDelete={async () => {
            const ok = await confirm.ask({ title: t('confirm_delete_card'), body: card.title, confirmText: t('yes_delete'), cancelText: t('cancel') });
            if (ok) { deleteCard(listOfCard.id, card.id); setOpenCard(null); }
          }}
          onDuplicate={() => duplicateCard(listOfCard.id, card.id)}
          onMove={(toListId) => { moveCard(card.id, listOfCard.id, toListId, 9999); setOpenCard({ listId: toListId, cardId: card.id }); }}
          onAddLabel={(name, color) => update(d => { B(d).labels.push({ id: uid('lb'), name: { ar: name, en: name }, color }); })}
          onPatchLabel={(id, patch) => update(d => { const l = B(d).labels.find(x => x.id === id); if (l) Object.assign(l, patch); })}
          onBoardPatch={(patch) => update(d => { d.settings = { ...(d.settings || {}), ...patch }; })}
          onMoveChecklistItems={moveChecklistItems}
        />
      )}

      {/* archive */}
      <Modal open={archiveOpen} onClose={() => setArchiveOpen(false)} title={t('archived_items')} size="modal-lg">
        <div className="segmented" style={{ alignSelf: 'flex-start', marginBottom: 12 }}>
          <button className={cls(archiveTab === 'cards' && 'is-active')} onClick={() => setArchiveTab('cards')}>{t('cards_nav')} ({(board.archive?.cards || []).length})</button>
          <button className={cls(archiveTab === 'lists' && 'is-active')} onClick={() => setArchiveTab('lists')}>{t('lists')} ({(board.archive?.lists || []).length})</button>
        </div>
        {archiveTab === 'cards' ? (
          (board.archive?.cards || []).length === 0 ? <EmptyState icon="archive" title={t('archived_empty')} /> : (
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
          )
        ) : (
          (board.archive?.lists || []).length === 0 ? <EmptyState icon="archive" title={t('archived_lists_empty')} /> : (
            <div className="col" style={{ gap: 8, paddingBottom: 12 }}>
              {(board.archive?.lists || []).map(a => (
                <div key={a.id} className="row-between" style={{ padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8 }}>
                  <div className="grow">
                    <div className="small bold truncate">{a.name}</div>
                    <div className="tiny muted">{(a.cards || []).length} {lang === 'ar' ? 'كارت' : 'cards'} · {new Date(a.archivedAt).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB')}</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => update(d => {
                    const b = B(d);
                    const item = b.archive.lists.find(x => x.id === a.id);
                    b.archive.lists = b.archive.lists.filter(x => x.id !== a.id);
                    b.lists.push({ ...item, archivedAt: undefined });
                  })}>{t('restore')}</button>
                  <button className="icon-btn" onClick={() => update(d => { B(d).archive.lists = B(d).archive.lists.filter(x => x.id !== a.id); })}><Icon name="trash" /></button>
                </div>
              ))}
            </div>
          )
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

          <div className="field">
            <label className="label">{t('saved_filters')}</label>
            {(board.savedFilters || []).length === 0
              ? <div className="tiny muted">{t('no_saved_filters')}</div>
              : (
                <div className="row wrap" style={{ gap: 6 }}>
                  {(board.savedFilters || []).map(sf => (
                    <span key={sf.id} className="row" style={{ gap: 4, border: '1px solid var(--border)', borderRadius: 999, padding: '2px 4px 2px 10px' }}>
                      <button className="small" onClick={() => applyFilter(sf)}>{sf.name}</button>
                      <button className="icon-btn" style={{ width: 22, height: 22 }}
                        onClick={() => update(d => { const b = B(d); b.savedFilters = b.savedFilters.filter(x => x.id !== sf.id); })}>
                        <Icon name="x" size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            <div className="row" style={{ gap: 8, marginTop: 4 }}>
              <input className="input input-sm" placeholder={t('filter_name')} value={filterName}
                onChange={e => setFilterName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') saveFilter(); }} style={{ maxWidth: 200 }} />
              <button className="btn btn-sm" onClick={saveFilter} disabled={activeFilters === 0 && !query}>
                <Icon name="plus" size={14} />{t('save_filter')}
              </button>
            </div>
          </div>
        </div>
      </Modal>

      <FieldsModal open={fieldsOpen} onClose={() => setFieldsOpen(false)} board={board} update={update} t={t} lang={lang} />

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
      <ButlerPanel open={info === 'automation'} onClose={() => setInfo(null)} board={board} update={update} t={t} lang={lang} toasts={toasts} />

      <CalendarPanel open={calendarOpen} onClose={() => setCalendarOpen(false)} board={board} doc={doc || { boards: [board] }} update={update} t={t} lang={lang} toasts={toasts} />

      <TemplatesPanel open={templatesOpen} onClose={() => setTemplatesOpen(false)} doc={doc || { boards: [board] }} board={board}
        update={update} t={t} lang={lang} toasts={toasts} onOpenBoard={(id) => { if (onOpenBoard) onOpenBoard(id); }} />

      {/* members */}
      <Modal open={membersOpen} onClose={() => setMembersOpen(false)} title={t('members')}>
        <div className="col" style={{ gap: 10, paddingBottom: 12 }}>
          {(board.members || []).map((m, i) => (
            <div key={m.id} className="row" style={{ gap: 8, padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 8 }}>
              <span className="avatar" style={{ background: m.color }}>{m.initials}</span>
              <input className="input input-sm grow" value={m.name[lang] || m.name.ar}
                onChange={e => patchBoard({ members: board.members.map(x => x.id === m.id ? { ...x, name: { ar: e.target.value, en: e.target.value }, initials: e.target.value.trim().charAt(0) } : x) })} />
              <input className="input input-sm" style={{ width: 64 }} maxLength={2} value={m.initials}
                onChange={e => patchBoard({ members: board.members.map(x => x.id === m.id ? { ...x, initials: e.target.value } : x) })} />
              {i > 0 && (
                <button className="icon-btn" title={t('delete')}
                  onClick={() => patchBoard({ members: board.members.filter(x => x.id !== m.id) })}><Icon name="x" size={14} /></button>
              )}
            </div>
          ))}
          <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => {
            const n = lang === 'ar' ? 'عضو جديد' : 'New member';
            patchBoard({ members: [...(board.members || []), { id: uid('m'), name: { ar: n, en: n }, initials: n.charAt(0), color: '#5b5bd6' }] });
          }}><Icon name="plus" size={14} />{lang === 'ar' ? 'أضف عضو' : 'Add member'}</button>
          <div className="small muted">{lang === 'ar'
            ? 'الأداة شخصية: الأعضاء هنا للتعيين على الكروت مش حسابات بصلاحيات.'
            : 'This is a personal tool: members are card assignees, not accounts with permissions.'}</div>
        </div>
      </Modal>

      {/* power-ups */}
      <Modal open={info === 'powerups'} onClose={() => setInfo(null)} title="Power-Ups">
        <div className="col" style={{ gap: 10, paddingBottom: 14 }}>
          {[[lang === 'ar' ? 'الحقول المخصصة' : 'Custom Fields', lang === 'ar' ? 'مدمجة — عرّف حقول من قايمة البورد' : 'Built in — define fields from the board menu', () => { setInfo(null); setFieldsOpen(true); }],
            [lang === 'ar' ? 'التقويم والتايم لاين ولوحة المعلومات' : 'Calendar, Timeline and Dashboard', lang === 'ar' ? 'مدمجة — تلات عروض فوق البورد' : 'Built in — three more views above the board', () => setView('calendar')],
            [lang === 'ar' ? 'الأتمتة (Butler)' : 'Automation (Butler)', lang === 'ar' ? 'مدمجة — قواعد على إضافة الكارت' : 'Built in — rules that run when a card is added', () => setInfo('automation')],
            [lang === 'ar' ? 'التقويم (.ics) ومزامنة' : 'Calendar (.ics) and sync', lang === 'ar' ? 'مدمج — تصدير ورابط اشتراك واستيراد' : 'Built in — export, subscribe and import', () => { setInfo(null); setCalendarOpen(true); }],
            [lang === 'ar' ? 'قوالب الكروت والبوردات' : 'Card and board templates', lang === 'ar' ? 'مدمجة — من قايمة البورد والبيانات' : 'Built in — from the board and data menus', () => setInfo('templates')],
            ['Google Drive / Slack / Jira', lang === 'ar' ? 'مش هتتعمل — محتاجة سيرفر وتكاملات خارجية' : 'Not planned — needs a server and external integrations', null]].map(([name, desc, run]) => (
            <button key={name} className="row" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', textAlign: 'start', opacity: run ? 1 : .65 }}
              onClick={() => run && run()}>
              <div className="grow"><div className="small bold">{name}</div><div className="tiny muted">{desc}</div></div>
              {run ? <Icon name="chevron" size={14} style={{ transform: lang === 'ar' ? 'rotate(180deg)' : 'none' }} /> : null}
            </button>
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
function CardTile({ card, list, board, t, lang, settings = {}, mirror, onOpen, onBeginDrag, onContextMenu, selected, onSelect }) {
  const state = dueState(card);
  const types = board.taskTypes || DEFAULT_TASK_TYPES;
  const typeObj = card.typeId ? types.find(x => x.id === card.typeId) : null;
  const aging = cardAgingLevel(card, settings);
  const checkItems = [...(card.checklist || []), ...((card.checklists || []).flatMap(cl => cl.items || []))];
  const doneChecks = checkItems.filter(c => c.done).length;
  const labels = card.labelIds.map(id => board.labels.find(l => l.id === id)).filter(Boolean);
  const members = (card.memberIds || []).map(id => (board.members || []).find(m => m.id === id)).filter(Boolean);
  const hasCover = !!(card.cover || card.coverImage);
  const fullCover = hasCover && card.coverSize === 'full';
  const fullCoverStyle = !fullCover ? undefined : (card.coverImage
    ? { backgroundImage: `linear-gradient(180deg, rgba(9,30,66,0) 30%, rgba(9,30,66,.75) 100%), url(${card.coverImage})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { background: card.cover });
  return (
    <article className={cls('kcard', card.done && 'is-done', selected && 'is-selected', fullCover && 'is-cover-full', mirror && 'is-mirror', aging && ('aging-' + aging))} data-item={card.id} style={fullCoverStyle}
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
      {typeObj ? <span className="kcard-type" style={{ background: typeObj.color }}>{typeObj.name[lang] || typeObj.name.ar}</span>
        : card.type ? <span className={cls('kcard-type', 'type-' + card.type)}>{card.type}</span> : null}
      {mirror && <div className="kcard-mirror"><Icon name="link" size={11} />{mirror.sourceBoardTitle}</div>}
      <div className="kcard-title">{card.title || '—'}</div>
      {card.mirrorOf?.cardId && (() => {
        const src = board.lists.flatMap(l => l.cards).find(c => c.id === card.mirrorOf.cardId);
        return <div className="kcard-mirror"><Icon name="link" size={11} />{src ? src.title : (card.mirrorOf.title || '—')}</div>;
      })()}
      <div className="kcard-foot">
        {card.due ? (
          <span className={cls('ico', state === 'overdue' && 'overdue', state === 'soon' && 'soon', state === 'done' && 'done', card.dueComplete && 'due-done')}>
            <Icon name={card.dueComplete ? 'calendarCheck' : 'calendar'} />{fmtDate(card.due, lang)}
          </span>
        ) : null}
        {card.reminder ? <span className="ico" title="reminder"><Icon name="clock" /></span> : null}
        {(card.attachments || []).length > 0 ? <span className="ico"><Icon name="link" />{card.attachments.length}</span> : null}
        {checkItems.length > 0 ? <span className="ico"><Icon name="check" />{doneChecks}/{checkItems.length}</span> : null}
        {card.desc ? <span className="ico"><Icon name="list" /></span> : null}
        {card.watching ? <span className="ico" title="watch"><Icon name="clock" /></span> : null}
        {(card.votes || []).length > 0 ? <span className="ico" title="votes"><Icon name="star" />{card.votes.length}</span> : null}
        {(card.mirrors || []).length > 0 ? <span className="ico" title="mirrors"><Icon name="link" />{card.mirrors.length}</span> : null}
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
