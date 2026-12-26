// Saves the map answers for the three samples, so they keep working when a free map service is down.
import fs from 'node:fs';
import { Session } from '../server/tools.js';
import { dumpCache, seedCache } from '../server/maps.js';
import { samples } from '../core/samples.js';
const file = new URL('../server/sample-answers.js', import.meta.url);
seedCache((await import(file)).default);
for (const s of samples()) {
  const x = new Session({ ...s, force: {}, leaveAt: null }, (e) => { if (e.type === 'step' && e.status !== 'run') console.log(`${s.id}: ${e.label} -> ${e.status}: ${e.detail}`); });
  await x.check_pin(); await x.search_place({ query: `${s.card.centre} ${s.card.city}` }); await x.get_route(); await x.make_plan();
}
const keep = Object.fromEntries(Object.entries(dumpCache()).filter(([k]) => !k.includes('open-meteo')));
fs.writeFileSync(file, `// Made by scripts/warm-samples.js from OpenStreetMap, OSRM and India Post data. Do not edit by hand.\nexport default ${JSON.stringify(keep)};\n`);
console.log(Object.keys(keep).length, 'answers saved,', Math.round(fs.statSync(file).size / 1024), 'KB');
