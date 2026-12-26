// Everything the app depends on is switched off here. The samples must still work, and a real card must fail politely.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.GEMINI_API_KEYS = ''; process.env.AMD_API_KEYS = '';
globalThis.fetch = async () => { throw new TypeError('network is off'); };
const { run } = await import('../server/agent.js');
const { POST } = await import('../api/agent.js');
const { samples } = await import('../core/samples.js');
const { toMin, clock } = await import('../core/planner.js');

const base = (s) => ({ card: s.card, pin: s.pin, start: s.start, transport: s.transport, force: {}, leaveAt: null, pinStatus: null });
async function go(state, message) {
  const ev = []; await run({ state, message, emit: (e) => ev.push(e) });
  return { ev, say: ev.filter((e) => e.type === 'say').at(-1)?.text, found: Object.assign({}, ...ev.filter((e) => e.type === 'state').map((e) => e.patch)), last: ev.at(-1) };
}
for (const s of samples()) test(`sample "${s.id}" gives a full plan with every service down`, async () => {
  const r = await go(base(s));
  assert.ok(r.found.plan && r.found.rules && r.found.route); assert.equal(r.found.check.status, s.id === 'engineering' ? 'consistent' : 'mismatch');
  assert.ok(r.say.length > 20); assert.equal(r.last.type, 'done'); assert.ok(r.ev.some((e) => e.type === 'mode' && e.model === null));
});
const [med] = samples();
test('a failed pin is not used as the destination in follow-up messages', async () => {
  const r = await go({ ...base(med), pinStatus: 'mismatch' }, 'I am 40 min late');
  assert.equal(r.found.route.to.kind, 'area');
});
test('a delay counts from the time the student was told, even if rain changes the plan', async () => {
  const first = await go(base(med)), told = first.found.plan.leave;
  const r = await go({ ...base(med), pinStatus: 'mismatch' }, 'I am 90 min late and it is raining');
  assert.ok(r.found.plan.leave < told, 'rain means an earlier leaving time');
  assert.equal(r.found.plan.actual.leaveAt, told + 90);
});
test('the message is blunt when the student will be late', async () => {
  const r = await go({ ...base(med), pinStatus: 'mismatch' }, 'I am 3 hours late');
  assert.equal(r.found.plan.actual.status, 'late'); assert.match(r.say, /after the gate closes/);
});
test('the gate time is what the card says', async () => {
  const r = await go(base(med)); assert.equal(clock(r.found.plan.gateClose), clock(toMin(med.card.gateClose)));
});
test('a card with unknown places still ends cleanly', async () => {
  const card = { ...med.card, pin: '560001', city: 'Bengaluru', state: 'Karnataka', address: 'MG Road, Bengaluru', parts: ['MG Road'] };
  const r = await go({ ...base(med), card, pin: { lat: 12.975, lon: 77.606 }, start: { lat: 12.9, lon: 77.5, label: 'Home' } });
  assert.equal(r.last.type, 'done'); assert.equal(r.found.check.status, 'unconfirmed'); assert.ok(r.found.plan);
});
test('the API refuses bad requests and non-Google links', async () => {
  const post = (b) => POST(new Request('http://x/api/agent', { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b) }));
  assert.equal((await post('nope')).status, 400); assert.equal((await post({ action: 'run' })).status, 400);
  assert.equal((await post({ action: 'link', url: 'http://169.254.169.254/latest' })).status, 422);
  assert.equal((await post({ action: 'link', url: 'https://maps.app.goo.gl.evil.com/x' })).status, 422);
  assert.equal((await post({ action: 'read', image: 'data:image/png;base64,AAAA' })).status, 503);
});
test('one person cannot use up the free quota', async () => {
  let last; for (let i = 0; i < 45; i++) last = await POST(new Request('http://x/api/agent', { method: 'POST', headers: { 'x-forwarded-for': '9.9.9.9' }, body: JSON.stringify({ action: 'link', url: 'https://example.com' }) }));
  assert.equal(last.status, 429);
});
test('an early shift never tells the student to go the same morning', async () => {
  const r = await go(base(samples()[1])); assert.equal(r.found.plan.dayBefore, true); assert.match(r.say, /^Travel the day before/);
});
