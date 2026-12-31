/* Real reminders: work out when a card's reminder is due and fire a browser notification. */
import { todayISO } from './ids.js';

export const REMINDER_OFFSETS = [
  { id: 'at', hours: 0 },
  { id: '1h', hours: 1 },
  { id: '1d', hours: 24 },
  { id: '2d', hours: 48 },
];

export function dueDateTime(card) {
  if (!card || !card.due) return null;
  const time = /^\d{2}:\d{2}$/.test(String(card.dueTime || '')) ? card.dueTime : '09:00';
  const d = new Date(card.due + 'T' + time + ':00');
  return isNaN(d.getTime()) ? null : d;
}

/** Accepts both the old string reminder ('1h') and the new object form. */
export function normalizeReminder(reminder) {
  if (!reminder) return null;
  if (typeof reminder === 'string') return { kind: 'offset', offset: reminder };
  if (typeof reminder === 'object') {
    if (reminder.kind === 'at' && reminder.at) return { kind: 'at', at: reminder.at };
    if (reminder.offset) return { kind: 'offset', offset: reminder.offset };
  }
  return null;
}

export function reminderAt(card) {
  const rem = normalizeReminder(card && card.reminder);
  if (!rem) return null;
  if (rem.kind === 'at') {
    const d = new Date(rem.at);
    return isNaN(d.getTime()) ? null : d;
  }
  const base = dueDateTime(card);
  if (!base) return null;
  const off = REMINDER_OFFSETS.find(o => o.id === rem.offset) || REMINDER_OFFSETS[0];
  return new Date(base.getTime() - off.hours * 3600000);
}

export function reminderKey(card) {
  const rem = normalizeReminder(card && card.reminder);
  if (!rem) return null;
  const at = reminderAt(card);
  if (!at) return null;
  return card.id + ':' + (rem.kind === 'at' ? rem.at : rem.offset) + ':' + at.toISOString().slice(0, 16);
}

/** Cards whose reminder is due (or overdue within the grace window) and not fired yet. */
export function collectDueReminders(boards, now = new Date(), fired = new Set(), graceMinutes = 60 * 24 * 7) {
  const out = [];
  (boards || []).filter(b => !b.closed).forEach((b) => {
    (b.lists || []).forEach((l) => {
      (l.cards || []).forEach((c) => {
        if (c.done) return;
        const at = reminderAt(c);
        if (!at) return;
        const key = reminderKey(c);
        if (!key || fired.has(key)) return;
        if (at.getTime() > now.getTime()) return;
        if (now.getTime() - at.getTime() > graceMinutes * 60000) return;
        out.push({ key, at, card: c, list: l, board: b });
      });
    });
  });
  return out;
}

/** Cards whose due date is today, used by the once-a-day automation trigger. */
export function dueTodayCards(boards, today = todayISO()) {
  const out = [];
  (boards || []).filter(b => !b.closed).forEach((b) => {
    (b.lists || []).forEach((l) => {
      (l.cards || []).forEach((c) => {
        if (c.due === today && !c.done) out.push({ board: b, list: l, card: c });
      });
    });
  });
  return out;
}

export function notificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function notificationPermission() {
  try { return notificationSupported() ? Notification.permission : 'unsupported'; } catch (e) { return 'unsupported'; }
}

export async function askNotificationPermission() {
  if (!notificationSupported()) return 'unsupported';
  try { return await Notification.requestPermission(); } catch (e) { return 'denied'; }
}

export async function fireNotification(title, body, tag) {
  if (notificationPermission() !== 'granted') return false;
  try {
    if (navigator.serviceWorker) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, { body, tag, icon: './icons/icon-192.png', badge: './icons/icon-192.png' });
        return true;
      }
    }
    const n = new Notification(title, { body, tag, icon: './icons/icon-192.png' });
    setTimeout(() => { try { n.close(); } catch (e) {} }, 12000);
    return true;
  } catch (e) {
    return false;
  }
}

export function fmtReminder(reminder, lang) {
  const rem = normalizeReminder(reminder);
  if (!rem) return '';
  if (rem.kind === 'at') {
    const d = new Date(rem.at);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
  }
  const map = { at: ['وقت الاستحقاق', 'At due time'], '1h': ['قبل ساعة', '1 hour before'], '1d': ['قبل يوم', '1 day before'], '2d': ['قبل يومين', '2 days before'] };
  const hit = map[rem.offset] || [rem.offset, rem.offset];
  return lang === 'ar' ? hit[0] : hit[1];
}
