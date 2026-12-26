/** All times are minutes after midnight on exam day. All arithmetic lives here, never in the language model. */
export const toMin = (s) => {
  const m = String(s || '').trim().match(/^(\d{1,2})[:.](\d{2})\s*(am|pm)?/i);
  if (!m) return null;
  let h = +m[1]; const mm = +m[2], ap = m[3]?.toLowerCase();
  if (h > 23 || mm > 59 || (ap && (h > 12 || h < 1))) return null;
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h * 60 + mm;
};
export const clock = (min) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440, h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
export const span = (min) => {
  const m = Math.round(min), h = Math.floor(m / 60);
  return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
};

/** Our own cautious estimates, not measured traffic. The app says so next to the result. */
export const ASSUME = {
  freeFlowFactor: 1.6,
  cityKm: 20, cityKmh: 18, highwayKmh: 38,
  rush: [[8 * 60, 11 * 60], [17 * 60, 20 * 60]], rushFactor: 1.25,
  rainFactor: 1.2, rainChance: 40,
  fogFactor: 1.35, fogMetres: 1000,
  slack: 30, getReady: 75,
};
export const TRANSPORT = {
  car: { label: 'car or cab', factor: 1, wait: 0 },
  bike: { label: 'two-wheeler', factor: 0.9, wait: 0 },
  auto: { label: 'auto', factor: 1.1, wait: 10 },
  bus: { label: 'bus', factor: 1.4, wait: 20 },
};

/** Minutes on the road in ordinary conditions, before rush hour or weather. */
export function baseMinutes(routeKm, freeFlow, transport = 'car') {
  const t = TRANSPORT[transport] || TRANSPORT.car;
  const byDistance = (Math.min(routeKm, ASSUME.cityKm) / ASSUME.cityKmh + Math.max(routeKm - ASSUME.cityKm, 0) / ASSUME.highwayKmh) * 60;
  return Math.max(byDistance, freeFlow * ASSUME.freeFlowFactor) * t.factor;
}

/** How much slower the road is at a given minute, and why. */
export function slowdown(minute, hours, force = {}) {
  const m = ((minute % 1440) + 1440) % 1440, why = [];
  let f = 1;
  if (ASSUME.rush.some(([a, b]) => m >= a && m < b)) { f *= ASSUME.rushFactor; why.push('rush'); }
  const h = minute >= 0 ? hours?.find((x) => x.hour === Math.floor(m / 60)) : null;
  if (force.rain || (h?.rain ?? 0) >= ASSUME.rainChance) { f *= ASSUME.rainFactor; why.push('rain'); }
  if (force.fog || (h?.visibility != null && h.visibility < ASSUME.fogMetres)) { f *= ASSUME.fogFactor; why.push('fog'); }
  return { f, why };
}

/** Walk the clock back from the arrival time. Returns when you must be on the road. */
export function travelBack(arrive, base, hours, force) {
  let left = base, t = arrive; const why = new Set();
  while (left > 1e-9 && arrive - t < 3000) {
    const s = slowdown(t - 1, hours, force); s.why.forEach((w) => why.add(w));
    const done = 1 / s.f;
    if (done >= left) { t -= left * s.f; left = 0; } else { t -= 1; left -= done; }
  }
  return { depart: t, minutes: arrive - t, why: [...why] };
}

/** Walk the clock forward from a departure time. Returns when you arrive. */
export function travelForward(depart, base, hours, force) {
  let left = base, t = depart;
  while (left > 1e-9 && t - depart < 3000) {
    const done = 1 / slowdown(t, hours, force).f;
    if (done >= left) { t += left / done; left = 0; } else { t += 1; left -= done; }
  }
  return t;
}

const down5 = (m) => Math.floor(m / 5) * 5;

/**
 * Plan backwards from the moment the gate closes.
 * @param {object} i
 * @param {number} i.gateClose
 * @param {number} [i.lead]       how long before gate closing to arrive
 * @param {number} i.routeKm
 * @param {number} i.freeFlow     free-flow minutes from the routing service
 * @param {string} [i.transport]
 * @param {object[]} [i.hours]    hourly forecast
 * @param {{rain?:boolean,fog?:boolean}} [i.force]
 * @param {number} [i.leaveAt]    the time the person can really leave, for a re-plan
 */
export function makePlan({ gateClose, lead = 60, routeKm, freeFlow, transport = 'car', hours, force = {}, leaveAt }) {
  const t = TRANSPORT[transport] || TRANSPORT.car;
  const base = baseMinutes(routeKm, freeFlow, transport);
  const target = gateClose - lead;
  const back = travelBack(target, base, hours, force);
  const leave = down5(back.depart - t.wait - ASSUME.slack);
  const latest = down5(travelBack(gateClose, base, hours, force).depart - t.wait);
  const dayBefore = leave < 5.5 * 60 || back.minutes > 180;
  const plan = {
    leave, target, gateClose, latest, dayBefore, transport: t.label,
    wake: Math.max(leave - ASSUME.getReady, 0),
    travel: Math.round(back.minutes), wait: t.wait, slack: ASSUME.slack, routeKm, slowedBy: back.why,
  };
  if (leaveAt != null) {
    const arrive = Math.ceil(travelForward(leaveAt + t.wait, base, hours, force));
    const spare = gateClose - arrive;
    plan.actual = { leaveAt, arrive, spare, status: spare < 0 ? 'late' : spare < 20 ? 'danger' : spare < lead ? 'tight' : 'ok' };
  }
  return plan;
}
