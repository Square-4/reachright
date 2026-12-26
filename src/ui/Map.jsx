import { useEffect, useRef } from 'react';
import L from 'leaflet';
const dot = (cls, text) => L.divIcon({ className: '', html: `<span class="mk ${cls}">${text}</span>`, iconSize: [0, 0] });

export default function Map({ start, pin, check, route, suggestions, onPick, height }) {
  const el = useRef(null), map = useRef(null), layer = useRef(null), pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const m = L.map(el.current, { scrollWheelZoom: false, zoomAnimation: !still, fadeAnimation: !still, attributionControl: true }).setView([23.5, 80], 4);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(m);
    m.on('click', (e) => pick.current?.({ lat: +e.latlng.lat.toFixed(6), lon: +e.latlng.lng.toFixed(6) }));
    layer.current = L.layerGroup().addTo(m); map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(el.current);
    return () => { ro.disconnect(); m.stop(); m.remove(); };
  }, []);
  useEffect(() => {
    const g = layer.current, m = map.current; if (!g) return;
    g.clearLayers(); const pts = [], add = (p, cls, text) => { L.marker([p.lat, p.lon], { icon: dot(cls, text), keyboard: false }).addTo(g); pts.push([p.lat, p.lon]); };
    if (check?.area) { L.circle([check.area.lat, check.area.lon], { radius: 6000, color: '#14130f', weight: 1.5, dashArray: '4 5', fillColor: '#ffd21f', fillOpacity: 0.16, interactive: false }).addTo(g); pts.push([check.area.lat, check.area.lon]); }
    if (route?.line) { L.polyline(route.line, { color: '#fff', weight: 9, interactive: false }).addTo(g); L.polyline(route.line, { color: '#14130f', weight: 5, interactive: false }).addTo(g); }
    suggestions?.forEach((s, i) => add(s, 'hint', String.fromCharCode(65 + i)));
    if (start) add(start, 'from', 'Start');
    if (pin) add(pin, { mismatch: 'bad', consistent: 'ok', unconfirmed: 'warn' }[check?.status] || 'plain', { mismatch: 'Wrong pin', consistent: 'Centre', unconfirmed: 'Not confirmed' }[check?.status] || 'Centre');
    if (route?.to?.kind === 'area') add(route.to, 'area', 'PIN area');
    if (pts.length > 1) m.fitBounds(pts, { padding: [46, 46], maxZoom: 14, animate: false }); else if (pts.length) m.setView(pts[0], 13, { animate: false });
  }, [start, pin, check, route, suggestions]);
  return <div ref={el} className="map" style={{ height }} role="region" aria-label="Map of your route and exam centre" />;
}
