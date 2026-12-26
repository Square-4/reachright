// Scores the pin check on real colleges. `npm run eval` works offline from evidence.json.
import fs from 'node:fs';
import { checkPin } from '../core/pin.js';
const data = JSON.parse(fs.readFileSync(new URL('evidence.json', import.meta.url), 'utf8'));
const skip = JSON.parse(fs.readFileSync(new URL('excluded.json', import.meta.url), 'utf8'));
const rows = data.filter((c) => !skip[`${c.name}, ${c.city}`]);
const verbose = process.argv.includes('-v');
function score(set) {
  const t = {};
  for (const c of set) for (const p of c.pins) {
    const r = checkPin({ pin: p, card: { pin: c.pin, district: c.post?.district, state: c.state || c.post?.state }, at: p.at, area: c.area, landmarks: c.landmarks });
    (t[p.label] ??= { n: 0, mismatch: 0, unconfirmed: 0, consistent: 0 }).n++; t[p.label][r.status]++;
    if (verbose && ((p.label === 'true' && r.status !== 'consistent') || (p.label !== 'true' && r.status === 'consistent'))) console.log(`  ${c.name}, ${c.city} [${p.label}] ${r.status}: ${r.signals.map((s) => `${s.id}:${s.level}`).join(' ')}`);
  }
  return t;
}
const show = (name, set) => { console.log(`\n${name} (${set.length} colleges)`); console.table(score(set)); };
show('All', rows);
