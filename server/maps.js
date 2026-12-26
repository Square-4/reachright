import { km, inIndia } from '../core/geo.js';

const UA = 'ReachRight/1.0 (hackathon project; exam travel planner)';
import sampleAnswers from './sample-answers.js';
const cache = new Map(Object.entries(sampleAnswers));
/** Lets the evaluation and the built-in samples replay stored answers. */
export function seedCache(entries) { for (const [k, v] of Object.entries(entries)) cache.set(k, v); }
export function dumpCache() { return Object.fromEntries(cache); }

export class ServiceError extends Error {}

async function getJson(url, { timeout = 7000, tries = 2, service }) {
  if (cache.has(url)) return cache.get(url);
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      if (service === 'nominatim') await nominatimTurn();
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en' }, signal: AbortSignal.timeout(timeout) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (cache.size > 2000) { cache.clear(); seedCache(sampleAnswers); }
      cache.set(url, data);
      return data;
    } catch (e) { last = e; }
  }
  throw new ServiceError(`${service} did not answer (${last?.message || 'unknown error'})`);
}

// Nominatim allows one request a second. Calls queue behind each other.
let turn = Promise.resolve();
function nominatimTurn() {
  const mine = turn;
  turn = turn.then(() => new Promise((r) => setTimeout(r, 1100)));
  return mine;
}

const round = (n) => Number(n).toFixed(5);

/** The middle of a PIN-code area. */
export async function pinArea(pin) {
  const d = await getJson(`https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(pin)}&country=India&format=jsonv2&limit=1`, { service: 'nominatim' });
  if (!d[0]) return null;
  const p = { lat: +d[0].lat, lon: +d[0].lon };
  return inIndia(p) ? p : null;
}

/** District and state for a PIN code, from India Post data. */
export async function postalInfo(pin) {
  const d = await getJson(`https://api.postalpincode.in/pincode/${encodeURIComponent(pin)}`, { service: 'India Post lookup' });
  const o = d?.[0]?.PostOffice;
  if (!o?.length) return null;
  return { district: o[0].District, state: o[0].State, offices: o.map((x) => x.Name).slice(0, 12) };
}

/** What is really at a point on the map. */
export async function whatsAt(p) {
  const d = await getJson(`https://nominatim.openstreetmap.org/reverse?lat=${round(p.lat)}&lon=${round(p.lon)}&zoom=18&addressdetails=1&format=jsonv2`, { service: 'nominatim' });
  const a = d?.address;
  if (!a) return null;
  return {
    pin: a.postcode?.replace(/\s/g, ''),
    district: [...new Set([a.state_district, a.county, a.city, a.city_district, a.town].filter(Boolean))],
    state: a.state || a['ISO3166-2-lvl4'],
    place: [a.amenity, a.building, a.road, a.neighbourhood, a.suburb, a.village].filter(Boolean).slice(0, 4).join(', '),
    label: d.display_name,
  };
}

const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
const STOP = new Set(['road', 'marg', 'path', 'street', 'nagar', 'near', 'opp', 'opposite', 'behind', 'the', 'and', 'area', 'colony', 'chowk', 'post', 'office', 'dist', 'district']);

async function photon(q, near, limit = 6) {
  const bias = near ? `&lat=${round(near.lat)}&lon=${round(near.lon)}` : '';
  const d = await getJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}${bias}&limit=${limit}&lang=en`, { service: 'Photon' });
  return (d.features || []).map((f) => ({
    name: f.properties.name || f.properties.street || '',
    detail: [f.properties.district, f.properties.city, f.properties.county, f.properties.state].filter(Boolean).join(', '),
    pin: f.properties.postcode,
    lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
  })).filter(inIndia);
}

/** Find the roads, areas and landmarks printed in the address. Keeps only real name matches close to the PIN area. */
export async function findLandmarks(parts, city, area) {
  const out = [];
  await Promise.all(parts.slice(0, 4).map(async (part) => {
    const need = words(part);
    if (!need.length) return;
    try {
      const hits = await photon(`${part}, ${city}`, area);
      const good = hits.filter((h) => {
        const w = words(`${h.name}`);
        return need.every((n) => w.includes(n)) && (!area || km(h, area) < 12);
      });
      for (const g of good.slice(0, 3)) out.push({ name: part, lat: g.lat, lon: g.lon });
    } catch { /* one missing landmark must not stop the check */ }
  }));
  return out;
}

/** Search for a place by name, for the starting point and for centre suggestions. */
export async function findPlace(q, near) {
  return photon(q, near, 6);
}

/** Driving route from OSRM. Free-flow time only; the planner corrects it. */
export async function route(from, to) {
  const d = await getJson(`https://router.project-osrm.org/route/v1/driving/${round(from.lon)},${round(from.lat)};${round(to.lon)},${round(to.lat)}?overview=simplified&geometries=geojson`, { service: 'OSRM', timeout: 8000 });
  const r = d?.routes?.[0];
  if (!r) throw new ServiceError('No road route found');
  return { km: r.distance / 1000, minutes: r.duration / 60, line: r.geometry.coordinates.map(([x, y]) => [y, x]) };
}

/** Hourly forecast for one place and date. Null when the date is beyond the 16-day forecast. */
export async function weather(p, date) {
  const days = (new Date(`${date}T00:00:00+05:30`) - Date.now()) / 864e5;
  if (days > 15 || days < -1) return null;
  const d = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${round(p.lat)}&longitude=${round(p.lon)}&hourly=temperature_2m,precipitation_probability,visibility&timezone=Asia%2FKolkata&start_date=${date}&end_date=${date}`, { service: 'Open-Meteo' });
  const h = d.hourly;
  return h.time.map((t, i) => ({ hour: +t.slice(11, 13), temp: h.temperature_2m[i], rain: h.precipitation_probability[i], visibility: h.visibility?.[i] }));
}
