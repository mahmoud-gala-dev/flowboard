/* Calendar / Timeline / Dashboard views — Trello's three board views, on Flowboard data. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, cls } from '../shared/ui';
import { fmtDate } from '../shared/store';
import { dueState } from './seed';

import {
  isoOf, parseISO, addDays, diffDays, todayISOv, isDone, cardSpan, cardsByDay,
  listCounts, labelCounts, dueBuckets, weekBuckets, findCard,
} from './viewdata';

const locale = (lang) => (lang === 'ar' ? 'ar-EG' : 'en-GB');

/* ================================================================== CALENDAR */
export function CalendarView({ board, lang, t, onOpen, matches, update, onAddCard }) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [dayOpen, setDayOpen] = useState(null);
  const [dropDay, setDropDay] = useState(null);
  const [newTitle, setNewTitle] = useState('');
  const [newList, setNewList] = useState(board.lists[0]?.id || '');
  const today = todayISOv();

  const cards = useMemo(
    () => board.lists.flatMap((l) => l.cards.filter((c) => matches(c)).map((c) => ({ card: c, list: l }))),
    [board, matches],
  );
  const dated = cards.filter((x) => x.card.due);
  const undated = cards.filter((x) => !x.card.due);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const startDow = first.getDay(); // Sunday-first, like Trello's calendar
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push({ iso: isoOf(new Date(year, month, i - startDow + 1)), out: true });
  for (let i = 1; i <= daysInMonth; i++) cells.push({ iso: isoOf(new Date(year, month, i)), out: false });
  while (cells.length % 7 !== 0) {
    const n = cells.length - startDow - daysInMonth + 1;
    cells.push({ iso: isoOf(new Date(year, month + 1, n)), out: true });
  }
  while (cells.length < 42) {
    const n = cells.length - startDow - daysInMonth + 1;
    cells.push({ iso: isoOf(new Date(year, month + 1, n)), out: true });
  }

  const byDay = useMemo(() => cardsByDay(dated), [dated]);

  const dows = lang === 'ar'
    ? ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthLabel = first.toLocaleDateString(locale(lang), { month: 'long', year: 'numeric' });
  const dayCards = dayOpen ? (byDay.get(dayOpen) || []) : [];
  const L = (ar, en) => (lang === 'ar' ? ar : en);

  const moveCardTo = (cardId, day) => update((d) => {
    const c = findCard(d, cardId);
    if (!c) return;
    c.due = day;
    if (c.start && c.start > day) c.start = day;
  });

  const addOn = (day) => {
    const title = newTitle.trim();
    if (!title) return;
    onAddCard(newList, title, day);
    setNewTitle('');
  };

  return (
    <div className="cal-wrap">
      <div className="cal-top">
        <button className="icon-btn" title={L('الشهر اللي فات', 'Previous month')}
          onClick={() => setCursor(new Date(year, month - 1, 1))}>
          <Icon name="chevron" style={{ transform: lang === 'ar' ? 'none' : 'rotate(180deg)' }} />
        </button>
        <div className="cal-title">{monthLabel}</div>
        <button className="icon-btn" title={L('الشهر الجاي', 'Next month')} onClick={() => setCursor(new Date(year, month + 1, 1))}>
          <Icon name="chevron" style={{ transform: lang === 'ar' ? 'rotate(180deg)' : 'none' }} />
        </button>
        <button className="btn btn-sm" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>
          {t('today')}
        </button>
        <div className="grow" />
        <span className="chip">{dated.length} {L('كارت بتواريخ', 'dated cards')}</span>
        {undated.length > 0 && <span className="chip" title={t('cal_no_due')}>{undated.length} {L('من غير تاريخ', 'no date')}</span>}
      </div>

      <div className="cal-body">
        <div className="cal-scroll">
          <div className="cal-grid2">
            {dows.map((d) => <div className="cal-dow2" key={d}>{d}</div>)}
            {cells.map((cell) => {
              const items = byDay.get(cell.iso) || [];
              return (
                <div key={cell.iso}
                  className={cls('cal-day', cell.out && 'is-out', cell.iso === today && 'is-today', dropDay === cell.iso && 'is-drop')}
                  onDragOver={(e) => { e.preventDefault(); if (dropDay !== cell.iso) setDropDay(cell.iso); }}
                  onDragLeave={() => setDropDay((v) => (v === cell.iso ? null : v))}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData('text/plain');
                    setDropDay(null);
                    if (id) moveCardTo(id, cell.iso);
                  }}>
                  <div className="cal-day-head">
                    <button className="cal-daynum" onClick={() => setDayOpen(cell.iso)} title={L('شوف كروت اليوم', 'See this day')}>
                      {parseISO(cell.iso).getDate()}
                    </button>
                    <button className="cal-add" title={L('أضف كارت', 'Add card')} onClick={() => setDayOpen(cell.iso)}>
                      <Icon name="plus" size={13} />
                    </button>
                  </div>
                  {items.slice(0, 3).map(({ card, list }) => (
                    <button key={card.id} draggable
                      className={cls('cal-chip', isDone(card) && 'is-done')}
                      style={{ borderInlineStartColor: list.color }}
                      title={`${card.title} · ${list.name}`}
                      onDragStart={(e) => { e.dataTransfer.setData('text/plain', card.id); e.dataTransfer.effectAllowed = 'move'; }}
                      onClick={() => onOpen(list.id, card.id)}>
                      <span className="dot" style={{ background: list.color }} />
                      <span className="cal-chip-title">{card.title || '—'}</span>
                      {isDone(card) && <Icon name="check" size={11} />}
                    </button>
                  ))}
                  {items.length > 3 && (
                    <button className="cal-more" onClick={() => setDayOpen(cell.iso)}>+{items.length - 3} {L('كمان', 'more')}</button>
                  )}
                </div>
              );
            })}
          </div>
          {undated.length > 0 && (
            <div className="cal-note">{t('cal_no_due')}</div>
          )}
        </div>

        {dayOpen && (
          <aside className="day-panel">
            <div className="day-panel-head">
              <div>
                <div className="day-panel-title">{parseISO(dayOpen).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' })}</div>
                <div className="tiny muted">{dayCards.length} {L('كارت', 'cards')}</div>
              </div>
              <button className="icon-btn" onClick={() => setDayOpen(null)}><Icon name="x" /></button>
            </div>
            <div className="day-panel-list">
              {dayCards.length === 0 && <div className="tiny muted" style={{ padding: '10px 2px' }}>{t('no_cards_day')}</div>}
              {dayCards.map(({ card, list }) => (
                <div key={card.id} className={cls('day-card', isDone(card) && 'is-done')}>
                  <button className="day-card-open" onClick={() => onOpen(list.id, card.id)}>
                    <span className="dot" style={{ background: list.color }} />
                    <span className="grow truncate">{card.title || '—'}</span>
                  </button>
                  <button className="icon-btn" style={{ width: 26, height: 26 }} title={card.done ? t('mark_undone') : t('mark_done')}
                    onClick={() => update((d) => {
                      const c = findCard(d, card.id);
                      if (!c) return;
                      c.done = !c.done;
                      c.completedAt = c.done ? new Date().toISOString() : null;
                    })}>
                    <Icon name={card.done ? 'calendarCheck' : 'check'} size={13} />
                  </button>
                </div>
              ))}
            </div>
            <div className="day-panel-add">
              <select className="select input-sm" value={newList} onChange={(e) => setNewList(e.target.value)}>
                {board.lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
              <input className="input input-sm" value={newTitle} placeholder={t('card_title_ph')}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') addOn(dayOpen); }} />
              <button className="btn btn-primary btn-sm" onClick={() => addOn(dayOpen)}><Icon name="plus" size={14} />{t('add')}</button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

/* ================================================================== TIMELINE */
const ZOOMS = { day: 36, week: 16, month: 5 };

export function TimelineView({ board, lang, t, onOpen, matches, update }) {
  const [zoom, setZoom] = useState('week');
  const [groupBy, setGroupBy] = useState('list');
  const [preview, setPreview] = useState(null);
  const scroller = useRef(null);
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const px = ZOOMS[zoom] || 13;

  const cards = useMemo(
    () => board.lists.flatMap((l) => l.cards.filter((c) => matches(c)).map((c) => ({ card: c, list: l }))),
    [board, matches],
  );
  const dated = cards.filter((x) => cardSpan(x.card));
  const undated = cards.filter((x) => !cardSpan(x.card));

  const range = useMemo(() => {
    const today = todayISOv();
    let min = today, max = today;
    dated.forEach(({ card }) => {
      const sp = cardSpan(card);
      if (sp.start < min) min = sp.start;
      if (sp.due > max) max = sp.due;
    });
    const pad = zoom === 'day' ? 2 : zoom === 'week' ? 7 : 21;
    let start = addDays(min, -pad);
    let end = addDays(max, pad);
    // keep the chart at least a screen wide, so the axis does not stop mid-page
    const minDays = zoom === 'day' ? 21 : zoom === 'week' ? 63 : 240;
    const span = diffDays(end, start) + 1;
    if (span < minDays) end = addDays(end, minDays - span);
    return { start, end };
  }, [dated, zoom]);

  const total = Math.max(1, diffDays(range.end, range.start) + 1);
  const width = total * px;
  const idx = (iso) => diffDays(iso, range.start);

  const days = useMemo(() => {
    const out = [];
    for (let i = 0; i < total; i++) out.push(addDays(range.start, i));
    return out;
  }, [range.start, total]);

  const months = useMemo(() => {
    const out = [];
    days.forEach((iso, i) => {
      const d = parseISO(iso);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      const last = out[out.length - 1];
      if (!last || last.key !== key) {
        out.push({ key, label: d.toLocaleDateString(locale(lang), { month: 'long', year: 'numeric' }), from: i, to: i });
      } else {
        last.to = i;
      }
    });
    return out;
  }, [days, lang]);

  const ticks = useMemo(() => {
    const out = [];
    days.forEach((iso, i) => {
      const d = parseISO(iso);
      if (zoom === 'day') out.push({ i, label: String(d.getDate()), strong: d.getDay() === 0 });
      else if (zoom === 'week') { if (d.getDay() === 0) out.push({ i, label: `${d.getDate()}/${d.getMonth() + 1}`, strong: true }); }
      else if (d.getDate() === 1) out.push({ i, label: d.toLocaleDateString(locale(lang), { month: 'short' }), strong: true });
    });
    return out;
  }, [days, zoom, lang]);

  const groups = useMemo(() => {
    if (groupBy === 'label') {
      const out = board.labels.map((lb) => ({
        id: lb.id, name: lb.name[lang] || lb.name.ar, color: lb.color,
        items: dated.filter(({ card }) => (card.labelIds || []).includes(lb.id)),
      }));
      out.push({ id: '__none', name: t('none_label'), color: '#8b93a1', items: dated.filter(({ card }) => !(card.labelIds || []).length) });
      return out.filter((g) => g.items.length > 0);
    }
    return board.lists.map((l) => ({ id: l.id, name: l.name, color: l.color, items: dated.filter((x) => x.list.id === l.id) }));
  }, [board, dated, groupBy, lang, t]);

  const today = todayISOv();
  const todayX = idx(today) * px;

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const target = Math.max(0, todayX - el.clientWidth / 3);
    el.scrollLeft = target;
  }, [zoom, range.start, todayX]);

  const barDown = (e, card, mode) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const startX = e.clientX;
    const base = cardSpan(card);
    const apply = (delta) => {
      setPreview({ cardId: card.id, mode, delta });
    };
    const move = (ev) => apply(Math.round((ev.clientX - startX) / px));
    const up = (ev) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      const delta = Math.round((ev.clientX - startX) / px);
      setPreview(null);
      if (!delta) return;
      update((d) => {
        const c = findCard(d, card.id);
        if (!c) return;
        if (mode === 'move') {
          c.start = addDays(base.start, delta);
          c.due = addDays(base.due, delta);
        } else if (mode === 'due') {
          const nd = addDays(base.due, delta);
          if (nd >= base.start) c.due = nd;
        } else {
          const ns = addDays(base.start, delta);
          if (ns <= base.due) c.start = ns;
        }
      });
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  const renderRow = ({ card, list }, groupColor) => {
    const sp = cardSpan(card);
    const pv = preview && preview.cardId === card.id ? preview : null;
    let left = idx(sp.start) * px;
    let barWidth = Math.max(px, (idx(sp.due) - idx(sp.start) + 1) * px);
    if (pv) {
      if (pv.mode === 'move') left += pv.delta * px;
      else if (pv.mode === 'due') barWidth = Math.max(px, barWidth + pv.delta * px);
      else { left += pv.delta * px; barWidth = Math.max(px, barWidth - pv.delta * px); }
    }
    const labels = (card.labelIds || []).map((id) => board.labels.find((x) => x.id === id)).filter(Boolean);
    const st = dueState(card);
    return (
      <div className="tl-row" key={`${groupColor}-${card.id}`}>
        <div className="tl-label" title={card.title} onClick={() => onOpen(list.id, card.id)}>
          <span className="dot" style={{ background: list.color }} />
          <span className="truncate">{card.title || '—'}</span>
        </div>
        <div className="tl-track" style={{ width }}>
          <div className={cls('tl-bar', isDone(card) && 'is-done', st === 'overdue' && 'is-overdue', pv && 'is-dragging')}
            style={{ insetInlineStart: left, width: barWidth, background: isDone(card) ? 'var(--ok)' : (labels[0]?.color || list.color) }}
            title={`${card.title} · ${fmtDate(sp.start, lang)} → ${fmtDate(sp.due, lang)}`}
            onPointerDown={(e) => barDown(e, card, 'move')}
            onClick={(e) => { if (!preview) onOpen(list.id, card.id); }}
            onDoubleClick={(e) => e.stopPropagation()}>
            <span className="tl-handle tl-handle-start" onPointerDown={(e) => barDown(e, card, 'start')} />
            {barWidth > 92 && <span className="tl-bar-text">{card.title}</span>}
            <span className="tl-handle tl-handle-end" onPointerDown={(e) => barDown(e, card, 'due')} />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="tl-wrap">
      <div className="tl-top">
        <div className="segmented">
          {[['day', t('zoom_day')], ['week', t('zoom_week')], ['month', t('zoom_month')]].map(([id, label]) => (
            <button key={id} className={cls(zoom === id && 'is-active')} onClick={() => setZoom(id)}>{label}</button>
          ))}
        </div>
        <div className="segmented">
          {[['list', t('lists')], ['label', t('labels')]].map(([id, label]) => (
            <button key={id} className={cls(groupBy === id && 'is-active')} onClick={() => setGroupBy(id)}>{label}</button>
          ))}
        </div>
        <div className="grow" />
        <span className="tiny muted hide-mobile">{t('timeline_hint')}</span>
        <span className="chip">{dated.length} {L('كارت', 'cards')}</span>
      </div>

      {dated.length === 0 ? (
        <div className="empty" style={{ padding: 40 }}>
          <div className="empty-title">{t('no_dated_cards')}</div>
          <div className="small muted">{t('timeline_hint')}</div>
        </div>
      ) : (
        <div className="tl-scroll" ref={scroller} dir="ltr">
          <div className="tl-inner" style={{ width: width + 240 }}>
            <div className="tl-head">
              <div className="tl-head-label" />
              <div className="tl-head-track" style={{ width }}>
                <div className="tl-months">
                  {months.map((m) => (
                    <div key={m.key} className="tl-month" style={{ insetInlineStart: m.from * px, width: (m.to - m.from + 1) * px }}>
                      <span>{m.label}</span>
                    </div>
                  ))}
                </div>
                <div className="tl-ticks">
                  {ticks.map((tk) => (
                    <div key={tk.i} className={cls('tl-tick', tk.strong && 'is-strong')} style={{ insetInlineStart: tk.i * px }}>
                      <span>{tk.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="tl-body">
              <div className="tl-today" style={{ insetInlineStart: 240 + todayX }} title={t('today')} />
              {groups.map((g) => (
                <div className="tl-group" key={g.id}>
                  <div className="tl-group-head">
                    <span className="tl-group-dot" style={{ background: g.color }} />
                    <span className="truncate">{g.name}</span>
                    <span className="tl-group-count">{g.items.length}</span>
                  </div>
                  {g.items.map((it) => renderRow(it, g.id))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {undated.length > 0 && <div className="tl-note">{undated.length} {t('no_dates')}</div>}
    </div>
  );
}

/* ================================================================== DASHBOARD */
export function DashboardView({ board, lang, t, onOpen, matches }) {
  const [pick, setPick] = useState(null); // { kind, id, name, color }
  const L = (ar, en) => (lang === 'ar' ? ar : en);
  const today = todayISOv();

  const cards = useMemo(
    () => board.lists.flatMap((l) => l.cards.filter((c) => matches(c)).map((c) => ({ card: c, list: l }))),
    [board, matches],
  );

  const perList = listCounts(board, matches);
  const labelInfo = labelCounts(board, lang, matches);
  const perLabel = labelInfo.labels;
  const noLabel = labelInfo.none;

  const filtered = pick
    ? cards.filter(({ card, list }) => (pick.kind === 'list' ? list.id === pick.id : (card.labelIds || []).includes(pick.id)))
    : cards;

  const buckets = dueBuckets(filtered, today, 7);
  const dueSoon = buckets.soon;
  const overdue = buckets.overdue;

  const doneCount = cards.filter(({ card }) => isDone(card)).length;
  const totalCards = cards.length;
  const pct = totalCards ? Math.round((doneCount / totalCards) * 100) : 0;

  /* completed per week, last 8 weeks (Sunday-start weeks) */
  const weeks = useMemo(() => weekBuckets(cards.map((x) => x.card), today, 8), [cards, today]);
  const maxWeek = Math.max(1, ...weeks.map((w) => w.n));

  const maxList = Math.max(1, ...perList.map((x) => x.total));
  const maxLabel = Math.max(1, ...perLabel.map((x) => x.total));
  const showUndated = cards.filter(({ card }) => !card.due && !isDone(card)).length;

  const Bar = ({ row, max, kind }) => {
    const on = pick && pick.kind === kind && pick.id === row.id;
    return (
      <button className={cls('dash-bar-row', on && 'is-on')} onClick={() => setPick(on ? null : { kind, id: row.id, name: row.name, color: row.color })}>
        <span className="dash-bar-name"><span className="dot" style={{ background: row.color }} />{row.name}</span>
        <span className="dash-bar-track">
          <span className="dash-bar-fill" style={{ width: `${Math.round((row.total / max) * 100)}%`, background: row.color }} />
          <span className="dash-bar-done" style={{ width: `${Math.round((row.done / max) * 100)}%` }} />
        </span>
        <span className="dash-bar-num">{row.total}</span>
      </button>
    );
  };

  const CardRow = ({ card, list, state }) => (
    <div className="dash-card-row">
      <button className="dash-card-open" onClick={() => onOpen(list.id, card.id)}>
        <span className="dot" style={{ background: list.color }} />
        <span className="grow truncate">{card.title || '—'}</span>
      </button>
      <span className={cls('dash-due', state === 'overdue' && 'is-overdue')}>{fmtDate(card.due, lang)}</span>
    </div>
  );

  return (
    <div className="dash-wrap">
      <div className="dash-stats">
        <div className="dash-stat"><div className="dash-stat-num">{totalCards}</div><div className="dash-stat-label">{t('total_cards')}</div></div>
        <div className="dash-stat"><div className="dash-stat-num">{doneCount}<span className="dash-stat-pct">{pct}%</span></div><div className="dash-stat-label">{t('completed_cards')}</div></div>
        <div className={cls('dash-stat', overdue.length > 0 && 'is-danger')}><div className="dash-stat-num">{overdue.length}</div><div className="dash-stat-label">{t('overdue')}</div></div>
        <div className="dash-stat"><div className="dash-stat-num">{dueSoon.length}</div><div className="dash-stat-label">{t('due_soon')}</div></div>
      </div>

      {pick && (
        <div className="dash-filter">
          <Icon name="filter" size={14} />
          <span>{t('filtered_by')}: <b>{pick.name}</b></span>
          <button className="btn btn-sm btn-ghost" onClick={() => setPick(null)}>{t('clear_filter')}</button>
        </div>
      )}

      <div className="dash-grid">
        <section className="dash-card">
          <div className="dash-card-title"><Icon name="list" size={15} />{t('cards_per_list')}</div>
          {perList.length === 0 && <div className="tiny muted">{t('no_cards')}</div>}
          {perList.map((row) => <Bar key={row.id} row={row} max={maxList} kind="list" />)}
          <div className="dash-legend"><span className="dash-legend-done" />{t('completed_cards')}</div>
        </section>

        <section className="dash-card">
          <div className="dash-card-title"><Icon name="tag" size={15} />{t('cards_per_label')}</div>
          {perLabel.map((row) => <Bar key={row.id} row={row} max={maxLabel} kind="label" />)}
          <div className="dash-bar-row is-static">
            <span className="dash-bar-name"><span className="dot" style={{ background: '#8b93a1' }} />{t('none_label')}</span>
            <span className="dash-bar-track"><span className="dash-bar-fill" style={{ width: `${Math.round((noLabel / Math.max(1, maxLabel)) * 100)}%`, background: '#8b93a1' }} /></span>
            <span className="dash-bar-num">{noLabel}</span>
          </div>
        </section>

        <section className="dash-card dash-card-wide">
          <div className="dash-card-title"><Icon name="chart" size={15} />{t('completed_over_time')}</div>
          <div className="dash-weeks">
            {weeks.map((w) => (
              <div className="dash-week" key={w.from} title={`${fmtDate(w.from, lang)} → ${fmtDate(w.to, lang)}: ${w.n}`}>
                <div className="dash-week-bar-wrap">
                  <div className="dash-week-bar" style={{ height: `${Math.max(2, Math.round((w.n / maxWeek) * 100))}%` }} />
                </div>
                <div className="dash-week-n">{w.n}</div>
                <div className="dash-week-label">{fmtDate(w.from, lang)}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="dash-card">
          <div className="dash-card-title"><Icon name="clock" size={15} />{t('due_soon')} <span className="tiny muted">({L('٧ أيام', '7 days')})</span></div>
          {dueSoon.length === 0 && <div className="tiny muted">{t('no_cards')}</div>}
          {dueSoon.map(({ card, list }) => <CardRow key={card.id} card={card} list={list} />)}
        </section>

        <section className="dash-card">
          <div className="dash-card-title"><Icon name="alert" size={15} />{t('overdue_cards')}</div>
          {overdue.length === 0 && <div className="tiny muted">{t('no_cards')}</div>}
          {overdue.map(({ card, list }) => <CardRow key={card.id} card={card} list={list} state="overdue" />)}
        </section>
      </div>

      {showUndated > 0 && <div className="dash-note">{showUndated} {L('كارت مفتوح من غير تاريخ استحقاق', 'open cards have no due date')}</div>}
    </div>
  );
}
