import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { NEW_PIN } from './pin.js';
import '../../styles/phase5.css';

const round = (v) => Math.round(v * 100000) / 100000;   // about 1 metre

function ClickToDrop({ onPick }) {
  useMapEvents({ click: (e) => onPick(round(e.latlng.lat), round(e.latlng.lng)) });
  return null;
}

// Click the map to drop the pin, drag it to correct it. pin = [lat, lng] or null.
export default function PinPicker({ pin, onPick }) {
  return (
    <div className="india-map pin-picker">
      <MapContainer center={pin || [22.5, 79]} zoom={pin ? 13 : 4} minZoom={4} className="india-map-canvas">
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} attribution="© OpenStreetMap contributors" />
        <ClickToDrop onPick={onPick} />
        {pin && (
          <Marker
            position={pin}
            icon={NEW_PIN}
            draggable
            title="Drag to move"
            eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); onPick(round(p.lat), round(p.lng)); } }}
          />
        )}
      </MapContainer>
    </div>
  );
}
