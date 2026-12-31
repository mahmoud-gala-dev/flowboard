import { newBoard, newList, newCard, LABELS } from './seed.js';
import { uid } from '../shared/ids.js';

const card = (title, extra = {}) => newCard(title, extra);

/* Trello-style built-in board templates. Each returns a fresh board. */
export const BUILTIN_TEMPLATES = [
  {
    id: 'tpl-week',
    name: { ar: 'خطة الأسبوع', en: 'Weekly plan' },
    desc: { ar: 'قوايم للتنفيذ/شغال/خلص مع كروت جاهزة.', en: 'To do / Doing / Done with starter cards.' },
    background: 'grad-blue',
    lists: (ar) => [
      { name: ar ? 'للتنفيذ' : 'To do', cards: [ar ? 'مراجعة أهداف الأسبوع' : 'Review the week goals', ar ? 'تحديد أول 3 مهام' : 'Pick the top 3 tasks'] },
      { name: ar ? 'شغال عليه' : 'Doing', cards: [ar ? 'أهم مهمة واحدة' : 'One thing at a time'] },
      { name: ar ? 'خلص' : 'Done', cards: [] },
    ],
  },
  {
    id: 'tpl-project',
    name: { ar: 'بورد مشروع', en: 'Project board' },
    desc: { ar: 'من الفكرة للتسليم: أفكار، تخطيط، تنفيذ، مراجعة، تسليم.', en: 'Idea to delivery: backlog, plan, build, review, ship.' },
    background: 'grad-purple',
    lists: (ar) => [
      { name: ar ? 'أفكار' : 'Backlog', cards: [ar ? 'اكتب فكرة المشروع' : 'Write the project idea'] },
      { name: ar ? 'تخطيط' : 'Plan', cards: [ar ? 'حدّد النطاق' : 'Set the scope', ar ? 'اكتب الخطوات' : 'List the steps'] },
      { name: ar ? 'تنفيذ' : 'Build', cards: [] },
      { name: ar ? 'مراجعة' : 'Review', cards: [] },
      { name: ar ? 'تسليم' : 'Shipped', cards: [] },
    ],
  },
  {
    id: 'tpl-travel',
    name: { ar: 'رحلة', en: 'Trip planner' },
    desc: { ar: 'حجوزات، أماكن، شنطة، ومصاريف.', en: 'Bookings, places, packing and budget.' },
    background: 'photo-beach',
    lists: (ar) => [
      { name: ar ? 'قبل السفر' : 'Before', cards: [ar ? 'حجز الطيران' : 'Book flights', ar ? 'حجز الفندق' : 'Book the hotel'] },
      { name: ar ? 'أماكن نزورها' : 'Places', cards: [ar ? 'اكتب 3 أماكن' : 'Add 3 places'] },
      { name: ar ? 'الشنطة' : 'Packing', cards: [ar ? 'شنطة اليد' : 'Carry-on'] },
      { name: ar ? 'خلص' : 'Done', cards: [] },
    ],
  },
  {
    id: 'tpl-content',
    name: { ar: 'خطة محتوى', en: 'Content calendar' },
    desc: { ar: 'أفكار، كتابة، مراجعة، نشر.', en: 'Ideas, draft, review, publish.' },
    background: 'grad-teal',
    lists: (ar) => [
      { name: ar ? 'أفكار' : 'Ideas', cards: [ar ? '5 أفكار بوستات' : 'Five post ideas'] },
      { name: ar ? 'كتابة' : 'Draft', cards: [] },
      { name: ar ? 'مراجعة' : 'Review', cards: [] },
      { name: ar ? 'نُشر' : 'Published', cards: [] },
    ],
  },
  {
    id: 'tpl-habits',
    name: { ar: 'عادات يومية', en: 'Daily habits' },
    desc: { ar: 'عادات الصبح والليل ومتابعة الأسبوع.', en: 'Morning, evening and a weekly review.' },
    background: 'grad-orange',
    lists: (ar) => [
      { name: ar ? 'الصبح' : 'Morning', cards: [ar ? 'مياه + 10 دقايق حركة' : 'Water + 10 minutes of movement'] },
      { name: ar ? 'بالليل' : 'Evening', cards: [ar ? 'مراجعة اليوم' : 'Review the day'] },
      { name: ar ? 'مرة في الأسبوع' : 'Weekly', cards: [ar ? 'مراجعة الأسبوع' : 'Weekly review'] },
    ],
  },
  {
    id: 'tpl-blank',
    name: { ar: 'بورد فاضي', en: 'Blank board' },
    desc: { ar: 'قايمة واحدة تبدأ بيها.', en: 'One list to start from.' },
    background: 'grad-blue',
    lists: (ar) => [{ name: ar ? 'للتنفيذ' : 'To do', cards: [] }],
  },
];

export function boardFromTemplate(tplId, lang) {
  const ar = lang !== 'en';
  const tpl = BUILTIN_TEMPLATES.find(t => t.id === tplId) || BUILTIN_TEMPLATES[BUILTIN_TEMPLATES.length - 1];
  const b = newBoard(tpl.name[ar ? 'ar' : 'en'], tpl.desc[ar ? 'ar' : 'en'], tpl.background);
  b.labels = LABELS.map(l => ({ ...l }));
  b.lists = tpl.lists(ar).map((l, i) => {
    const list = newList(l.name, ['#8b93a1', '#1f6fd0', '#12894f', '#b26a00', '#5b5bd6'][i % 5]);
    list.cards = (l.cards || []).map(t => card(t));
    return list;
  });
  b.id = uid('b');
  b.fromTemplate = tpl.id;
  return b;
}
