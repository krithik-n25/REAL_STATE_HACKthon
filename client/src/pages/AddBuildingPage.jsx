import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { ArrowLeft, ArrowUpRight, Building2, Wand2, Layers, Sparkles, ArrowUpDown } from 'lucide-react';
import { createProject } from '../api/api.js';
import Tower3D from '../components/tower/Tower3D.jsx';
import { capitalize, floorLabel, isUnbuilt } from '../utils/format.js';

const LETTERS = ['A', 'B', 'C', 'D'];
const FACINGS = ['north', 'south', 'east', 'west'];
// "Fill typical values": carpet / super / base (lakh) / parking (lakh) per BHK.
const TYPICAL = {
  1: { carpet_area: '520', super_area: '730', base_lakh: '28', parking_lakh: '1.5' },
  2: { carpet_area: '780', super_area: '1090', base_lakh: '45', parking_lakh: '2.5' },
  3: { carpet_area: '1150', super_area: '1600', base_lakh: '68', parking_lakh: '3.5' },
};
// Position defaults follow the seed: 1 = 2BHK north lift · 2 = 2BHK south lift · 3 = 1BHK west · 4 = 3BHK east.
const ROW_DEFAULTS = [
  { bhk: 2, facing: 'north', near_lift: true },
  { bhk: 2, facing: 'south', near_lift: true },
  { bhk: 1, facing: 'west', near_lift: false },
  { bhk: 3, facing: 'east', near_lift: false },
];
const emptyRow = (i) => ({ ...ROW_DEFAULTS[i], carpet_area: '', super_area: '', base_lakh: '', parking_lakh: '' });

const num = (v) => (v === '' || v === null ? NaN : Number(v));
const lakhToRupees = (v) => Math.round(num(v) * 100000);

function validate(b, rows) {
  const e = {};
  if (!b.name.trim()) e.name = 'name is required';
  if (!b.locality.trim()) e.locality = 'locality is required';
  if (!b.city.trim()) e.city = 'city is required';
  if (!(num(b.lat) >= 6 && num(b.lat) <= 37)) e.lat = 'Latitude in India is 6 to 37';
  if (!(num(b.lng) >= 68 && num(b.lng) <= 98)) e.lng = 'Longitude in India is 68 to 98';
  if (!b.date) e.date = 'possession date is required';
  const names = b.towerNames.slice(0, b.towerCount).map((n) => n.trim());
  if (b.towerCount < 1 || b.towerCount > 4) e.towers = 'towers must have 1 to 4 names';
  else if (names.some((n) => !n)) e.towers = 'Every tower needs a name';
  else if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) e.towers = 'Tower names must be different';
  const floors = num(b.floors);
  if (!Number.isInteger(floors) || floors < 1 || floors > 20) e.floors = 'floors_per_tower must be 1 to 20';
  const built = num(b.builtFloors);
  if (!Number.isInteger(built) || built < 0 || (Number.isInteger(floors) && built > floors)) {
    e.builtFloors = `built floors must be 0 to ${Number.isInteger(floors) ? floors : 'the number of floors'}`;
  }
  if (!Number.isFinite(num(b.floorRise)) || num(b.floorRise) < 0) e.floorRise = 'floor rise cannot be negative';
  if (!Number.isFinite(num(b.deposit)) || num(b.deposit) < 0) e.deposit = 'maintenance deposit cannot be negative';

  rows.slice(0, b.perFloor).forEach((r, i) => {
    const carpet = num(r.carpet_area);
    const sup = num(r.super_area);
    if (!(carpet > 0)) e[`r${i}.carpet_area`] = 'carpet area must be more than 0';
    if (!(sup > 0)) e[`r${i}.super_area`] = 'super area must be more than 0';
    if (carpet > 0 && sup > 0 && carpet > sup) e[`r${i}.carpet_area`] = 'carpet_area cannot be more than super_area';
    if (!(num(r.base_lakh) > 0)) e[`r${i}.base_lakh`] = 'Price must be more than 0';
    if (!(num(r.parking_lakh) >= 0)) e[`r${i}.parking_lakh`] = 'Parking cannot be negative';
  });
  return e;
}

// Tiny footprint drawing: where this flat sits on a floor (same shapes as the 3D tower).
const FOOT = {
  1: [[6, 6, 28, 28]],
  2: [[2, 11, 17, 18], [21, 11, 17, 18]],
  3: [[2, 2, 17, 17], [21, 2, 17, 17], [11.5, 21, 17, 17]],
  4: [[2, 2, 17, 17], [21, 2, 17, 17], [2, 21, 17, 17], [21, 21, 17, 17]],
};
function Footprint({ perFloor, position }) {
  return (
    <svg className="footprint" viewBox="0 0 40 40" aria-hidden="true">
      {FOOT[perFloor].map(([x, y, w, h], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} rx="3" className={i + 1 === position ? 'is-on' : ''} />
      ))}
    </svg>
  );
}

export default function AddBuildingPage() {
  const navigate = useNavigate();
  const [b, setB] = useState({
    name: '',
    locality: '',
    city: '',
    state: '',
    lat: '',
    lng: '',
    date: '',
    towerCount: 2,
    towerNames: [...LETTERS],
    floors: '8',
    perFloor: 4,
    builtFloors: '0',
    floorRise: '20000',
    deposit: '60000',
  });
  const [rows, setRows] = useState(() => [0, 1, 2, 3].map(emptyRow));
  const [tried, setTried] = useState(false);
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [previewId, setPreviewId] = useState(null);

  const setField = (k, v) => setB((s) => ({ ...s, [k]: v }));
  const setTowerName = (i, v) => setB((s) => ({ ...s, towerNames: s.towerNames.map((n, j) => (j === i ? v : n)) }));
  const setRow = (i, k, v) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const fillTypical = () => setRows((rs) => rs.map((r) => ({ ...r, ...TYPICAL[r.bhk] })));

  const errors = useMemo(() => validate(b, rows), [b, rows]);
  const show = (k) => (tried ? errors[k] : undefined);
  const hasErrors = Object.keys(errors).length > 0;

  // ---- Live preview: fake units with the same generation rule as CONTRACT 8.2 (all available) ----
  const floorsN = Math.min(20, Math.max(1, Math.floor(num(b.floors)) || 1));
  const previewTowers = useMemo(() => {
    const out = [];
    b.towerNames.slice(0, b.towerCount).forEach((n, i) => {
      let name = n.trim() || LETTERS[i];
      while (out.includes(name)) name += "'";
      out.push(name);
    });
    return out;
  }, [b.towerNames, b.towerCount]);
  const previewProject = useMemo(
    () => ({ towers: previewTowers, floors_per_tower: floorsN, units_per_floor: b.perFloor }),
    [previewTowers, floorsN, b.perFloor],
  );
  const previewUnits = useMemo(() => {
    const list = [];
    let id = 1;
    for (const tower of previewTowers) {
      for (let floor = 0; floor < floorsN; floor++) {
        for (let position = 1; position <= b.perFloor; position++) {
          const t = rows[position - 1];
          list.push({
            id: id++,
            tower,
            floor,
            position,
            unit_no: `${tower}-${floor === 0 ? 'G' : floor}0${position}`,
            bhk: t.bhk,
            facing: t.facing,
            near_lift: t.near_lift,
            senior_friendly: floor <= 2 && t.near_lift,
            status: 'available',
          });
        }
      }
    }
    return list;
  }, [previewTowers, floorsN, b.perFloor, rows]);
  const total = previewUnits.length;
  const builtN = num(b.builtFloors); // not a whole number while typing = nothing drawn as unbuilt
  const unbuiltCount = previewUnits.filter((u) => isUnbuilt(u, builtN)).length;
  const picked = previewUnits.find((u) => u.id === previewId) || null;

  async function onSubmit(e) {
    e.preventDefault();
    setTried(true);
    setApiError('');
    if (hasErrors) return;
    const body = {
      name: b.name.trim(),
      location: `${b.locality.trim()}, ${b.city.trim()}`,
      locality: b.locality.trim(),
      city: b.city.trim(),
      state: b.state.trim(),
      lat: num(b.lat),
      lng: num(b.lng),
      possession_date: `${b.date}T00:00:00Z`,
      towers: b.towerNames.slice(0, b.towerCount).map((n) => n.trim()),
      floors_per_tower: num(b.floors),
      units_per_floor: b.perFloor,
      built_floors: num(b.builtFloors),
      floor_rise_per_floor: Math.round(num(b.floorRise)),
      maintenance_deposit: Math.round(num(b.deposit)),
      unit_types: rows.slice(0, b.perFloor).map((r, i) => ({
        position: i + 1,
        bhk: r.bhk,
        carpet_area: Math.round(num(r.carpet_area)),
        super_area: Math.round(num(r.super_area)),
        base_price: lakhToRupees(r.base_lakh),
        parking_charge: lakhToRupees(r.parking_lakh),
        facing: r.facing,
        near_lift: r.near_lift,
      })),
    };
    setSubmitting(true);
    try {
      const res = await createProject(body);
      toast.success(`${res.project.name} created with ${res.units_created} flats`);
      navigate(`/?project=${res.project.id}#explore`);
    } catch (err) {
      setApiError(err.message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="section add-building">
      <div className="section-head">
        <motion.h1 className="section-title" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
          Add a <em>building</em>
        </motion.h1>
        <div className="add-building-lead">
          <p className="section-lead">
            Describe the building in two short steps. The 3D preview grows as you type, and every flat is created for you with the same honest price rule.
          </p>
          <Link to="/admin" className="link-underline"><ArrowLeft size={15} /> Back to Admin Desk</Link>
        </div>
      </div>

      <div className="add-building-grid">
        <form className="add-building-form" onSubmit={onSubmit} noValidate>
          {apiError && <p className="form-error" role="alert">{apiError}</p>}
          {!apiError && tried && hasErrors && <p className="form-error" role="alert">Please fix the highlighted fields</p>}

          {/* ---------- Step A ---------- */}
          <motion.div className="card form-card" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
            <div className="form-card-head">
              <span className="step-badge">A</span>
              <h2 className="section-title-sm">The <em>building</em></h2>
            </div>

            <div className="form-grid">
              <Field label="Project name" error={show('name')} wide>
                <input className="input input--box" placeholder="Shanti Heights" value={b.name} onChange={(e) => setField('name', e.target.value)} />
              </Field>
              <Field label="Locality" error={show('locality')}>
                <input className="input input--box" placeholder="Bopal" value={b.locality} onChange={(e) => setField('locality', e.target.value)} />
              </Field>
              <Field label="City" error={show('city')}>
                <input className="input input--box" placeholder="Ahmedabad" value={b.city} onChange={(e) => setField('city', e.target.value)} />
              </Field>
              <Field label="State">
                <input className="input input--box" placeholder="Gujarat" value={b.state} onChange={(e) => setField('state', e.target.value)} />
              </Field>
              <Field label="Latitude" error={show('lat')}>
                <input className="input input--box" type="number" step="any" placeholder="23.0300" value={b.lat} onChange={(e) => setField('lat', e.target.value)} />
              </Field>
              <Field label="Longitude" error={show('lng')}>
                <input className="input input--box" type="number" step="any" placeholder="72.4600" value={b.lng} onChange={(e) => setField('lng', e.target.value)} />
              </Field>
              <Field label="Possession date" error={show('date')}>
                <input className="input input--box" type="date" value={b.date} onChange={(e) => setField('date', e.target.value)} />
              </Field>

              <Field label="Towers" error={show('towers')} wide group>
                <div className="tower-names">
                  <div className="segmented glass-pill" role="radiogroup" aria-label="Number of towers">
                    {[1, 2, 3, 4].map((n) => (
                      <button key={n} type="button" role="radio" aria-checked={b.towerCount === n} className={b.towerCount === n ? 'active' : ''} onClick={() => setField('towerCount', n)}>
                        {n}
                      </button>
                    ))}
                  </div>
                  {b.towerNames.slice(0, b.towerCount).map((n, i) => (
                    <input
                      key={i}
                      className="input input--box tower-name-input"
                      value={n}
                      maxLength={6}
                      aria-label={`Tower ${i + 1} name`}
                      onChange={(e) => setTowerName(i, e.target.value)}
                    />
                  ))}
                </div>
              </Field>

              <Field label={`Floors per tower · ${floorsN}`} error={show('floors')} group>
                <div className="range-row">
                  <input type="range" className="range" min="1" max="20" value={floorsN} onChange={(e) => setField('floors', e.target.value)} aria-label="Floors per tower" />
                  <input className="input input--box input--num" type="number" min="1" max="20" value={b.floors} onChange={(e) => setField('floors', e.target.value)} aria-label="Floors per tower (number)" />
                </div>
              </Field>
              <Field label="Flats per floor" error={show('perFloor')} group>
                <div className="segmented glass-pill" role="radiogroup" aria-label="Flats per floor">
                  {[1, 2, 3, 4].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={b.perFloor === n} className={b.perFloor === n ? 'active' : ''} onClick={() => setField('perFloor', n)}>
                      {n}
                    </button>
                  ))}
                </div>
              </Field>

              <Field label="Floors already built" error={show('builtFloors')}>
                <input className="input input--box" type="number" min="0" max={floorsN} value={b.builtFloors} onChange={(e) => setField('builtFloors', e.target.value)} />
              </Field>
              <Field label="Floor rise per floor (₹)" error={show('floorRise')}>
                <input className="input input--box" type="number" min="0" step="1000" value={b.floorRise} onChange={(e) => setField('floorRise', e.target.value)} />
              </Field>
              <Field label="Maintenance deposit (₹)" error={show('deposit')}>
                <input className="input input--box" type="number" min="0" step="1000" value={b.deposit} onChange={(e) => setField('deposit', e.target.value)} />
              </Field>
            </div>
          </motion.div>

          {/* ---------- Step B ---------- */}
          <motion.div className="card form-card" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.1 }}>
            <div className="form-card-head">
              <span className="step-badge">B</span>
              <h2 className="section-title-sm">Flat <em>types</em></h2>
              <button type="button" className="btn btn-outline btn-sm form-card-action" onClick={fillTypical}>
                <Wand2 size={15} /> Fill typical values
              </button>
            </div>
            <p className="muted small">One row for each flat position on a floor. The same type repeats on every floor of every tower.</p>

            <div className="type-rows">
              {rows.slice(0, b.perFloor).map((r, i) => (
                <div key={i} className="type-row">
                  <div className="type-row-head">
                    <Footprint perFloor={b.perFloor} position={i + 1} />
                    <span className="type-row-title">Position {i + 1}</span>
                    <div className="segmented glass-pill" role="radiogroup" aria-label={`BHK for position ${i + 1}`}>
                      {[1, 2, 3].map((n) => (
                        <button key={n} type="button" role="radio" aria-checked={r.bhk === n} className={r.bhk === n ? 'active' : ''} onClick={() => setRow(i, 'bhk', n)}>
                          {n} BHK
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="form-grid form-grid--4">
                    <Field label="Carpet (sq ft)" error={show(`r${i}.carpet_area`)}>
                      <input className="input input--box" type="number" min="1" value={r.carpet_area} onChange={(e) => setRow(i, 'carpet_area', e.target.value)} />
                    </Field>
                    <Field label="Super (sq ft)" error={show(`r${i}.super_area`)}>
                      <input className="input input--box" type="number" min="1" value={r.super_area} onChange={(e) => setRow(i, 'super_area', e.target.value)} />
                    </Field>
                    <Field label="Base price (₹ lakh)" error={show(`r${i}.base_lakh`)}>
                      <input className="input input--box" type="number" min="0" step="0.5" value={r.base_lakh} onChange={(e) => setRow(i, 'base_lakh', e.target.value)} />
                    </Field>
                    <Field label="Parking (₹ lakh)" error={show(`r${i}.parking_lakh`)}>
                      <input className="input input--box" type="number" min="0" step="0.5" value={r.parking_lakh} onChange={(e) => setRow(i, 'parking_lakh', e.target.value)} />
                    </Field>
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
          </motion.div>

          <div className="add-building-submit">
            <p className="muted small">
              {previewTowers.length} {previewTowers.length === 1 ? 'tower' : 'towers'} × {floorsN} {floorsN === 1 ? 'floor' : 'floors'} × {b.perFloor} {b.perFloor === 1 ? 'flat' : 'flats'}
            </p>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting
                ? <><span className="spinner spinner--sm" /> Creating…</>
                : <>Create {total} flats <ArrowUpRight size={16} /></>}
            </button>
          </div>
        </form>

        {/* ---------- Live 3D preview ---------- */}
        <motion.aside className="add-building-preview" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
          <div className="explore-stage preview-stage">
            <Tower3D units={previewUnits} project={previewProject} selectedId={previewId} onSelect={setPreviewId} highlightIds={null} builtFloors={builtN} />
            <div className="preview-badge glass-pill"><Sparkles size={14} /> Live preview</div>
            {picked && (
              <div className="preview-pick glass-panel">
                <strong>{picked.unit_no}</strong>
                <span>{picked.bhk} BHK · {floorLabel(picked.floor)} · {capitalize(picked.facing)}</span>
              </div>
            )}
          </div>
          <div className="card preview-summary">
            <span className="preview-icon"><Building2 size={22} /></span>
            <div>
              <p className="eyebrow">{b.name.trim() || 'Your building'}</p>
              <p className="preview-count">This will create <strong>{total}</strong> {total === 1 ? 'flat' : 'flats'}</p>
              <p className="muted small">{total - unbuiltCount} available · {unbuiltCount} under construction</p>
              <p className="muted small"><Layers size={13} /> {previewTowers.map((t) => `Tower ${t}`).join(' · ')}</p>
            </div>
          </div>
        </motion.aside>
      </div>
    </section>
  );
}

// group = several controls inside (a <div>, so clicking the label area never presses a button).
function Field({ label, error, wide = false, group = false, children }) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className={`field ${wide ? 'field--wide' : ''} ${error ? 'has-error' : ''}`} role={group ? 'group' : undefined} aria-label={group ? label : undefined}>
      <span className="field-label">{label}</span>
      {children}
      {error && <span className="field-error">{error}</span>}
    </Tag>
  );
}
