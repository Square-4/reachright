import test from 'node:test';
import assert from 'node:assert/strict';
import { toMin, clock, span, baseMinutes, travelBack, travelForward, makePlan } from '../core/planner.js';

test('reads the time formats printed on admit cards', () => {
  assert.equal(toMin('01:30 PM'), 810); assert.equal(toMin('1.30 pm'), 810); assert.equal(toMin('13:30'), 810);
  assert.equal(toMin('12:00 AM'), 0); assert.equal(toMin('12:15 PM'), 735);
  for (const bad of ['', null, '25:00', '13:30 PM', '9:75', 'noon']) assert.equal(toMin(bad), null, String(bad));
});
test('writes times people can read', () => {
  assert.equal(clock(810), '1:30 PM'); assert.equal(clock(0), '12:00 AM'); assert.equal(clock(-30), '11:30 PM');
  assert.equal(span(149), '2 h 29 min'); assert.equal(span(120), '2 h'); assert.equal(span(45), '45 min');
});
test('never trusts free-flow time: Patna to Muzaffarpur is not 53 minutes', () => {
  const m = baseMinutes(71.7, 53); assert.ok(m > 110 && m < 180, `${m}`);
});
test('longer routes never take less time', () => {
  let last = 0; for (let k = 1; k <= 300; k++) { const m = baseMinutes(k, k * 0.8); assert.ok(m > last); last = m; }
});
test('going back and then forward gives the same arrival', () => {
  for (const arrive of [450, 600, 750, 810, 1100]) for (const base of [12, 44.4, 97, 160]) {
    const b = travelBack(arrive, base); assert.ok(Math.abs(travelForward(b.depart, base) - arrive) < 1.5);
  }
});
test('rain, fog and rush hour only ever make you leave earlier', () => {
  const i = { gateClose: 810, routeKm: 14, freeFlow: 22 }, dry = makePlan(i);
  assert.ok(makePlan({ ...i, force: { rain: true } }).leave < dry.leave);
  assert.ok(makePlan({ ...i, force: { fog: true } }).leave < dry.leave);
  assert.ok(makePlan({ ...i, transport: 'bus' }).leave < dry.leave);
  assert.deepEqual(makePlan({ ...i, hours: [11, 12].map((hour) => ({ hour, rain: 80 })) }).slowedBy.includes('rain'), true);
});
test('leaving at the planned time always beats the gate with room to spare', () => {
  for (let k = 0.5; k < 120; k += 3.7) for (const gateClose of [510, 810, 870]) for (const transport of ['car', 'bus', 'auto', 'bike']) {
    const i = { gateClose, routeKm: k, freeFlow: k * 1.1, transport }, p = makePlan(i);
    const a = makePlan({ ...i, leaveAt: p.leave }).actual;
    assert.ok(a.spare >= 60, `${k} km ${transport}: ${a.spare}`); assert.ok(p.latest > p.leave);
  }
});
test('says plainly when you will miss the gate', () => {
  const i = { gateClose: 810, routeKm: 20, freeFlow: 30 }, p = makePlan(i);
  assert.equal(makePlan({ ...i, leaveAt: p.leave }).actual.status, 'ok');
  assert.equal(makePlan({ ...i, leaveAt: 800 }).actual.status, 'late');
  assert.ok(['danger', 'tight'].includes(makePlan({ ...i, leaveAt: p.latest }).actual.status));
});
test('tells you to travel the day before for far centres and early shifts', () => {
  assert.equal(makePlan({ gateClose: 810, routeKm: 180, freeFlow: 190 }).dayBefore, true);
  assert.equal(makePlan({ gateClose: 510, routeKm: 50, freeFlow: 60 }).dayBefore, true);
  assert.equal(makePlan({ gateClose: 810, routeKm: 9, freeFlow: 15 }).dayBefore, false);
});
