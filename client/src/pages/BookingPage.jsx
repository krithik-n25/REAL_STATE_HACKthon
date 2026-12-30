import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft, ArrowUpRight, Accessibility, Car, Languages, HeartHandshake, Lock, X, Wallet, Home, AlertCircle,
} from 'lucide-react';
import { createBooking, getUnit, holdUnit, releaseHold } from '../api/api.js';
import { capitalize, floorLabel, formatRupees, STATUS_LABEL } from '../utils/format.js';
import { forgetHold, rememberHold } from '../utils/myHolds.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeniorMode } from '../context/SeniorModeContext.jsx';
import PriceBreakdown from '../components/PriceBreakdown.jsx';
import HoldCountdown from '../components/HoldCountdown.jsx';
import CoOwnerHint from '../components/CoOwnerHint.jsx';
import '../styles/phase3.css';

// visit_needs values (CONTRACT 2) + the words the buyer sees.
const NEEDS = [
  { value: 'wheelchair', label: 'Wheelchair access', Icon: Accessibility },
  { value: 'pickup', label: 'Pickup needed', Icon: Car },
  { value: 'gujarati_speaker', label: 'Gujarati speaker', Icon: Languages },
  { value: 'senior_assistance', label: 'Senior assistance', Icon: HeartHandshake },
];

const rise = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] },
});

function formatDateTime(iso) {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Same texts as the backend (CONTRACT 5). The backend checks again and has the final word.
function validate(f, maxToken) {
  const e = {};
  if (!f.buyer_name.trim()) e.buyer_name = 'buyer_name is required';
  if (!/^\d{10}$/.test(f.phone.trim())) e.phone = 'phone must be 10 digits';
  const t = Number(f.token_amount);
  if (f.token_amount === '' || !Number.isFinite(t) || t <= 0) e.token_amount = 'token_amount must be more than 0';
  else if (t > maxToken) e.token_amount = 'Token amount cannot be more than 10% of the flat price (RERA rule)';
  return e;
}

export default function BookingPage() {
  const { unitId } = useParams();
  const id = Number(unitId);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { senior } = useSeniorMode();
  const userId = user ? user.id : null;

  const [phase, setPhase] = useState('loading'); // loading · ready · failed · done
  const [failMsg, setFailMsg] = useState('');
  const [data, setData] = useState(null);        // {unit, price_breakdown}
  const [holdUntil, setHoldUntil] = useState(null);
  const [expired, setExpired] = useState(false);
  const [holding, setHolding] = useState(false);
  const [form, setForm] = useState(() => ({
    buyer_name: user ? user.name : '', phone: '', co_owner_name: '', token_amount: '', visit_needs: [],
  }));
  const [tried, setTried] = useState(false);
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [booking, setBooking] = useState(null);
  const [releasing, setReleasing] = useState(false);

  const heldRef = useRef(false);      // true while this page holds the flat
  const mountedRef = useRef(true);
  const releaseTimer = useRef(null);

  const releaseNow = useCallback(() => {
    if (!heldRef.current) return;
    heldRef.current = false;
    forgetHold(userId, id);
    releaseHold(id).catch(() => { /* best effort – the hold expires anyway */ });
  }, [id, userId]);

  // Open the page → hold the flat (15 min) + load it. Leave without booking → release.
  useEffect(() => {
    clearTimeout(releaseTimer.current);
    mountedRef.current = true;
    let cancelled = false;
    setPhase('loading');
    (async () => {
      try {
        const h = await holdUnit(id);
        heldRef.current = true;
        rememberHold(userId, id, h.hold_until);
        if (!mountedRef.current) { releaseNow(); return; }   // user already left
        const d = await getUnit(id);
        if (cancelled) return;
        setHoldUntil(h.hold_until);
        setData(d);
        setExpired(false);
        setPhase('ready');
      } catch (e) {
        if (cancelled) return;
        setFailMsg(e.message);
        setPhase('failed');
      }
    })();

    const onPageHide = () => releaseNow();
    window.addEventListener('pagehide', onPageHide);
    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', onPageHide);
      // Deferred, so React StrictMode's instant re-mount (dev only) keeps the hold.
      releaseTimer.current = setTimeout(() => {
        mountedRef.current = false;
        releaseNow();
      }, 0);
    };
  }, [id, userId, releaseNow]);

  const onExpire = useCallback(() => {
    setExpired(true);
    heldRef.current = false;   // the server frees it now – nothing to release
    forgetHold(userId, id);
  }, [id, userId]);

  async function holdAgain() {
    setHolding(true);
    setApiError('');
    try {
      const h = await holdUnit(id);
      heldRef.current = true;
      rememberHold(userId, id, h.hold_until);
      setHoldUntil(h.hold_until);
      setExpired(false);
    } catch (e) {
      setFailMsg(e.message);
      setPhase('failed');
    } finally {
      setHolding(false);
    }
  }

  async function cancelAndRelease() {
    setReleasing(true);
    if (heldRef.current) {
      heldRef.current = false;
      forgetHold(userId, id);
      try { await releaseHold(id); } catch { /* ignore */ }
    }
    navigate(data ? `/?project=${data.unit.project_id}#explore` : '/#explore');
  }

  const unit = data ? data.unit : null;
  const breakdown = data ? data.price_breakdown : null;
  const total = breakdown ? breakdown.total_price : 0;
  const maxToken = Math.floor(total * 0.1);
  const errors = useMemo(() => validate(form, maxToken), [form, maxToken]);
  const show = (k) => (tried ? errors[k] : undefined);
  const towerLink = unit && unit.project_id !== 1 ? `/?project=${unit.project_id}#explore` : '/#explore';

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const toggleNeed = (v) => setForm((f) => ({
    ...f,
    visit_needs: f.visit_needs.includes(v) ? f.visit_needs.filter((x) => x !== v) : [...f.visit_needs, v],
  }));

  async function onSubmit(e) {
    e.preventDefault();
    setTried(true);
    setApiError('');
    if (Object.keys(errors).length > 0) return;
    setSubmitting(true);
    try {
      const b = await createBooking({
        unit_id: id,
        buyer_name: form.buyer_name.trim(),
        phone: form.phone.trim(),
        co_owner_name: form.co_owner_name.trim() || null,
        token_amount: Number(form.token_amount),
        visit_needs: form.visit_needs,
      });
      heldRef.current = false;     // booked – never release
      forgetHold(userId, id);
      setBooking(b);
      setPhase('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setApiError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  // ---------------- screens ----------------
  if (phase === 'loading') {
    return (
      <section className="page">
        <div className="center-state">
          <div className="spinner" />
          <p className="muted">Reserving this flat for you…</p>
        </div>
      </section>
    );
  }

  if (phase === 'failed') {
    return (
      <section className="page">
        <motion.div className="card p3-empty" {...rise()}>
          <span className="p3-empty-icon"><AlertCircle size={28} /></span>
          <h1 className="section-title">Can't book <em>this flat</em></h1>
          <div className="error-box"><p>{failMsg}</p></div>
          <Link to={towerLink} className="btn btn-primary"><ArrowLeft size={16} /> Back to the tower</Link>
        </motion.div>
      </section>
    );
  }

  if (phase === 'done' && booking) {
    return (
      <section className="page">
        <motion.div className="card booking-done" {...rise()}>
          <motion.span
            className="done-check"
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.15 }}
            aria-hidden="true"
            style={{ fontSize: '2.8rem' }}
          >
            ✅
          </motion.span>
          <h1 className="done-title">Flat {booking.unit_no} is <em>yours</em></h1>
          <div className="done-facts">
            <div className="flat-fact"><span>Booking id</span><strong>#{booking.id}</strong></div>
            <div className="flat-fact"><span>Token paid</span><strong>{formatRupees(booking.token_amount)}</strong></div>
            <div className="flat-fact"><span>Booked at</span><strong>{formatDateTime(booking.booked_at)}</strong></div>
          </div>
          <p className="done-lock"><Lock size={17} /> This flat is now locked – nobody else can book it.</p>
          <div className="p3-actions" style={{ justifyContent: 'center' }}>
            <Link to="/my-payments" className="btn btn-primary"><Wallet size={17} /> Go to My Payments <ArrowUpRight size={16} /></Link>
            <Link to={towerLink} className="btn btn-outline"><Home size={16} /> Back to tower</Link>
          </div>
        </motion.div>
      </section>
    );
  }

  // ---------------- form ----------------
  const needsBlock = (
    <div className={`needs ${senior ? 'needs--big' : ''}`}>
      <span className="field-label">Help for your site visit (optional)</span>
      <div className="needs-grid">
        {NEEDS.map(({ value, label, Icon }) => {
          const on = form.visit_needs.includes(value);
          return (
            <label key={value} className={`need ${on ? 'is-on' : ''}`}>
              <input type="checkbox" checked={on} onChange={() => toggleNeed(value)} />
              <Icon size={senior ? 22 : 17} />
              <span>{label}</span>
            </label>
          );
        })}
      </div>
    </div>
  );

  return (
    <section className="section p3-page">
      <div className="section-head">
        <motion.h1 className="section-title" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
          Book your <em>home</em>
        </motion.h1>
        <div className="p3-lead">
          <p className="section-lead">
            This flat is held only for you for 15 minutes. Pay a token (max 10% – the RERA rule) and it is yours. No double booking, ever.
          </p>
        </div>
      </div>

      <motion.div {...rise()}>
        <HoldCountdown holdUntil={holdUntil} onExpire={onExpire} onHoldAgain={holdAgain} holding={holding} />
      </motion.div>

      <div className="booking-grid">
        <motion.aside className="card booking-flat" {...rise(0.08)}>
          <div className="booking-flat-head">
            <div>
              <p className="eyebrow">Your flat</p>
              <h2 className="flat-unit-no">{unit.unit_no}</h2>
            </div>
            <span className={`chip chip--${expired ? 'available' : 'on_hold'}`}>
              <span className={`dot dot--${expired ? 'available' : 'on_hold'}`} /> {expired ? STATUS_LABEL.available : 'Held for you'}
            </span>
          </div>
          <div className="flat-facts">
            <div className="flat-fact"><span>Type</span><strong>{unit.bhk} BHK</strong></div>
            <div className="flat-fact"><span>Floor</span><strong>{floorLabel(unit.floor)}</strong></div>
            <div className="flat-fact"><span>Facing</span><strong>{capitalize(unit.facing)}</strong></div>
            <div className="flat-fact"><span>Carpet area</span><strong>{unit.carpet_area} sq ft</strong></div>
          </div>
          <div>
            <h3 className="section-title-sm">True <em>price</em></h3>
            <PriceBreakdown breakdown={breakdown} />
          </div>
        </motion.aside>

        <motion.form className="card booking-form" onSubmit={onSubmit} noValidate {...rise(0.16)}>
          <div className="form-card-head">
            <span className="step-badge">✍</span>
            <h2 className="section-title-sm">Your <em>details</em></h2>
          </div>

          {apiError && <p className="form-error" role="alert">{apiError}</p>}

          {senior && needsBlock}

          <div className="form-grid">
            <label className={`field field--wide ${show('buyer_name') ? 'has-error' : ''}`}>
              <span className="field-label">Full name *</span>
              <input className="input--box" value={form.buyer_name} onChange={(e) => setField('buyer_name', e.target.value)} autoComplete="name" />
              {show('buyer_name') && <span className="field-error">{show('buyer_name')}</span>}
            </label>
            <label className={`field ${show('phone') ? 'has-error' : ''}`}>
              <span className="field-label">Phone (10 digits) *</span>
              <input
                className="input--box"
                inputMode="numeric"
                maxLength={10}
                placeholder="9876543210"
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value.replace(/\D/g, ''))}
                autoComplete="tel-national"
              />
              {show('phone') && <span className="field-error">{show('phone')}</span>}
            </label>
            <label className="field">
              <span className="field-label">Co-owner name (optional)</span>
              <input className="input--box" value={form.co_owner_name} onChange={(e) => setField('co_owner_name', e.target.value)} />
            </label>
            <div className="field--wide">
              <CoOwnerHint name={form.co_owner_name} />
            </div>
            <label className={`field field--wide ${show('token_amount') ? 'has-error' : ''}`}>
              <span className="field-label">Token amount *</span>
              <span className="rupee-wrap">
                <span>₹</span>
                <input
                  className="input--box"
                  inputMode="numeric"
                  placeholder="200000"
                  value={form.token_amount}
                  onChange={(e) => setField('token_amount', e.target.value.replace(/\D/g, ''))}
                />
              </span>
              <span className="field-help">
                Max token (RERA 10%): <strong>{formatRupees(maxToken)}</strong>
                {form.token_amount !== '' && Number(form.token_amount) > 0 && <> · You pay {formatRupees(Number(form.token_amount))} now</>}
              </span>
              {show('token_amount') && <span className="field-error">{show('token_amount')}</span>}
            </label>
          </div>

          {!senior && needsBlock}

          <div className="booking-buttons">
            <button type="submit" className="btn btn-primary" disabled={submitting || expired || releasing}>
              {submitting ? <span className="spinner spinner--sm" /> : <Lock size={17} />} Confirm booking
            </button>
            <button type="button" className="btn btn-outline" onClick={cancelAndRelease} disabled={submitting || releasing}>
              <X size={16} /> Cancel &amp; release
            </button>
          </div>
          <p className="p3-hint"><Lock size={14} /> Only one buyer can ever book a flat – the server decides, not this page.</p>
        </motion.form>
      </div>
    </section>
  );
}
