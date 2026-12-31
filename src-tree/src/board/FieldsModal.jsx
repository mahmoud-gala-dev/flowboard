import React, { useState } from 'react';
import { Icon, cls, Modal } from '../shared/ui';
import { uid } from '../shared/store';

const TYPES = [
  ['text', 'نص', 'Text'],
  ['number', 'رقم', 'Number'],
  ['date', 'تاريخ', 'Date'],
  ['checkbox', 'صح/غلط', 'Checkbox'],
  ['dropdown', 'قائمة', 'Dropdown'],
];

export default function FieldsModal({ open, onClose, board, update, t, lang }) {
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const fields = board.customFields || [];
  const [draft, setDraft] = useState(null); // {id?, name, type, options}

  const patch = (fn) => update(d => {
    const b = d.boards.find(x => x.id === board.id);
    if (b) fn(b);
  });

  const save = () => {
    if (!draft || !draft.name.trim()) return;
    const name = draft.name.trim();
    const options = draft.type === 'dropdown'
      ? String(draft.options || '').split(',').map(s => s.trim()).filter(Boolean)
      : [];
    if (draft.id) {
      patch(b => {
        const f = (b.customFields || []).find(x => x.id === draft.id);
        if (f) { f.name = { ar: name, en: name }; f.type = draft.type; f.options = { ar: options, en: options }; }
      });
    } else {
      patch(b => {
        b.customFields = [...(b.customFields || []), {
          id: uid('cf'), name: { ar: name, en: name }, type: draft.type, options: { ar: options, en: options },
        }];
      });
    }
    setDraft(null);
  };

  const remove = (id) => patch(b => { b.customFields = (b.customFields || []).filter(f => f.id !== id); });

  return (
    <Modal open={open} onClose={onClose} title={L('الحقول المخصصة', 'Custom fields')}
      footer={<button className="btn btn-primary" onClick={onClose}>{t('close')}</button>}>
      <div className="col" style={{ gap: 12, paddingBottom: 12 }}>
        {fields.length === 0 && <div className="small muted">{L('مفيش حقول لسه — أضف أول حقل تحت.', 'No fields yet — add the first one below.')}</div>}
        {fields.map(f => (
          <div key={f.id} className="row-between" style={{ padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8 }}>
            <div className="grow">
              <div className="small bold">{f.name[lang] || f.name.ar}</div>
              <div className="tiny muted">
                {L(...(TYPES.find(x => x[0] === f.type) || TYPES[0]).slice(1))}
                {f.type === 'dropdown' && (f.options?.[lang] || f.options?.ar || []).length ? ` · ${(f.options[lang] || f.options.ar).join('، ')}` : ''}
              </div>
            </div>
            <button className="icon-btn" title={t('edit')}
              onClick={() => setDraft({ id: f.id, name: f.name[lang] || f.name.ar, type: f.type, options: (f.options?.[lang] || f.options?.ar || []).join(', ') })}>
              <Icon name="edit" size={15} />
            </button>
            <button className="icon-btn" title={t('delete')} onClick={() => remove(f.id)}><Icon name="trash" size={15} /></button>
          </div>
        ))}

        {draft ? (
          <div className="col" style={{ gap: 10, border: '1px solid var(--border)', borderRadius: 8, padding: 12 }}>
            <div className="field">
              <label className="label">{L('اسم الحقل', 'Field name')}</label>
              <input className="input" autoFocus value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
            </div>
            <div className="field">
              <label className="label">{L('النوع', 'Type')}</label>
              <select className="select input-sm" value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value })}>
                {TYPES.map(([id, ar, en]) => <option key={id} value={id}>{lang === 'ar' ? ar : en}</option>)}
              </select>
            </div>
            {draft.type === 'dropdown' && (
              <div className="field">
                <label className="label">{L('الاختيارات (بفاصلة)', 'Options (comma separated)')}</label>
                <input className="input" value={draft.options} onChange={e => setDraft({ ...draft, options: e.target.value })} />
              </div>
            )}
            <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-primary btn-sm" onClick={save}>{t('save')}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setDraft(null)}>{t('cancel')}</button>
            </div>
          </div>
        ) : (
          <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }}
            onClick={() => setDraft({ name: '', type: 'text', options: '' })}>
            <Icon name="plus" size={14} />{L('حقل جديد', 'New field')}
          </button>
        )}
      </div>
    </Modal>
  );
}
