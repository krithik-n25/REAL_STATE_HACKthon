import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { X, ArrowUpDown, Accessibility, HeartHandshake, ArrowUpRight, Box, Compass, LogIn, CalendarDays } from 'lucide-react';
import { getUnit } from '../api/api.js';
import { capitalize, floorLabel, shownStatus, STATUS_LABEL } from '../utils/format.js';
import PriceBreakdown from './PriceBreakdown.jsx';
import FloorPlan2D from './flat/FloorPlan2D.jsx';
import FlatInterior3D from './flat/FlatInterior3D.jsx';
import { flatPlan, viewLabel } from './flat/floorPlans.js';
import ReadAloudButton from './ReadAloudButton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeniorMode } from '../context/SeniorModeContext.jsx';
import { isMyHold } from '../utils/myHolds.js';
import SiteVisitForm from './SiteVisitForm.jsx';

// The Honest Flat Card. Fetches GET /api/units/{id} whenever the selected flat
// (or its live status from polling) changes.
export default function FlatPanel({ unitId, liveStatus, builtFloors = null, floorPlans = null, onClose }) {
  const navigate = useNavigate();
  const { role, user } = useAuth();
  const { senior } = useSeniorMode();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [showInterior, setShowInterior] = useState(false);
  const [showVisit, setShowVisit] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading((prev) => prev || !data || data.unit.id !== unitId);
    setError('');
    getUnit(unitId)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId, liveStatus, reload]);

  const closeInterior = useCallback(() => setShowInterior(false), []);
  const closeVisit = useCallback(() => setShowVisit(false), []);

  const unit = data && data.unit.id === unitId ? data.unit : null;
  const bhk = unit?.bhk;
  const position = unit?.position;
  const plan = useMemo(() => (bhk ? flatPlan(floorPlans, bhk, position) : null), [floorPlans, bhk, position]);
  const status = unit ? shownStatus(unit, builtFloors) : null; // label only; booking rules use unit.status
  const breakdown = unit ? data.price_breakdown : null;
  const usablePct = unit ? Math.round((unit.carpet_area / unit.super_area) * 100) : 0;

  return (
    <div className="flat-panel">
      <div className="flat-panel-head">
        <p className="eyebrow">Honest flat card</p>
        <button type="button" className="icon-btn glass-circle" onClick={onClose} aria-label="Close flat details">
          <X size={18} />
        </button>
      </div>

      {loading && !unit && (
        <div className="center-state">
          <div className="spinner" />
          <p className="muted">Loading flat…</p>
        </div>
      )}

      {error && !unit && (
        <div className="error-box">
          <p>{error}</p>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setReload((n) => n + 1)}>Try again</button>
        </div>
      )}

      {unit && (
        <div className="flat-panel-body">
          <header className="flat-header">
            <div>
              <h2 className="flat-unit-no">{unit.unit_no}</h2>
              <p className="flat-sub">
                {unit.bhk} BHK · {floorLabel(unit.floor)} · {capitalize(unit.facing)} facing
              </p>
            </div>
            <span className={`chip chip--${status}`}>
              <span className={status === 'under_construction' ? 'legend-ghost' : `dot dot--${status}`} /> {STATUS_LABEL[status]}
            </span>
          </header>

          {/* Senior Mode: read-aloud first, big */}
          {senior && <ReadAloudButton unit={unit} total={breakdown.total_price} big />}

          {(unit.near_lift || unit.has_ramp || unit.senior_friendly) && (
            <div className="badge-row">
              {unit.near_lift && <span className="badge"><ArrowUpDown size={14} /> Near lift</span>}
              {unit.has_ramp && <span className="badge"><Accessibility size={14} /> Ramp access</span>}
              {unit.senior_friendly && <span className="badge"><HeartHandshake size={14} /> Senior friendly</span>}
            </div>
          )}

          {/* Floor plan preview → opens the 3D walk-in view */}
          <section className="panel-section">
            <h3 className="section-title-sm">Floor <em>plan</em></h3>
            <button type="button" className="plan-preview" onClick={() => setShowInterior(true)} aria-label="Open the 3D walk-in view">
              <FloorPlan2D plan={plan} facing={unit.facing} compact />
              <span className="plan-preview-cta glass-pill">
                <Box size={15} /> Walk inside in 3D <ArrowUpRight size={14} />
              </span>
            </button>
            <p className="muted small plan-facing"><Compass size={13} /> Balcony faces {unit.facing} · {viewLabel(unit.floor)}</p>
          </section>

          {/* Real area */}
          <section className="panel-section">
            <h3 className="section-title-sm">Real <em>area</em></h3>
            <div className="area-bars">
              <div className="area-bar-row">
                <span className="area-bar-label">Carpet (usable)</span>
                <div className="area-bar"><div className="area-bar-fill is-real" style={{ width: `${usablePct}%` }} /></div>
                <span className="area-bar-value">{unit.carpet_area} sq ft</span>
              </div>
              <div className="area-bar-row">
                <span className="area-bar-label">Super (advertised)</span>
                <div className="area-bar"><div className="area-bar-fill" style={{ width: '100%' }} /></div>
                <span className="area-bar-value">{unit.super_area} sq ft</span>
              </div>
            </div>
            <p className="area-note">You actually get <strong>{usablePct}%</strong> usable area</p>
          </section>

          {/* Price */}
          <section className="panel-section">
            <h3 className="section-title-sm">True <em>price</em></h3>
            <PriceBreakdown breakdown={breakdown} />
          </section>

          {!senior && (
            <section className="panel-section panel-extra">
              <h3 className="section-title-sm">Hear it <em>aloud</em></h3>
              <ReadAloudButton unit={unit} total={breakdown.total_price} />
            </section>
          )}

          <div className="flat-panel-cta">
            {unit.status === 'booked' && (
              <button type="button" className="btn btn-block" disabled>
                Not available
              </button>
            )}
            {unit.status === 'on_hold' && role === 'buyer' && isMyHold(user && user.id, unit.id) && (
              <button type="button" className="btn btn-primary btn-block" onClick={() => navigate(`/book/${unit.id}`)}>
                Continue your booking <ArrowUpRight size={18} />
              </button>
            )}
            {unit.status === 'on_hold' && !(role === 'buyer' && isMyHold(user && user.id, unit.id)) && (
              <button type="button" className="btn btn-block" disabled>
                On hold by another buyer
              </button>
            )}
            {unit.status === 'available' && role === 'guest' && (
              <button type="button" className="btn btn-primary btn-block" onClick={() => navigate(`/login/buyer?next=${encodeURIComponent(`/book/${unit.id}`)}`)}>
                <LogIn size={17} /> Login as buyer to book <ArrowUpRight size={18} />
              </button>
            )}
            {unit.status === 'available' && role === 'buyer' && (
              <button type="button" className="btn btn-primary btn-block" onClick={() => navigate(`/book/${unit.id}`)}>
                Book this flat <ArrowUpRight size={18} />
              </button>
            )}
            {unit.status === 'available' && (role === 'site_engineer' || role === 'admin') && (
              <button type="button" className="btn btn-block" disabled>
                Only buyers can book
              </button>
            )}
            {/* Site visit (Phase 4): buyers book it, guests are asked to log in, engineer/admin don't see it. */}
            {role === 'buyer' && (
              <button type="button" className="btn btn-outline btn-block flat-visit-btn" onClick={() => setShowVisit(true)}>
                <CalendarDays size={17} /> Book a site visit
              </button>
            )}
            {role === 'guest' && (
              <button type="button" className="btn btn-outline btn-block flat-visit-btn" onClick={() => navigate(`/login/buyer?next=${encodeURIComponent(`/?project=${unit.project_id}#explore`)}`)}>
                <CalendarDays size={17} /> Login as buyer to book a visit
              </button>
            )}
          </div>
        </div>
      )}

      <AnimatePresence>
        {showVisit && unit && <SiteVisitForm key="visit" unit={unit} onClose={closeVisit} />}
      </AnimatePresence>

      <AnimatePresence>
        {showInterior && unit && (
          <FlatInterior3D
            plan={plan}
            facing={unit.facing}
            floor={unit.floor}
            title={`${unit.unit_no} · ${unit.bhk} BHK`}
            subtitle={`${floorLabel(unit.floor)} · ${capitalize(unit.facing)} facing · ${unit.carpet_area} sq ft carpet`}
            carpetArea={unit.carpet_area}
            onClose={closeInterior}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
