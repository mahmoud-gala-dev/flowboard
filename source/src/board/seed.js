import { uid, todayISO } from '../shared/ids.js';
import { DEFAULT_BACKGROUND, TRELLO_COVER_COLORS } from './backgrounds.js';

export const LIST_COLORS = ['#8b93a1', '#1f6fd0', '#b26a00', '#12894f', '#d03535', '#5b5bd6', '#0f9b8e'];

export const LABELS = [
  { id: 'lb-urgent', name: { ar: 'عاجل', en: 'Urgent' }, color: '#d03535' },
  { id: 'lb-work', name: { ar: 'شغل', en: 'Work' }, color: '#1f6fd0' },
  { id: 'lb-personal', name: { ar: 'شخصي', en: 'Personal' }, color: '#0f9b8e' },
  { id: 'lb-waiting', name: { ar: 'مستني رد', en: 'Waiting' }, color: '#b26a00' },
  { id: 'lb-idea', name: { ar: 'فكرة', en: 'Idea' }, color: '#5b5bd6' },
];

export const BACKGROUNDS = ['grad-blue', 'grad-teal', 'grad-purple', 'grad-orange', 'photo-mountains', 'photo-beach', 'photo-forest', 'photo-city'];

/* Trello's ten card-cover colours. */
export const COVERS = TRELLO_COVER_COLORS.map(c => c.hex);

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

export const DEFAULT_TASK_TYPES = [
  { id: 'tt-task', name: { ar: 'مهمة', en: 'Task' }, color: '#579DFF', icon: 'list' },
  { id: 'tt-bug', name: { ar: 'خطأ', en: 'Bug' }, color: '#F87168', icon: 'alert' },
  { id: 'tt-story', name: { ar: 'قصة', en: 'Story' }, color: '#4BCE97', icon: 'flag' },
];

export function newCard(title, extra = {}) {
  return {
    id: uid('c'),
    title: title || '',
    desc: '',
    labelIds: [],
    memberIds: [],
    checklist: [],
    start: null,
    due: null,
    dueTime: null,
    dueComplete: false,
    reminder: null,
    checklists: [],
    done: false,
    completedAt: null,
    cover: null,
    coverImage: null,
    coverSize: 'half',
    attachments: [],
    fields: {},
    actions: [],
    votes: [],
    mirrors: [],
    stickers: [],
    points: null,
    location: null,
    embed: null,
    typeId: null,
    sprintId: null,
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    ...extra,
  };
}

export function newList(name, color) {
  return { id: uid('l'), name: name || '', color: color || LIST_COLORS[0], collapsed: false, cards: [] };
}

export function newBoard(title, desc, backgroundId) {
  return {
    id: uid('b'),
    title: title || '',
    desc: desc || '',
    background: backgroundId || DEFAULT_BACKGROUND,
    backgroundText: null,
    backgroundTile: false,
    backgroundImage: null,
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
    taskTypes: [
      { id: 'tt-task', name: { ar: 'مهمة', en: 'Task' }, color: '#579DFF', icon: 'list' },
      { id: 'tt-bug', name: { ar: 'خطأ', en: 'Bug' }, color: '#F87168', icon: 'alert' },
      { id: 'tt-story', name: { ar: 'قصة', en: 'Story' }, color: '#4BCE97', icon: 'flag' },
    ],
    sprints: [],
    workload: { capacity: 10 },
    rules: { autoDue: false, autoArchive: false },
    lists: [],
    archive: { cards: [], lists: [] },
  };
}

export function seedBoard(lang = 'ar') {
  const ar = lang !== 'en';
  const d = (offset) => {
    const dt = new Date(todayISO() + 'T00:00:00');
    dt.setDate(dt.getDate() + offset);
    return dt.toISOString().slice(0, 10);
  };
  const b = newBoard(ar ? 'خطة الأسبوع' : 'My week', ar ? 'بورد تجريبي — عدّل فيه أو امسحه زي ما تحب' : 'A sample board — edit it or delete it freely', 'grad-blue');
  b.starred = true;
  const todo = newList(ar ? 'للتنفيذ' : 'To do', '#8b93a1');
  const doing = newList(ar ? 'شغال عليه' : 'Doing', '#1f6fd0');
  const done = newList(ar ? 'خلص' : 'Done', '#12894f');
  todo.cards = [
    newCard(ar ? 'مراجعة تقرير العميل قبل الإرسال' : 'Review the client report before sending', {
      desc: ar ? 'أراجع الأرقام والملاحظات، وأبعت نسخة PDF.' : 'Check the numbers and notes, then send a PDF.',
      labelIds: ['lb-work', 'lb-urgent'],
      start: d(-2),
      due: d(0),
      checklist: [
        { id: uid('k'), text: ar ? 'مراجعة الأرقام' : 'Check the numbers', done: true },
        { id: uid('k'), text: ar ? 'تنسيق الجدول' : 'Format the table', done: false },
        { id: uid('k'), text: ar ? 'إرسال نسخة PDF' : 'Send the PDF', done: false },
      ],
    }),
    newCard(ar ? 'حجز موعد dentist' : 'Book a dentist appointment', { labelIds: ['lb-personal'], start: d(0), due: d(2) }),
    newCard(ar ? 'فكرة: أداة تتبع المصاريف' : 'Idea: an expense tracker', { labelIds: ['lb-idea'], desc: ar ? 'فكرة سريعة أكتبها هنا لحد ما أفضى لها.' : 'A quick idea to keep until there is time.' }),
  ];
  doing.cards = [
    newCard(ar ? 'تحسين أداء صفحة المشروع' : 'Speed up the project page', { labelIds: ['lb-work'], cover: '#C377E0', start: d(-1), due: d(4) }),
  ];
  done.cards = [
    newCard(ar ? 'تسليم التقرير اليومي' : 'Send the daily report', { labelIds: ['lb-work'], done: true, completedAt: new Date().toISOString(), due: d(-1) }),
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