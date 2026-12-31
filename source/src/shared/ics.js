/* Minimal iCalendar export: one all-day VEVENT per dated card. */
function esc(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}
function stamp(iso) {
  return String(iso).replace(/-/g, '');
}
function nextDay(iso) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function boardsToICS(boards, lang = 'ar') {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Flowboard//Flowboard//' + (lang === 'ar' ? 'AR' : 'EN'),
    'CALSCALE:GREGORIAN',
  ];
  (boards || []).filter(b => !b.closed).forEach(b => {
    (b.lists || []).forEach(l => {
      (l.cards || []).forEach(c => {
        if (!c.due) return;
        const uid = c.id + '@flowboard';
        const start = c.start && c.start < c.due ? c.start : c.due;
        lines.push('BEGIN:VEVENT');
        lines.push('UID:' + esc(uid));
        lines.push('DTSTAMP:' + stamp(new Date().toISOString().slice(0, 10)) + 'T000000Z');
        lines.push('DTSTART;VALUE=DATE:' + stamp(start));
        lines.push('DTEND;VALUE=DATE:' + stamp(nextDay(c.due)));
        lines.push('SUMMARY:' + esc(c.title));
        lines.push('DESCRIPTION:' + esc([b.title, l.name, c.desc].filter(Boolean).join(' · ')));
        if (c.done) lines.push('STATUS:COMPLETED');
        lines.push('END:VEVENT');
      });
    });
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
