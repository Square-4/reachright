import { z } from 'zod';
import { checkPin } from '../core/pin.js';
import { km } from '../core/geo.js';
import { makePlan, toMin, clock, span, TRANSPORT } from '../core/planner.js';
import { rulesFor } from '../core/rules.js';
import * as maps from './maps.js';

const safe = async (p) => { try { return await p; } catch { return null; } };
const MINS_DAY = 1440;

const COMMON = new Set(['the', 'of', 'and', 'school', 'college', 'inter', 'high', 'higher', 'secondary', 'senior', 'public', 'model', 'university', 'institute', 'technology', 'vidyalaya', 'vidyalay', 'govt', 'government', 'centre', 'center']);
const words = (s) => String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !COMMON.has(w));
/** Does a map result carry the centre's own name, or is it only a road or area near it? */
export function isCentre(name, centre) {
  const want = words(centre), got = new Set(words(name));
  return want.length > 0 && want.filter((w) => got.has(w)).length / want.length >= 0.6;
}

/**
 * One planning session. Every tool changes `this.state` and reports what it found.
 * Tools return plain facts; the model decides what to call next and how to explain it.
 */
export class Session {
  constructor(state, emit) {
    this.state = { ...state }; this.emit = emit; this.n = 0;
    // The result of an earlier check still counts, so a failed pin stays unused in follow-up messages.
    this.found = state.pinStatus ? { check: { status: state.pinStatus, signals: [] } } : {};
  }
  step(tool, label) {
    const id = ++this.n;
    this.emit({ type: 'step', id, tool, label, status: 'run' });
    return (status, detail) => this.emit({ type: 'step', id, tool, label, status, detail });
  }
  patch(p) { Object.assign(this.found, p); this.emit({ type: 'state', patch: p }); }

  async area() {
    if (this._area === undefined) this._area = await safe(maps.pinArea(this.state.card.pin));
    return this._area;
  }

  /** Where the route should end. A pin that failed the check is never used as a destination. */
  async destination() {
    const s = this.state, bad = this.found.check?.status === 'mismatch';
    if (s.pin && !bad) return { ...s.pin, kind: 'pin' };
    const a = await this.area();
    if (a) return { ...a, kind: 'area' };
    return s.pin ? { ...s.pin, kind: 'pin' } : null;
  }

  async check_pin() {
    const { card, pin } = this.state;
    const end = this.step('check_pin', 'Checking your map pin against the admit card');
    const [area, post] = await Promise.all([this.area(), safe(maps.postalInfo(card.pin))]);
    if (!pin) {
      const check = { status: 'nopin', signals: [], area };
      this.patch({ check }); end('warn', 'No map pin yet, so I am using the middle of your PIN-code area');
      return { status: 'no_pin_given', note: 'The plan will use the middle of the PIN-code area. Ask the user to paste a map link.' };
    }
    const [at, landmarks] = await Promise.all([safe(maps.whatsAt(pin)), maps.findLandmarks(card.parts, card.city, area)]);
    const official = { pin: card.pin, district: post?.district, state: card.state || post?.state };
    const r = checkPin({ pin, card: official, at, area, landmarks });
    this.patch({ check: { ...r, area, place: at?.place || null, landmarks: landmarks.slice(0, 4) } });
    // Somewhere to start looking. A road or area is never offered as the centre itself.
    if (r.status !== 'consistent') this.suggest(landmarks.map((l) => ({ ...l, detail: card.city })));
    const text = { mismatch: 'This pin does not match your admit card', unconfirmed: 'I cannot confirm this pin', consistent: 'The pin fits the address. That is not proof, so confirm it once' }[r.status];
    end({ mismatch: 'bad', unconfirmed: 'warn', consistent: 'ok' }[r.status], text);
    return { status: r.status, evidence: r.signals.map((s) => `${s.level}: ${s.text}`), what_is_at_the_pin: at?.label || 'unknown', printed_address: card.address, km_from_pin_area: area ? +km(pin, area).toFixed(1) : null };
  }

  suggest(places) {
    const all = [...(this.found.suggestions || []), ...places.map((p) => ({ name: p.name, detail: p.detail, lat: p.lat, lon: p.lon, centre: isCentre(p.name, this.state.card.centre) }))];
    const seen = new Set(), list = all.filter((p) => { const k = `${p.name}`.toLowerCase(); return !seen.has(k) && seen.add(k); });
    if (list.length) this.patch({ suggestions: list.sort((a, b) => b.centre - a.centre).slice(0, 3) });
  }

  async search_place({ query }) {
    const end = this.step('search_place', `Searching the map for "${query}"`);
    const area = await this.area();
    const hits = (await maps.findPlace(query, area)).map((h) => ({ ...h, km: area ? +km(h, area).toFixed(1) : null })).sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9)).slice(0, 5);
    const near = hits.filter((h) => h.km != null && h.km < 10);
    // Only a result carrying the centre's own name is worth showing. Others are often unrelated institutes.
    this.suggest(near.filter((h) => isCentre(h.name, this.state.card.centre)));
    end(near.length ? 'ok' : 'warn', near.length ? `Found ${near.length} place${near.length > 1 ? 's' : ''} near your PIN area` : 'Nothing with that name near your PIN area');
    return { results: hits.map((h) => ({ name: h.name, where: h.detail, km_from_pin_area: h.km, has_the_centre_name: isCentre(h.name, this.state.card.centre) })), note: 'Suggestions only. A road or area is not the centre. The user must choose.' };
  }

  async set_start({ place }) {
    const end = this.step('set_start', `Finding your new starting point: ${place}`);
    const hits = await maps.findPlace(place, this.state.start);
    if (!hits[0]) { end('fail', 'I could not find that place'); return { error: 'Not found. Ask the user for a nearby town or landmark.' }; }
    const h = hits[0], label = [h.name, h.detail].filter(Boolean).join(', ').slice(0, 150);
    this.state.start = { lat: h.lat, lon: h.lon, label }; this.route = null;
    this.patch({ start: this.state.start }); end('ok', `Starting from ${label}`);
    return { start: label };
  }

  async get_route() {
    const end = this.step('get_route', 'Finding the road route');
    const to = await this.destination();
    if (!to) { end('fail', 'I could not place your centre on the map'); return { error: 'No destination. Ask the user for a map link.' }; }
    let r = await safe(maps.route(this.state.start, to)), estimated = false;
    if (!r) {
      const d = km(this.state.start, to) * 1.4;
      r = { km: d, minutes: (d / 35) * 60, line: [[this.state.start.lat, this.state.start.lon], [to.lat, to.lon]] }; estimated = true;
    }
    this.route = r;
    this.patch({ route: { km: r.km, line: r.line, to, estimated } });
    end(estimated ? 'warn' : 'ok', `${r.km.toFixed(1)} km${estimated ? ' (estimated: the route service is down)' : ''}${to.kind === 'area' ? ', to the middle of your PIN area' : ''}`);
    return { km: +r.km.toFixed(1), destination: to.kind === 'pin' ? 'your map pin' : 'middle of the PIN-code area, because there is no trusted pin', estimated };
  }

  async get_weather() {
    const end = this.step('get_weather', 'Checking the weather for exam day');
    const to = (await this.destination()) || this.state.start, date = this.state.card.date;
    let hours;
    try { hours = await maps.weather(to, date); } catch { this.hours = null; end('warn', 'The weather service is not answering'); return { error: 'Weather unavailable. Say so.' }; }
    if (!hours) { this.hours = null; end('warn', 'Too early for a forecast. Check again in the last two weeks'); this.patch({ weather: null }); return { forecast: 'not available yet, exam is more than 15 days away' }; }
    this.hours = hours;
    const gate = Math.floor((toMin(this.state.card.gateClose) ?? 720) / 60), win = hours.filter((h) => h.hour >= gate - 5 && h.hour <= gate);
    const rain = Math.max(0, ...win.map((h) => h.rain ?? 0)), vis = Math.min(...win.map((h) => h.visibility ?? 1e5)), temps = win.map((h) => h.temp).filter((x) => x != null);
    const w = { rain, fog: vis < 1000, min: Math.round(Math.min(...temps)), max: Math.round(Math.max(...temps)) };
    this.patch({ weather: w });
    end(rain >= 40 || w.fog ? 'warn' : 'ok', `${w.min} to ${w.max}°C, ${rain}% chance of rain${w.fog ? ', fog likely' : ''}`);
    return w;
  }

  async make_plan({ transport, rain, fog, leave_at, delay_minutes } = {}) {
    const s = this.state, before = { transport: s.transport, force: s.force };
    if (transport && TRANSPORT[transport]) s.transport = transport;
    if (rain != null) s.force = { ...s.force, rain };
    if (fog != null) s.force = { ...s.force, fog };
    if (!this.route) { const r = await this.get_route(); if (r.error) return r; }
    if (this.hours === undefined) await this.get_weather();
    const end = this.step('make_plan', 'Working backwards from the gate');
    const gateClose = toMin(s.card.gateClose);
    if (gateClose == null) { end('fail', 'I could not read the gate-closing time'); return { error: 'Gate-closing time unreadable. Ask the user.' }; }
    const args = { gateClose, lead: rulesFor(s.card.exam).lead, routeKm: this.route.km, freeFlow: this.route.minutes, transport: s.transport, hours: this.hours || undefined, force: s.force };
    const base = makePlan(args);
    if (leave_at) { const m = toMin(leave_at); if (m != null) s.leaveAt = m; }
    // A delay counts from the time the user was told before this message, not from the new plan.
    const told = makePlan({ ...args, hours: this.hours || undefined, ...before }).leave;
    if (delay_minutes && !leave_at) s.leaveAt = Math.min((s.leaveAt ?? told) + Math.round(delay_minutes), MINS_DAY);
    const plan = s.leaveAt != null ? makePlan({ ...args, leaveAt: s.leaveAt }) : base;
    this.patch({ plan, inputs: { transport: s.transport, force: s.force, leaveAt: s.leaveAt ?? null } });
    const a = plan.actual;
    end(a && a.status !== 'ok' ? (a.status === 'late' ? 'bad' : 'warn') : 'ok', a ? `Leaving at ${clock(a.leaveAt)} gets you there about ${clock(a.arrive)}` : `Leave by ${clock(plan.leave)}`);
    return {
      leave_by: clock(plan.leave), arrive_about: clock(plan.target), gate_closes: clock(gateClose), latest_possible_leave: clock(plan.latest),
      road_time: span(plan.travel), slowed_by: plan.slowedBy, safety_buffer: span(plan.slack), travel_the_day_before: plan.dayBefore, transport: plan.transport,
      ...(a ? { if_leaving_at: clock(a.leaveAt), then_arrive: clock(a.arrive), minutes_before_gate: a.spare, risk: a.status } : {}),
    };
  }

  async exam_rules() {
    const end = this.step('exam_rules', 'Loading what to carry');
    const r = rulesFor(this.state.card.exam);
    this.patch({ rules: r }); end('ok', `Checklist for ${r.name}`);
    return { carry: r.carry, banned: r.banned, tip: r.tip };
  }

  async ask_user({ question, options = [] }) {
    this.emit({ type: 'ask', question, options: options.slice(0, 3) });
    this.asked = true;
    return { ok: true };
  }
}

const str = (d) => ({ type: 'string', description: d });
const fn = (name, description, properties = {}, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
export const TOOL_DEFS = [
  fn('check_pin', 'Compare the user\'s map pin with the address on the admit card. Always do this before routing the first time.'),
  fn('search_place', 'Search the map for the exam centre, or a road or landmark in its address. Use it when the pin fails or is unconfirmed.', { query: str('Name and city') }, ['query']),
  fn('set_start', 'Change where the user starts from.', { place: str('Place and city') }, ['place']),
  fn('get_route', 'Road distance from the start to the centre. Call again after the start changes.'),
  fn('get_weather', 'Forecast at the centre for exam morning.'),
  fn('make_plan', 'Calculate the leave-by time in code. Call it again whenever something changes. Never calculate times yourself.', {
    transport: { type: 'string', enum: ['car', 'bike', 'auto', 'bus'] },
    rain: { type: 'boolean', description: 'true if the user says it is raining' }, fog: { type: 'boolean', description: 'true if the user says it is foggy' },
    leave_at: str('When the user will really leave, e.g. "10:20 AM"'), delay_minutes: { type: 'number', description: 'Minutes later than planned' },
  }),
  fn('exam_rules', 'What to carry and what is banned for this exam.'),
  fn('ask_user', 'Ask one short question when only the user can decide. Ends your turn.', { question: str('One question'), options: { type: 'array', items: { type: 'string' }, description: 'Up to 3 short answers' } }, ['question']),
];
export const ARGS = {
  search_place: z.object({ query: z.string().min(2).max(160) }),
  set_start: z.object({ place: z.string().min(2).max(160) }),
  make_plan: z.object({ transport: z.enum(['car', 'bike', 'auto', 'bus']).nullish(), rain: z.boolean().nullish(), fog: z.boolean().nullish(), leave_at: z.string().max(20).nullish(), delay_minutes: z.coerce.number().min(-600).max(900).nullish() }),
  ask_user: z.object({ question: z.string().min(3).max(300), options: z.array(z.string().max(60)).max(6).nullish().transform((x) => x || []) }),
};
