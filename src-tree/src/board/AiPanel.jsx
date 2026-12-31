import React, { useState } from 'react';
import { Icon, cls, Modal } from '../shared/ui';
import {
  aiChat, aiReady, aiSettings, PROMPTS, cardContext, boardContext,
  localSummary, localChecklist, parseChecklist, parseBoardSpec, parseCoverSpec, fallbackCoverSpec,
  coverCSS, svgCover, AI_DEFAULTS,
} from '../shared/ai';
import { uid } from '../shared/store';
import { newBoard, newList } from './seed';

const L = (lang, ar, en) => (lang === 'ar' ? ar : en);

/* ------------------------------------------------------------------ settings */
export function AiSettingsModal({ open, onClose, doc, update, lang, toasts }) {
  const cur = aiSettings(doc);
  const [key, setKey] = useState(cur.key);
  const [model, setModel] = useState(cur.model);
  const [baseUrl, setBaseUrl] = useState(cur.baseUrl);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const save = () => {
    update(d => { d.ai = { key: key.trim(), model: model.trim() || AI_DEFAULTS.model, baseUrl: baseUrl.trim() || AI_DEFAULTS.baseUrl }; });
    toasts.push(L(lang, 'اتحفظ مفتاح الـAI', 'AI key saved'));
    onClose();
  };
  const test = async () => {
    setBusy(true); setMsg('');
    try {
      const text = await aiChat({ doc: { ai: { key: key.trim(), model: model.trim() || AI_DEFAULTS.model, baseUrl: baseUrl.trim() || AI_DEFAULTS.baseUrl } }, messages: PROMPTS.test(), maxTokens: 12, temperature: 0 });
      setMsg('✓ ' + text.slice(0, 40));
    } catch (e) {
      setMsg('✗ ' + (e.message === 'no-key' ? L(lang, 'مفيش مفتاح', 'No key yet') : e.message));
    }
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'الذكاء الاصطناعي', 'AI')}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>{L(lang, 'إلغاء', 'Cancel')}</button>
        <button className="btn" onClick={test} disabled={busy || !key.trim()}>{busy ? '…' : L(lang, 'اختبر', 'Test')}</button>
        <button className="btn btn-primary" onClick={save}>{L(lang, 'حفظ', 'Save')}</button>
      </>}>
      <div className="col" style={{ gap: 12, paddingBottom: 12 }}>
        <div className="small muted">{L(lang,
          'المفتاح بيتخزن في المتصفح ده بس، وبيتبعت لخدمة الذكاء الاصطناعي اللي تختارها. أي خدمة متوافقة مع OpenAI تشتغل (OpenAI، Gemini، OpenRouter، Ollama…).',
          'The key is stored in this browser only and sent to the provider you choose. Any OpenAI-compatible service works (OpenAI, Gemini, OpenRouter, Ollama…).')}</div>
        <div className="field"><label className="label">{L(lang, 'المفتاح', 'API key')}</label>
          <input className="input" type="password" value={key} onChange={e => setKey(e.target.value)} placeholder="sk-…" autoComplete="off" /></div>
        <div className="field"><label className="label">{L(lang, 'الموديل', 'Model')}</label>
          <input className="input" value={model} onChange={e => setModel(e.target.value)} placeholder="gpt-4o-mini / gemini-2.0-flash" /></div>
        <div className="field"><label className="label">{L(lang, 'العنوان (base URL)', 'Base URL')}</label>
          <input className="input" value={baseUrl} onChange={e => setBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" /></div>
        {msg && <div className="small">{msg}</div>}
        <div className="tiny muted">{L(lang, 'من غير مفتاح، التلخيص وتوليد التشيك ليست بيشتغلوا محليًا في المتصفح.', 'Without a key, summary and checklist generation fall back to a local, on-device version.')}</div>
      </div>
    </Modal>
  );
}

/* --------------------------------------------------------------- card tools */
export function AiCardTools({ card, board, list, doc, lang, onChange, toasts }) {
  const [busy, setBusy] = useState('');
  const [answer, setAnswer] = useState('');
  const [ask, setAsk] = useState('');
  const ctx = cardContext(card, board, list, lang);
  const ready = aiReady(doc);

  const run = async (kind) => {
    setBusy(kind); setAnswer('');
    try {
      if (kind === 'summary') {
        let text;
        if (ready) text = await aiChat({ doc, messages: PROMPTS.summary(ctx), maxTokens: 320 });
        else text = localSummary(card, lang);
        onChange({ ai: { ...(card.ai || {}), summary: text, at: new Date().toISOString() } }, { log: L(lang, 'لخّص بالـAI', 'AI summary') });
        setAnswer(text);
      } else if (kind === 'desc') {
        if (!ready) throw new Error('no-key');
        const text = await aiChat({ doc, messages: PROMPTS.improveDesc(ctx), maxTokens: 420 });
        onChange({ desc: text }, { log: L(lang, 'حسّن الوصف بالـAI', 'AI description') });
        setAnswer(text);
      } else if (kind === 'checklist') {
        const items = ready
          ? parseChecklist(await aiChat({ doc, messages: PROMPTS.checklist(ctx), maxTokens: 420 }))
          : localChecklist(card, lang);
        const list0 = [...(card.checklist || []), ...items.map(text => ({ id: uid('k'), text, done: false }))];
        onChange({ checklist: list0 }, { log: L(lang, 'ولّد تشيك ليست بالـAI', 'AI checklist') });
        setAnswer(items.join('\n'));
      } else if (kind === 'ask') {
        if (!ask.trim()) return;
        if (!ready) throw new Error('no-key');
        const text = await aiChat({ doc, messages: PROMPTS.askBoard(boardContext(board, lang), ask.trim()), maxTokens: 600 });
        setAnswer(text);
      }
    } catch (e) {
      setAnswer('✗ ' + (e.message === 'no-key' ? L(lang, 'محتاج مفتاح AI من الإعدادات', 'Add an AI key in settings') : e.message));
    }
    setBusy('');
  };

  return (
    <div className="cb-section ai-section">
      <div className="cb-section-head">
        <Icon name="sparkle" size={16} /><span className="grow">{L(lang, 'ذكاء اصطناعي', 'AI')}</span>
        <span className={cls('tiny', ready ? 'text-ok' : 'muted')}>{ready ? L(lang, 'متصل', 'connected') : L(lang, 'محلي', 'local')}</span>
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        <button className="btn btn-sm" disabled={busy === 'summary'} onClick={() => run('summary')}><Icon name="sparkle" size={13} />{L(lang, 'لخّص', 'Summarize')}</button>
        <button className="btn btn-sm" disabled={busy === 'desc' || !ready} onClick={() => run('desc')}><Icon name="edit" size={13} />{L(lang, 'حسّن الوصف', 'Improve description')}</button>
        <button className="btn btn-sm" disabled={busy === 'checklist'} onClick={() => run('checklist')}><Icon name="check" size={13} />{L(lang, 'تشيك ليست', 'Checklist')}</button>
      </div>
      <div className="row" style={{ gap: 6, marginTop: 6 }}>
        <input className="input input-sm grow" placeholder={L(lang, 'اسأل عن البورد…', 'Ask about the board…')} value={ask} onChange={e => setAsk(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') run('ask'); }} disabled={!ready} />
        <button className="btn btn-sm" disabled={!ready || busy === 'ask'} onClick={() => run('ask')}>{L(lang, 'اسأل', 'Ask')}</button>
      </div>
      {(answer || (card.ai && card.ai.summary)) && (
        <div className="ai-out">{answer || card.ai.summary}</div>
      )}
    </div>
  );
}

/* ------------------------------------------------------- board from text */
export function AiBoardFromText({ open, onClose, doc, update, lang, toasts, onOpenBoard }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const make = async () => {
    if (!text.trim()) return;
    setBusy(true); setErr('');
    try {
      let spec = null;
      if (aiReady(doc)) spec = parseBoardSpec(await aiChat({ doc, messages: PROMPTS.boardFromText(text), maxTokens: 900, temperature: 0.3 }), lang);
      if (!spec) {
        const lines = text.split('\n').map(s => s.trim()).filter(Boolean);
        const lists = [];
        lines.forEach(line => {
          if (/^#+\s|^[-*]\s*[^:]+:$/.test(line)) lists.push({ name: line.replace(/^#+\s*/, '').replace(/:$/, ''), cards: [] });
          else if (lists.length) lists[lists.length - 1].cards.push({ title: line.replace(/^[-*•]\s*/, ''), desc: '' });
          else lists.push({ name: L(lang, 'قايمة', 'List'), cards: [{ title: line.replace(/^[-*•]\s*/, ''), desc: '' }] });
        });
        spec = { title: text.split('\n')[0].slice(0, 60) || L(lang, 'بورد من نص', 'Board from text'), lists: lists.slice(0, 6) };
        if (!aiReady(doc)) setErr(L(lang, 'اتعمل محليًا من سطور النص (من غير مفتاح).', 'Built locally from your lines (no key).'));
      }
      const b = newBoard(spec.title, '', 'grad-blue');
      b.lists = spec.lists.map((l, i) => {
        const nl = newList(l.name, ['#8b93a1', '#1f6fd0', '#12894f', '#b26a00', '#5b5bd6'][i % 5]);
        nl.cards = l.cards.map(c => ({ ...newCardLike(c.title, c.desc) }));
        return nl;
      });
      update(d => { d.boards.unshift(b); });
      toasts.push(L(lang, 'اتعمل بورد من النص', 'Board created from text'));
      onClose();
      if (onOpenBoard) onOpenBoard(b.id);
    } catch (e) {
      setErr(e.message === 'no-key' ? L(lang, 'محتاج مفتاح AI', 'Add an AI key') : e.message);
    }
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'بورد من نص', 'Board from text')} size="modal-lg"
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>{L(lang, 'إلغاء', 'Cancel')}</button>
        <button className="btn btn-primary" disabled={busy || !text.trim()} onClick={make}>{busy ? '…' : L(lang, 'اعمل البورد', 'Create board')}</button>
      </>}>
      <div className="col" style={{ gap: 10, paddingBottom: 12 }}>
        <div className="small muted">{L(lang, 'الصق أي نص: خطة، إيميل، ملاحظات اجتماع — ويتحول لبورد بقوايم وكروت.', 'Paste any text: a plan, an email, meeting notes — it becomes a board with lists and cards.')}</div>
        <textarea className="textarea" rows={10} value={text} onChange={e => setText(e.target.value)} placeholder={L(lang, 'مثال:\n# للأسبوع الجاي\n- مراجعة التقرير\n- اجتماع الفريق\n# بعد كده\n- تسليم المشروع', 'e.g.\n# Next week\n- Review the report\n- Team meeting')} />
        {err && <div className="tiny">{err}</div>}
      </div>
    </Modal>
  );
}

function newCardLike(title, desc) {
  return { id: uid('c'), title: title || '', desc: desc || '', labelIds: [], memberIds: [], checklist: [], checklists: [], attachments: [], comments: [], actions: [], fields: {}, stickers: [], createdAt: new Date().toISOString() };
}

/* ------------------------------------------------------------ ask the board */
export function AskBoardModal({ open, onClose, doc, board, lang }) {
  const [q, setQ] = useState('');
  const [a, setA] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!q.trim()) return;
    setBusy(true); setA('');
    try {
      if (!aiReady(doc)) throw new Error('no-key');
      setA(await aiChat({ doc, messages: PROMPTS.askBoard(boardContext(board, lang), q.trim()), maxTokens: 700 }));
    } catch (e) {
      setA('✗ ' + (e.message === 'no-key' ? L(lang, 'محتاج مفتاح AI من الإعدادات', 'Add an AI key in settings') : e.message));
    }
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'اسأل البورد', 'Ask the board')}>
      <div className="col" style={{ gap: 10, paddingBottom: 12 }}>
        <div className="row" style={{ gap: 8 }}>
          <input className="input grow" autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') go(); }}
            placeholder={L(lang, 'إيه المتأخر؟ مين مشغول أكتر؟', 'What is late? Who is busiest?')} />
          <button className="btn btn-primary" disabled={busy} onClick={go}>{busy ? '…' : L(lang, 'اسأل', 'Ask')}</button>
        </div>
        {a && <div className="ai-out">{a}</div>}
      </div>
    </Modal>
  );
}

/* ----------------------------------------------------------- AI cover/背景 */
export function AiCoverModal({ open, onClose, doc, lang, onApply, toasts }) {
  const [prompt, setPrompt] = useState('');
  const [spec, setSpec] = useState(null);
  const [busy, setBusy] = useState(false);
  const gen = async () => {
    if (!prompt.trim()) return;
    setBusy(true);
    try {
      let s = null;
      if (aiReady(doc)) s = parseCoverSpec(await aiChat({ doc, messages: PROMPTS.cover(prompt), maxTokens: 200, temperature: 0.8 }));
      setSpec(s || fallbackCoverSpec(prompt));
    } catch (e) {
      setSpec(fallbackCoverSpec(prompt));
    }
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={onClose} title={L(lang, 'غلاف/خلفية بالـAI', 'AI cover/background')}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>{L(lang, 'إلغاء', 'Cancel')}</button>
        <button className="btn btn-primary" disabled={!spec} onClick={() => { onApply(spec); onClose(); }}>{L(lang, 'طبّق', 'Apply')}</button>
      </>}>
      <div className="col" style={{ gap: 12, paddingBottom: 12 }}>
        <div className="row" style={{ gap: 8 }}>
          <input className="input grow" autoFocus value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') gen(); }}
            placeholder={L(lang, 'وصف المزاج: بحر هادي، غروب، شغل جاد…', 'Describe the mood: calm sea, sunset, serious work…')} />
          <button className="btn" disabled={busy} onClick={gen}>{busy ? '…' : L(lang, 'ولّد', 'Generate')}</button>
        </div>
        {spec && (
          <>
            <div className="ai-cover-preview" style={{ background: coverCSS(spec) }}>
              <span>{spec.emoji}</span>
            </div>
            <div className="tiny muted">{spec.colors.join(' → ')} · {spec.pattern}</div>
            <button className="btn btn-sm" onClick={() => setSpec(fallbackCoverSpec(prompt + Math.random()))}>{L(lang, 'شكل تاني', 'Another one')}</button>
          </>
        )}
      </div>
    </Modal>
  );
}

export function aiBoardBackground(spec) {
  return svgCover(spec, 1400, 875);
}
