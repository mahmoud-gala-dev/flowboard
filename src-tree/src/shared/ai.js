/* AI helpers. Any OpenAI-compatible endpoint works; the key stays in this browser only.
   The pure builders/parsers are exported so `node --test` covers them without a browser. */

export const AI_DEFAULTS = { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', key: '' };

export function aiSettings(doc) {
  const s = (doc && doc.ai) || {};
  return {
    baseUrl: (s.baseUrl || AI_DEFAULTS.baseUrl).trim(),
    model: (s.model || AI_DEFAULTS.model).trim(),
    key: String(s.key || ''),
  };
}

export function aiReady(doc) {
  return !!aiSettings(doc).key.trim();
}

export function aiEndpoint(baseUrl) {
  const base = String(baseUrl || AI_DEFAULTS.baseUrl).trim().replace(/\/+$/, '');
  return base + '/chat/completions';
}

/** One chat round-trip. Throws Error('no-key' | 'HTTP ...' | 'empty'). */
export async function aiChat({ doc, messages, temperature = 0.4, maxTokens = 700, fetchImpl }) {
  const s = aiSettings(doc);
  if (!s.key.trim()) throw new Error('no-key');
  const f = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  if (!f) throw new Error('no-fetch');
  const res = await f(aiEndpoint(s.baseUrl), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.key.trim() },
    body: JSON.stringify({ model: s.model, messages, temperature, max_tokens: maxTokens }),
  });
  if (!res.ok) {
    let msg = '';
    try {
      const j = await res.json();
      msg = (j && j.error && j.error.message) || JSON.stringify(j).slice(0, 200);
    } catch (e) {
      try { msg = String(await res.text()).slice(0, 200); } catch (e2) {}
    }
    throw new Error('HTTP ' + res.status + (msg ? ': ' + msg : ''));
  }
  const data = await res.json();
  const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!text) throw new Error('empty');
  return String(text).trim();
}

/* ------------------------------------------------------------------ context */
export function cardContext(card, board, list, lang = 'ar') {
  const items = [...(card.checklist || []), ...((card.checklists || []).flatMap(cl => cl.items || []))];
  const labels = (card.labelIds || []).map(id => ((board.labels || []).find(l => l.id === id) || {}).name || null)
    .filter(Boolean).map(n => n[lang] || n.ar).join(', ');
  const members = (card.memberIds || []).map(id => ((board.members || []).find(m => m.id === id) || {}).name || null)
    .filter(Boolean).map(n => n[lang] || n.ar).join(', ');
  return [
    'العنوان: ' + (card.title || ''),
    list ? 'القايمة: ' + list.name : '',
    board ? 'البورد: ' + board.title : '',
    card.desc ? 'الوصف: ' + card.desc : '',
    labels ? 'الملصقات: ' + labels : '',
    members ? 'المسؤولين: ' + members : '',
    card.due ? 'الاستحقاق: ' + card.due : '',
    card.start ? 'البداية: ' + card.start : '',
    items.length ? 'التشيك ليست: ' + items.map(i => (i.done ? '[x] ' : '[ ] ') + i.text).join(' | ') : '',
    (card.comments || []).length ? 'التعليقات: ' + card.comments.map(c => c.text).join(' | ') : '',
    card.fields && Object.keys(card.fields).length ? 'حقول: ' + JSON.stringify(card.fields) : '',
  ].filter(Boolean).join('\n');
}

export function boardContext(board, lang = 'ar') {
  const lines = (board.lists || []).map(l => {
    const cards = (l.cards || []).slice(0, 40).map(c => {
      const items = [...(c.checklist || []), ...((c.checklists || []).flatMap(cl => cl.items || []))];
      return '  - ' + (c.title || '') + (c.done ? ' (تم)' : '') + (c.due ? ' [استحقاق ' + c.due + ']' : '')
        + (items.length ? ' (' + items.filter(i => i.done).length + '/' + items.length + ')' : '');
    });
    return l.name + ':\n' + (cards.join('\n') || '  (فاضي)');
  });
  return 'البورد: ' + board.title + (board.desc ? ' — ' + board.desc : '') + '\n' + lines.join('\n');
}

const SYS = 'أنت مساعد داخل أداة بوردات شخصية. اكتب بالعربية الواضحة المختصرة، بدون مقدمات ولا شرح لما ستفعله.';

export const PROMPTS = {
  summary: (ctx) => [
    { role: 'system', content: SYS },
    { role: 'user', content: 'لخّص الكارت التالي في ٣ نقاط قصيرة جدًا (سطر لكل نقطة) تبيّن المطلوب وحالته:\n\n' + ctx },
  ],
  improveDesc: (ctx) => [
    { role: 'system', content: SYS },
    { role: 'user', content: 'أعد كتابة وصف الكارت التالي بشكل أوضح وأقوى، في ٣ إلى ٥ أسطر، بصيغة المهمة المطلوبة (بدون حشو):\n\n' + ctx },
  ],
  checklist: (ctx) => [
    { role: 'system', content: SYS },
    { role: 'user', content: 'اقترح تشيك ليست عملي للكارت التالي. سطر واحد لكل بند، بدون ترقيم ولا شرح ولا عنوان:\n\n' + ctx },
  ],
  askBoard: (boardCtx, question) => [
    { role: 'system', content: SYS },
    { role: 'user', content: 'هذا محتوى البورد:\n' + boardCtx + '\n\nالسؤال: ' + question + '\n\nأجب في حدود ما في البورد، واذكر أسماء الكروت التي استندت إليها.' },
  ],
  boardFromText: (text) => [
    { role: 'system', content: 'أنت تحوّل نصًا إلى بورد. أرجع JSON فقط بدون أي كلام آخر.' },
    { role: 'user', content: 'حوّل النص التالي إلى بورد. الشكل المطلوب:\n{"title":"...","lists":[{"name":"...","cards":[{"title":"...","desc":"..."}]}]}\n٣ إلى ٥ قوايم، وكل قايمة من ٢ إلى ٦ كروت، والعناوين قصيرة.\n\nالنص:\n' + text },
  ],
  cover: (prompt) => [
    { role: 'system', content: 'أرجع JSON فقط.' },
    { role: 'user', content: 'اختر لوحة ألوان ونمط لغلاف كارت يعبّر عن: "' + prompt + '". الشكل:\n{"colors":["#RRGGBB","#RRGGBB"],"pattern":"stripes|dots|waves|grid|none","emoji":"رمز واحد"}\nلازم لونان صالحان ومتباينان.' },
  ],
  test: () => [
    { role: 'system', content: SYS },
    { role: 'user', content: 'اكتب كلمة واحدة: تمام' },
  ],
};

/* ------------------------------------------------------------- local fallback */
const STOP = ['في', 'من', 'على', 'عن', 'إلى', 'الى', 'مع', 'ثم', 'و', 'أو', 'او', 'the', 'a', 'an', 'to', 'of', 'and', 'for'];

export function localSummary(card, lang = 'ar') {
  const items = [...(card.checklist || []), ...((card.checklists || []).flatMap(cl => cl.items || []))];
  const done = items.filter(i => i.done).length;
  const bits = [];
  bits.push((lang === 'ar' ? 'المطلوب: ' : 'Task: ') + (card.title || '—'));
  if (card.desc) {
    const first = String(card.desc).split(/[.\n،]/).map(s => s.trim()).filter(Boolean).slice(0, 2).join('. ');
    if (first) bits.push((lang === 'ar' ? 'التفاصيل: ' : 'Details: ') + first);
  }
  if (items.length) bits.push((lang === 'ar' ? 'التقدم: ' : 'Progress: ') + done + '/' + items.length);
  if (card.due) bits.push((lang === 'ar' ? 'الاستحقاق: ' : 'Due: ') + card.due);
  if (card.done) bits.push(lang === 'ar' ? 'الحالة: تم' : 'Status: done');
  return bits.join('\n');
}

export function localChecklist(card, lang = 'ar') {
  const title = String(card.title || '').replace(/[؟?!.]+$/g, '');
  const parts = title.split(/\s*(?:,|،|\+|\/|&|\bو\b)\s*/).map(s => s.trim()).filter(s => s.length > 1);
  const base = parts.length ? parts : [title || (lang === 'ar' ? 'المهمة' : 'The task')];
  const verbs = lang === 'ar' ? ['حدد المطلوب: ', 'نفّذ: ', 'راجع: ', 'سلّم: '] : ['Clarify: ', 'Do: ', 'Review: ', 'Deliver: '];
  return base.slice(0, 4).map((b, i) => verbs[i % verbs.length] + b);
}

/** Accepts a bulleted/numbered model answer and returns clean item strings. */
export function parseChecklist(text) {
  return String(text || '')
    .split('\n')
    .map(l => l.replace(/^\s*(?:[-*•–]|\d+[.)])\s*/, '').trim())
    .filter(l => l && !/^```/.test(l) && l.length <= 220);
}

/** Pulls the first JSON object out of a model answer; returns null when there is none. */
export function extractJSON(text) {
  const raw = String(text || '');
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fence ? fence[1] : raw;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(body.slice(start, end + 1)); } catch (e) { return null; }
}

export function parseBoardSpec(text, lang = 'ar') {
  const j = extractJSON(text);
  if (!j || !Array.isArray(j.lists)) return null;
  const lists = j.lists
    .filter(l => l && (l.name || l.title))
    .slice(0, 8)
    .map(l => ({
      name: String(l.name || l.title).slice(0, 60),
      cards: (Array.isArray(l.cards) ? l.cards : []).slice(0, 30).map(c => ({
        title: String((c && (c.title || c.name)) || '').slice(0, 140),
        desc: String((c && c.desc) || '').slice(0, 600),
      })).filter(c => c.title),
    }))
    .filter(l => l.cards.length || l.name);
  if (!lists.length) return null;
  return { title: String(j.title || (lang === 'ar' ? 'بورد من نص' : 'Board from text')).slice(0, 80), lists };
}

/* ------------------------------------------------------------ AI cover/background */
const PATTERNS = ['stripes', 'dots', 'waves', 'grid', 'none'];

function hashInt(str) {
  let h = 0;
  for (let i = 0; i < String(str).length; i++) h = (h * 31 + String(str).charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function fallbackCoverSpec(prompt) {
  const h = hashInt(prompt || 'flow');
  const hue = h % 360;
  const c1 = 'hsl(' + hue + ' 62% 52%)';
  const c2 = 'hsl(' + ((hue + 40) % 360) + ' 58% 34%)';
  return { colors: [c1, c2], pattern: PATTERNS[h % PATTERNS.length], emoji: '✨' };
}

export function parseCoverSpec(text) {
  const j = extractJSON(text);
  if (!j || !Array.isArray(j.colors) || j.colors.length < 2) return null;
  const colors = j.colors.filter(c => /^#?[0-9a-f]{6}$/i.test(String(c).replace(/^#/, ''))).slice(0, 2)
    .map(c => '#' + String(c).replace(/^#/, ''));
  if (colors.length < 2) return null;
  return {
    colors,
    pattern: PATTERNS.includes(j.pattern) ? j.pattern : 'none',
    emoji: String(j.emoji || '').slice(0, 4),
  };
}

export function coverCSS(spec) {
  const [a, b] = (spec && spec.colors) || fallbackCoverSpec('flow').colors;
  const p = (spec && spec.pattern) || 'none';
  const layers = {
    stripes: 'repeating-linear-gradient(45deg, rgba(255,255,255,.16) 0 10px, transparent 10px 22px)',
    dots: 'radial-gradient(rgba(255,255,255,.28) 1.5px, transparent 1.6px)',
    waves: 'repeating-radial-gradient(circle at 20% 120%, rgba(255,255,255,.14) 0 14px, transparent 14px 30px)',
    grid: 'linear-gradient(rgba(255,255,255,.14) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.14) 1px, transparent 1px)',
    none: 'none',
  }[p] || 'none';
  const sizes = { dots: '18px 18px', grid: '22px 22px' }[p] || 'auto';
  const head = layers === 'none' ? 'none' : layers;
  return (head === 'none' ? '' : head + ', ') + 'linear-gradient(135deg, ' + a + ', ' + b + ')';
}

export function coverSpecText(spec) {
  if (!spec) return '';
  return (spec.emoji ? spec.emoji + ' ' : '') + spec.colors.join(' → ');
}

/** A self-contained SVG image (data URL) for an AI-picked palette/pattern — no image API needed. */
export function svgCover(spec, w = 1400, h = 875) {
  const s = spec || fallbackCoverSpec('flow');
  const [a, b] = s.colors;
  const pat = {
    stripes: '<pattern id="p" width="24" height="24" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><rect width="10" height="24" fill="rgba(255,255,255,.14)"/></pattern>',
    dots: '<pattern id="p" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.4" fill="rgba(255,255,255,.22)"/></pattern>',
    waves: '<pattern id="p" width="60" height="40" patternUnits="userSpaceOnUse"><path d="M0 30 Q15 10 30 30 T60 30" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="3"/></pattern>',
    grid: '<pattern id="p" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0V34" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="1.6"/></pattern>',
    none: '',
  }[s.pattern] || '';
  const emoji = s.emoji ? '<text x="50%" y="52%" font-size="150" text-anchor="middle" dominant-baseline="middle" opacity=".92">' + s.emoji + '</text>' : '';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">'
    + '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>' + pat + '</defs>'
    + '<rect width="' + w + '" height="' + h + '" fill="url(#g)"/>'
    + (pat ? '<rect width="' + w + '" height="' + h + '" fill="url(#p)"/>' : '')
    + emoji + '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
