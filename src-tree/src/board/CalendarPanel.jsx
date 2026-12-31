import React, { useMemo, useState } from 'react';
import { Icon, cls, Modal } from '../shared/ui';
import { boardsToICS } from '../shared/ics';
import { parseICS } from '../shared/icsimport';
import { getToken } from '../shared/backup';
import { newCard } from './seed';
import { uid } from '../shared/store';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);
const GIST_FILE = 'flowboard.ics';

function download(text, name, mime) {
  const blob = new Blob([text], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function stableRaw(raw) {
  return String(raw || '').replace(/\/raw\/[0-9a-f]{20,}\//, '/raw/');
}

export default function CalendarPanel({ open, onClose, board, doc, update, t, lang, toasts }) {
  const [url, setUrl] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState('');
  const [preview, setPreview] = useState(null);
  const [targetList, setTargetList] = useState('');
  const cal = (doc && doc.settings && doc.settings.calendar) || {};

  const lists = (board && board.lists) || [];
  const listId = targetList || (lists[0] && lists[0].id) || '';

  const exportICS = () => {
    const ics = boardsToICS(board ? [board] : (doc.boards || []), lang);
    download(ics, (board ? board.title : 'flowboard') + '.ics', 'text/calendar');
    toasts.push(L(lang, 'اتصدّر ملف .ics', '.ics exported'));
  };

  const publishFeed = async () => {
    const token = getToken();
    if (!token) { setStatus(L(lang, 'محتاج توكن GitHub من تبويب النسخ الاحتياطي الأول.', 'Add a GitHub token in the Backup tab first.')); return; }
    setBusy('feed'); setStatus('');
    try {
      const content = boardsToICS(doc.boards || [], lang);
      const files = { [GIST_FILE]: { content } };
      const body = { description: 'Flowboard calendar feed', public: true, files };
      const headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' };
      const res = cal.gistId
        ? await fetch('https://api.github.com/gists/' + cal.gistId, { method: 'PATCH', headers, body: JSON.stringify({ files, description: 'Flowboard calendar feed' }) })
        : await fetch('https://api.github.com/gists', { method: 'POST', headers, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || ('HTTP ' + res.status));
      const raw = stableRaw(data.files && data.files[GIST_FILE] && data.files[GIST_FILE].raw_url);
      update(d => { d.settings = { ...(d.settings || {}), calendar: { gistId: data.id, rawUrl: raw, at: new Date().toISOString() } }; });
      setStatus(L(lang, 'الرابط جاهز — ضيفه في Google Calendar ← إعدادات ← إضافة تقويم ← من رابط.', 'Feed ready — add it in Google Calendar → Settings → Add calendar → From URL.'));
    } catch (e) {
      setStatus(L(lang, 'فشل النشر: ', 'Publish failed: ') + (e.message || e));
    }
    setBusy('');
  };

  const importFromText = (text, source) => {
    const events = parseICS(text);
    if (!events.length) { setStatus(L(lang, 'مفيش أحداث في الملف/الرابط.', 'No events found.')); return; }
    setPreview({ events, source });
    setStatus(L(lang, 'لقيت ' + events.length + ' حدث — اختار القايمة واستورد.', 'Found ' + events.length + ' events — pick a list and import.'));
  };

  const onFile = async (file) => {
    if (!file) return;
    const text = await file.text();
    importFromText(text, file.name);
  };

  const fetchURL = async () => {
    const target = url.trim();
    if (!target) return;
    setBusy('fetch'); setStatus('');
    try {
      const res = await fetch(target);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      importFromText(text, target);
    } catch (e) {
      setStatus(L(lang, 'المتصفح منع قراءة الرابط (CORS). نزّل الملف من Google Calendar وارفعه هنا. ', 'The browser blocked that URL (CORS). Download the .ics from Google Calendar and upload it here. ') + (e.message || ''));
    }
    setBusy('');
  };

  const doImport = () => {
    if (!preview || !listId) return;
    update(d => {
      const b = d.boards.find(x => x.id === board.id);
      const l = b && b.lists.find(x => x.id === listId);
      if (!l) return;
      preview.events.forEach((ev) => {
        const card = newCard(ev.summary || L(lang, 'حدث', 'Event'), {
          desc: ev.description || '',
          due: ev.start.iso,
          dueTime: ev.start.time || null,
          start: ev.start.iso,
          reminder: ev.start.time ? { kind: 'offset', offset: '1h' } : null,
        });
        if (ev.uid) card.icsUid = ev.uid;
        l.cards.push(card);
      });
    });
    toasts.push(L(lang, 'اتضاف ' + preview.events.length + ' كارت من التقويم', preview.events.length + ' cards imported'));
    setPreview(null);
    setUrl('');
  };

  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'مزامنة التقويم', 'Calendar sync')} size="modal-lg">
      <div className="col" style={{ gap: 16, paddingBottom: 14 }}>
        <div className="row-between">
          <div>
            <div className="small bold">{L(lang, 'تصدير .ics', 'Export .ics')}</div>
            <div className="tiny muted">{L(lang, 'كل كارت عنده تاريخ يتحول لحدث في أي تقويم.', 'Every dated card becomes an event in any calendar.')}</div>
          </div>
          <button className="btn btn-sm" onClick={exportICS}><Icon name="calendar" size={14} />{L(lang, 'نزّل .ics', 'Download .ics')}</button>
        </div>

        <div className="divider" />

        <div className="col" style={{ gap: 8 }}>
          <div className="small bold">{L(lang, 'رابط اشتراك (Feed)', 'Subscription link')}</div>
          <div className="tiny muted">{L(lang, 'بينشر تقويمك في Gist عام ويطلع رابط ثابت تشترك بيه في Google Calendar/Apple Calendar، وأي تعديل بيظهر تلقائي.', 'Publishes your calendar to a public gist and gives a stable URL you can subscribe to in Google/Apple Calendar; edits show up automatically.')}</div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-sm btn-primary" disabled={busy === 'feed'} onClick={publishFeed}>
              <Icon name="link" size={14} />{cal.rawUrl ? L(lang, 'حدّث الرابط', 'Refresh feed') : L(lang, 'اعمل رابط اشتراك', 'Create feed')}
            </button>
            {cal.rawUrl && (
              <>
                <input className="input input-sm grow" readOnly value={cal.rawUrl} onFocus={e => e.target.select()} />
                <button className="btn btn-sm" onClick={() => { try { navigator.clipboard.writeText(cal.rawUrl); toasts.push(t('copied')); } catch (e) {} }}>{t('copy')}</button>
              </>
            )}
          </div>
          {cal.rawUrl && <a className="tiny" href={cal.rawUrl} target="_blank" rel="noreferrer">{L(lang, 'افتح الـfeed', 'Open the feed')}</a>}
        </div>

        <div className="divider" />

        <div className="col" style={{ gap: 8 }}>
          <div className="small bold">{L(lang, 'استيراد من التقويم', 'Import from a calendar')}</div>
          <div className="tiny muted">{L(lang, 'من ملف .ics أو رابط عام. الأحداث بتتحول لكروت بتواريخها.', 'From an .ics file or a public link. Events become cards with their dates.')}</div>
          <div className="row wrap" style={{ gap: 8 }}>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              <Icon name="upload" size={14} />{L(lang, 'اختار ملف .ics', 'Choose .ics file')}
              <input type="file" accept=".ics,text/calendar" hidden onChange={e => { onFile(e.target.files && e.target.files[0]); e.target.value = ''; }} />
            </label>
            <input className="input input-sm grow" placeholder={L(lang, 'أو رابط .ics عام', 'or a public .ics URL')} value={url} onChange={e => setUrl(e.target.value)} />
            <button className="btn btn-sm" disabled={busy === 'fetch'} onClick={fetchURL}>{L(lang, 'اقرأ الرابط', 'Read URL')}</button>
          </div>
          {preview && (
            <div className="col" style={{ gap: 8, border: '1px solid var(--border)', borderRadius: 8, padding: 10 }}>
              <div className="small bold">{preview.events.length} {L(lang, 'حدث من', 'events from')} {preview.source}</div>
              <div className="col" style={{ gap: 2, maxHeight: 160, overflow: 'auto' }}>
                {preview.events.slice(0, 12).map((ev, i) => (
                  <div key={i} className="tiny muted truncate">• {ev.start.iso} {ev.start.time || ''} — {ev.summary || '—'}</div>
                ))}
                {preview.events.length > 12 && <div className="tiny muted">…</div>}
              </div>
              <div className="row" style={{ gap: 8 }}>
                <select className="select input-sm grow" value={listId} onChange={e => setTargetList(e.target.value)}>
                  {lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
                <button className="btn btn-sm btn-primary" onClick={doImport}>{L(lang, 'استورد للكروت', 'Import as cards')}</button>
                <button className="btn btn-sm btn-ghost" onClick={() => setPreview(null)}>{t('cancel')}</button>
              </div>
            </div>
          )}
        </div>
        {status && <div className="small" style={{ color: /فشل|failed|منع/i.test(status) ? 'var(--danger)' : 'var(--text-2)' }}>{status}</div>}
      </div>
    </Modal>
  );
}
