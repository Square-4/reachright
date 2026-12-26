/** Great-circle distance in km. */
export function km(a, b) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Move a point by north/east km. Used by the evaluation to make wrong pins. */
export function shift(p, north, east) {
  return { lat: p.lat + north / 110.57, lon: p.lon + east / (111.32 * Math.cos((p.lat * Math.PI) / 180)) };
}

export function inIndia(p) {
  return p && p.lat > 6 && p.lat < 37.5 && p.lon > 68 && p.lon < 97.5;
}

/**
 * Read a location from what people actually paste: a full Google Maps link or "lat, lon".
 * The place marker (!3d!4d) wins over the map centre (@lat,lon), which moves when you scroll.
 */
export function parsePin(text) {
  const s = decodeURIComponent(String(text || '').trim().replace(/%(?![0-9a-f]{2})/gi, '%25'));
  // 25°36'41.0"N 85°07'29.9"E, which Google Maps shows for a dropped pin.
  const dms = s.match(/(\d{1,2})°(\d{1,2})['′](\d{1,2}(?:\.\d+)?)["″]N[\s+,]+(\d{1,3})°(\d{1,2})['′](\d{1,2}(?:\.\d+)?)["″]E/);
  if (dms && !/!3d/.test(s)) {
    const [a, b, c, d, e, f] = dms.slice(1).map(Number), pt = { lat: +(a + b / 60 + c / 3600).toFixed(6), lon: +(d + e / 60 + f / 3600).toFixed(6) };
    return inIndia(pt) ? pt : null;
  }
  const pats = [
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&](?:q|query|destination|ll|center)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /^\(?(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)\)?$/,
  ];
  for (const p of pats) {
    const m = s.match(p);
    if (m) {
      const pt = { lat: +m[1], lon: +m[2] };
      return inIndia(pt) ? pt : null;
    }
  }
  return null;
}

/** The Google Maps link inside a shared message such as "Patna College https://maps.app.goo.gl/abc". */
export function mapsUrl(text) {
  return String(text || '').match(/https:\/\/(?:maps\.app\.goo\.gl|goo\.gl|(?:www\.|maps\.)?google\.(?:com|co\.in))\/\S*/)?.[0] || null;
}
