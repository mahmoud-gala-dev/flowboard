/* Reads iCalendar text (Google Calendar export, a public ICS URL, Outlook) into dated events. */

export function unfoldICS(text) {
  return String(text || '').replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function unescapeText(s) {
  return String(s || '').replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}

/** YYYYMMDD or YYYYMMDDTHHMMSS[Z] -> { iso: 'YYYY-MM-DD', time: 'HH:mm'|null, utc: bool } */
export function parseICSDate(value, params = '') {
  const v = String(value || '').trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  const time = m[4] ? `${m[4]}:${m[5]}` : null;
  const utc = !!m[7];
  const dateOnly = /VALUE=DATE(?!-TIME)/i.test(params) || !m[4];
  return { iso, time, utc, allDay: dateOnly };
}

function splitProp(line) {
  const colon = line.indexOf(':');
  if (colon < 0) return null;
  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const parts = head.split(';');
  const name = parts[0].toUpperCase();
  const params = parts.slice(1).join(';');
  return { name, params, value };
}

export function parseICS(text) {
  const lines = unfoldICS(text);
  const events = [];
  let cur = null;
  lines.forEach((raw) => {
    const line = raw.trim();
    if (line === 'BEGIN:VEVENT') { cur = { uid: '', summary: '', description: '', location: '', start: null, end: null }; return; }
    if (line === 'END:VEVENT') { if (cur && cur.start) events.push(cur); cur = null; return; }
    if (!cur) return;
    const prop = splitProp(line);
    if (!prop) return;
    switch (prop.name) {
      case 'UID': cur.uid = prop.value; break;
      case 'SUMMARY': cur.summary = unescapeText(prop.value); break;
      case 'DESCRIPTION': cur.description = unescapeText(prop.value); break;
      case 'LOCATION': cur.location = unescapeText(prop.value); break;
      case 'DTSTART': cur.start = parseICSDate(prop.value, prop.params); break;
      case 'DTEND': cur.end = parseICSDate(prop.value, prop.params); break;
      default: break;
    }
  });
  return events;
}
