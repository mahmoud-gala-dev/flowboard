import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, cls, Checkbox, Progress, Modal } from '../shared/ui';
import { COVERS, REMINDERS } from './seed';
import { TRELLO_PHOTOS, backgroundName } from './backgrounds';
import { uid } from '../shared/store';
import {
  prepareAttachment, attachmentURL, formatBytes, storageEstimate, delBlob, MAX_ATTACHMENT_BYTES,
} from '../shared/files';
import { reminderAt, normalizeReminder } from '../shared/notify';
import CardExtras from './CardExtras';

const LABEL_COLORS = ['#4BCE97', '#F5CD47', '#FEA362', '#F87168', '#9F8FEF', '#579DFF', '#C377E0', '#8590A2'];

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);

export default function CardBack({
  card, list, board, doc, t, lang, settings, onChange, onClose, onArchive, onDelete,
  onDuplicate, onMove, onAddLabel, onPatchLabel, onBoardPatch, onMoveChecklistItems, toasts,
}) {
  const [pop, setPop] = useState(null);
  const [popX, setPopX] = useState(0);
  const [labelQ, setLabelQ] = useState('');
  const [editLabel, setEditLabel] = useState(null);
  const [newLabel, setNewLabel] = useState(null);
  const [checkText, setCheckText] = useState('');
  const [commentText, setCommentText] = useState('');
  const [attUrl, setAttUrl] = useState('');
  const [attName, setAttName] = useState('');
  const [imgUrl, setImgUrl] = useState(card.coverImage || '');
  const [newListName, setNewListName] = useState('');
  const [moveItem, setMoveItem] = useState(null);
  const [moveTarget, setMoveTarget] = useState('');
  const [uploading, setUploading] = useState(false);
  const [space, setSpace] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [tab, setTab] = useState(null);
  const fileRef = useRef(null);
  const commentRef = useRef(null);

  const meRaw = (board.members || [])[0] || { name: { ar: 'محمود', en: 'Mahmoud' }, initials: 'م', color: '#0C66E4' };
  const me = { ...meRaw, initials: (meRaw.name?.[lang] || meRaw.name?.ar || meRaw.initials || 'M').trim().charAt(0) };
  const extraLists = card.checklists || [];
  const allItems = [...card.checklist, ...extraLists.flatMap(cl => cl.items || [])];
  const doneChecks = allItems.filter(c => c.done).length;
  const pct = allItems.length ? Math.round((doneChecks / allItems.length) * 100) : 0;

  const openPop = (name, e) => {
    const box = e?.currentTarget?.parentElement;
    setPopX(e?.currentTarget?.offsetLeft ? e.currentTarget.offsetLeft : 0);
    setPop(p => (p === name ? null : name));
    if (name === 'labels') { setLabelQ(''); setEditLabel(null); setNewLabel(null); }
    void box;
  };

  const addCheck = () => {
    if (!checkText.trim()) return;
    onChange({ checklist: [...card.checklist, { id: uid('k'), text: checkText.trim(), done: false }] },
      { log: L(lang, 'أضاف عنصر تشيك ليست', 'added a checklist item') });
    setCheckText('');
  };
  const addComment = () => {
    const v = commentText.trim();
    if (!v) return;
    onChange({ comments: [{ id: uid('cm'), text: v, at: new Date().toISOString(), by: me.initials }] },
      { log: L(lang, 'أضاف تعليق', 'commented') });
    setCommentText('');
  };
  const addFile = async (file) => {
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) { alert(L(lang, 'الملف أكبر من ١٠ ميجا', 'File is larger than 10 MB')); return; }
    setUploading(true);
    try {
      const meta = await prepareAttachment(file);
      onChange({ attachments: [...(card.attachments || []), meta] }, { log: L(lang, 'رفع ملف: ' + file.name, 'uploaded ' + file.name) });
    } catch (e) {
      alert(L(lang, 'مقدرتش أرفع الملف: ', 'Could not upload the file: ') + (e.message || e));
    }
    setUploading(false);
  };

  const removeAttachment = async (att) => {
    onChange({ attachments: (card.attachments || []).filter(x => x.id !== att.id) }, { log: L(lang, 'شال مرفق', 'removed an attachment') });
    if (att.key) await delBlob(att.key);
  };

  const addExtraList = () => {
    const name = newListName.trim() || (L(lang, 'قائمة', 'Checklist') + ' ' + ((card.checklists || []).length + 2));
    onChange({ checklists: [...(card.checklists || []), { id: uid('cl'), name, items: [] }] }, { log: L(lang, 'أضاف قائمة تشيك ليست', 'added a checklist') });
    setNewListName('');
  };

  const patchExtra = (id, patch, log) => onChange({ checklists: (card.checklists || []).map(cl => (cl.id === id ? { ...cl, ...patch } : cl)) }, log ? { log } : undefined);

  const copyList = (items, name) => {
    onChange({ checklists: [...(card.checklists || []), { id: uid('cl'), name: name + ' ' + L(lang, '(نسخة)', '(copy)'), items: items.map(i => ({ ...i, id: uid('k'), done: false })) }] },
      { log: L(lang, 'نسخ قائمة تشيك ليست', 'copied a checklist') });
  };

  const askMoveItems = (source, items) => {
    const first = (board.lists || []).find(l => (l.cards || []).some(c => c.id !== card.id));
    const firstCard = first && first.cards.find(c => c.id !== card.id);
    setMoveTarget(first && firstCard ? first.id + '|' + firstCard.id : '');
    setMoveItem({ source, items });
  };

  const doMoveItems = () => {
    if (!moveItem || !moveTarget || !onMoveChecklistItems) return;
    const [toListId, toCardId] = moveTarget.split('|');
    onMoveChecklistItems(list?.id, card.id, toListId, toCardId, moveItem.items.map(i => i.id), moveItem.source);
    setMoveItem(null);
  };
  const addAttachment = () => {
    if (!attUrl.trim()) return;
    const url = attUrl.trim().startsWith('http') ? attUrl.trim() : 'https://' + attUrl.trim();
    onChange({ attachments: [...(card.attachments || []), { id: uid('at'), name: attName.trim() || url, url }] },
      { log: L(lang, 'أضاف مرفق', 'added an attachment') });
    setAttUrl(''); setAttName('');
  };

  const feed = useMemo(() => {
    const items = [];
    items.push({ id: 'created', at: card.createdAt || new Date().toISOString(), kind: 'created' });
    (card.comments || []).forEach(c => items.push({ id: c.id, at: c.at, kind: 'comment', text: c.text, by: c.by }));
    (card.actions || []).forEach(a => items.push({ id: a.id, at: a.at, kind: 'action', text: a.text }));
    return items.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  }, [card.comments, card.actions, card.createdAt]);
  const shownFeed = showDetails ? feed : feed.filter((f, i) => f.kind !== 'action' || i < 6);

  const labels = board.labels || [];
  const filteredLabels = labels.filter(l => !labelQ.trim() || (l.name[lang] || l.name.ar || '').toLowerCase().includes(labelQ.trim().toLowerCase()));
  const toggleLabel = (id) => {
    const on = card.labelIds.includes(id);
    onChange({ labelIds: on ? card.labelIds.filter(x => x !== id) : [...card.labelIds, id] },
      { log: L(lang, 'عدّل الملصقات', 'changed labels') });
  };

  const popStyle = { insetInlineStart: Math.max(0, Math.min(popX, 260)) };

  return (
    <div className="cb-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cb-panel" role="dialog" aria-modal="true">
        <div className="cb-head">
          <div className="cb-head-title">
            <Icon name="board" size={16} />
            <h2>{card.title || t('card_title')}</h2>
            {list ? <span className="cb-list-chip">{list.name}</span> : null}
          </div>
          <div className="cb-head-actions">
            <button className={cls('icon-btn', card.watching && 'is-active')} title={L(lang, 'متابعة', 'Watch')}
              onClick={() => onChange({ watching: !card.watching }, { log: L(lang, card.watching ? 'أوقف المتابعة' : 'بيتابع الكارت', card.watching ? 'stopped watching' : 'is watching') })}>
              <Icon name="clock" size={16} />
            </button>
            <button className="icon-btn" title={L(lang, 'نسخة مرتبطة', 'Mirror')}
              onClick={() => onChange({ mirrorOf: card.mirrorOf ? null : { cardId: card.id, listId: list?.id, title: card.title, at: new Date().toISOString() } }, { log: L(lang, 'ربط الكارت بنسخة', 'linked a mirror') })}>
              <Icon name="link" size={16} />
            </button>
            <button className="icon-btn" title={t('more')} onClick={(e) => openPop('more', e)}><Icon name="more" size={16} /></button>
            <button className="icon-btn" title={t('close')} onClick={onClose}><Icon name="x" size={17} /></button>
          </div>
        </div>

        <div className="cb-body">
          <div className="cb-main">
            <div className="cb-title-row">
              <button className={cls('cb-done', card.done && 'is-on')} title={card.done ? t('mark_undone') : t('mark_done')}
                onClick={() => onChange({ done: !card.done }, { log: L(lang, 'غيّر الإتمام', 'toggled complete') })}>
                <Icon name="check" size={14} />
              </button>
              <textarea className="cb-title-input" rows={1} value={card.title}
                onChange={e => onChange({ title: e.target.value }, { noHistory: true })} />
              <button className="icon-btn" title={t('edit')} onClick={() => document.querySelector('.cb-title-input')?.focus()}>
                <Icon name="edit" size={15} />
              </button>
            </div>

            <div style={{ position: 'relative' }}>
              <div className="cb-btnrow">
                <button className={cls('cb-btn', pop === 'add' && 'is-on')} onClick={(e) => openPop('add', e)}><Icon name="plus" size={14} />{t('add_to_card')}</button>
                <button className={cls('cb-btn', pop === 'labels' && 'is-on')} onClick={(e) => openPop('labels', e)}><Icon name="tag" size={14} />{t('labels')}</button>
                <button className={cls('cb-btn', pop === 'dates' && 'is-on')} onClick={(e) => openPop('dates', e)}><Icon name="calendar" size={14} />{t('dates')}</button>
                <button className={cls('cb-btn', pop === 'check' && 'is-on')} onClick={(e) => { openPop('check', e); setTimeout(() => document.getElementById('cb-check-input')?.focus(), 30); }}><Icon name="check" size={14} />{t('checklist')}</button>
                <button className={cls('cb-btn', pop === 'members' && 'is-on')} onClick={(e) => openPop('members', e)}><Icon name="home" size={14} />{t('members')}</button>
                <button className={cls('cb-btn', pop === 'cover' && 'is-on')} onClick={(e) => openPop('cover', e)}><Icon name="image" size={14} />{t('cover')}</button>
                <button className={cls('cb-btn', pop === 'attach' && 'is-on')} onClick={(e) => openPop('attach', e)}><Icon name="link" size={14} />{t('attach')}</button>
              </div>

              {pop === 'labels' && (
                <div className="cb-pop" style={popStyle}>
                  <div className="cb-pop-head">
                    <span className="cb-pop-title">{t('labels')}</span>
                    <button className="icon-btn" onClick={() => setPop(null)}><Icon name="x" size={14} /></button>
                  </div>
                  <div className="cb-search">
                    <Icon name="search" size={14} />
                    <input value={labelQ} onChange={e => setLabelQ(e.target.value)} placeholder={t('search_labels')} autoFocus />
                  </div>
                  {filteredLabels.map(l => {
                    const on = card.labelIds.includes(l.id);
                    return (
                      <div key={l.id} className="cb-label-row">
                        <button className={cls('cb-label-box', on && 'is-on')} onClick={() => toggleLabel(l.id)}
                          style={on ? { background: l.color } : undefined}>
                          {on ? <Icon name="check" size={12} /> : null}
                        </button>
                        {editLabel === l.id ? (
                          <input className="cb-label-name-input" autoFocus defaultValue={l.name[lang] || l.name.ar}
                            onBlur={(e) => { onPatchLabel(l.id, { name: { ar: e.target.value, en: e.target.value } }); setEditLabel(null); }}
                            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditLabel(null); }} />
                        ) : (
                          <button className={cls('cb-label-bar', settings?.colorblind && 'is-colorblind')} style={{ background: l.color }}
                            onClick={() => toggleLabel(l.id)}>{l.name[lang] || l.name.ar}</button>
                        )}
                        <button className="cb-pencil" title={t('edit')} onClick={() => setEditLabel(l.id)}><Icon name="edit" size={13} /></button>
                      </div>
                    );
                  })}
                  {filteredLabels.length === 0 && <div className="tiny muted" style={{ padding: '4px 2px 8px' }}>{t('no_labels_match')}</div>}

                  {newLabel === null ? (
                    <button className="cb-pop-link" onClick={() => setNewLabel({ name: '', color: LABEL_COLORS[labels.length % LABEL_COLORS.length] })}>
                      <Icon name="plus" size={14} />{t('create_label')}
                    </button>
                  ) : (
                    <div style={{ marginTop: 6 }}>
                      <input className="cb-label-name-input" autoFocus placeholder={t('label_name')} value={newLabel.name}
                        onChange={e => setNewLabel({ ...newLabel, name: e.target.value })}
                        onKeyDown={e => { if (e.key === 'Enter' && newLabel.name.trim()) { onAddLabel(newLabel.name.trim(), newLabel.color); setNewLabel(null); } }} />
                      <div className="row wrap" style={{ gap: 6, margin: '8px 0' }}>
                        {LABEL_COLORS.map(c => (
                          <button key={c} onClick={() => setNewLabel({ ...newLabel, color: c })}
                            className={cls('dot-swatch', newLabel.color === c && 'is-on')} style={{ background: c, width: 20, height: 20 }} />
                        ))}
                      </div>
                      <button className="btn btn-primary btn-sm" onClick={() => { if (newLabel.name.trim()) { onAddLabel(newLabel.name.trim(), newLabel.color); setNewLabel(null); } }}>{t('create')}</button>
                    </div>
                  )}

                  <div className="cb-pop-foot">
                    <button className="cb-pop-row" onClick={() => onBoardPatch({ colorblind: !settings?.colorblind })}>
                      <span>{settings?.colorblind ? t('colorblind_on') : t('colorblind_mode')}</span>
                      <span className={cls('switch', settings?.colorblind && 'on')} />
                    </button>
                  </div>
                </div>
              )}

              {pop === 'dates' && (
                <div className="cb-pop" style={popStyle}>
                  <div className="cb-pop-head">
                    <span className="cb-pop-title">{t('dates')}</span>
                    <button className="icon-btn" onClick={() => setPop(null)}><Icon name="x" size={14} /></button>
                  </div>
                  <div className="cb-field">
                    <span>{t('start_short')}</span>
                    <input type="date" className="input input-sm" value={card.start || ''}
                      onChange={e => onChange({ start: e.target.value || null }, { log: L(lang, 'حدّد تاريخ البدء', 'set a start date') })} />
                  </div>
                  <div className="cb-field">
                    <span>{t('due')}</span>
                    <input type="date" className="input input-sm" value={card.due || ''}
                      onChange={e => onChange({ due: e.target.value || null }, { log: L(lang, 'حدّد تاريخ الاستحقاق', 'set a due date') })} />
                  </div>
                  <div className="cb-field">
                    <span>{L(lang, 'وقت الاستحقاق', 'Due time')}</span>
                    <input type="time" className="input input-sm" value={card.dueTime || ''}
                      onChange={e => onChange({ dueTime: e.target.value || null }, { log: L(lang, 'حدّد وقت', 'set a time') })} />
                  </div>
                  <div className="cb-field">
                    <span>{L(lang, 'تنبيه', 'Reminder')}</span>
                    <select className="select input-sm"
                      value={normalizeReminder(card.reminder) && normalizeReminder(card.reminder).kind === 'offset' ? normalizeReminder(card.reminder).offset : (normalizeReminder(card.reminder) ? 'custom' : '')}
                      onChange={e => {
                        const v = e.target.value;
                        if (!v) onChange({ reminder: null }, { log: L(lang, 'شال التنبيه', 'removed the reminder') });
                        else if (v === 'custom') onChange({ reminder: { kind: 'at', at: new Date(Date.now() + 3600000).toISOString().slice(0, 16) } }, { log: L(lang, 'حدّد تنبيه', 'set a reminder') });
                        else onChange({ reminder: { kind: 'offset', offset: v } }, { log: L(lang, 'حدّد تنبيه', 'set a reminder') });
                      }}>
                      <option value="">{t('none')}</option>
                      {REMINDERS.map(r => <option key={r.id} value={r.id}>{lang === 'ar' ? r.ar : r.en}</option>)}
                      <option value="custom">{L(lang, 'تاريخ ووقت محدد', 'A specific date and time')}</option>
                    </select>
                  </div>
                  {normalizeReminder(card.reminder) && normalizeReminder(card.reminder).kind === 'at' && (
                    <div className="cb-field">
                      <span>{L(lang, 'هينبهك في', 'Notify at')}</span>
                      <input type="datetime-local" className="input input-sm" value={String(normalizeReminder(card.reminder).at || '').slice(0, 16)}
                        onChange={e => onChange({ reminder: { kind: 'at', at: e.target.value } }, { noHistory: true })} />
                    </div>
                  )}
                  {reminderAt(card) && (
                    <div className="tiny muted" style={{ padding: '2px 2px 6px' }}>
                      {L(lang, 'هيظهر إشعار: ', 'Notification fires: ')}{reminderAt(card).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}
                    </div>
                  )}
                  <div className="cb-pop-row">
                    <span>{t('due_complete')}</span>
                    <button className={cls('switch', card.dueComplete && 'on')}
                      onClick={() => onChange({ dueComplete: !card.dueComplete }, { log: L(lang, 'غيّر حالة الاستحقاق', 'toggled due complete') })} />
                  </div>
                  <div className="row" style={{ gap: 8, marginTop: 8 }}>
                    <button className="btn btn-primary btn-sm" onClick={() => setPop(null)}>{t('save')}</button>
                    {(card.due || card.start) && (
                      <button className="btn btn-ghost btn-sm" onClick={() => onChange({ due: null, start: null }, { log: L(lang, 'شال التواريخ', 'removed the dates') })}>{t('remove_due')}</button>
                    )}
                  </div>
                </div>
              )}

              {pop === 'members' && (
                <div className="cb-pop" style={popStyle}>
                  <div className="cb-pop-head">
                    <span className="cb-pop-title">{t('members')}</span>
                    <button className="icon-btn" onClick={() => setPop(null)}><Icon name="x" size={14} /></button>
                  </div>
                  {(board.members || []).map(m => {
                    const on = (card.memberIds || []).includes(m.id);
                    return (
                      <button key={m.id} className="cb-label-row" style={{ width: '100%' }}
                        onClick={() => onChange({ memberIds: on ? (card.memberIds || []).filter(x => x !== m.id) : [...(card.memberIds || []), m.id] }, { log: L(lang, 'عدّل الأعضاء', 'changed members') })}>
                        <span className="cb-label-box" style={on ? { background: m.color, borderColor: 'transparent' } : undefined}>{on ? <Icon name="check" size={12} /> : null}</span>
                        <span className="avatar avatar-sm" style={{ background: m.color }}>{m.initials}</span>
                        <span className="small grow" style={{ textAlign: 'start' }}>{m.name[lang] || m.name.ar}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {pop === 'add' && (
                <div className="cb-pop" style={popStyle}>
                  <div className="cb-pop-head">
                    <span className="cb-pop-title">{t('add_to_card')}</span>
                    <button className="icon-btn" onClick={() => setPop(null)}><Icon name="x" size={14} /></button>
                  </div>
                  <button className="cb-pop-link" onClick={() => { setPop('attach'); setTimeout(() => fileRef.current?.click(), 60); }}><Icon name="upload" size={14} />{t('attach')}</button>
                  <button className="cb-pop-link" onClick={() => setPop('cover')}><Icon name="image" size={14} />{t('add_cover')}</button>
                  <button className="cb-pop-link" onClick={() => { setPop('check'); setTimeout(() => document.getElementById('cb-check-input')?.focus(), 30); }}><Icon name="check" size={14} />{t('checklist')}</button>
                  {(board.customFields || []).length > 0 && (
                    <button className="cb-pop-link" onClick={() => { setPop(null); document.getElementById('cb-fields')?.scrollIntoView({ block: 'center' }); }}>
                      <Icon name="settings" size={14} />{L(lang, 'حقول مخصصة', 'Custom fields')}
                    </button>
                  )}
                </div>
              )}

              {pop === 'more' && (
                <div className="cb-pop" style={{ ...popStyle, width: 280, insetInlineStart: 'auto', insetInlineEnd: 0 }}>
                  <div className="cb-pop-head">
                    <span className="cb-pop-title">{t('more')}</span>
                    <button className="icon-btn" onClick={() => setPop(null)}><Icon name="x" size={14} /></button>
                  </div>
                  <div className="cb-field">
                    <span>{t('move_to')}</span>
                    <select className="select input-sm" value={list?.id || ''} onChange={e => { onMove(e.target.value); setPop(null); }}>
                      {board.lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </select>
                  </div>
                  <button className="cb-pop-link" onClick={() => { onDuplicate(); setPop(null); }}><Icon name="copy" size={14} />{t('copy_card')}</button>
                  <button className="cb-pop-link" onClick={() => { onArchive(); setPop(null); }}><Icon name="archive" size={14} />{t('archive')}</button>
                  <button className="cb-pop-link" style={{ color: 'var(--danger)' }} onClick={() => { onDelete(); setPop(null); }}><Icon name="trash" size={14} />{t('delete')}</button>
                </div>
              )}

              {pop === 'cover' && (
                <div className="cb-pop" style={popStyle}>
                  <div className="cb-pop-head">
                    <span className="cb-pop-title">{t('cover')}</span>
                    <button className="icon-btn" onClick={() => setPop(null)}><Icon name="x" size={14} /></button>
                  </div>
                  <div className="row wrap" style={{ gap: 6 }}>
                    <button className="btn btn-sm" onClick={() => onChange({ cover: null, coverImage: null }, { log: L(lang, 'شال الغلاف', 'removed the cover') })}>{t('none')}</button>
                    {COVERS.map(c => (
                      <button key={c} onClick={() => onChange({ cover: c, coverImage: null }, { log: L(lang, 'غيّر الغلاف', 'changed cover') })}
                        style={{ width: 34, height: 26, borderRadius: 4, background: c, border: card.cover === c ? '2px solid var(--text)' : '2px solid transparent' }} />
                    ))}
                  </div>
                  <div className="bg-photo-grid mt-2">
                    {TRELLO_PHOTOS.map(p => (
                      <button key={p.id} className={cls('bg-photo bg-photo-sm', card.coverImage === p.src && 'is-on')}
                        title={backgroundName(p.id, lang)} style={{ backgroundImage: `url(${p.thumb || p.src})` }}
                        onClick={() => onChange({ coverImage: p.src, cover: null }, { log: L(lang, 'غيّر الغلاف', 'changed cover') })} />
                    ))}
                  </div>
                  <div className="row wrap mt-2" style={{ gap: 6 }}>
                    <input className="input input-sm" placeholder={L(lang, 'رابط صورة', 'Image URL')} value={imgUrl} onChange={e => setImgUrl(e.target.value)} style={{ flex: 1, minWidth: 120 }} />
                    <button className="btn btn-sm" onClick={() => onChange({ coverImage: imgUrl.trim() || null, cover: null }, { log: L(lang, 'غيّر الغلاف', 'changed cover') })}>{t('save')}</button>
                  </div>
                  <div className="cb-pop-row">
                    <span>{t('bg_size')}</span>
                    <div className="segmented">
                      <button className={cls((card.coverSize || 'half') === 'half' && 'is-active')} onClick={() => onChange({ coverSize: 'half' })}>{t('cover_half')}</button>
                      <button className={cls(card.coverSize === 'full' && 'is-active')} onClick={() => onChange({ coverSize: 'full' })}>{t('cover_full')}</button>
                    </div>
                  </div>
                </div>
              )}

              {pop === 'attach' && (
                <div className="cb-pop" style={popStyle}>
                  <div className="cb-pop-head">
                    <span className="cb-pop-title">{t('attach')}</span>
                    <button className="icon-btn" onClick={() => setPop(null)}><Icon name="x" size={14} /></button>
                  </div>
                  <div className="cb-field">
                    <span>{L(lang, 'رابط', 'Link')}</span>
                    <input className="input input-sm" placeholder="https://…" value={attUrl} onChange={e => setAttUrl(e.target.value)} />
                  </div>
                  <div className="cb-field">
                    <span>{L(lang, 'اسم الرابط', 'Link name')}</span>
                    <input className="input input-sm" value={attName} onChange={e => setAttName(e.target.value)} />
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <button className="btn btn-primary btn-sm" onClick={() => { addAttachment(); setPop(null); }}>{t('add')}</button>
                    <button className="btn btn-sm" onClick={() => fileRef.current?.click()}><Icon name="upload" size={13} />{L(lang, 'ملف', 'File')}</button>
                  </div>
                </div>
              )}
            </div>

            <div className="cb-section">
              <div className="cb-section-head"><Icon name="list" size={16} /><span className="grow">{t('card_desc')}</span></div>
              <textarea className="cb-desc" value={card.desc} placeholder={L(lang, 'أضف وصفًا أكثر تفصيلًا…', 'Add a more detailed description…')}
                onChange={e => onChange({ desc: e.target.value }, { noHistory: true })} />
            </div>

            <div className="cb-section">
              <div className="cb-section-head">
                <Icon name="check" size={16} /><span className="grow">{t('checklist')}</span>
                {allItems.length > 0 && <span className="tiny muted">{doneChecks}/{allItems.length}</span>}
              </div>
              {allItems.length > 0 && <Progress value={pct} />}

              <ChecklistBlock title={card.checklistName || t('checklist')} items={card.checklist} board={board} lang={lang}
                onRename={(v) => onChange({ checklistName: v }, { noHistory: true })}
                onItems={(items) => onChange({ checklist: items }, { log: L(lang, 'عدّل التشيك ليست', 'changed the checklist') })}
                onCopy={() => copyList(card.checklist, card.checklistName || t('checklist'))}
                onMove={(item) => askMoveItems('primary', [item])} />

              {extraLists.map(cl => (
                <ChecklistBlock key={cl.id} title={cl.name} items={cl.items || []} board={board} lang={lang}
                  onRename={(v) => patchExtra(cl.id, { name: v })}
                  onItems={(items) => patchExtra(cl.id, { items }, L(lang, 'عدّل قائمة تشيك ليست', 'changed a checklist'))}
                  onCopy={() => copyList(cl.items || [], cl.name)}
                  onDelete={() => onChange({ checklists: (card.checklists || []).filter(x => x.id !== cl.id) }, { log: L(lang, 'شال قائمة', 'removed a checklist') })}
                  onMove={(item) => askMoveItems(cl.id, [item])}
                  onMoveAll={() => askMoveItems(cl.id, cl.items || [])}
                  onAdd={(text) => patchExtra(cl.id, { items: [...(cl.items || []), { id: uid('k'), text, done: false }] }, L(lang, 'أضاف عنصر', 'added an item'))} />
              ))}

              <div className="row" style={{ gap: 6, marginTop: 6 }}>
                <input id="cb-check-input" className="input input-sm grow" placeholder={t('checklist_ph')} value={checkText}
                  onChange={e => setCheckText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCheck(); } }} />
                <button className="btn btn-sm" onClick={addCheck}>{t('add')}</button>
              </div>
              <div className="row" style={{ gap: 6, marginTop: 6 }}>
                <input className="input input-sm grow" placeholder={L(lang, 'اسم قائمة جديدة…', 'New checklist name…')} value={newListName}
                  onChange={e => setNewListName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addExtraList(); }} />
                <button className="btn btn-sm" onClick={addExtraList}><Icon name="plus" size={13} />{L(lang, 'قائمة', 'Checklist')}</button>
              </div>
            </div>

            <div className="cb-section">
              <div className="cb-section-head">
                <Icon name="link" size={16} /><span className="grow">{t('attach')}</span>
                <span className="tiny muted">{(card.attachments || []).length} · {formatBytes((card.attachments || []).reduce((n, a) => n + (a.size || 0), 0))}</span>
              </div>
              {(card.attachments || []).map(a => (
                <AttachRow key={a.id} att={a} lang={lang} onRemove={() => removeAttachment(a)} />
              ))}
              <div className="row wrap" style={{ gap: 8, marginTop: 4 }}>
                <button className="btn btn-sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
                  <Icon name="upload" size={13} />{uploading ? L(lang, 'بيرفع…', 'Uploading…') : L(lang, 'ارفع ملف (١٠ ميجا)', 'Upload file (10 MB)')}
                </button>
                <input ref={fileRef} type="file" hidden onChange={e => { addFile(e.target.files?.[0]); e.target.value = ''; }} />
                <button className="btn btn-sm btn-ghost" onClick={async () => setSpace(await storageEstimate())}>{L(lang, 'المساحة المستخدمة', 'Storage used')}</button>
              </div>
              <div className="tiny muted" style={{ marginTop: 4 }}>{L(lang, 'الصور الكبيرة بتتضغط تلقائيًا قبل التخزين.', 'Large images are compressed before saving.')}</div>
              {space && <div className="tiny muted">{L(lang, 'المتصفح: ', 'Browser: ')}{formatBytes(space.usage)} / {formatBytes(space.quota)}</div>}
            </div>

            <CardExtras card={card} board={board} list={list} doc={doc} lang={lang} settings={settings}
              onChange={onChange} onBoardPatch={onBoardPatch} toasts={toasts} />

            {(board.customFields || []).length > 0 && (
              <div className="cb-section" id="cb-fields">
                <div className="cb-section-head"><Icon name="settings" size={16} /><span className="grow">{L(lang, 'حقول مخصصة', 'Custom fields')}</span></div>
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
                            <Icon name="check" size={14} />{val ? L(lang, 'أيوه', 'Yes') : L(lang, 'لأ', 'No')}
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

            {tab === 'powerups' && (
              <div className="cb-section">
                <div className="cb-section-head"><Icon name="layers" size={16} /><span className="grow">{t('power_ups')}</span></div>
                {[[L(lang, 'الحقول المخصصة', 'Custom Fields'), L(lang, 'مدمجة', 'Built in')],
                  [L(lang, 'التقويم والتايم لاين ولوحة المعلومات', 'Calendar, Timeline, Dashboard'), L(lang, 'مدمجة', 'Built in')],
                  ['Google Drive / Slack / Jira', L(lang, 'مش متاح', 'Not available')]].map(([n, s]) => (
                  <div key={n} className="row-between" style={{ padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                    <span className="small">{n}</span><span className="tiny muted">{s}</span>
                  </div>
                ))}
              </div>
            )}
            {tab === 'automations' && (
              <div className="cb-section">
                <div className="cb-section-head"><Icon name="sparkle" size={16} /><span className="grow">{t('automations')}</span></div>
                <div className="small muted">{L(lang, 'الأتمتة على مستوى البورد: من «أتمتة» في هيدر البورد.', 'Automation is board-level: use “Automation” in the board header.')}</div>
              </div>
            )}
          </div>

          <aside className="cb-rail">
            <div className="cb-rail-head">
              <Icon name="edit" size={16} />
              <span className="grow">{t('comments_activity')}</span>
              <button className="btn btn-sm" onClick={() => setShowDetails(v => !v)}>{showDetails ? t('hide_details') : t('show_details')}</button>
            </div>
            <div className="cb-comment-box">
              <span className="avatar avatar-sm" style={{ background: me.color }}>{me.initials}</span>
              <textarea ref={commentRef} className="cb-comment-input" placeholder={t('write_comment')} value={commentText}
                onChange={e => setCommentText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); addComment(); } }} />
            </div>
            {commentText.trim() && (
              <div className="row" style={{ gap: 8 }}>
                <button className="btn btn-primary btn-sm" onClick={addComment}>{t('save')}</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setCommentText('')}>{t('cancel')}</button>
              </div>
            )}
            <div className="cb-feed">
              {shownFeed.map(f => (
                <div key={f.id} className="cb-feed-item">
                  <span className="avatar avatar-sm" style={{ background: f.kind === 'comment' ? me.color : 'var(--text-3)' }}>
                    {f.kind === 'comment' ? (f.by || me.initials) : <Icon name="check" size={11} />}
                  </span>
                  <div className="grow">
                    <div className="cb-feed-text">
                      {f.kind === 'created' ? <><b>{me.initials}</b> {t('card_created')} <b>{list?.name}</b></> : null}
                      {f.kind === 'comment' ? f.text : null}
                      {f.kind === 'action' ? f.text : null}
                    </div>
                    <div className="cb-feed-meta">{new Date(f.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</div>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>

        <div className="cb-tabs">
          <button className={cls('cb-tab', tab === 'powerups' && 'is-on')} onClick={() => setTab(tab === 'powerups' ? null : 'powerups')}><Icon name="layers" size={14} />{t('power_ups')}</button>
          <button className={cls('cb-tab', tab === 'automations' && 'is-on')} onClick={() => setTab(tab === 'automations' ? null : 'automations')}><Icon name="sparkle" size={14} />{t('automations')}</button>
          <button className="cb-tab" onClick={() => { setTab('comments'); commentRef.current?.focus(); }}><Icon name="edit" size={14} />{t('comments')}</button>
          <div className="grow" />
          <button className="cb-tab" onClick={onClose}>{t('close')}</button>
        </div>
      </div>

      <Modal open={!!moveItem} onClose={() => setMoveItem(null)} title={L(lang, 'نقل عناصر التشيك ليست', 'Move checklist items')} size="sm"
        footer={<>
          <button className="btn btn-ghost" onClick={() => setMoveItem(null)}>{t('cancel')}</button>
          <button className="btn btn-primary" disabled={!moveTarget} onClick={doMoveItems}>{L(lang, 'انقل', 'Move')}</button>
        </>}>
        <div className="col" style={{ gap: 10, paddingBottom: 10 }}>
          <div className="small muted">{L(lang, 'هتنقل ', 'Moving ')}{(moveItem && moveItem.items.length) || 0}{L(lang, ' عنصر لكارت تاني.', ' item(s) to another card.')}</div>
          <select className="select" value={moveTarget} onChange={e => setMoveTarget(e.target.value)}>
            {(board.lists || []).map(l => (
              <optgroup key={l.id} label={l.name}>
                {(l.cards || []).filter(c => c.id !== card.id).map(c => (
                  <option key={c.id} value={l.id + '|' + c.id}>{c.title || '—'}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </Modal>
    </div>
  );
}

/* ---------------------------------------------------------- one checklist block */
function ChecklistBlock({ title, items, board, lang, onRename, onItems, onCopy, onDelete, onMove, onMoveAll, onAdd }) {
  const list = items || [];
  const done = list.filter(i => i.done).length;
  const pct = list.length ? Math.round((done / list.length) * 100) : 0;
  const [draft, setDraft] = useState('');
  const add = () => {
    const text = draft.trim();
    if (!text || !onAdd) return;
    onAdd(text);
    setDraft('');
  };
  return (
    <div className="cb-checklist">
      <div className="row" style={{ gap: 6, marginTop: 8 }}>
        <input className="cb-check-name" value={title} onChange={e => onRename(e.target.value)} />
        <span className="tiny muted">{done}/{list.length}</span>
        <button className="icon-btn" title={L(lang, 'نسخ القائمة', 'Copy checklist')} onClick={onCopy}><Icon name="copy" size={13} /></button>
        {onMoveAll && <button className="icon-btn" title={L(lang, 'نقل كل العناصر', 'Move all items')} onClick={onMoveAll}><Icon name="arrowDown" size={13} /></button>}
        {onDelete && <button className="icon-btn" title={L(lang, 'شيل القائمة', 'Delete checklist')} onClick={onDelete}><Icon name="trash" size={13} /></button>}
      </div>
      {list.length > 0 && <Progress value={pct} />}
      {list.map(item => (
        <div key={item.id} className={cls('cb-check-row', item.done && 'is-done')}>
          <Checkbox checked={item.done} onChange={(v) => onItems(list.map(x => (x.id === item.id ? { ...x, done: v } : x)))} />
          <span className="cb-check-text">{item.text}</span>
          <input type="date" className="input input-sm cb-check-date" value={item.due || ''} title={L(lang, 'تاريخ العنصر', 'Item due date')}
            onChange={e => onItems(list.map(x => (x.id === item.id ? { ...x, due: e.target.value || null } : x)))} />
          <select className="select input-sm cb-check-member" value={item.memberId || ''} title={L(lang, 'مسؤول العنصر', 'Item assignee')}
            onChange={e => onItems(list.map(x => (x.id === item.id ? { ...x, memberId: e.target.value || null } : x)))}>
            <option value="">—</option>
            {(board.members || []).map(m => <option key={m.id} value={m.id}>{m.initials}</option>)}
          </select>
          <button className="icon-btn" style={{ width: 24, height: 24 }} title={L(lang, 'نقل لكارت', 'Move to a card')} onClick={() => onMove(item)}>
            <Icon name="arrowDown" size={12} />
          </button>
          <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => onItems(list.filter(x => x.id !== item.id))}>
            <Icon name="x" size={12} />
          </button>
        </div>
      ))}
      {onAdd && (
        <div className="row" style={{ gap: 6, marginTop: 4 }}>
          <input className="input input-sm grow" placeholder={L(lang, 'أضف عنصر…', 'Add an item…')} value={draft}
            onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <button className="btn btn-sm" onClick={add}>{L(lang, 'أضف', 'Add')}</button>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- one attachment row */
function AttachRow({ att, lang, onRemove }) {
  const [url, setUrl] = useState(att.url || null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!url) {
      attachmentURL(att).then((u) => { if (!alive) return; if (u) setUrl(u); else setMissing(true); });
    }
    return () => { alive = false; };
  }, [att.key, att.url]);
  const isImage = att.kind === 'image' || /^image\//.test(att.type || '');
  return (
    <div className="cb-attach-row">
      {isImage && url
        ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={att.name} className="cb-attach-thumb" /></a>
        : <Icon name="link" size={14} />}
      <div className="grow" style={{ minWidth: 0 }}>
        {url ? <a className="small truncate" href={url} target="_blank" rel="noreferrer">{att.name}</a>
          : <span className="small truncate muted">{att.name}{missing ? ' (' + L(lang, 'المسار مش موجود', 'file missing') + ')' : ''}</span>}
        <div className="tiny muted">{att.size ? formatBytes(att.size) : ''}{att.compressed ? ' · ' + L(lang, 'اتضغطت', 'compressed') : ''}</div>
      </div>
      <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={onRemove}><Icon name="x" size={12} /></button>
    </div>
  );
}
