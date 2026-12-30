import { useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowUpDown, ImagePlus, MapPin, Plus, Trash2, Wand2 } from 'lucide-react';
import { capitalize, formatDate, formatRupees } from '../../utils/format.js';
import { photoColors } from '../../utils/photoColors.js';
import PinPicker from '../map/PinPicker.jsx';
import Tower3D from '../tower/Tower3D.jsx';
import { checkPhoto } from '../ProofUploader.jsx';
import Field, { Choice } from './Field.jsx';
import {
  COLOR_FIELDS, FACINGS, STYLE_CARDS, carpetOf, cleanRooms, num, previewUnits, roomTotal, usedBhks,
} from './buildingForm.js';

// The steps of the Add Building wizard. Shared props:
// b + set(key, value) = the building · rows = flat types · plans = floor plans · errors = messages of this step.

// ---------- 1 Location ----------
export function LocationStep({ b, set, errors }) {
  const pin = num(b.lat) >= -90 && num(b.lat) <= 90 && num(b.lng) >= -180 && num(b.lng) <= 180 ? [num(b.lat), num(b.lng)] : null;
  const text = (key, placeholder) => ({ className: 'input input--box', placeholder, value: b[key], onChange: (e) => set(key, e.target.value) });
  return (
    <>
      <div className="form-grid">
        <Field label="Building name" error={errors.name} wide><input {...text('name', 'Aashray Skyline')} /></Field>
        <Field label="Locality" error={errors.locality}><input {...text('locality', 'Bopal')} /></Field>
        <Field label="City" error={errors.city}><input {...text('city', 'Ahmedabad')} /></Field>
        <Field label="State"><input {...text('state', 'Gujarat')} /></Field>
      </div>
      <Field label="Click the map to drop the pin – zoom in for the exact spot" error={errors.pin} group>
        <PinPicker pin={pin} onPick={(lat, lng) => { set('lat', String(lat)); set('lng', String(lng)); }} />
      </Field>
      <div className="form-grid">
        <Field label="Latitude"><input {...text('lat', 'from the pin')} type="number" step="any" /></Field>
        <Field label="Longitude"><input {...text('lng', 'from the pin')} type="number" step="any" /></Field>
      </div>
    </>
  );
}

// ---------- 2 Building size ----------
export function SizeStep({ b, set, errors, floors }) {
  const number = (key, step = 1) => ({ className: 'input input--box', type: 'number', min: 0, step, value: b[key], onChange: (e) => set(key, e.target.value) });
  return (
    <div className="form-grid">
      <Field label="Towers" error={errors.towers} wide group>
        <div className="tower-names">
          <Choice label="Number of towers" options={[1, 2, 3, 4]} value={b.towerCount} onChange={(n) => set('towerCount', n)} />
          {b.towerNames.slice(0, b.towerCount).map((name, i) => (
            <input
              key={i}
              className="input input--box tower-name-input"
              value={name}
              maxLength={3}
              aria-label={`Tower ${i + 1} name`}
              onChange={(e) => set('towerNames', b.towerNames.map((n, j) => (j === i ? e.target.value : n)))}
            />
          ))}
        </div>
      </Field>
      <Field label={`Floors per tower · ${floors}`} error={errors.floors} wide group>
        <div className="range-row">
          <input type="range" className="range" min="1" max="20" value={floors} onChange={(e) => set('floors', e.target.value)} aria-label="Floors per tower" />
          <input className="input input--box input--num" type="number" min="1" max="20" value={b.floors} onChange={(e) => set('floors', e.target.value)} aria-label="Floors per tower (number)" />
        </div>
      </Field>
      <Field label="Flats per floor" wide group>
        <Choice label="Flats per floor" options={[1, 2, 3, 4, 5, 6, 7, 8]} value={b.perFloor} onChange={(n) => set('perFloor', n)} />
      </Field>
      <Field label="Floors already built" error={errors.builtFloors}><input {...number('builtFloors')} /></Field>
      <Field label="Possession date" error={errors.date}>
        <input className="input input--box" type="date" value={b.date} onChange={(e) => set('date', e.target.value)} />
      </Field>
      <Field label="Floor rise per floor (₹)" error={errors.floorRise}><input {...number('floorRise', 1000)} /></Field>
      <Field label="Maintenance deposit (₹)" error={errors.deposit}><input {...number('deposit', 1000)} /></Field>
    </div>
  );
}

// Hidden file input + button. onFile gets a checked JPG/PNG.
function PhotoButton({ label, onFile }) {
  const input = useRef(null);
  const pick = (file) => {
    input.current.value = '';   // the same file can be chosen again
    if (!file) return;
    const message = checkPhoto(file);
    if (message) toast.error(message); else onFile(file);
  };
  return (
    <>
      <input ref={input} type="file" hidden accept="image/jpeg,image/png" onChange={(e) => pick(e.target.files[0])} />
      <button type="button" className="btn btn-outline btn-sm" onClick={() => input.current.click()}><ImagePlus size={16} /> {label}</button>
    </>
  );
}

// ---------- 3 Look ----------
const MINI = { towers: ['A'], floors_per_tower: 5, units_per_floor: 4 };
const MINI_UNITS = previewUnits(MINI.towers, MINI.floors_per_tower, Array(MINI.units_per_floor).fill({}));
const nothing = () => {};

function StyleCard({ card, b, onPick }) {
  const { primary_color, secondary_color, roof_color } = b;
  const project = useMemo(
    () => ({ ...MINI, style: card.id, primary_color, secondary_color, roof_color }),
    [card.id, primary_color, secondary_color, roof_color],
  );
  const chosen = b.style === card.id;
  return (
    <button type="button" role="radio" aria-checked={chosen} className={`style-card ${chosen ? 'is-chosen' : ''}`} onClick={() => onPick(card.id)}>
      <span className="style-card-view"><Tower3D mini units={MINI_UNITS} project={project} onSelect={nothing} /></span>
      <strong>{card.title}</strong>
      <span className="muted small">{card.text}</span>
    </button>
  );
}

export function LookStep({ b, set, photo, onPhoto }) {
  const [reading, setReading] = useState(false);
  async function pick(file) {
    const url = URL.createObjectURL(file);
    setReading(true);
    try {
      const colors = await photoColors(url);
      Object.entries(colors).forEach(([key, value]) => set(key, value));
      onPhoto({ file, url });
    } catch (e) {
      URL.revokeObjectURL(url);
      toast.error(e.message);
    } finally {
      setReading(false);
    }
  }
  return (
    <>
      <div className="look-photo">
        {photo
          ? <img src={photo.url} alt="Your building" />
          : <span className="look-photo-empty muted small">A photo of the building or its drawing</span>}
        <div>
          <PhotoButton label={reading ? 'Reading colours…' : photo ? 'Change photo' : 'Upload photo'} onFile={pick} />
          <p className="muted small">JPG or PNG, under 5 MB. We read its 3 main colours – change them if you like.</p>
        </div>
      </div>
      <div className="color-row">
        {COLOR_FIELDS.map(([key, label]) => (
          <label key={key} className="color-field">
            <input type="color" value={b[key]} onChange={(e) => set(key, e.target.value.toUpperCase())} />
            <span><strong>{label}</strong><span className="muted small">{b[key]}</span></span>
          </label>
        ))}
      </div>
      <div className="style-cards" role="radiogroup" aria-label="Building style">
        {STYLE_CARDS.map((card) => <StyleCard key={card.id} card={card} b={b} onPick={(id) => set('style', id)} />)}
      </div>
      <p className="muted small">3D generated from your photo's colours and the style you choose.</p>
    </>
  );
}

// ---------- 4 Flat types ----------
// Tiny drawing: where this flat sits on a floor (same shapes as the 3D tower, front row at the bottom).
function Footprint({ perFloor, position }) {
  const cols = perFloor <= 2 ? perFloor : Math.ceil(perFloor / 2);
  const cell = Math.min(20, 40 / cols);
  const twoRows = perFloor > 2;
  return (
    <svg className="footprint" viewBox="0 0 40 40" aria-hidden="true">
      {Array.from({ length: perFloor }, (_, i) => {
        const front = i < cols;
        const inRow = front ? cols : perFloor - cols;
        const x = 20 + ((front ? i : i - cols) - inRow / 2) * cell;
        const y = twoRows ? (front ? 20 : 20 - cell) : 20 - cell / 2;
        return <rect key={i} x={x + 1} y={y + 1} width={cell - 2} height={cell - 2} rx="2" className={i + 1 === position ? 'is-on' : ''} />;
      })}
    </svg>
  );
}

export function TypesStep({ b, rows, setRow, fillTypical, errors }) {
  const number = (i, key, step) => ({
    className: 'input input--box', type: 'number', min: 0, step, value: rows[i][key], onChange: (e) => setRow(i, key, e.target.value),
  });
  return (
    <>
      <div className="form-card-head">
        <p className="muted small">One row for each flat position. The same type repeats on every floor of every tower.</p>
        <button type="button" className="btn btn-outline btn-sm form-card-action" onClick={fillTypical}><Wand2 size={15} /> Fill typical values</button>
      </div>
      <div className="type-rows">
        {rows.slice(0, b.perFloor).map((r, i) => (
          <div key={i} className="type-row">
            <div className="type-row-head">
              <Footprint perFloor={b.perFloor} position={i + 1} />
              <span className="type-row-title">Position {i + 1}</span>
              <Choice label={`BHK for position ${i + 1}`} options={[1, 2, 3]} value={r.bhk} onChange={(n) => setRow(i, 'bhk', n)} text={(n) => `${n} BHK`} />
            </div>
            <div className="form-grid form-grid--4">
              <Field label="Carpet (sq ft)" error={errors[`r${i}.carpet_area`]}><input {...number(i, 'carpet_area', 1)} /></Field>
              <Field label="Super (sq ft)" error={errors[`r${i}.super_area`]}><input {...number(i, 'super_area', 1)} /></Field>
              <Field label="Base price (₹ lakh)" error={errors[`r${i}.base_lakh`]}><input {...number(i, 'base_lakh', 0.5)} /></Field>
              <Field label="Parking (₹ lakh)" error={errors[`r${i}.parking_lakh`]}><input {...number(i, 'parking_lakh', 0.5)} /></Field>
              <Field label="Facing">
                <select className="input input--box" value={r.facing} onChange={(e) => setRow(i, 'facing', e.target.value)}>
                  {FACINGS.map((f) => <option key={f} value={f}>{capitalize(f)}</option>)}
                </select>
              </Field>
              <label className="switch-row type-row-lift">
                <span><ArrowUpDown size={14} /> Near lift</span>
                <input type="checkbox" className="switch" checked={r.near_lift} onChange={(e) => setRow(i, 'near_lift', e.target.checked)} />
              </label>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

// ---------- 5 Floor plans ----------
export function PlansStep({ b, rows, plans, setPlan, bhk, setBhk, errors }) {
  const plan = plans[bhk];
  const setRooms = (rooms) => setPlan(bhk, { rooms });
  const setRoom = (i, key, value) => setRooms(plan.rooms.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  const total = roomTotal(plan.rooms);
  const carpet = carpetOf(b, rows, bhk);
  return (
    <>
      <Choice label="Floor plan for" options={usedBhks(b, rows)} value={bhk} onChange={setBhk} text={(n) => `${n} BHK${errors[n] ? ' !' : ''}`} />
      <p className="muted small">We filled in typical rooms. Change them to the real sizes – the 3D flat follows as you type.</p>
      <div className="room-rows">
        <div className="room-row room-row--head muted small"><span>Room</span><span>Length (ft)</span><span>Width (ft)</span><span /></div>
        {plan.rooms.map((r, i) => (
          <div key={i} className="room-row">
            <input className="input input--box" aria-label={`Room ${i + 1} name`} value={r.name} maxLength={30} onChange={(e) => setRoom(i, 'name', e.target.value)} />
            <input className="input input--box" type="number" min="1" max="60" step="0.5" aria-label={`Room ${i + 1} length`} value={r.length_ft} onChange={(e) => setRoom(i, 'length_ft', e.target.value)} />
            <input className="input input--box" type="number" min="1" max="60" step="0.5" aria-label={`Room ${i + 1} width`} value={r.width_ft} onChange={(e) => setRoom(i, 'width_ft', e.target.value)} />
            <button type="button" className="icon-btn" aria-label={`Remove ${r.name || `room ${i + 1}`}`} onClick={() => setRooms(plan.rooms.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
      {errors[bhk] && <p className="field-error" role="alert">{errors[bhk]}</p>}
      <div className="room-foot">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setRooms([...plan.rooms, { name: '', length_ft: '', width_ft: '' }])}><Plus size={15} /> Add room</button>
        <p className={`room-total ${total > carpet ? 'is-over' : ''}`} aria-live="polite">
          <span>Rooms <strong>{total}</strong> of {carpet} sq ft carpet area</span>
          <span className="muted small">{total > carpet ? 'More than the RERA carpet area – please check the sizes' : 'Without the balcony. Walls and passage take the rest'}</span>
        </p>
      </div>
      <div className="look-photo">
        {plan.url ? <img src={plan.url} alt={`Builder's plan for the ${bhk} BHK`} /> : <span className="look-photo-empty muted small">Plan drawing (optional)</span>}
        <div>
          <PhotoButton label={plan.url ? 'Change plan image' : 'Upload plan image'} onFile={(file) => setPlan(bhk, { file, url: URL.createObjectURL(file) })} />
          <p className="muted small">Buyers see it in the “Builder's plan” tab, next to our 3D.</p>
        </div>
      </div>
    </>
  );
}

// ---------- 6 Review ----------
export function ReviewStep({ b, rows, plans, photo, total }) {
  const style = STYLE_CARDS.find((s) => s.id === b.style).title;
  const lines = [
    ['Building', b.name],
    ['Location', [b.locality, b.city, b.state].filter((s) => s.trim()).join(', ')],
    ['Pin', <><MapPin size={14} /> {b.lat}, {b.lng}</>],
    ['Size', `${b.towerCount} × ${b.floors} floors × ${b.perFloor} flats = ${total} flats`],
    ['Built', `${b.builtFloors} of ${b.floors} floors`],
    ['Possession', formatDate(b.date)],
    ['Look', `${style}${photo ? ' · with photo' : ' · no photo'}`],
    ['Extra charges', `${formatRupees(num(b.floorRise))} per floor · ${formatRupees(num(b.deposit))} deposit`],
  ];
  return (
    <>
      <dl className="review-list">
        {lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        {usedBhks(b, rows).map((bhk) => (
          <div key={bhk}>
            <dt>{bhk} BHK</dt>
            <dd>{carpetOf(b, rows, bhk)} sq ft carpet · {cleanRooms(plans[bhk].rooms).length} rooms{plans[bhk].file ? ' · plan image' : ''}</dd>
          </div>
        ))}
      </dl>
      <p className="muted small">Every flat is created with the same honest price rule, and the 6 standard building stages are added for you.</p>
    </>
  );
}
