import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, CalendarDays, Clock, Accessibility, Car, Languages, HeartHandshake, MapPin } from 'lucide-react';
import { createSiteVisit } from '../api/api.js';
import { formatDate } from '../utils/format.js';
import { useSeniorMode } from '../context/SeniorModeContext.jsx';
import TokenQuestion from './TokenQuestion.jsx';
import VisitOtp from './VisitOtp.jsx';
import '../styles/phase3.css';
import '../styles/phase4.css';

export const SLOTS = ['10:00', '12:00', '15:00', '17:00'];
export const VISIT_NEEDS = [
  { value: 'wheelchair', label: 'Wheelchair access', Icon: Accessibility },
  { value: 'pickup', label: 'Pickup needed', Icon: Car },
  { value: 'gujarati_speaker', label: 'Gujarati speaker', Icon: Languages },
  { value: 'senior_assistance', label: 'Senior assistance', Icon: HeartHandshake },
];

// visit_at's time is the site's slot label (CONTRACT 8.8) – show it as written, no timezone maths.
export const visitDay = (iso) => formatDate(iso);
export const visitSlot = (iso) => (iso ? iso.slice(11, 16) : '–');

function tomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Modal: pick a day + slot (+ any help needed) → POST /api/site-visits → OTP → book with a token or skip.
export default function SiteVisitForm({ unit, onClose }) {
  const { senior } = useSeniorMode();
  const [date, setDate] = useState(tomorrow);
  const [slot, setSlot] = useState(SLOTS[0]);
  const [needs, setNeeds] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [visit, setVisit] = useState(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggle = (v) => setNeeds((n) => (n.includes(v) ? n.filter((x) => x !== v) : [...n, v]));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const v = await createSiteVisit({ unit_id: unit.id, visit_at: `${date}T${slot}:00Z`, visit_needs: needs });
      setVisit(v);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <motion.div
      className="modal-backdrop"
      onClick={onClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className={`modal-sheet ${senior ? 'is-big' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={`Book a site visit to ${unit.unit_no}`}
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <header className="modal-head">
          <div>
            <p className="eyebrow">Free site visit · {unit.unit_no}</p>
            <h2 className="modal-title">{visit?.otp_skipped ? <>Book your <em>flat</em></> : visit ? <>Your visit is <em>booked</em></> : <>Visit your <em>home</em></>}</h2>
          </div>
          <button type="button" className="icon-btn glass-circle" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>

        {visit ? (
          <div className="otp-done">
            <div className="otp-facts">
              <span><MapPin size={15} /> Flat {visit.unit_no || unit.unit_no}</span>
              <span><CalendarDays size={15} /> {visitDay(visit.visit_at)}</span>
              <span><Clock size={15} /> {visitSlot(visit.visit_at)}</span>
            </div>
            {visit.otp_skipped ? <TokenQuestion visit={visit} unitId={unit.id} onSkip={onClose} /> : (
              <>
                <VisitOtp visit={visit} onSkipped={setVisit} />
                <button type="button" className="btn btn-primary btn-block" onClick={onClose}>Keep the OTP for my visit</button>
                <p className="muted small">You'll also find it in My Home → My site visits.</p>
              </>
            )}
          </div>
        ) : (
          <form className="visit-form" onSubmit={submit} noValidate>
            {error && <p className="form-error" role="alert">{error}</p>}

            <label className="field">
              <span className="field-label">Day</span>
              <input type="date" className="input--box" value={date} min={tomorrow()} onChange={(e) => setDate(e.target.value)} />
            </label>

            <div className="field">
              <span className="field-label">Time slot</span>
              <div className="slot-pills" role="radiogroup" aria-label="Time slot">
                {SLOTS.map((s) => (
                  <button key={s} type="button" role="radio" aria-checked={slot === s} className={`slot-pill ${slot === s ? 'active' : ''}`} onClick={() => setSlot(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className={`needs ${senior ? 'needs--big' : ''}`}>
              <span className="field-label">Help during the visit (optional)</span>
              <div className="needs-grid">
                {VISIT_NEEDS.map(({ value, label, Icon }) => {
                  const on = needs.includes(value);
                  return (
                    <label key={value} className={`need ${on ? 'is-on' : ''}`}>
                      <input type="checkbox" checked={on} onChange={() => toggle(value)} />
                      <Icon size={senior ? 22 : 17} />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? <span className="spinner spinner--sm" /> : <CalendarDays size={17} />} Book my FREE visit
            </button>
          </form>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
