/* Butler-style automations: triggers, conditions, several actions per rule, run log.
   Pure module (no React, no DOM) so the engine is testable with node --test. */
import { uid, todayISO } from './ids.js';

export const TRIGGER_TYPES = ['cardAdded', 'cardMoved', 'cardUpdated', 'dueReached', 'checklistComplete'];
export const ACTION_TYPES = ['addLabel', 'removeLabel', 'moveToList', 'markDone', 'markUndone', 'setDue', 'addChecklist', 'comment', 'addMember'];
export const COND_FIELDS = ['list', 'label', 'member', 'title', 'due', 'done', 'checklist'];

export function newRule(extra = {}) {
  return {
    id: uid('rule'),
    name: '',
    enabled: true,
    trigger: { type: 'cardAdded', listId: '' },
    conditions: [],
    actions: [],
    createdAt: new Date().toISOString(),
    ...extra,
  };
}

export function newCondition(field = 'label') {
  return { id: uid('cond'), field, op: 'is', value: '' };
}

export function newAction(type = 'addLabel') {
  return { id: uid('act'), type, value: '' };
}

function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function dueValue(spec, today = todayISO()) {
  if (!spec) return null;
  const s = String(spec);
  if (s === 'today') return today;
  if (s === 'tomorrow') return addDays(today, 1);
  const rel = s.match(/^\+(\d+)$/);
  if (rel) return addDays(today, Number(rel[1]));
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return null;
}

function checklistItems(card) {
  const extra = (card.checklists || []).flatMap(c => c.items || []);
  return [...(card.checklist || []), ...extra];
}

export function conditionOk(card, listId, cond, today = todayISO()) {
  if (!cond || !cond.field) return true;
  const v = cond.value;
  const neg = cond.op === 'isNot' || cond.op === 'notContains';
  let hit = false;
  switch (cond.field) {
    case 'list':
      hit = listId === v;
      break;
    case 'label':
      hit = (card.labelIds || []).includes(v);
      break;
    case 'member':
      hit = (card.memberIds || []).includes(v);
      break;
    case 'title':
      hit = String(card.title || '').toLowerCase().includes(String(v || '').toLowerCase());
      break;
    case 'done':
      hit = !!card.done === (v === true || v === 'true');
      break;
    case 'due':
      if (v === 'none') hit = !card.due;
      else if (v === 'has') hit = !!card.due;
      else if (v === 'overdue') hit = !!card.due && card.due < today && !card.done;
      else if (v === 'today') hit = card.due === today;
      else if (v === 'week') hit = !!card.due && card.due >= today && card.due <= addDays(today, 7);
      break;
    case 'checklist':
      if (v === 'complete') hit = checklistItems(card).length > 0 && checklistItems(card).every(x => x.done);
      else if (v === 'has') hit = checklistItems(card).length > 0;
      else if (v === 'none') hit = checklistItems(card).length === 0;
      break;
    default:
      hit = false;
  }
  return neg ? !hit : hit;
}

export function triggerMatches(board, rule, event, today = todayISO()) {
  if (!rule || !rule.enabled) return false;
  const trig = rule.trigger || {};
  if (trig.type !== event.type) return false;
  if (trig.listId && trig.listId !== event.listId) return false;
  const card = event.card;
  if (!card) return false;
  return (rule.conditions || []).every(c => conditionOk(card, event.listId, c, today));
}

function findList(board, id) {
  return (board.lists || []).find(l => l.id === id) || null;
}

function findCardEverywhere(board, cardId) {
  for (const l of board.lists || []) {
    const c = (l.cards || []).find(x => x.id === cardId);
    if (c) return { list: l, card: c };
  }
  return null;
}

function applyAction(board, card, list, action, now, today) {
  if (!action || !action.type) return false;
  switch (action.type) {
    case 'addLabel':
      if (action.value && !(card.labelIds || []).includes(action.value)) card.labelIds = [...(card.labelIds || []), action.value];
      return true;
    case 'removeLabel':
      card.labelIds = (card.labelIds || []).filter(x => x !== action.value);
      return true;
    case 'addMember':
      if (action.value && !(card.memberIds || []).includes(action.value)) card.memberIds = [...(card.memberIds || []), action.value];
      return true;
    case 'moveToList': {
      const dest = findList(board, action.value);
      if (!dest || dest.id === list.id) return false;
      const i = list.cards.findIndex(c => c.id === card.id);
      if (i < 0) return false;
      list.cards.splice(i, 1);
      dest.cards.push(card);
      return true;
    }
    case 'markDone':
      card.done = true;
      card.completedAt = now;
      return true;
    case 'markUndone':
      card.done = false;
      card.completedAt = null;
      return true;
    case 'setDue': {
      if (action.value === 'clear') { card.due = null; return true; }
      const iso = dueValue(action.value, today);
      if (!iso) return false;
      card.due = iso;
      return true;
    }
    case 'addChecklist': {
      if (!action.value) return false;
      card.checklist = [...(card.checklist || []), { id: uid('k'), text: action.value, done: false }];
      return true;
    }
    case 'comment':
      if (!action.value) return false;
      card.comments = [...(card.comments || []), { id: uid('cm'), text: action.value, at: now, by: 'auto' }];
      return true;
    default:
      return false;
  }
}

/** Runs every matching rule for one event. Mutates the board draft, returns log entries. */
export function applyAutomations(board, event, now = new Date().toISOString()) {
  const log = [];
  if (!board || !event || !event.card) return log;
  const rules = (board.automations || []).filter(r => r && r.enabled);
  if (!rules.length) return log;
  const today = now.slice(0, 10);
  rules.forEach((rule) => {
    const found = findCardEverywhere(board, event.card.id);
    if (!found) return;
    const snapshotCard = JSON.parse(JSON.stringify(found.card));
    if (!triggerMatches(board, rule, { ...event, card: snapshotCard, listId: found.list.id }, today)) return;
    const acts = [];
    (rule.actions || []).forEach((action) => {
      const cur = findCardEverywhere(board, event.card.id);
      if (!cur) return;
      if (applyAction(board, cur.card, cur.list, action, now, today)) acts.push({ type: action.type, value: action.value || null });
    });
    if (!acts.length) return;
    const after = findCardEverywhere(board, event.card.id);
    log.push({
      id: uid('al'),
      at: now,
      ruleId: rule.id,
      ruleName: rule.name || '',
      cardId: event.card.id,
      cardTitle: (after && after.card.title) || event.card.title || '',
      trigger: rule.trigger && rule.trigger.type,
      acts,
    });
  });
  if (log.length) board.automationLog = [...log, ...(board.automationLog || [])].slice(0, 200);
  return log;
}

/** Human-readable text for one logged action, used by the UI. */
export function describeAction(board, act, lang) {
  const ar = lang === 'ar';
  const label = (id) => {
    const l = (board.labels || []).find(x => x.id === id);
    return l ? (l.name[lang] || l.name.ar) : id;
  };
  const list = (id) => {
    const l = (board.lists || []).find(x => x.id === id);
    return l ? l.name : id;
  };
  switch (act.type) {
    case 'addLabel': return (ar ? 'أضاف ملصق ' : 'added label ') + label(act.value);
    case 'removeLabel': return (ar ? 'شال ملصق ' : 'removed label ') + label(act.value);
    case 'addMember': return (ar ? 'عيّن عضو' : 'assigned a member');
    case 'moveToList': return (ar ? 'نقل الكارت لـ ' : 'moved the card to ') + list(act.value);
    case 'markDone': return ar ? 'علّم الكارت تم' : 'marked the card complete';
    case 'markUndone': return ar ? 'ألغى الإتمام' : 'reopened the card';
    case 'setDue': return (ar ? 'حدّد الاستحقاق ' : 'set due ') + (act.value === 'clear' ? (ar ? 'بدون' : 'none') : act.value);
    case 'addChecklist': return (ar ? 'أضاف عنصر تشيك ليست: ' : 'added checklist item: ') + act.value;
    case 'comment': return ar ? 'أضاف تعليق' : 'added a comment';
    default: return act.type;
  }
}

export function describeTrigger(type, lang) {
  const ar = lang === 'ar';
  const map = {
    cardAdded: ar ? 'كارت اتضاف' : 'card added',
    cardMoved: ar ? 'كارت اتنقل' : 'card moved',
    cardUpdated: ar ? 'كارت اتعدّل' : 'card updated',
    dueReached: ar ? 'وصل تاريخ الاستحقاق' : 'due date reached',
    checklistComplete: ar ? 'تشيك ليست اكتملت' : 'checklist completed',
  };
  return map[type] || type;
}
