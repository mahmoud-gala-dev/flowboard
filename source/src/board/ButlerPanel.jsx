import React, { useMemo, useState } from 'react';
import { Icon, cls, Modal, EmptyState } from '../shared/ui';
import {
  newRule, newCondition, newAction, TRIGGER_TYPES, ACTION_TYPES, describeAction, describeTrigger,
} from '../shared/butler';
import { uid } from '../shared/store';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);

const ACTION_LABEL = {
  addLabel: ['أضف ملصق', 'Add label'],
  removeLabel: ['شيل ملصق', 'Remove label'],
  addMember: ['عيّن عضو', 'Assign member'],
  moveToList: ['انقله لقايمة', 'Move to list'],
  markDone: ['علّمه تم', 'Mark complete'],
  markUndone: ['ألغِ الإتمام', 'Reopen'],
  setDue: ['حدّد الاستحقاق', 'Set due date'],
  addChecklist: ['أضف عنصر تشيك ليست', 'Add checklist item'],
  comment: ['أضف تعليق', 'Add comment'],
};

const FIELD_LABEL = {
  list: ['القايمة', 'List'],
  label: ['الملصق', 'Label'],
  member: ['العضو', 'Member'],
  title: ['العنوان', 'Title'],
  due: ['الاستحقاق', 'Due'],
  done: ['مكتمل', 'Done'],
  checklist: ['التشيك ليست', 'Checklist'],
};

export default function ButlerPanel({ open, onClose, board, update, t, lang, toasts }) {
  const [editing, setEditing] = useState(null);
  const rules = (board && board.automations) || [];
  const log = (board && board.automationLog) || [];

  const patchBoard = (patch) => update(d => { const b = d.boards.find(x => x.id === board.id); if (b) Object.assign(b, patch); });

  const saveRule = (rule) => {
    const clean = { ...rule, name: (rule.name || '').trim() || (L(lang, 'قاعدة', 'Rule') + ' ' + (rules.length + 1)) };
    update(d => {
      const b = d.boards.find(x => x.id === board.id);
      if (!b) return;
      const list = b.automations || [];
      const i = list.findIndex(r => r.id === clean.id);
      b.automations = i >= 0 ? list.map(r => (r.id === clean.id ? clean : r)) : [...list, clean];
    });
    setEditing(null);
    toasts.push(L(lang, 'القاعدة اتحفظت', 'Rule saved'));
  };

  const valueControl = (field, value, onChange) => {
    if (field === 'list') {
      return (
        <select className="select input-sm" value={value || ''} onChange={e => onChange(e.target.value)}>
          <option value="">—</option>
          {(board.lists || []).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      );
    }
    if (field === 'label') {
      return (
        <select className="select input-sm" value={value || ''} onChange={e => onChange(e.target.value)}>
          <option value="">—</option>
          {(board.labels || []).map(l => <option key={l.id} value={l.id}>{l.name[lang] || l.name.ar}</option>)}
        </select>
      );
    }
    if (field === 'member') {
      return (
        <select className="select input-sm" value={value || ''} onChange={e => onChange(e.target.value)}>
          <option value="">—</option>
          {(board.members || []).map(m => <option key={m.id} value={m.id}>{m.name[lang] || m.name.ar}</option>)}
        </select>
      );
    }
    if (field === 'due') {
      return (
        <select className="select input-sm" value={value || ''} onChange={e => onChange(e.target.value)}>
          <option value="">—</option>
          <option value="has">{L(lang, 'عنده تاريخ', 'has a date')}</option>
          <option value="none">{L(lang, 'بدون تاريخ', 'no date')}</option>
          <option value="overdue">{L(lang, 'متأخر', 'overdue')}</option>
          <option value="today">{L(lang, 'النهارده', 'today')}</option>
          <option value="week">{L(lang, 'خلال أسبوع', 'next 7 days')}</option>
        </select>
      );
    }
    if (field === 'done') {
      return (
        <select className="select input-sm" value={String(value || 'false')} onChange={e => onChange(e.target.value === 'true')}>
          <option value="false">{L(lang, 'مش مكتمل', 'not complete')}</option>
          <option value="true">{L(lang, 'مكتمل', 'complete')}</option>
        </select>
      );
    }
    if (field === 'checklist') {
      return (
        <select className="select input-sm" value={value || ''} onChange={e => onChange(e.target.value)}>
          <option value="">—</option>
          <option value="complete">{L(lang, 'اكتملت', 'completed')}</option>
          <option value="has">{L(lang, 'فيها عناصر', 'has items')}</option>
          <option value="none">{L(lang, 'فاضية', 'empty')}</option>
        </select>
      );
    }
    return <input className="input input-sm" value={value || ''} onChange={e => onChange(e.target.value)} />;
  };

  const actionValue = (action, setValue) => {
    switch (action.type) {
      case 'addLabel':
      case 'removeLabel':
        return (
          <select className="select input-sm" value={action.value || ''} onChange={e => setValue(e.target.value)}>
            <option value="">—</option>
            {(board.labels || []).map(l => <option key={l.id} value={l.id}>{l.name[lang] || l.name.ar}</option>)}
          </select>
        );
      case 'addMember':
        return (
          <select className="select input-sm" value={action.value || ''} onChange={e => setValue(e.target.value)}>
            <option value="">—</option>
            {(board.members || []).map(m => <option key={m.id} value={m.id}>{m.name[lang] || m.name.ar}</option>)}
          </select>
        );
      case 'moveToList':
        return (
          <select className="select input-sm" value={action.value || ''} onChange={e => setValue(e.target.value)}>
            <option value="">—</option>
            {(board.lists || []).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        );
      case 'setDue':
        return (
          <select className="select input-sm" value={action.value || 'today'} onChange={e => setValue(e.target.value)}>
            <option value="today">{L(lang, 'النهارده', 'today')}</option>
            <option value="tomorrow">{L(lang, 'بكرة', 'tomorrow')}</option>
            <option value="+3">{L(lang, '+3 أيام', '+3 days')}</option>
            <option value="+7">{L(lang, '+أسبوع', '+1 week')}</option>
            <option value="clear">{L(lang, 'شيل التاريخ', 'clear date')}</option>
          </select>
        );
      case 'markDone':
      case 'markUndone':
        return null;
      default:
        return <input className="input input-sm" value={action.value || ''} placeholder={L(lang, 'نص', 'text')} onChange={e => setValue(e.target.value)} />;
    }
  };

  const summary = (rule) => {
    const trig = describeTrigger(rule.trigger && rule.trigger.type, lang);
    const listName = rule.trigger && rule.trigger.listId ? ((board.lists || []).find(l => l.id === rule.trigger.listId) || {}).name : '';
    const acts = (rule.actions || []).map(a => describeAction(board, a, lang)).join(' + ');
    const conds = (rule.conditions || []).length;
    return `${trig}${listName ? ' (' + listName + ')' : ''}${conds ? ' · ' + conds + ' ' + L(lang, 'شرط', 'conditions') : ''} → ${acts || '—'}`;
  };

  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'الأتمتة (Butler)', 'Automation (Butler)')}
      sub={L(lang, 'مشغّلات + شروط + أكتر من إجراء لكل قاعدة', 'Triggers + conditions + several actions per rule')} size="modal-lg">
      <div className="col" style={{ gap: 12, paddingBottom: 14 }}>
        {!editing && (
          <>
            <div className="row-between">
              <div>
                <div className="small bold">{L(lang, 'القواعد السريعة', 'Quick rules')}</div>
                <div className="tiny muted">{L(lang, 'اللي كانت موجودة، شغالة زي ما هي.', 'The original two, still running as before.')}</div>
              </div>
            </div>
            {[['autoDue', L(lang, 'كارت في قايمة «اليوم» ياخد استحقاق النهارده', 'A card added to a "Today" list gets today as due date')],
              ['autoMoveDone', L(lang, 'لما كارت يتم، ينقل لقايمة «خلص»', 'A completed card moves to the "Done" list')]].map(([key, label]) => (
              <div key={key} className="row-between">
                <span className="small" style={{ maxWidth: 420 }}>{label}</span>
                <button className={cls('switch', board.rules && board.rules[key] && 'on')}
                  onClick={() => patchBoard({ rules: { ...(board.rules || {}), [key]: !(board.rules && board.rules[key]) } })} />
              </div>
            ))}

            <div className="divider" />
            <div className="row-between">
              <div className="small bold">{L(lang, 'قواعد مخصصة', 'Custom rules')} ({rules.length})</div>
              <button className="btn btn-sm btn-primary" onClick={() => setEditing(newRule())}><Icon name="plus" size={14} />{L(lang, 'قاعدة جديدة', 'New rule')}</button>
            </div>

            {rules.length === 0 && <EmptyState icon="sparkle" title={L(lang, 'مفيش قواعد لسه', 'No rules yet')} sub={L(lang, 'مثال: لما كارت يتضاف وفيه ملصق عاجل ← انقله لقايمة «النهارده» وحدّد استحقاق اليوم.', 'e.g. card added with the Urgent label → move to "Today" and set due today.')} />}
            {rules.map(rule => (
              <div key={rule.id} className={cls('rule-card', !rule.enabled && 'is-off')}>
                <div className="row" style={{ gap: 8 }}>
                  <button className={cls('switch', rule.enabled && 'on')} title={rule.enabled ? L(lang, 'شغالة', 'On') : L(lang, 'متعطلة', 'Off')}
                    onClick={() => update(d => {
                      const b = d.boards.find(x => x.id === board.id);
                      b.automations = (b.automations || []).map(r => (r.id === rule.id ? { ...r, enabled: !r.enabled } : r));
                    })} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="small bold truncate">{rule.name || L(lang, 'قاعدة', 'Rule')}</div>
                    <div className="tiny muted">{summary(rule)}</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => setEditing(JSON.parse(JSON.stringify(rule)))}>{t('edit')}</button>
                  <button className="icon-btn" title={L(lang, 'نسخة', 'Duplicate')} onClick={() => update(d => {
                    const b = d.boards.find(x => x.id === board.id);
                    b.automations = [...(b.automations || []), { ...JSON.parse(JSON.stringify(rule)), id: uid('rule'), name: (rule.name || '') + ' (copy)' }];
                  })}><Icon name="copy" size={14} /></button>
                  <button className="icon-btn" title={t('delete')} onClick={() => update(d => {
                    const b = d.boards.find(x => x.id === board.id);
                    b.automations = (b.automations || []).filter(r => r.id !== rule.id);
                  })}><Icon name="trash" size={14} /></button>
                </div>
              </div>
            ))}

            <div className="divider" />
            <div className="row-between">
              <div className="small bold">{L(lang, 'سجل التنفيذ', 'Run log')} ({log.length})</div>
              {log.length > 0 && <button className="btn btn-sm btn-ghost" onClick={() => patchBoard({ automationLog: [] })}>{L(lang, 'امسح السجل', 'Clear log')}</button>}
            </div>
            {log.length === 0 && <div className="tiny muted">{L(lang, 'لسه مفيش تنفيذ.', 'Nothing has run yet.')}</div>}
            <div className="col" style={{ gap: 4, maxHeight: 220, overflow: 'auto' }}>
              {log.slice(0, 40).map(entry => (
                <div key={entry.id} className="row" style={{ gap: 8, padding: '5px 6px', borderBottom: '1px solid var(--border)' }}>
                  <Icon name="sparkle" size={13} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="tiny"><b>{entry.ruleName || L(lang, 'قاعدة', 'Rule')}</b> · {entry.cardTitle}</div>
                    <div className="tiny muted">{(entry.acts || []).map(a => describeAction(board, a, lang)).join(' · ')}</div>
                  </div>
                  <span className="tiny muted">{new Date(entry.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {editing && (
          <div className="col" style={{ gap: 12 }}>
            <div className="field">
              <label className="label">{L(lang, 'اسم القاعدة', 'Rule name')}</label>
              <input className="input" value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} placeholder={L(lang, 'مثال: كارت عاجل', 'e.g. urgent card')} />
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <div className="field grow">
                <label className="label">{L(lang, 'لما', 'When')}</label>
                <select className="select" value={editing.trigger.type} onChange={e => setEditing({ ...editing, trigger: { ...editing.trigger, type: e.target.value } })}>
                  {TRIGGER_TYPES.map(tp => <option key={tp} value={tp}>{describeTrigger(tp, lang)}</option>)}
                </select>
              </div>
              <div className="field grow">
                <label className="label">{L(lang, 'في قايمة', 'In list')}</label>
                <select className="select" value={editing.trigger.listId || ''} onChange={e => setEditing({ ...editing, trigger: { ...editing.trigger, listId: e.target.value } })}>
                  <option value="">{L(lang, 'أي قايمة', 'Any list')}</option>
                  {(board.lists || []).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
            </div>

            <div className="field">
              <label className="label">{L(lang, 'الشروط', 'Conditions')}</label>
              {(editing.conditions || []).map((cond, i) => (
                <div key={cond.id} className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
                  <select className="select input-sm" value={cond.field}
                    onChange={e => setEditing({ ...editing, conditions: editing.conditions.map((c, j) => (j === i ? { ...c, field: e.target.value, value: '' } : c)) })}>
                    {Object.keys(FIELD_LABEL).map(f => <option key={f} value={f}>{L(lang, FIELD_LABEL[f][0], FIELD_LABEL[f][1])}</option>)}
                  </select>
                  <select className="select input-sm" value={cond.op}
                    onChange={e => setEditing({ ...editing, conditions: editing.conditions.map((c, j) => (j === i ? { ...c, op: e.target.value } : c)) })}>
                    <option value="is">{L(lang, 'يساوي', 'is')}</option>
                    <option value="isNot">{L(lang, 'مش', 'is not')}</option>
                  </select>
                  {valueControl(cond.field, cond.value, (v) => setEditing({ ...editing, conditions: editing.conditions.map((c, j) => (j === i ? { ...c, value: v } : c)) }))}
                  <button className="icon-btn" onClick={() => setEditing({ ...editing, conditions: editing.conditions.filter((c, j) => j !== i) })}><Icon name="x" size={13} /></button>
                </div>
              ))}
              <button className="btn btn-sm" onClick={() => setEditing({ ...editing, conditions: [...(editing.conditions || []), newCondition('label')] })}>
                <Icon name="plus" size={13} />{L(lang, 'شرط', 'Condition')}
              </button>
            </div>

            <div className="field">
              <label className="label">{L(lang, 'الإجراءات', 'Actions')}</label>
              {(editing.actions || []).map((action, i) => (
                <div key={action.id} className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
                  <select className="select input-sm" value={action.type}
                    onChange={e => setEditing({ ...editing, actions: editing.actions.map((a, j) => (j === i ? { ...a, type: e.target.value, value: '' } : a)) })}>
                    {ACTION_TYPES.map(ty => <option key={ty} value={ty}>{L(lang, ACTION_LABEL[ty][0], ACTION_LABEL[ty][1])}</option>)}
                  </select>
                  {actionValue(action, (v) => setEditing({ ...editing, actions: editing.actions.map((a, j) => (j === i ? { ...a, value: v } : a)) }))}
                  <button className="icon-btn" onClick={() => setEditing({ ...editing, actions: editing.actions.filter((a, j) => j !== i) })}><Icon name="x" size={13} /></button>
                </div>
              ))}
              <button className="btn btn-sm" onClick={() => setEditing({ ...editing, actions: [...(editing.actions || []), newAction('addLabel')] })}>
                <Icon name="plus" size={13} />{L(lang, 'إجراء', 'Action')}
              </button>
            </div>

            <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-primary" onClick={() => saveRule(editing)}>{t('save')}</button>
              <button className="btn btn-ghost" onClick={() => setEditing(null)}>{t('cancel')}</button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
