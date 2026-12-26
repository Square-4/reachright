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
