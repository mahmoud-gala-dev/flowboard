import React, { useMemo, useState } from 'react';
import { Icon, cls, Modal, EmptyState } from '../shared/ui';
import { newCard } from './seed';
import { uid, fmtDate, todayISO } from '../shared/store';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);
const when = (iso, lang) => {
  if (!iso) return '';
  try { return new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return iso; }
};

function listOptions(doc) {
  const out = [];
  (doc.boards || []).forEach(b => (b.lists || []).forEach(l => out.push({ value: b.id + '|' + l.id, label: b.title + ' › ' + l.name })));
  return out;
}

/** One inbox: notifications, due cards and quick notes. */
export default function InboxModal({ open, onClose, doc, update, t, lang, toasts, onOpenCard }) {
  const [tab, setTab] = useState('notifs');
  const [note, setNote] = useState('');
  const [target, setTarget] = useState('');

  const notifs = (doc && doc.notifications) || [];
  const notes = (doc && doc.notes) || [];
  const unread = notifs.filter(n => !n.read).length;
  const options = useMemo(() => listOptions(doc), [doc]);
  const pick = target || (options[0] && options[0].value) || '';

  const dueCards = useMemo(() => {
    const out = [];
    const today = todayISO();
    const soon = (() => { const d = new Date(today + 'T00:00:00'); d.setDate(d.getDate() + 3); return d.toISOString().slice(0, 10); })();
    (doc.boards || []).filter(b => !b.closed).forEach(b => (b.lists || []).forEach(l => (l.cards || []).forEach(c => {
      if (c.done || !c.due || c.due > soon) return;
      out.push({ id: c.id, title: c.title, due: c.due, boardId: b.id, board: b.title, list: l.name, listId: l.id, overdue: c.due < today });
    })));
    return out.sort((a, b) => a.due.localeCompare(b.due));
  }, [doc]);

  const markRead = (id, read) => update(d => { d.notifications = (d.notifications || []).map(n => n.id === id ? { ...n, read } : n); }, { noHistory: true });
  const markAll = () => update(d => { d.notifications = (d.notifications || []).map(n => ({ ...n, read: true })); }, { noHistory: true });
  const removeNotif = (id) => update(d => { d.notifications = (d.notifications || []).filter(n => n.id !== id); }, { noHistory: true });
  const clearRead = () => update(d => { d.notifications = (d.notifications || []).filter(n => !n.read); }, { noHistory: true });

  const addNote = () => {
    const text = note.trim();
    if (!text) return;
    update(d => { d.notes = [{ id: uid('n'), text, at: new Date().toISOString() }, ...(d.notes || [])].slice(0, 200); });
    setNote('');
  };
  const noteToCard = (n) => {
    if (!pick) return;
    const [boardId, listId] = pick.split('|');
    update(d => {
      const b = d.boards.find(x => x.id === boardId);
      const l = b && b.lists.find(x => x.id === listId);
      if (!l) return;
      l.cards.unshift(newCard(n.text));
      d.notes = (d.notes || []).filter(x => x.id !== n.id);
    });
    toasts.push(L(lang, 'اتحولت لكارت', 'Turned into a card'));
  };

  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'صندوق الوارد', 'Inbox')} size="modal-lg">
      <div className="segmented" style={{ alignSelf: 'flex-start', marginBottom: 12 }}>
        <button className={cls(tab === 'notifs' && 'is-active')} onClick={() => setTab('notifs')}>
          {L(lang, 'إشعارات', 'Notifications')}{unread ? ` (${unread})` : ''}
        </button>
        <button className={cls(tab === 'due' && 'is-active')} onClick={() => setTab('due')}>{L(lang, 'مستحق', 'Due')} ({dueCards.length})</button>
        <button className={cls(tab === 'notes' && 'is-active')} onClick={() => setTab('notes')}>{L(lang, 'ملاحظات سريعة', 'Quick notes')} ({notes.length})</button>
      </div>

      {tab === 'notifs' && (
        <div className="col" style={{ gap: 6, paddingBottom: 12 }}>
          <div className="row" style={{ gap: 8, marginBottom: 4 }}>
            <button className="btn btn-sm" onClick={markAll} disabled={!unread}><Icon name="check" size={14} />{L(lang, 'علّم الكل مقروء', 'Mark all read')}</button>
            <button className="btn btn-sm btn-ghost" onClick={clearRead}>{L(lang, 'امسح المقروء', 'Clear read')}</button>
          </div>
          {notifs.length === 0 && <EmptyState icon="inbox" title={L(lang, 'مفيش إشعارات', 'No notifications')} sub={L(lang, 'التذكيرات والأتمتة بتظهر هنا.', 'Reminders and automations land here.')} />}
          {notifs.map(n => (
            <div key={n.id} className={cls('inbox-row', !n.read && 'is-unread')}>
              <button className="icon-btn" title={L(lang, 'مقروء', 'Read')} onClick={() => markRead(n.id, !n.read)}>
                <Icon name={n.read ? 'check' : 'inbox'} size={15} />
              </button>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="small bold truncate">{n.title}</div>
                {n.body && <div className="tiny muted truncate">{n.body}</div>}
                <div className="tiny muted">{when(n.at, lang)}</div>
              </div>
              {n.cardId && n.boardId && (
                <button className="btn btn-sm" onClick={() => { markRead(n.id, true); onOpenCard(n.boardId, n.cardId); }}>
                  {L(lang, 'افتح الكارت', 'Open card')}
                </button>
              )}
              <button className="icon-btn" onClick={() => removeNotif(n.id)}><Icon name="x" size={14} /></button>
            </div>
          ))}
        </div>
      )}

      {tab === 'due' && (
        <div className="col" style={{ gap: 6, paddingBottom: 12 }}>
          {dueCards.length === 0 && <EmptyState icon="calendarCheck" title={L(lang, 'مفيش حاجة مستحقة', 'Nothing due')} />}
          {dueCards.map(c => (
            <button key={c.id} className="inbox-row" onClick={() => onOpenCard(c.boardId, c.id)}>
              <Icon name="calendar" size={15} />
              <div className="grow" style={{ textAlign: 'start', minWidth: 0 }}>
                <div className="small bold truncate">{c.title}</div>
                <div className="tiny muted">{c.board} · {c.list}</div>
              </div>
              <span className={cls('tiny', c.overdue ? 'text-danger' : 'muted')}>{fmtDate(c.due, lang)}</span>
            </button>
          ))}
        </div>
      )}

      {tab === 'notes' && (
        <div className="col" style={{ gap: 8, paddingBottom: 12 }}>
          <div className="row" style={{ gap: 6 }}>
            <input className="input input-sm grow" placeholder={L(lang, 'اكتب ملاحظة سريعة…', 'Type a quick note…')} value={note}
              onChange={e => setNote(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addNote(); }} />
            <button className="btn btn-sm btn-primary" onClick={addNote}>{L(lang, 'أضف', 'Add')}</button>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <span className="tiny muted">{L(lang, 'حوّل الملاحظة لكارت في:', 'Turn a note into a card in:')}</span>
            <select className="select input-sm grow" value={pick} onChange={e => setTarget(e.target.value)}>
              {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          {notes.length === 0 && <EmptyState icon="edit" title={L(lang, 'مفيش ملاحظات', 'No notes yet')} />}
          {notes.map(n => (
            <div key={n.id} className="inbox-row">
              <Icon name="edit" size={14} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="small">{n.text}</div>
                <div className="tiny muted">{when(n.at, lang)}</div>
              </div>
              <button className="btn btn-sm" onClick={() => noteToCard(n)}>{L(lang, 'كارت', 'Card')}</button>
              <button className="icon-btn" onClick={() => update(d => { d.notes = (d.notes || []).filter(x => x.id !== n.id); })}><Icon name="x" size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

/** Global quick capture (keyboard-first), saved as a note or straight to a list. */
export function QuickCapture({ open, onClose, doc, update, t, lang, toasts }) {
  const [text, setText] = useState('');
  const [mode, setMode] = useState('note');
  const [target, setTarget] = useState('');
  const options = useMemo(() => listOptions(doc), [doc]);
  const pick = target || (options[0] && options[0].value) || '';

  const save = () => {
    const value = text.trim();
    if (!value) { onClose(); return; }
    if (mode === 'note') {
      update(d => { d.notes = [{ id: uid('n'), text: value, at: new Date().toISOString() }, ...(d.notes || [])].slice(0, 200); });
      toasts.push(L(lang, 'اتحفظت في صندوق الوارد', 'Saved to the inbox'));
    } else if (pick) {
      const [boardId, listId] = pick.split('|');
      update(d => {
        const b = d.boards.find(x => x.id === boardId);
        const l = b && b.lists.find(x => x.id === listId);
        if (l) l.cards.unshift(newCard(value));
      });
      toasts.push(L(lang, 'الكارت اتضاف', 'Card added'));
    }
    setText('');
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'التقاط سريع', 'Quick capture')} size="sm">
      <div className="col" style={{ gap: 10, paddingBottom: 10 }}>
        <textarea className="textarea" autoFocus rows={3} value={text} placeholder={L(lang, 'اكتب أي حاجة… (Enter للحفظ)', 'Write anything… (Enter to save)')}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); } }} />
        <div className="segmented" style={{ alignSelf: 'flex-start' }}>
          <button className={cls(mode === 'note' && 'is-active')} onClick={() => setMode('note')}>{L(lang, 'ملاحظة', 'Note')}</button>
          <button className={cls(mode === 'card' && 'is-active')} onClick={() => setMode('card')}>{L(lang, 'كارت', 'Card')}</button>
        </div>
        {mode === 'card' && (
          <select className="select input-sm" value={pick} onChange={e => setTarget(e.target.value)}>
            {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        )}
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn-primary btn-sm" onClick={save}>{L(lang, 'احفظ', 'Save')}</button>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>{t('cancel')}</button>
          <span className="tiny muted" style={{ marginInlineStart: 'auto' }}>Ctrl + Shift + N</span>
        </div>
      </div>
    </Modal>
  );
}
