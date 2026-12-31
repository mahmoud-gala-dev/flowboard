import React, { useEffect, useRef, useState } from 'react';
import { Icon, cls } from '../shared/ui';
import { putBlob, getBlob, delBlob, formatBytes } from '../shared/files';
import { uid } from '../shared/store';
import { AiCardTools, AiCoverModal, aiBoardBackground } from './AiPanel';
import { coverCSS } from '../shared/ai';
import { DEFAULT_TASK_TYPES } from './seed';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);
const STICKERS = ['⭐', '🔥', '✅', '❗', '💡', '📌', '🎯', '🚀', '🧠', '☕'];

export default function CardExtras({ card, board, list, doc, lang, settings, onChange, onBoardPatch, toasts, onOpenBoard }) {
  const types = board.taskTypes || DEFAULT_TASK_TYPES;
  const votes = card.votes || [];
  const me = (board.members || [])[0] || { id: 'm-me' };
  const [coverOpen, setCoverOpen] = useState(false);
  const [clipBusy, setClipBusy] = useState(false);
  const [clipErr, setClipErr] = useState('');
  const recRef = useRef(null);
  const clips = card.clips || [];

  const vote = () => onChange({ votes: votes.includes(me.id) ? votes.filter(x => x !== me.id) : [...votes, me.id] }, { log: L(lang, 'صوّت على الكارت', 'voted') });
  const toggleSticker = (st) => onChange({ stickers: (card.stickers || []).includes(st) ? (card.stickers || []).filter(x => x !== st) : [...(card.stickers || []), st] }, { log: L(lang, 'عدّل الاستيكرات', 'changed stickers') });

  const startClip = async () => {
    setClipErr('');
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm' });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunks, { type: 'video/webm' });
        if (blob.size > 40 * 1024 * 1024) { setClipErr(L(lang, 'التسجيل أكبر من ٤٠ ميجا', 'Recording is larger than 40 MB')); setClipBusy(false); return; }
        const key = 'clip-' + uid('b');
        try { await putBlob(key, blob); } catch (e) { setClipErr(L(lang, 'مقدرتش أحفظ التسجيل', 'Could not save the recording')); setClipBusy(false); return; }
        onChange({ clips: [...clips, { id: uid('cl'), name: 'Clip ' + (clips.length + 1) + '.webm', key, size: blob.size, at: new Date().toISOString(), type: 'video/webm' }] },
          { log: L(lang, 'سجّل كليب شاشة', 'recorded a clip') });
        setClipBusy(false);
      };
      rec.start();
      recRef.current = rec;
      setClipBusy(true);
      stream.getVideoTracks()[0].addEventListener('ended', () => { if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop(); });
    } catch (e) {
      setClipErr(L(lang, 'المتصفح رفض تسجيل الشاشة', 'Screen recording was refused'));
      setClipBusy(false);
    }
  };
  const stopClip = () => { if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop(); };

  return (
    <>
      <div className="cb-section">
        <div className="cb-section-head"><Icon name="star" size={16} /><span className="grow">{L(lang, 'تفاصيل إضافية', 'More details')}</span></div>
        <div className="field-grid">
          <div className="field">
            <label className="label">{L(lang, 'نوع المهمة', 'Task type')}</label>
            <select className="select input-sm" value={card.typeId || ''} onChange={e => onChange({ typeId: e.target.value || null }, { log: L(lang, 'غيّر نوع المهمة', 'changed task type') })}>
              <option value="">—</option>
              {types.map(tt => <option key={tt.id} value={tt.id}>{tt.name[lang] || tt.name.ar}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label">{L(lang, 'السبرنت', 'Sprint')}</label>
            <select className="select input-sm" value={card.sprintId || ''} onChange={e => onChange({ sprintId: e.target.value || null }, { log: L(lang, 'غيّر السبرنت', 'changed sprint') })}>
              <option value="">—</option>
              {(board.sprints || []).map(sp => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label">{L(lang, 'نقاط (للأحمال)', 'Points (workload)')}</label>
            <input className="input input-sm" type="number" min="0" step="0.5" value={card.points || ''} onChange={e => onChange({ points: Number(e.target.value) || null }, { noHistory: true })} />
          </div>
          <div className="field">
            <label className="label">{L(lang, 'تصويت', 'Votes')}</label>
            <button className={cls('btn btn-sm', votes.includes(me.id) && 'btn-primary')} onClick={vote}><Icon name="star" size={13} />{votes.length}</button>
          </div>
        </div>
        <div className="row wrap" style={{ gap: 4, marginTop: 6 }}>
          {STICKERS.map(st => (
            <button key={st} className={cls('sticker-btn', (card.stickers || []).includes(st) && 'is-on')} onClick={() => toggleSticker(st)}>{st}</button>
          ))}
        </div>
        <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
          <button className="btn btn-sm" onClick={() => setCoverOpen(true)}><Icon name="image" size={13} />{L(lang, 'غلاف بالـAI', 'AI cover')}</button>
          {(board.members || []).length > 1 && (
            <button className="btn btn-sm" onClick={() => onChange({ memberIds: [me.id] })}>{L(lang, 'أنا المسؤول', 'Assign me')}</button>
          )}
        </div>
      </div>

      <div className="cb-section">
        <div className="cb-section-head"><Icon name="flag" size={16} /><span className="grow">{L(lang, 'الموقع والتضمين', 'Location and embed')}</span></div>
        <div className="row wrap" style={{ gap: 8 }}>
          <input className="input input-sm" style={{ width: 96 }} placeholder="lat" value={(card.location || {}).lat ?? ''} onChange={e => onChange({ location: { ...(card.location || {}), lat: Number(e.target.value) || 0, label: card.title } }, { noHistory: true })} />
          <input className="input input-sm" style={{ width: 96 }} placeholder="lng" value={(card.location || {}).lng ?? ''} onChange={e => onChange({ location: { ...(card.location || {}), lng: Number(e.target.value) || 0, label: card.title } }, { noHistory: true })} />
          <button className="btn btn-sm" onClick={() => {
            if (!navigator.geolocation) return;
            navigator.geolocation.getCurrentPosition(p => onChange({ location: { lat: Math.round(p.coords.latitude * 100) / 100, lng: Math.round(p.coords.longitude * 100) / 100, label: card.title } }, { log: L(lang, 'حدّد موقع', 'set a location') }), () => toasts.push(L(lang, 'مفيش إذن موقع', 'Location permission refused')));
          }}>{L(lang, 'موقعي', 'My location')}</button>
          {card.location && <button className="btn btn-sm btn-ghost" onClick={() => onChange({ location: null })}>{L(lang, 'شيل', 'Clear')}</button>}
        </div>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <input className="input input-sm grow" placeholder={L(lang, 'رابط تضمين (YouTube/Figma/…)', 'Embed URL (YouTube/Figma/…)')} value={(card.embed || {}).url || ''}
            onChange={e => onChange({ embed: { url: e.target.value, at: new Date().toISOString() } }, { noHistory: true })} />
        </div>
      </div>

      <div className="cb-section">
        <div className="cb-section-head"><Icon name="link" size={16} /><span className="grow">{L(lang, 'نسخ مرتبطة', 'Mirrors')}</span><span className="tiny muted">{(card.mirrors || []).length}</span></div>
        {(card.mirrors || []).map(m => {
          const b = (doc.boards || []).find(x => x.id === m.boardId);
          const l = b && (b.lists || []).find(x => x.id === m.listId);
          return (
            <div key={m.id} className="row" style={{ gap: 8, padding: '3px 0' }}>
              <Icon name="board" size={13} />
              <span className="small grow truncate">{(b && b.title) || '—'}{l ? ' · ' + l.name : ''}</span>
              <button className="icon-btn" onClick={() => onChange({ mirrors: (card.mirrors || []).filter(x => x.id !== m.id) })}><Icon name="x" size={12} /></button>
            </div>
          );
        })}
        <select className="select input-sm" value="" onChange={e => {
          const b = (doc.boards || []).find(x => x.id === e.target.value);
          if (!b || !b.lists[0]) return;
          onChange({ mirrors: [...(card.mirrors || []), { id: uid('mir'), boardId: b.id, listId: b.lists[0].id, at: new Date().toISOString() }] }, { log: L(lang, 'ربط نسخة في ' + b.title, 'mirrored into ' + b.title) });
        }}>
          <option value="">{L(lang, 'اربط نسخة في بورد…', 'Mirror into a board…')}</option>
          {(doc.boards || []).filter(b => b.id !== board.id && b.lists[0]).map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
        </select>
      </div>

      <div className="cb-section">
        <div className="cb-section-head"><Icon name="image" size={16} /><span className="grow">{L(lang, 'كليبس (تسجيل شاشة)', 'Clips (screen recording)')}</span></div>
        <div className="row wrap" style={{ gap: 8 }}>
          {!clipBusy ? <button className="btn btn-sm" onClick={startClip}><Icon name="image" size={13} />{L(lang, 'سجّل الشاشة', 'Record screen')}</button>
            : <button className="btn btn-sm btn-primary" onClick={stopClip}>{L(lang, 'وقّف وسجّل', 'Stop and save')}</button>}
          {clipErr && <span className="tiny text-danger">{clipErr}</span>}
        </div>
        {clips.map(c => <ClipRow key={c.id} clip={c} lang={lang} onRemove={async () => { onChange({ clips: clips.filter(x => x.id !== c.id) }); if (c.key) await delBlob(c.key); }} />)}
      </div>

      <AiCardTools card={card} board={board} list={list} doc={doc} lang={lang} onChange={onChange} toasts={toasts} />

      <AiCoverModal open={coverOpen} onClose={() => setCoverOpen(false)} doc={doc} lang={lang}
        onApply={(spec) => onChange({ cover: coverCSS(spec), coverImage: null, coverAI: { spec, at: new Date().toISOString() } }, { log: L(lang, 'غلاف بالـAI', 'AI cover') })} toasts={toasts} />
    </>
  );
}

function ClipRow({ clip, lang, onRemove }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let alive = true;
    getBlob(clip.key).then(b => { if (alive && b) setUrl(URL.createObjectURL(b)); });
    return () => { alive = false; };
  }, [clip.key]);
  return (
    <div className="clip-row">
      <div className="row" style={{ gap: 8 }}>
        <Icon name="image" size={13} />
        <span className="small grow truncate">{clip.name}</span>
        <span className="tiny muted">{formatBytes(clip.size || 0)}</span>
        <button className="icon-btn" onClick={onRemove}><Icon name="x" size={12} /></button>
      </div>
      {url ? <video src={url} controls className="clip-video" /> : <div className="tiny muted">{L(lang, 'بيتحمّل…', 'loading…')}</div>}
    </div>
  );
}
