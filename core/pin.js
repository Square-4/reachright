import { km } from './geo.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ')
  .replace(/\b(district|division|city|tehsil|taluka|urban|rural)\b/g, ' ').replace(/\s+/g, ' ').trim();

/** Same place name, allowing for spelling drift (Muzaffarpur / Muzzaffarpur). */
export function samePlace(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  return editDistance(x, y) <= Math.max(1, Math.floor(Math.min(x.length, y.length) / 6));
}

function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// Distances in km. The effect of these limits is measured on 24 real colleges: run `npm run eval`.
export const LIMITS = { farFromPinArea: 12, oddFromPinArea: 6, nearLandmark: 1.5, farFromLandmark: 2.5 };

/**
 * Compare a map pin with the address printed on the admit card.
 *
 * status:
 *   mismatch    strong evidence the pin is the wrong place
 *   unconfirmed something does not fit, or there is too little evidence
 *   consistent  the evidence fits. This is NOT proof that the gate is here.
 *
 * @param {object} e evidence gathered by the tools
 * @param {{lat:number,lon:number}} e.pin
 * @param {{pin:string,district?:string,state?:string}} e.card
 * @param {{pin?:string,district?:string[],state?:string}} [e.at]   what is really at the pin
 * @param {{lat:number,lon:number}} [e.area]                         centre of the PIN-code area
 * @param {{name:string,lat:number,lon:number}[]} [e.landmarks]      address parts found on the map
 */
export function checkPin({ pin, card, at, area, landmarks = [] }) {
  const L = LIMITS, signals = [];
  const add = (id, level, text) => signals.push({ id, level, text });

  if (at?.state && card.state) {
    if (samePlace(at.state, card.state)) add('state', 'ok', `Same state: ${card.state}`);
    else add('state', 'bad', `The pin is in ${at.state}. Your card says ${card.state}.`);
  }
  if (at?.district?.length && card.district) {
    if (at.district.some((d) => samePlace(d, card.district))) add('district', 'ok', `Same district: ${card.district}`);
    else add('district', 'warn', `The pin is in ${at.district[0]}. PIN ${card.pin} belongs to ${card.district}.`);
  }
  if (at?.pin && card.pin) {
    if (at.pin === card.pin) add('pincode', 'ok', `PIN code matches: ${card.pin}`);
    else add('pincode', 'warn', `The map shows PIN ${at.pin} here. Your card says ${card.pin}.`);
  }
  if (area) {
    const d = km(pin, area);
    if (d > L.farFromPinArea) add('area', 'bad', `The pin is ${d.toFixed(0)} km from the middle of PIN area ${card.pin}.`);
    else if (d > L.oddFromPinArea) add('area', 'warn', `The pin is ${d.toFixed(1)} km from the middle of PIN area ${card.pin}.`);
    else add('area', 'ok', `Within ${d.toFixed(1)} km of the middle of PIN area ${card.pin}`);
  }
  if (landmarks.length) {
    const near = landmarks.map((l) => ({ ...l, d: km(pin, l) })).sort((a, b) => a.d - b.d)[0];
    if (near.d > L.farFromLandmark) add('landmark', 'warn', `"${near.name}" from your address is ${near.d.toFixed(1)} km away from this pin.`);
    else if (near.d <= L.nearLandmark) add('landmark', 'ok', `"${near.name}" from your address is ${near.d.toFixed(1)} km from the pin`);
    else add('landmark', 'info', `"${near.name}" from your address is ${near.d.toFixed(1)} km from the pin`);
  }

  const has = (id, lv) => signals.some((s) => s.id === id && s.level === lv);
  const count = (lv) => signals.filter((s) => s.level === lv).length;
  const warn = count('warn');

  // Map data often has the wrong PIN code for a correct place, so that difference alone is only a doubt.
  // Together with a far-away landmark or another district it is strong evidence.
  // We tried passing pins whose only problem was the PIN code: 10 of 96 wrong pins 2 to 5 km away then looked fine.
  // Telling a student a wrong pin is fine is the worst mistake here, so any doubt stays a doubt.
  let status;
  if (count('bad') || warn >= 3 || (has('pincode', 'warn') && has('landmark', 'warn')) || (has('district', 'warn') && warn >= 2)) status = 'mismatch';
  else if (has('landmark', 'ok') && count('ok') >= 3 && !warn) status = 'consistent';
  else status = 'unconfirmed';
  return { status, signals };
}
