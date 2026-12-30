import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, ArrowRight, ArrowUpRight, Building2, Check, Layers, Sparkles } from 'lucide-react';
import { createProject, saveFloorPlan, uploadProjectPhoto } from '../api/api.js';
import {
  STEPS, TYPICAL, carpetOf, cleanRooms, num, previewTowers, previewUnits, startBuilding, startPlans, startRows, toProject, usedBhks, validate,
} from '../components/addBuilding/buildingForm.js';
import { LocationStep, LookStep, PlansStep, ReviewStep, SizeStep, TypesStep } from '../components/addBuilding/steps.jsx';
import FlatCanvas from '../components/flat/FlatCanvas.jsx';
import { flatPlan } from '../components/flat/floorPlans.js';
import Tower3D from '../components/tower/Tower3D.jsx';
import { capitalize, floorLabel, isUnbuilt } from '../utils/format.js';
import '../styles/phase5.css';

// Admin → Add building: Location → Size → Look → Flat types → Floor plans → Review, with a live 3D preview.
export default function AddBuildingPage() {
  const navigate = useNavigate();
  const [b, setB] = useState(startBuilding);
  const [rows, setRows] = useState(startRows);
  const [plans, setPlans] = useState(startPlans);
  const [photo, setPhoto] = useState(null);           // { file, url }
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);          // furthest step so far
  const [tried, setTried] = useState({});             // steps where "Next" was pressed: errors are visible
  const [planBhk, setPlanBhk] = useState(1);
  const [pickedId, setPickedId] = useState(null);
  const [roomId, setRoomId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState('');
  const [created, setCreated] = useState(null);       // the saved project, while its photo or plans still fail
  const saved = useRef({ count: 0, photo: false, plans: [] });
  const formTop = useRef(null);

  const set = (key, value) => setB((s) => ({ ...s, [key]: value }));
  const setRow = (i, key, value) => setRows((list) => list.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  const fillTypical = () => setRows((list) => list.map((r) => ({ ...r, ...TYPICAL[r.bhk] })));
  const setPlan = (bhk, change) => setPlans((p) => ({ ...p, [bhk]: { ...p[bhk], ...change } }));

  const errors = useMemo(() => validate(b, rows, plans), [b, rows, plans]);
  const isOk = (i) => Object.keys(errors[STEPS[i].id]).length === 0;
  const current = STEPS[step].id;
  const shown = tried[current] ? errors[current] : {};
  const bhks = usedBhks(b, rows);
  const bhk = bhks.includes(planBhk) ? planBhk : bhks[0];

  // ---- preview ----
  const floors = Math.min(20, Math.max(1, Math.floor(num(b.floors)) || 1));
  const built = num(b.builtFloors);                   // not a whole number while typing = nothing drawn as unbuilt
  const towers = useMemo(() => previewTowers(b), [b]);
  const towerKey = towers.join(',');
  const units = useMemo(() => previewUnits(towerKey.split(','), floors, rows.slice(0, b.perFloor)), [towerKey, floors, rows, b.perFloor]);
  const project = { ...b, towers, floors_per_tower: floors, units_per_floor: b.perFloor };
  const picked = units.find((u) => u.id === pickedId);
  const unbuilt = units.filter((u) => isUnbuilt(u, built)).length;
  const rooms = useMemo(() => cleanRooms(plans[bhk].rooms), [plans, bhk]);
  const interior = useMemo(() => (rooms.length < 2 ? null : flatPlan([{ bhk, rooms, image_url: null }], bhk)), [rooms, bhk]);

  function goTo(i) {
    // Forward only over steps without mistakes.
    const wrong = STEPS.findIndex((_, j) => j < i && !isOk(j));
    const target = wrong === -1 ? i : wrong;
    if (wrong !== -1) setTried((t) => ({ ...t, [STEPS[wrong].id]: true }));
    // "Next" on floor plans with a mistake: open the BHK that has it.
    if (STEPS[target].id === 'plans' && wrong !== -1) setPlanBhk(Number(Object.keys(errors.plans)[0]));
    setApiError('');
    setStep(target);
    setReached((r) => Math.max(r, target));
    formTop.current.scrollIntoView({ behavior: 'smooth' });
  }

  const finish = (p) => {
    toast.success(`${p.name} created with ${saved.current.count} flats`);
    navigate(`/?pin=${p.id}#explore`);
  };

  // Project → photo → floor plans. After an error "Try again" continues where it stopped, so nothing is saved twice.
  async function submit() {
    setSubmitting(true);
    setApiError('');
    const done = saved.current;
    let p = created;
    let doing = '';
    try {
      if (!p) {
        const res = await createProject(toProject(b, rows));
        p = res.project;
        done.count = res.units_created;
        setCreated(p);
      }
      if (photo && !done.photo) {
        doing = 'the photo';
        await uploadProjectPhoto(p.id, photo.file);
        done.photo = true;
      }
      for (const n of bhks.filter((x) => !done.plans.includes(x))) {
        doing = `the ${n} BHK floor plan`;
        await saveFloorPlan(p.id, n, cleanRooms(plans[n].rooms), plans[n].file);
        done.plans.push(n);
      }
      finish(p);
    } catch (e) {
      setApiError(p ? `${p.name} is saved, but ${doing} is not: ${e.message}` : e.message);
      setSubmitting(false);
    }
  }

  const last = step === STEPS.length - 1;
  return (
    <section className="section add-building">
      <div className="section-head">
        <h1 className="section-title">Add a <em>building</em></h1>
        <div className="add-building-lead">
          <p className="section-lead">Six short steps. The 3D preview grows as you type, and every flat is created for you.</p>
          <Link to="/admin" className="link-underline"><ArrowLeft size={15} /> Back to Admin Desk</Link>
        </div>
      </div>

      <ol className="wizard-steps" ref={formTop}>
        {STEPS.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              className={`wizard-step ${i === step ? 'is-current' : ''} ${i < reached && isOk(i) ? 'is-done' : ''}`}
              aria-current={i === step ? 'step' : undefined}
              disabled={i > reached || created !== null}
              onClick={() => goTo(i)}
            >
              <span className="step-badge">{i < reached && i !== step && isOk(i) ? <Check size={16} /> : i + 1}</span> {s.title}
            </button>
          </li>
        ))}
      </ol>

      <div className="add-building-grid">
        <form className="add-building-form" onSubmit={(e) => { e.preventDefault(); if (last) submit(); else goTo(step + 1); }} noValidate>
          <div className="card form-card">
            <h2 className="section-title-sm">{STEPS[step].title}</h2>
            {apiError && <p className="form-error" role="alert">{apiError}</p>}
            {current === 'location' && <LocationStep b={b} set={set} errors={shown} />}
            {current === 'size' && <SizeStep b={b} set={set} errors={shown} floors={floors} />}
            {current === 'look' && <LookStep b={b} set={set} photo={photo} onPhoto={setPhoto} />}
            {current === 'types' && <TypesStep b={b} rows={rows} setRow={setRow} fillTypical={fillTypical} errors={shown} />}
            {current === 'plans' && <PlansStep b={b} rows={rows} plans={plans} setPlan={setPlan} bhk={bhk} setBhk={setPlanBhk} errors={shown} />}
            {current === 'review' && <ReviewStep b={b} rows={rows} plans={plans} photo={photo} total={units.length} />}
          </div>

          <div className="add-building-submit">
            {created
              ? <button type="button" className="btn btn-outline" disabled={submitting} onClick={() => finish(created)}>Finish without it</button>
              : <button type="button" className="btn btn-outline" disabled={step === 0 || submitting} onClick={() => goTo(step - 1)}><ArrowLeft size={16} /> Back</button>}
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {!last && <>Next: {STEPS[step + 1].title} <ArrowRight size={16} /></>}
              {last && submitting && <><span className="spinner spinner--sm" /> Creating…</>}
              {last && !submitting && <>{created ? 'Try again' : `Create ${units.length} flats`} <ArrowUpRight size={16} /></>}
            </button>
          </div>
        </form>

        <aside className="add-building-preview">
          <div className="explore-stage preview-stage">
            {current !== 'plans' && <Tower3D units={units} project={project} selectedId={pickedId} onSelect={setPickedId} builtFloors={built} />}
            {current === 'plans' && interior && <FlatCanvas aspect={0.9} plan={interior} selectedId={roomId} onSelect={setRoomId} />}
            {current === 'plans' && !interior && <div className="center-state"><p className="muted">Add at least 2 rooms to see the flat</p></div>}
            <div className="preview-badge glass-pill"><Sparkles size={14} /> {current === 'plans' ? `${bhk} BHK preview` : 'Live preview'}</div>
            {current !== 'plans' && picked && (
              <div className="preview-pick glass-panel">
                <strong>{picked.unit_no}</strong>
                <span>{picked.bhk} BHK · {floorLabel(picked.floor)} · {capitalize(picked.facing)}</span>
              </div>
            )}
          </div>
          {current === 'plans'
            ? <p className="muted small interior-note">Indicative layout from builder's room list · RERA carpet area: {carpetOf(b, rows, bhk)} sq ft</p>
            : (
              <div className="card preview-summary">
                <span className="preview-icon"><Building2 size={22} /></span>
                <div>
                  <p className="eyebrow">{b.name.trim() || 'Your building'}</p>
                  <p className="preview-count">This will create <strong>{units.length}</strong> {units.length === 1 ? 'flat' : 'flats'}</p>
                  <p className="muted small">{units.length - unbuilt} available · {unbuilt} under construction</p>
                  <p className="muted small"><Layers size={13} /> {towers.map((t) => `Tower ${t}`).join(' · ')}</p>
                </div>
              </div>
            )}
        </aside>
      </div>
    </section>
  );
}
