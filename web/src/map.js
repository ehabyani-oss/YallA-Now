// Hotel location map (Leaflet + OpenStreetMap tiles). Loaded only on hotel pages that have coordinates,
// so the home page doesn't download Leaflet. OSM's tile policy requires the attribution below.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// approx: a sample hotel with no real address, so show the neighbourhood as a shaded circle instead of a pin.
export function mountMap(el, { lat, lng, label, approx = false }) {
  const map = L.map(el, { scrollWheelZoom: false, attributionControl: true }).setView([lat, lng], approx ? 13 : 15);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map);
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0f6e5c';
  if (approx) {
    L.circle([lat, lng], { radius: 900, color: accent, weight: 2, fillColor: accent, fillOpacity: 0.15 }).addTo(map);
  } else {
    L.circleMarker([lat, lng], { radius: 10, color: '#ffffff', weight: 3, fillColor: accent, fillOpacity: 1 })
      .addTo(map)
      .bindTooltip(label, { direction: 'top', offset: [0, -10] });
  }
  return map;
}
