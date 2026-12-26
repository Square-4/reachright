import test from 'node:test';
import assert from 'node:assert/strict';
import { calendar, utcStamp, shareText } from '../core/export.js';
import { samples, partsOf } from '../core/samples.js';
import { makePlan, toMin } from '../core/planner.js';
import { examKey } from '../core/rules.js';
import { Card } from '../server/schema.js';
import { isCentre } from '../server/tools.js';
import { inventedTimes, summary } from '../server/agent.js';

const [s] = samples(), plan = makePlan({ gateClose: toMin(s.card.gateClose), routeKm: 30, freeFlow: 40 });
test('calendar times are India time', () => {
  assert.equal(utcStamp('2027-01-24', 810), '20270124T080000Z'); assert.equal(utcStamp('2027-01-24', 60), '20270123T193000Z');
});
test('calendar is valid: folded lines, matched blocks, alarms', () => {
  const c = calendar({ card: s.card, plan });
  assert.ok(c.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
  assert.equal(c.match(/BEGIN:VEVENT/g).length, 3); assert.equal(c.match(/^BEGIN:/gm).length, c.match(/^END:/gm).length);
  assert.ok(c.includes('LEAVE NOW')); assert.ok(calendar({ card: s.card, plan: { ...plan, dayBefore: true } }).includes('Travel to your exam city'));
});
test('the message to parents never hides a doubtful pin', () => {
  assert.match(shareText({ card: s.card, plan, check: { status: 'mismatch' } }), /NOT confirmed/);
});
test('all samples are valid cards', () => { for (const x of samples()) assert.equal(Card.safeParse(x.card).success, true, x.id); });
test('finds useful address parts', () => {
  assert.deepEqual(partsOf('Ashok Rajpath, Mahendru, Patna, Bihar 800006', 'Patna', 'Bihar', ''), ['Ashok Rajpath', 'Mahendru']);
});
test('picks the right rule list', () => {
  assert.equal(examKey('NEET (UG) 2027'), 'neet'); assert.equal(examKey('NEET PG'), 'other'); assert.equal(examKey('JEE Main 2027'), 'jee'); assert.equal(examKey('JEE Advanced'), 'other'); assert.equal(examKey('SSC CGL'), 'other');
});
test('catches a clock time the tools never produced', () => {
  const ev = '{"leave_by":"10:35 AM","gate_closes":"1:30 PM"}';
  assert.equal(inventedTimes('Leave by 10:35 AM. Gate closes 1:30 PM.', ev).length, 0);
  assert.equal(inventedTimes('Leave by 9:50 AM.', ev).length, 1);
});
test('the backup summary states the gate and the pin problem', () => {
  const t = summary({ plan, check: { status: 'mismatch' } }, s.card); assert.match(t, /1:30 PM/); assert.match(t, /does not match/);
});
test('a road is never offered as the exam centre', () => {
  assert.equal(isCentre('Station Road', 'Sarvodaya Model Inter College'), false);
  assert.equal(isCentre('Civil Lines Inter College', 'Sarvodaya Model Inter College'), false);
  assert.equal(isCentre('Sarvodaya Inter College', 'Sarvodaya Model Inter College'), true);
});
