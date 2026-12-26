import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { km, mapsUrl, parsePin, shift } from '../core/geo.js';
import { checkPin, samePlace } from '../core/pin.js';

test('reads pasted Google Maps links and coordinates', () => {
  assert.deepEqual(parsePin('https://www.google.com/maps/place/X/@28.8,78.7,15z/data=!3m1!4b1!4m6!3m5!8m2!3d28.8386!4d78.7733'), { lat: 28.8386, lon: 78.7733 });
  assert.deepEqual(parsePin('https://maps.google.com/?q=28.8386,78.7733'), { lat: 28.8386, lon: 78.7733 });
  assert.deepEqual(parsePin('28.8386, 78.7733'), { lat: 28.8386, lon: 78.7733 });
  for (const bad of ['', 'hello', '51.50, -0.12', 'https://maps.app.goo.gl/abc', '100%']) assert.equal(parsePin(bad), null, bad);
});
test('distance and shift agree', () => {
  const p = { lat: 28.8, lon: 78.7 }; assert.ok(Math.abs(km(p, shift(p, 3, 4)) - 5) < 0.05);
});
test('spelling drift is the same place, different cities are not', () => {
  assert.ok(samePlace('Muzaffarpur', 'Muzzaffarpur')); assert.ok(samePlace('Moradabad District', 'moradabad'));
  assert.ok(!samePlace('Moradabad', 'Nainital')); assert.ok(!samePlace('', 'Delhi'));
});
const card = { pin: '244001', district: 'Moradabad', state: 'Uttar Pradesh' };
const pin = { lat: 28.8386, lon: 78.7733 };
test('wrong state is a mismatch', () => {
  assert.equal(checkPin({ pin, card, at: { pin: '263141', district: ['Nainital'], state: 'Uttarakhand' } }).status, 'mismatch');
});
test('a lone PIN-code difference is a doubt, not an alarm', () => {
  const r = checkPin({ pin, card, area: pin, landmarks: [{ name: 'Station Road', ...pin }], at: { pin: '244002', district: ['Moradabad'], state: 'Uttar Pradesh' } });
  assert.equal(r.status, 'unconfirmed');
});
test('no evidence is never reported as fine', () => {
  assert.equal(checkPin({ pin, card }).status, 'unconfirmed');
  assert.equal(checkPin({ pin, card, at: { pin: '244001', district: ['Moradabad'], state: 'Uttar Pradesh' }, area: pin }).status, 'unconfirmed');
});
test('everything fitting is only ever "consistent"', () => {
  const r = checkPin({ pin, card, area: pin, landmarks: [{ name: 'Station Road', ...pin }], at: { pin: '244001', district: ['Moradabad'], state: 'Uttar Pradesh' } });
  assert.equal(r.status, 'consistent');
});
test('PIN code and landmark both wrong is a mismatch', () => {
  const r = checkPin({ pin, card, area: pin, landmarks: [{ name: 'Station Road', ...shift(pin, 5, 0) }], at: { pin: '244102', district: ['Moradabad'], state: 'Uttar Pradesh' } });
  assert.equal(r.status, 'mismatch');
});
test('real colleges: no wrong pin is ever called consistent, no correct pin is called wrong', () => {
  const dir = new URL('../eval/', import.meta.url), read = (f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
  const skip = read('excluded.json');
  let wrong = 0;
  for (const c of read('evidence.json').filter((x) => !skip[`${x.name}, ${x.city}`])) for (const p of c.pins) {
    const { status } = checkPin({ pin: p, card: { pin: c.pin, district: c.post?.district, state: c.state }, at: p.at, area: c.area, landmarks: c.landmarks });
    if (p.label === 'true') assert.notEqual(status, 'mismatch', c.name);
    else { wrong++; assert.notEqual(status, 'consistent', `${c.name} ${p.label}`); }
  }
  assert.ok(wrong >= 100);
});
test('reads what phones really paste', () => {
  assert.deepEqual(parsePin(`25°36'41.0"N 85°07'29.9"E`), { lat: 25.611389, lon: 85.124972 });
  assert.deepEqual(parsePin('https://www.google.com/maps/place/25%C2%B036%2741.0%22N+85%C2%B007%2729.9%22E/data=x'), { lat: 25.611389, lon: 85.124972 });
  assert.equal(mapsUrl('Patna College https://maps.app.goo.gl/AbC123?g_st=aw'), 'https://maps.app.goo.gl/AbC123?g_st=aw');
  assert.equal(mapsUrl('https://google.com.evil.com/maps'), null);
  assert.equal(parsePin('https://www.google.com/maps/place/Patna+College/data=!4m2!3m1!1s0x140d7ef4cbe1e381:0x775ba2c14e2ee345'), null);
});
