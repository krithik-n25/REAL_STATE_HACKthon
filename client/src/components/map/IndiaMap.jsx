import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Search, X } from 'lucide-react';
import BuildingInfo from './BuildingInfo.jsx';
import '../../styles/phase5.css';

const INDIA = [22.5, 79];
const INDIA_ZOOM = 5;
const CITY_ZOOM = 11;
const STREET_ZOOM = 15;
const FLY_SECONDS = 1.6;

const HOUSE = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2" '
  + 'stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg>';
const PIN = L.divIcon({
  className: 'aashray-pin',
  html: `<span class="aashray-pin-drop">${HOUSE}</span>`,
  iconSize: [42, 50],
  iconAnchor: [21, 48],
  popupAnchor: [0, -46],
});

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The page keeps scrolling normally over the map; the wheel zooms only after a click on it.
function WheelAfterClick() {
  const map = useMapEvents({
    click: () => map.scrollWheelZoom.enable(),
    popupopen: () => map.scrollWheelZoom.enable(),
    mouseout: () => map.scrollWheelZoom.disable(),
  });
  return null;
}

// onView(project) runs after the camera has flown to the pin.
// renderStats(project) replaces the price lines in the popup (Admin Desk).
export default function IndiaMap({ projects, onView, actionLabel, renderStats, compact = false }) {
  const mapRef = useRef(null);
  const markers = useRef({});
  const flight = useRef(0);
  const timer = useRef(null);
  const [query, setQuery] = useState('');

  const pins = useMemo(() => projects.filter((p) => p.lat !== null && p.lng !== null), [projects]);
  const cities = useMemo(() => [...new Set(pins.map((p) => p.city))], [pins]);
  const q = query.trim().toLowerCase();
  const results = q
    ? pins.filter((p) => [p.name, p.city, p.locality, p.state].some((text) => text.toLowerCase().includes(q)))
    : [];

  useEffect(() => () => clearTimeout(timer.current), []);

  // Smooth flight, then `after`. A newer flight cancels the older one.
  function fly(move, after) {
    const map = mapRef.current;
    if (!map) return;
    const id = ++flight.current;
    const land = () => {
      if (id !== flight.current) return;
      flight.current += 1;
      clearTimeout(timer.current);
      after?.();
    };
    clearTimeout(timer.current);
    map.closePopup();
    move(map, { duration: FLY_SECONDS, animate: !reducedMotion() });
    map.once('moveend', land);
    // moveend is not sent when the map is already there, so the timer makes sure we always land.
    timer.current = setTimeout(land, reducedMotion() ? 0 : FLY_SECONDS * 1000 + 300);
  }

  const showPin = (p) => {
    setQuery('');
    fly((map, o) => map.flyTo([p.lat, p.lng], CITY_ZOOM, o), () => markers.current[p.id]?.openPopup());
  };
  const showCity = (city) => {
    const inCity = pins.filter((p) => p.city === city);
    if (inCity.length === 1) showPin(inCity[0]);
    else fly((map, o) => map.flyToBounds(inCity.map((p) => [p.lat, p.lng]), { ...o, padding: [90, 90], maxZoom: CITY_ZOOM }));
  };
  const view = (p) => fly((map, o) => map.flyTo([p.lat, p.lng], STREET_ZOOM, o), () => onView(p));

  return (
    <div className={`india-map ${compact ? 'india-map--compact' : ''}`}>
      <MapContainer ref={mapRef} center={INDIA} zoom={INDIA_ZOOM} minZoom={4} scrollWheelZoom={false} zoomControl className="india-map-canvas">
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} attribution="© OpenStreetMap contributors" />
        <WheelAfterClick />
        {pins.map((p) => (
          <Marker
            key={p.id}
            position={[p.lat, p.lng]}
            icon={PIN}
            title={p.name}
            alt={`${p.name}, ${p.location}`}
            ref={(m) => { if (m) markers.current[p.id] = m; else delete markers.current[p.id]; }}
          >
            <Popup minWidth={230} maxWidth={230} autoPanPaddingTopLeft={[16, 130]}>
              <BuildingInfo project={p} actionLabel={actionLabel} onView={view}>{renderStats?.(p)}</BuildingInfo>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      <div className="map-tools">
        <form className="map-search" role="search" onSubmit={(e) => { e.preventDefault(); if (results[0]) showPin(results[0]); }}>
          <Search size={17} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
            placeholder="Search a building, city or area"
            aria-label="Search a building, city or area"
          />
          {query && <button type="button" className="input-icon-btn" onClick={() => setQuery('')} aria-label="Clear search"><X size={15} /></button>}
        </form>
        {q && (
          <ul className="map-results">
            {results.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => showPin(p)}>
                  <MapPin size={16} />
                  <span><strong>{p.name}</strong><span className="muted small">{[p.locality, p.city, p.state].filter(Boolean).join(', ')}</span></span>
                </button>
              </li>
            ))}
            {results.length === 0 && <li className="map-no-result muted small">No Aashray building found for “{query.trim()}”</li>}
          </ul>
        )}
        <div className="map-cities">
          <button type="button" className="chip" onClick={() => fly((map, o) => map.flyTo(INDIA, INDIA_ZOOM, o))}>All India</button>
          {cities.map((c) => <button key={c} type="button" className="chip" onClick={() => showCity(c)}>{c}</button>)}
        </div>
      </div>
    </div>
  );
}
