import React, { useMemo, useState } from 'react';
import { Icon, cls, Modal, EmptyState } from '../shared/ui';
import { uid } from '../shared/store';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);

function membersOf(doc) {
  const out = new Map();
  ((doc && doc.boards) || []).forEach(b => (b.members || []).forEach(m => { if (!out.has(m.id)) out.set(m.id, m); }));
  return [...out.values()];
}

function ensureChat(doc) {
  return (doc && doc.chat) || { channels: [], dms: [] };
}

export default function ChatPanel({ open, onClose, doc, update, lang, toasts }) {
  const [tab, setTab] = useState('channels');
  const [chId, setChId] = useState('');
  const [dmId, setDmId] = useState('');
  const [draft, setDraft] = useState('');
  const chat = ensureChat(doc);
  const members = membersOf(doc);
  const channels = chat.channels || [];
  const dms = chat.dms || [];
  const channel = channels.find(c => c.id === chId) || channels[0] || null;
  const dm = dms.find(d => d.id === dmId) || dms[0] || null;

  const addChannel = () => {
    const name = window.prompt(L(lang, 'اسم القناة', 'Channel name'), L(lang, 'قناة جديدة', 'new-channel'));
    if (!name) return;
    const c = { id: uid('ch'), name: name.replace(/\s+/g, '-'), topic: '', members: [], messages: [] };
    update(d => { d.chat = { ...ensureChat(d), channels: [...ensureChat(d).channels, c] }; });
    setChId(c.id);
  };
  const send = () => {
    const text = draft.trim();
    if (!text) return;
    const msg = { id: uid('msg'), at: new Date().toISOString(), by: (doc.profile && doc.profile.initials) || 'م', text };
    if (tab === 'channels' && channel) {
      update(d => {
        const c = ensureChat(d);
        d.chat = { ...c, channels: c.channels.map(x => (x.id === channel.id ? { ...x, messages: [...(x.messages || []), msg] } : x)) };
      });
    } else if (tab === 'dms' && dm) {
      update(d => {
        const c = ensureChat(d);
        d.chat = { ...c, dms: c.dms.map(x => (x.id === dm.id ? { ...x, messages: [...(x.messages || []), msg] } : x)) };
      });
    }
    setDraft('');
  };
  const startDm = (m) => {
    const existing = dms.find(d => d.memberId === m.id);
    if (existing) { setDmId(existing.id); return; }
    const d0 = { id: uid('dm'), memberId: m.id, name: m.name, messages: [] };
    update(d => { d.chat = { ...ensureChat(d), dms: [...ensureChat(d).dms, d0] }; });
    setDmId(d0.id);
  };

  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'المحادثات وSyncUps', 'Chat and SyncUps')} size="modal-lg">
      <div className="segmented" style={{ alignSelf: 'flex-start', marginBottom: 10 }}>
        <button className={cls(tab === 'channels' && 'is-active')} onClick={() => setTab('channels')}>{L(lang, 'قنوات', 'Channels')}</button>
        <button className={cls(tab === 'dms' && 'is-active')} onClick={() => setTab('dms')}>{L(lang, 'رسائل خاصة', 'DMs')}</button>
        <button className={cls(tab === 'syncups' && 'is-active')} onClick={() => setTab('syncups')}>SyncUps</button>
      </div>

      {tab === 'channels' && (
        <div className="chat-wrap">
          <aside className="chat-side">
            <button className="btn btn-sm" onClick={addChannel}><Icon name="plus" size={13} />{L(lang, 'قناة', 'Channel')}</button>
            {channels.map(c => (
              <button key={c.id} className={cls('chat-item', channel && channel.id === c.id && 'is-on')} onClick={() => setChId(c.id)}>
                <span className="chat-hash">#</span><span className="grow truncate small">{c.name}</span>
                <span className="tiny muted">{(c.messages || []).length}</span>
              </button>
            ))}
            {channels.length === 0 && <div className="tiny muted">{L(lang, 'اعمل قناة الأول', 'Create a channel first')}</div>}
          </aside>
          <section className="chat-main">
            {channel ? (
              <>
                <div className="chat-head">
                  <b>#{channel.name}</b>
                  <input className="input input-sm grow" placeholder={L(lang, 'موضوع القناة…', 'Channel topic…')} value={channel.topic || ''}
                    onChange={e => { const v = e.target.value; update(d => { const c = ensureChat(d); d.chat = { ...c, channels: c.channels.map(x => (x.id === channel.id ? { ...x, topic: v } : x)) }; }, { noHistory: true }); }} />
                </div>
                <div className="chat-feed">
                  {(channel.messages || []).map(m => (
                    <div key={m.id} className="chat-msg">
                      <span className="avatar avatar-sm" style={{ background: (doc.profile && doc.profile.color) || '#0C66E4' }}>{m.by}</span>
                      <div className="grow"><div className="small">{m.text}</div><div className="tiny muted">{new Date(m.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</div></div>
                    </div>
                  ))}
                  {(channel.messages || []).length === 0 && <div className="tiny muted">{L(lang, 'مفيش رسائل بعد.', 'No messages yet.')}</div>}
                </div>
                <div className="chat-composer">
                  <input className="input grow" value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send(); }} placeholder={L(lang, 'اكتب رسالة…', 'Write a message…')} />
                  <button className="btn btn-primary" onClick={send}>{L(lang, 'إرسال', 'Send')}</button>
                </div>
              </>
            ) : <EmptyState icon="inbox" title={L(lang, 'مفيش قنوات', 'No channels')} />}
          </section>
        </div>
      )}

      {tab === 'dms' && (
        <div className="chat-wrap">
          <aside className="chat-side">
            {members.map(m => (
              <button key={m.id} className={cls('chat-item', dm && dm.memberId === m.id && 'is-on')} onClick={() => startDm(m)}>
                <span className="avatar avatar-sm" style={{ background: m.color }}>{m.initials}</span>
                <span className="grow truncate small">{m.name ? (m.name[lang] || m.name.ar) : '—'}</span>
              </button>
            ))}
          </aside>
          <section className="chat-main">
            {dm ? (
              <>
                <div className="chat-head"><b>{dm.name ? (dm.name[lang] || dm.name.ar) : '—'}</b></div>
                <div className="chat-feed">
                  {(dm.messages || []).map(m => (
                    <div key={m.id} className="chat-msg"><span className="avatar avatar-sm" style={{ background: (doc.profile && doc.profile.color) || '#0C66E4' }}>{m.by}</span>
                      <div className="grow"><div className="small">{m.text}</div><div className="tiny muted">{new Date(m.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</div></div></div>
                  ))}
                  {(dm.messages || []).length === 0 && <div className="tiny muted">{L(lang, 'ابدأ محادثة.', 'Start the conversation.')}</div>}
                </div>
                <div className="chat-composer">
                  <input className="input grow" value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send(); }} placeholder={L(lang, 'اكتب رسالة…', 'Write a message…')} />
                  <button className="btn btn-primary" onClick={send}>{L(lang, 'إرسال', 'Send')}</button>
                </div>
              </>
            ) : <EmptyState icon="home" title={L(lang, 'اختار عضو', 'Pick a member')} />}
          </section>
        </div>
      )}

      {tab === 'syncups' && <SyncUps doc={doc} update={update} lang={lang} toasts={toasts} />}
      <div className="tiny muted" style={{ marginTop: 8 }}>{L(lang, 'كله محلي على الجهاز — مفيش سيرفر.', 'Everything stays on this device — no server.')}</div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ SyncUps */
function SyncUps({ doc, update, lang, toasts }) {
  const list = doc.syncups || [];
  const [openId, setOpenId] = useState('');
  const item = list.find(s => s.id === openId) || null;
  const members = membersOf(doc);
  const boards = (doc.boards || []).filter(b => !b.closed);

  const add = () => {
    const s = {
      id: uid('su'),
      title: L(lang, 'SyncUp', 'SyncUp') + ' ' + (list.length + 1),
      at: new Date().toISOString().slice(0, 16),
      attendees: [], agenda: [], notes: '', actions: [],
    };
    update(d => { d.syncups = [...(d.syncups || []), s]; });
    setOpenId(s.id);
  };
  const patch = (p) => update(d => { d.syncups = (d.syncups || []).map(s => (s.id === item.id ? { ...s, ...p } : s)); });
  const addAction = (text) => {
    if (!text.trim()) return;
    patch({ actions: [...(item.actions || []), { id: uid('ac'), text: text.trim(), done: false, cardId: null }] });
  };
  const toCard = (act, boardId) => {
    const b = boards.find(x => x.id === boardId);
    if (!b || !b.lists[0]) return;
    const cardId = uid('c');
    update(d => {
      const bb = d.boards.find(x => x.id === boardId);
      bb.lists[0].cards.unshift({ id: cardId, title: act.text, desc: '', labelIds: [], memberIds: [], checklist: [], checklists: [], attachments: [], comments: [], actions: [], fields: {}, stickers: [], createdAt: new Date().toISOString() });
      d.syncups = (d.syncups || []).map(s => (s.id === item.id ? { ...s, actions: s.actions.map(a => (a.id === act.id ? { ...a, cardId } : a)) } : s));
    });
    toasts.push(L(lang, 'اتعمل كارت من البند', 'Action turned into a card'));
  };

  return (
    <div className="chat-wrap">
      <aside className="chat-side">
        <button className="btn btn-sm" onClick={add}><Icon name="plus" size={13} />SyncUp</button>
        {list.map(s => (
          <button key={s.id} className={cls('chat-item', openId === s.id && 'is-on')} onClick={() => setOpenId(s.id)}>
            <Icon name="clock" size={13} /><span className="grow truncate small">{s.title}</span>
          </button>
        ))}
        {list.length === 0 && <div className="tiny muted">{L(lang, 'اعمل SyncUp للاجتماعات.', 'Create one for meetings.')}</div>}
      </aside>
      <section className="chat-main">
        {item ? (
          <div className="col" style={{ gap: 10 }}>
            <input className="input" value={item.title} onChange={e => patch({ title: e.target.value })} />
            <div className="row" style={{ gap: 8 }}>
              <input className="input input-sm" type="datetime-local" value={item.at} onChange={e => patch({ at: e.target.value })} />
              <div className="row wrap grow" style={{ gap: 4 }}>
                {members.map(m => (
                  <button key={m.id} className={cls('chip', (item.attendees || []).includes(m.id) && 'chip-accent')}
                    onClick={() => patch({ attendees: (item.attendees || []).includes(m.id) ? item.attendees.filter(x => x !== m.id) : [...(item.attendees || []), m.id] })}>
                    <span className="avatar avatar-sm" style={{ background: m.color, width: 16, height: 16, fontSize: 8 }}>{m.initials}</span>
                    {m.name ? (m.name[lang] || m.name.ar) : ''}
                  </button>
                ))}
              </div>
            </div>
            <div className="field"><label className="label">{L(lang, 'أجندة', 'Agenda')}</label>
              <textarea className="textarea" rows={3} value={(item.agenda || []).join('\n')} onChange={e => patch({ agenda: e.target.value.split('\n') })} placeholder={L(lang, 'بند في كل سطر', 'One item per line')} /></div>
            <div className="field"><label className="label">{L(lang, 'ملاحظات', 'Notes')}</label>
              <textarea className="textarea" rows={4} value={item.notes || ''} onChange={e => patch({ notes: e.target.value })} /></div>
            <div className="field"><label className="label">{L(lang, 'قرارات ومهام', 'Action items')}</label>
              {(item.actions || []).map(a => (
                <div key={a.id} className="row" style={{ gap: 6, padding: '3px 0' }}>
                  <input type="checkbox" checked={!!a.done} onChange={e => patch({ actions: item.actions.map(x => (x.id === a.id ? { ...x, done: e.target.checked } : x)) })} />
                  <span className={cls('small grow', a.done && 'is-done')}>{a.text}</span>
                  {a.cardId ? <span className="tiny text-ok">{L(lang, 'بقى كارت', 'card ✓')}</span> : (
                    <select className="select input-sm" value="" onChange={e => { if (e.target.value) toCard(a, e.target.value); }} style={{ maxWidth: 150 }}>
                      <option value="">{L(lang, 'حوّله كارت…', 'To a card…')}</option>
                      {boards.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
                    </select>
                  )}
                </div>
              ))}
              <input className="input input-sm" placeholder={L(lang, 'أضف مهمة وEnter', 'Add an action and press Enter')}
                onKeyDown={e => { if (e.key === 'Enter') { addAction(e.target.value); e.target.value = ''; } }} />
            </div>
          </div>
        ) : <EmptyState icon="clock" title={L(lang, 'اختار SyncUp', 'Pick a SyncUp')} />}
      </section>
    </div>
  );
}
