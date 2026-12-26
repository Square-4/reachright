import { Body } from '../server/schema.js';
import { run, readCard } from '../server/agent.js';
import { NoModel } from '../server/llm.js';
import { findPlace } from '../server/maps.js';
import { parsePin } from '../core/geo.js';

export const config = { maxDuration: 60 };

// Best-effort limit per server instance. It protects the free model quota from a runaway tab.
const hits = new Map();
function tooMany(ip, cost) {
  const now = Date.now(), h = (hits.get(ip) || []).filter((x) => now - x.t < 60000);
  const used = h.reduce((a, x) => a + x.c, 0);
  if (used + cost > 40) return true;
  h.push({ t: now, c: cost }); hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return false;
}
const json = (o, status = 200) => Response.json(o, { status, headers: { 'Cache-Control': 'no-store' } });

const SHORT = new Set(['maps.app.goo.gl', 'goo.gl']);
const isGoogle = (h) => SHORT.has(h) || /^(www\.|maps\.)?google\.(com|co\.in)$/.test(h);
/**
 * Links shared from a phone often hold only a place name and an id. The page behind them centres on the visitor, not on
 * the place, and the id is up to 2 km off, so neither is used: a guessed pin would make the check meaningless.
 */
const NAME_ONLY = 'This link has the name of the place but not its location. In Google Maps, press and hold on the exact spot, copy the two numbers that appear, and paste them here.';
/** Follow a shared Google Maps short link. Only Google hosts are ever requested. */
async function openLink(url) {
  let u;
  for (let i = 0; i < 5; i++) {
    const pin = parsePin(url); if (pin) return pin;
    try { u = new URL(url); } catch { return null; }
    if (u.protocol !== 'https:' || !isGoogle(u.hostname)) return null;
    const r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'Mozilla/5.0' } });
    const next = r.headers.get('location');
    if (!next) return null;
    url = new URL(next, u).href;
  }
  return parsePin(url);
}

export async function POST(request) {
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 4_200_000) return json({ error: 'That picture is too large.' }, 413);
    body = Body.safeParse(JSON.parse(raw));
  } catch { return json({ error: 'I could not read that request.' }, 400); }
  if (!body.success) return json({ error: 'Some details are missing or not valid.', fields: body.error.issues.slice(0, 5).map((i) => i.path.join('.')) }, 400);
  const b = body.data, ip = (request.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
  if (tooMany(ip, { read: 4, run: 6, chat: 4 }[b.action] || 1)) return json({ error: 'Too many requests. Wait a minute and try again.' }, 429);

  if (b.action === 'place') {
    try { return json({ places: (await findPlace(b.q, b.near)).slice(0, 5).map((p) => ({ lat: p.lat, lon: p.lon, label: [p.name, p.detail].filter(Boolean).join(', ') })) }); }
    catch { return json({ error: 'Place search is not answering. Try again, or use your current location.' }, 502); }
  }
  if (b.action === 'link') {
    const pin = await openLink(b.url).catch(() => null);
    return pin ? json({ pin }) : json({ error: NAME_ONLY }, 422);
  }
  if (b.action === 'read') {
    try { return json(await readCard(b.image)); }
    catch (e) {
      if (!(e instanceof NoModel)) console.error('read failed:', e.message);
      return json({ error: 'I could not read the card just now. Type the details below instead.' }, 503);
    }
  }

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      let open = true;
      const emit = (e) => { if (open) try { ctrl.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`)); } catch { open = false; } };
      try { await run({ state: b.state, emit, message: b.action === 'chat' ? b.message : undefined, history: b.history }); }
      catch (e) { console.error('run failed:', e.message); emit({ type: 'error', text: 'Something went wrong while planning. Try again.' }); }
      if (open) try { ctrl.close(); } catch { /* the reader has gone */ }
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' } });
}
