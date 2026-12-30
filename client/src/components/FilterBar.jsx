import { useEffect, useRef, useState } from 'react';
import { Search, X, SlidersHorizontal, HeartHandshake } from 'lucide-react';
import { searchUnits } from '../api/api.js';
import { useSeniorMode } from '../context/SeniorModeContext.jsx';
import { ordinal } from '../utils/format.js';

// Smart filters → POST /api/units/search → the ids glow in the 3D tower (onResult(ids)).
// Senior Mode forces senior_friendly, shows only BHK + budget and applies the search by itself.
const EMPTY = {
  bhk: null,
  min_lakh: '',
  max_lakh: '',
  floor_min: '',
  floor_max: '',
  facing: '',
  senior_friendly: false,
  available_only: true,
};
const seniorForm = (f) => ({ ...EMPTY, bhk: f.bhk, min_lakh: f.min_lakh, max_lakh: f.max_lakh, senior_friendly: true });

const toRupees = (lakh) => (lakh === '' || lakh === null ? null : Math.round(Number(lakh) * 100000));
const toInt = (v) => (v === '' || v === null ? null : Number(v));

function validate(f) {
  const min = toRupees(f.min_lakh);
  const max = toRupees(f.max_lakh);
  if ((min !== null && (!Number.isFinite(min) || min < 0)) || (max !== null && (!Number.isFinite(max) || max <= 0))) {
    return 'Enter the budget in lakh, e.g. 55';
  }
  if (min !== null && max !== null && max <= min) return 'Max budget must be more than min budget';
  const fmin = toInt(f.floor_min);
  const fmax = toInt(f.floor_max);
  if (fmin !== null && fmax !== null && fmax < fmin) return 'Highest floor must be at or above the lowest floor';
  return '';
}

export default function FilterBar({ projectId, floorsPerTower = 8, onResult }) {
  const { senior } = useSeniorMode();
  const [form, setForm] = useState(() => (senior ? seniorForm(EMPTY) : EMPTY));
  const [applied, setApplied] = useState(false);
  const [count, setCount] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const saved = useRef(null);       // filters from before Senior Mode was switched on
  const reqId = useRef(0);
  const prev = useRef({ senior: null, projectId: null });

  function clear() {
    reqId.current += 1;
    setApplied(false);
    setCount(null);
    setError('');
    setLoading(false);
    onResult(null);
  }

  async function run(f) {
    const msg = validate(f);
    if (msg) { setError(msg); return; }
    const filters = {
      project_id: projectId,
      bhk: f.bhk,
      min_price: toRupees(f.min_lakh),
      max_price: toRupees(f.max_lakh),
      floor_min: toInt(f.floor_min),
      floor_max: toInt(f.floor_max),
      facing: f.facing || null,
      senior_friendly: f.senior_friendly ? true : null,
      available_only: !!f.available_only,
    };
    const id = ++reqId.current;
    setError('');
    setLoading(true);
    try {
      const res = await searchUnits(filters);
      if (id !== reqId.current) return;
      setCount(res.count);
      setApplied(true);
      onResult(res.unit_ids);
    } catch (e) {
      if (id === reqId.current) setError(e.message);   // tower keeps working, nothing else changes
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }

  // New project → fresh filters. Senior Mode on → simple senior search; off → restore the old filters.
  useEffect(() => {
    const p = prev.current;
    const first = p.senior === null;
    const projectChanged = !first && p.projectId !== projectId;
    const seniorChanged = !first && p.senior !== senior;
    prev.current = { senior, projectId };

    if (first || projectChanged) {
      saved.current = null;
      const f = senior ? seniorForm(EMPTY) : EMPTY;
      setForm(f);
      if (senior) run(f); else clear();
      return;
    }
    if (!seniorChanged) return;
    if (senior) {
      saved.current = { form, applied };
      const f = seniorForm(form);
      setForm(f);
      run(f);
    } else {
      const s = saved.current || { form: EMPTY, applied: false };
      saved.current = null;
      setForm(s.form);
      if (s.applied) run(s.form); else clear();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, senior]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const pickBhk = (bhk) => {
    const f = { ...form, bhk };
    setForm(f);
    if (senior) run(f); // seniors get the answer straight away
  };

  const onSubmit = (e) => { e.preventDefault(); run(form); };
  const onClear = () => { setForm(senior ? seniorForm(EMPTY) : EMPTY); clear(); };

  const floorOptions = Array.from({ length: floorsPerTower }, (_, i) => i);

  return (
    <form className="card filter-bar" onSubmit={onSubmit} noValidate>
      <div className="filter-head">
        <p className="eyebrow"><SlidersHorizontal size={13} /> Smart filters</p>
        {senior && <span className="chip chip--soft"><HeartHandshake size={13} /> Easy access</span>}
      </div>

      <div className="filter-group">
        <span className="field-label">Bedrooms</span>
        <div className="segmented glass-pill filter-chips" role="radiogroup" aria-label="BHK">
          {[null, 1, 2, 3].map((b) => (
            <button key={b ?? 'any'} type="button" role="radio" aria-checked={form.bhk === b} className={form.bhk === b ? 'active' : ''} onClick={() => pickBhk(b)}>
              {b === null ? 'Any' : `${b} BHK`}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-group">
        <span className="field-label">Budget (₹ lakh, all-in)</span>
        <div className="filter-pair">
          <input className="input input--box" type="number" inputMode="decimal" min="0" step="0.5" placeholder="Min" aria-label="Minimum budget in lakh" value={form.min_lakh} onChange={(e) => set('min_lakh', e.target.value)} />
          <span className="muted">to</span>
          <input className="input input--box" type="number" inputMode="decimal" min="0" step="0.5" placeholder="Max" aria-label="Maximum budget in lakh" value={form.max_lakh} onChange={(e) => set('max_lakh', e.target.value)} />
        </div>
      </div>

      {!senior && (
        <>
          <div className="filter-group">
            <span className="field-label">Floor</span>
            <div className="filter-pair">
              <select className="input input--box" aria-label="Lowest floor" value={form.floor_min} onChange={(e) => set('floor_min', e.target.value)}>
                <option value="">Lowest</option>
                {floorOptions.map((f) => <option key={f} value={f}>{f === 0 ? 'Ground' : ordinal(f)}</option>)}
              </select>
              <span className="muted">to</span>
              <select className="input input--box" aria-label="Highest floor" value={form.floor_max} onChange={(e) => set('floor_max', e.target.value)}>
                <option value="">Highest</option>
                {floorOptions.map((f) => <option key={f} value={f}>{f === 0 ? 'Ground' : ordinal(f)}</option>)}
              </select>
            </div>
          </div>

          <div className="filter-group">
            <span className="field-label">Facing</span>
            <select className="input input--box" value={form.facing} onChange={(e) => set('facing', e.target.value)}>
              <option value="">Any direction</option>
              <option value="north">North</option>
              <option value="south">South</option>
              <option value="east">East</option>
              <option value="west">West</option>
            </select>
          </div>
        </>
      )}

      <div className="filter-switches">
        <label className="switch-row">
          <span>Senior friendly</span>
          <input type="checkbox" className="switch" checked={senior || form.senior_friendly} disabled={senior} onChange={(e) => set('senior_friendly', e.target.checked)} />
        </label>
        <label className="switch-row">
          <span>Available only</span>
          <input type="checkbox" className="switch" checked={form.available_only} onChange={(e) => set('available_only', e.target.checked)} />
        </label>
      </div>

      <div className="filter-actions">
        <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
          {loading ? <span className="spinner spinner--sm" /> : <Search size={15} />} Show flats
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={onClear} disabled={!applied && !error}>
          <X size={15} /> Clear
        </button>
      </div>

      {error && <p className="field-error" role="alert">{error}</p>}
      {!error && applied && count !== null && (
        <p className={`filter-result ${count === 0 ? 'is-empty' : ''}`} aria-live="polite">
          {count === 0
            ? 'No flats match – try a bigger budget'
            : <><span className="filter-result-dot" /> {count} {count === 1 ? 'flat matches' : 'flats match'}</>}
        </p>
      )}
    </form>
  );
}
