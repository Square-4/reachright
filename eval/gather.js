// Collects map evidence for real colleges and for pins moved away from them. Answers are cached in .cache.json.
import fs from 'node:fs';
import { shift } from '../core/geo.js';
import { pinArea, postalInfo, whatsAt, findLandmarks, seedCache, dumpCache } from '../server/maps.js';
const here = new URL('.', import.meta.url);
const cacheFile = new URL('.cache.json', here);
if (fs.existsSync(cacheFile)) seedCache(JSON.parse(fs.readFileSync(cacheFile, 'utf8')));
const centres = JSON.parse(fs.readFileSync(new URL('centres.json', here), 'utf8'));
const MOVES = [['true', 0, 0], ['2 km', 2, 0], ['2 km', 0, -2], ['5 km', -5, 0], ['5 km', 0, 5], ['10 km', 7.1, 7.1]];
const out = [];
for (const c of centres) {
  try {
    const u = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(c.search || `${c.name}, ${c.city}`)}&countrycodes=in&limit=1&format=jsonv2`;
    let hit = dumpCache()[u];
    if (!hit) {
      await new Promise((r) => setTimeout(r, 1200));
      hit = await (await fetch(u, { headers: { 'User-Agent': 'ReachRight/1.0 (evaluation)', 'Accept-Language': 'en' }, signal: AbortSignal.timeout(9000) })).json();
      seedCache({ [u]: hit });
    }
    if (!hit[0]) { console.log(`SKIP ${c.name}: not on the map by name`); continue; }
    const truth = { lat: +hit[0].lat, lon: +hit[0].lon };
    const area = await pinArea(c.pin).catch(() => null);
    const post = await postalInfo(c.pin).catch(() => null);
    const landmarks = await findLandmarks(c.parts, c.city, area);
    const pins = [];
    for (const [label, n, e] of MOVES) {
      const p = shift(truth, n, e);
      pins.push({ label, ...p, at: await whatsAt(p).catch(() => null) });
    }
    out.push({ ...c, found: hit[0].display_name, area, post, landmarks, pins });
    console.log(`OK ${c.name} | ${hit[0].display_name.slice(0, 80)} | landmarks ${[...new Set(landmarks.map((l) => l.name))].join('; ') || 'none'} | ${post?.district}`);
  } catch (err) { console.log(`FAIL ${c.name}: ${err.message}`); }
  fs.writeFileSync(cacheFile, JSON.stringify(dumpCache()));
  fs.writeFileSync(new URL('evidence.json', here), JSON.stringify(out, null, 1));
}
console.log('done', out.length);
