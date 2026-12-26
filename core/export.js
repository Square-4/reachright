import { clock } from './planner.js';
/** Minutes after midnight IST on a date, as an iCalendar UTC stamp. */
export function utcStamp(date, min) {
  return new Date(Date.parse(`${date}T00:00:00+05:30`) + min * 60000).toISOString().replace(/[-:]|\.\d{3}/g, '');
}
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** iCalendar lines may be at most 75 bytes long. */
function fold(line) {
  const out = []; let cur = '', size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > 73) { out.push(cur); cur = ' '; size = 1; }
    cur += ch; size += n;
  }
  return [...out, cur].join('\r\n');
}
export function calendar({ card, plan, rules, now = new Date() }) {
  const place = `${card.centre}, ${card.address}`, stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const ev = (id, a, b, title, note, alarms) => ['BEGIN:VEVENT', `UID:${id}-${card.date}-${card.pin}@reachright`, `DTSTAMP:${stamp}`, `DTSTART:${utcStamp(card.date, a)}`, `DTEND:${utcStamp(card.date, b)}`,
    `SUMMARY:${esc(title)}`, `LOCATION:${esc(place)}`, `DESCRIPTION:${esc(note)}`,
    ...alarms.flatMap((m) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, `TRIGGER:-PT${m}M`, 'END:VALARM']), 'END:VEVENT'];
  const pack = `Pack: ${rules?.carry?.join(', ') || 'admit card and photo ID'}`;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ReachRight//Exam day//EN', 'CALSCALE:GREGORIAN',
    ...ev('pack', -240, -210, `Tonight: pack for ${card.exam}`, `${pack}\nCall or visit the centre if you have not confirmed the location.`, [0]),
    ...(plan.dayBefore
      ? ev('travel', -600, -540, 'Travel to your exam city today', `Going the same morning would mean leaving at ${clock(plan.leave)}. Stay near the centre tonight.`, [0, 1440])
      : ev('leave', plan.leave, plan.leave + 15, `LEAVE NOW for ${card.exam}`, `Gate closes at ${clock(plan.gateClose)}. ${pack}`, [0, 30, plan.leave - plan.wake])),
    ...ev('gate', plan.gateClose, plan.gateClose + 5, 'Exam gate closes', place, [60]),
    'END:VCALENDAR', ''].map(fold).join('\r\n');
}
export function shareText({ card, plan, check }) {
  const d = new Date(`${card.date}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
  const pin = check?.status === 'consistent' ? 'The map pin fits the address. Please still confirm it once.' : 'The map location is NOT confirmed yet. Please help me check it.';
  return `My exam: ${card.exam}\n${d}\nCentre: ${card.centre}, ${card.address}\n\n${plan.dayBefore ? 'Travel the day before.' : `Leave by ${clock(plan.leave)}`}\nReach by ${clock(plan.target)}\nGate closes ${clock(plan.gateClose)}\n\n${pin}`;
}
