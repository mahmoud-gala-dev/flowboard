import { uid, todayISO } from '../shared/ids.js';

export const BOARD_COLORS = [
  { id: 'indigo', css: 'linear-gradient(135deg,#5b5bd6,#8f5bf0)' },
  { id: 'teal', css: 'linear-gradient(135deg,#0f9b8e,#22c3b0)' },
  { id: 'sunset', css: 'linear-gradient(135deg,#e8603c,#f5a623)' },
  { id: 'rose', css: 'linear-gradient(135deg,#d63a72,#f472b6)' },
  { id: 'slate', css: 'linear-gradient(135deg,#334155,#64748b)' },
  { id: 'forest', css: 'linear-gradient(135deg,#15803d,#4ade80)' },
];

export const LIST_COLORS = ['#8b93a1', '#1f6fd0', '#b26a00', '#12894f', '#d03535', '#5b5bd6', '#0f9b8e'];

export const LABELS = [
  { id: 'lb-urgent', name: { ar: 'عاجل', en: 'Urgent' }, color: '#d03535' },
  { id: 'lb-work', name: { ar: 'شغل', en: 'Work' }, color: '#1f6fd0' },
  { id: 'lb-personal', name: { ar: 'شخصي', en: 'Personal' }, color: '#0f9b8e' },
  { id: 'lb-waiting', name: { ar: 'مستني رد', en: 'Waiting' }, color: '#b26a00' },
  { id: 'lb-idea', name: { ar: 'فكرة', en: 'Idea' }, color: '#5b5bd6' },
];

export const BACKGROUNDS = [
  { id: 'indigo', css: 'linear-gradient(135deg,#5b5bd6,#8f5bf0)' },
  { id: 'teal', css: 'linear-gradient(135deg,#0f9b8e,#22c3b0)' },
  { id: 'sunset', css: 'linear-gradient(135deg,#e8603c,#f5a623)' },
  { id: 'rose', css: 'linear-gradient(135deg,#d63a72,#f472b6)' },
  { id: 'slate', css: 'linear-gradient(135deg,#334155,#64748b)' },
  { id: 'forest', css: 'linear-gradient(135deg,#15803d,#4ade80)' },
  { id: 'ocean', css: 'linear-gradient(160deg,#0079BF,#00A3BF)' },
  { id: 'night', css: 'linear-gradient(160deg,#1D2125,#2C333A)' },
];

export const COVERS = ['#5b5bd6', '#0f9b8e', '#e8603c', '#d63a72', '#15803d', '#334155', '#b26a00'];

export const MEMBERS = [
  { id: 'm-me', name: { ar: 'محمود', en: 'Mahmoud' }, initials: 'م', color: '#0C66E4' },
  { id: 'm-2', name: { ar: 'سارة', en: 'Sara' }, initials: 'س', color: '#AF59E1' },
  { id: 'm-3', name: { ar: 'أحمد', en: 'Ahmed' }, initials: 'أ', color: '#2ABB7F' },
];

export const REMINDERS = [
  { id: 'at', ar: 'وقت الاستحقاق', en: 'At due time' },
  { id: '1h', ar: 'قبل ساعة', en: '1 hour before' },
  { id: '1d', ar: 'قبل يوم', en: '1 day before' },
  { id: '2d', ar: 'قبل يومين', en: '2 days before' },
];

export function newCard(title, extra = {}) {
  return {
    id: uid('c'),
    title: title || '',
    desc: '',
    labelIds: [],
    memberIds: [],
    checklist: [],
    due: null,
    dueComplete: false,
    reminder: null,
    done: false,
    cover: null,
    coverImage: null,
    attachments: [],
    fields: {},
    actions: [],
    createdAt: new Date().toISOString(),
    ...extra,
  };
}

export function newList(name, color) {
  return { id: uid('l'), name: name || '', color: color || LIST_COLORS[0], collapsed: false, cards: [] };
}

export function newBoard(title, desc, colorId) {
  const color = (BOARD_COLORS.find(c => c.id === colorId) || BOARD_COLORS[0]).css;
  return {
    id: uid('b'),
    title: title || '',
    desc: desc || '',
    color,
    starred: false,
    createdAt: new Date().toISOString(),
    labels: LABELS.map(l => ({ ...l })),
    members: MEMBERS.map(m => ({ ...m })),
    customFields: [
      { id: 'cf-effort', name: { ar: 'الجهد', en: 'Effort' }, type: 'text' },
      { id: 'cf-cost', name: { ar: 'التكلفة', en: 'Cost' }, type: 'number' },
      { id: 'cf-stage', name: { ar: 'المرحلة', en: 'Stage' }, type: 'dropdown', options: { ar: ['تخطيط', 'تنفيذ', 'مراجعة'], en: ['Plan', 'Build', 'Review'] } },
      { id: 'cf-review', name: { ar: 'اتعرضت؟', en: 'Reviewed' }, type: 'checkbox' },
      { id: 'cf-date', name: { ar: 'تاريخ المراجعة', en: 'Review date' }, type: 'date' },
    ],
    templates: [],
    rules: { autoDue: false, autoArchive: false },
    lists: [],
    archive: { cards: [], lists: [] },
  };
}

export function seedBoard() {
  const d = (offset) => {
    const dt = new Date(todayISO() + 'T00:00:00');
    dt.setDate(dt.getDate() + offset);
    return dt.toISOString().slice(0, 10);
  };
  const b = newBoard('خطة الأسبوع', 'بورد تجريبي — عدّل فيه أو امسحه زي ما تحب', 'indigo');
  b.starred = true;
  const todo = newList('للتنفيذ', '#8b93a1');
  const doing = newList('شغال عليه', '#1f6fd0');
  const done = newList('خلص', '#12894f');
  todo.cards = [
    newCard('مراجعة تقرير العميل قبل الإرسال', {
      desc: 'أراجع الأرقام والملاحظات، وأبعت نسخة PDF.',
      labelIds: ['lb-work', 'lb-urgent'],
      due: d(0),
      checklist: [
        { id: uid('k'), text: 'مراجعة الأرقام', done: true },
        { id: uid('k'), text: 'تنسيق الجدول', done: false },
        { id: uid('k'), text: 'إرسال نسخة PDF', done: false },
      ],
    }),
    newCard('حجز موعد dentist', { labelIds: ['lb-personal'], due: d(2) }),
    newCard('فكرة: أداة تتبع المصاريف', { labelIds: ['lb-idea'], desc: 'فكرة سريعة أكتبها هنا لحد ما أفضى لها.' }),
  ];
  doing.cards = [
    newCard('تحسين أداء صفحة المشروع', { labelIds: ['lb-work'], cover: '#5b5bd6', due: d(1) }),
  ];
  done.cards = [
    newCard('تسليم التقرير اليومي', { labelIds: ['lb-work'], done: true, due: d(-1) }),
  ];
  b.lists = [todo, doing, done];
  return { version: 1, boards: [b], updatedAt: new Date().toISOString() };
}

export function dueState(card) {
  if (card.done) return 'done';
  if (!card.due) return '';
  const today = todayISO();
  if (card.due < today) return 'overdue';
  if (card.due === today) return 'soon';
  const a = new Date(card.due + 'T00:00:00');
  const b = new Date(today + 'T00:00:00');
  return (a - b) / 86400000 <= 2 ? 'soon' : '';
}

export function labelById(board, id) {
  return (board.labels || []).find(l => l.id === id);
}