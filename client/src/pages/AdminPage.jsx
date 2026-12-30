import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { ArrowUpRight, Building2, Plus, X, Send, ShieldCheck, Info, Phone, CalendarDays, Users, ClipboardList, MapPinCheck, Map as MapIcon, BadgeInfo } from 'lucide-react';
import { checkInVisit, createPaymentDemand, getAllBookings, getMilestones, getPaymentDemands, getSiteVisits, recordBankDisbursement } from '../api/api.js';
import { formatDate, formatRupees } from '../utils/format.js';
import { stageLabel } from '../utils/booking.js';
import BookingSteps from '../components/BookingSteps.jsx';
import DemandCard from '../components/DemandCard.jsx';
import VisitList from '../components/VisitList.jsx';
import SummaryCards from '../components/SummaryCards.jsx';
import AdminBuildings from '../components/AdminBuildings.jsx';
import CompanyProfileForm from '../components/CompanyProfileForm.jsx';
import ProjectPicker from '../components/ProjectPicker.jsx';
import '../styles/phase5.css';
import '../styles/phase5b.css';
import '../styles/phase4.css';
import '../styles/phase3.css';

const NEED_LABEL = {
  wheelchair: 'Wheelchair',
  pickup: 'Pickup',
  gujarati_speaker: 'Gujarati speaker',
  senior_assistance: 'Senior assistance',
};

const rise = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] },
});

// <input type="date"> value for today + 15 days (local calendar day).
function defaultDueDate() {
  const d = new Date();
  d.setDate(d.getDate() + 15);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function AdminPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const selected = bookings.find((b) => b.id === selectedId) || null;
  const [summaryProject, setSummaryProject] = useState(1);
  const [summaryKey, setSummaryKey] = useState(0);
  const refreshSummary = useCallback(() => setSummaryKey((n) => n + 1), []);
  const close = useCallback(() => { setSelectedId(null); refreshSummary(); }, [refreshSummary]);
  const [tab, setTab] = useState('bookings');
  const [visits, setVisits] = useState([]);
  const [visitsLoading, setVisitsLoading] = useState(false);
  const [visitsError, setVisitsError] = useState('');

  const loadVisits = useCallback(async (quiet = false) => {
    if (!quiet) setVisitsLoading(true);
    setVisitsError('');
    try {
      setVisits(await getSiteVisits());
    } catch (e) {
      setVisitsError(e.message);
    } finally {
      setVisitsLoading(false);
    }
  }, []);

  useEffect(() => { if (tab === 'visits') loadVisits(); }, [tab, loadVisits]);

  async function checkIn(v, otp) {
    try {
      await checkInVisit(v.id, otp);
      toast.success('Visit verified ✅');
      await loadVisits(true);
    } catch (e) {
      toast.error(e.message);
    }
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    getAllBookings()
      .then((list) => { if (!cancelled) setBookings(list); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    // Refresh in the background, so a buyer's payment shows up without a reload.
    const timer = setInterval(() => {
      getAllBookings().then((list) => { if (!cancelled) setBookings(list); }).catch(() => { /* next time */ });
    }, 5000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [attempt]);

  // POST answers with the booking without project_id, so it is merged into the list item.
  const updateBooking = useCallback((updated) => {
    setBookings((list) => list.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)));
  }, []);

  return (
    <section className="section p3-page">
      <div className="section-head">
        <motion.h1 className="section-title" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
          Admin <em>Desk</em>
        </motion.h1>
        <p className="section-lead">All bookings, stages and demand letters in one calm place.</p>
      </div>

      <motion.div className="card summary-panel" {...rise()}>
        <div className="summary-panel-head">
          <h2 className="section-title-sm" style={{ fontSize: '1.3rem', margin: 0 }}>At a <em>glance</em></h2>
          <ProjectPicker value={summaryProject} onChange={setSummaryProject} />
        </div>
        <SummaryCards projectId={summaryProject} refreshKey={summaryKey} />
      </motion.div>

      <motion.div {...rise(0.05)}>
        <Link to="/admin/add-building" className="card admin-action admin-top">
          <span className="admin-action-icon"><Building2 size={26} /></span>
          <span className="admin-action-text">
            <span className="admin-action-title">Add a <em>building</em></span>
            <span className="muted">Towers, floors and flat types – we draw it in 3D and create every flat for you.</span>
          </span>
          <span className="btn btn-primary admin-action-btn"><Plus size={18} /> Add a building <ArrowUpRight size={16} /></span>
        </Link>
      </motion.div>

      <div className="segmented glass-pill desk-tabs" role="tablist" aria-label="Admin desk" style={{ marginBottom: '1rem' }}>
        <button type="button" role="tab" aria-selected={tab === 'bookings'} className={tab === 'bookings' ? 'active' : ''} onClick={() => setTab('bookings')}>
          <ClipboardList size={15} /> Bookings
        </button>
        <button type="button" role="tab" aria-selected={tab === 'visits'} className={tab === 'visits' ? 'active' : ''} onClick={() => setTab('visits')}>
          <MapPinCheck size={15} /> Site visits
        </button>
        <button type="button" role="tab" aria-selected={tab === 'buildings'} className={tab === 'buildings' ? 'active' : ''} onClick={() => setTab('buildings')}>
          <MapIcon size={15} /> Our buildings
        </button>
        <button type="button" role="tab" aria-selected={tab === 'company'} className={tab === 'company' ? 'active' : ''} onClick={() => setTab('company')}>
          <BadgeInfo size={15} /> Company profile
        </button>
      </div>

      {tab === 'buildings' && <AdminBuildings />}
      {tab === 'company' && <CompanyProfileForm />}

      {tab === 'visits' && (
        <motion.div className="card table-card" {...rise()}>
          <div className="table-card-head">
            <h2 className="section-title-sm" style={{ fontSize: '1.3rem', margin: 0 }}>Site <em>visits</em></h2>
            <p className="p3-hint"><ShieldCheck size={15} /> A verified visit proves the buyer really came – no fake visit claims.</p>
          </div>
          {visitsLoading && <div className="center-state"><div className="spinner" /><p className="muted">Loading visits…</p></div>}
          {!visitsLoading && visitsError && (
            <div className="error-box" style={{ margin: '0 1rem' }}>
              <p>{visitsError}</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => loadVisits()}>Try again</button>
            </div>
          )}
          {!visitsLoading && !visitsError && visits.length === 0 && <p className="muted" style={{ padding: '1rem' }}>No site visits booked yet.</p>}
          {!visitsLoading && !visitsError && visits.length > 0 && <VisitList visits={visits} onCheckIn={checkIn} />}
        </motion.div>
      )}

      {tab === 'bookings' && (
      <motion.div className="card table-card" {...rise(0.1)}>
        <div className="table-card-head">
          <h2 className="section-title-sm" style={{ fontSize: '1.3rem', margin: 0 }}>All <em>bookings</em></h2>
          <p className="p3-hint"><Info size={15} /> Click a booking to see its stages and issue demand letters.</p>
        </div>

        {loading && <div className="center-state"><div className="spinner" /><p className="muted">Loading bookings…</p></div>}
        {!loading && error && (
          <div className="error-box" style={{ margin: '0 1rem' }}>
            <p>{error}</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
          </div>
        )}
        {!loading && !error && bookings.length === 0 && <p className="muted" style={{ padding: '1rem' }}>No bookings yet.</p>}
        {!loading && !error && bookings.length > 0 && (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Flat</th>
                  <th>Buyer</th>
                  <th>Phone</th>
                  <th>Stage</th>
                  <th>Booked</th>
                  <th>Visit needs</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr
                    key={b.id}
                    className={selected && selected.id === b.id ? 'is-active' : ''}
                    onClick={() => setSelectedId(b.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(b.id); } }}
                    tabIndex={0}
                    aria-label={`Open booking ${b.unit_no} by ${b.buyer_name}`}
                  >
                    <td className="unit-cell">{b.unit_no}</td>
                    <td>{b.buyer_name}</td>
                    <td className="num">{b.phone}</td>
                    <td><span className={`chip chip--${b.status === 'cancelled' ? 'cancelled' : 'soft'}`}>{stageLabel(b)}</span></td>
                    <td className="num">{formatDate(b.booked_at)}</td>
                    <td>
                      {b.visit_needs.length === 0 ? <span className="muted">–</span> : (
                        <span className="need-chips">
                          {b.visit_needs.map((n) => <span key={n} className="chip chip--soft">{NEED_LABEL[n] || n}</span>)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
      )}

      {createPortal(
        <AnimatePresence>
          {selected && <BookingDrawer key={selected.id} booking={selected} onClose={close} onChanged={refreshSummary} onBooking={updateBooking} />}
        </AnimatePresence>,
        document.body,
      )}
    </section>
  );
}

// Side drawer: one booking → its project's stages + the demand letters already issued.
function BookingDrawer({ booking, onClose, onChanged, onBooking }) {
  const [milestones, setMilestones] = useState([]);
  const [demands, setDemands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dates, setDates] = useState({});
  const [raisingId, setRaisingId] = useState(null);
  const cancelled = booking.status === 'cancelled';

  const load = useCallback(async (quiet = false) => {
    if (!quiet) { setLoading(true); setError(''); }
    try {
      const [ms, ds] = await Promise.all([getMilestones(booking.project_id), getPaymentDemands(booking.id)]);
      setMilestones(ms);
      setDemands(ds);
    } catch (e) {
      if (!quiet) setError(e.message);   // a failed background refresh keeps the drawer as it is
    } finally {
      setLoading(false);
    }
  }, [booking.id, booking.project_id]);

  // Refresh in the background, so a new photo or the buyer's payment shows up by itself.
  useEffect(() => {
    load();
    const timer = setInterval(() => load(true), 5000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // The button stays enabled even without proof: the BACKEND must refuse it, and we show its words.
  async function raise(m) {
    const day = dates[m.id] ?? defaultDueDate();
    setRaisingId(m.id);
    try {
      const d = await createPaymentDemand({
        booking_id: booking.id,
        milestone_id: m.id,
        due_date: day ? `${day}T00:00:00Z` : '',
      });
      toast.success(`Demand letter ${d.letter_no} issued for ${formatRupees(d.amount)}`);
      onChanged();
      await load(true);
    } catch (e) {
      toast.error(e.message, { duration: 5000 });
    } finally {
      setRaisingId(null);
    }
  }

  async function recordBank(demand, reference) {
    await recordBankDisbursement(demand.id, reference);   // errors are shown by ShareForm
    onChanged();
    await load(true);
  }

  return (
    <>
      <motion.div className="drawer-overlay" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={`Booking ${booking.unit_no}`}
        initial={{ x: 80, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 80, opacity: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="drawer-head">
          <div>
            <p className="eyebrow">{booking.booking_no}</p>
            <h2 className="drawer-title">{booking.unit_no}</h2>
            <div className="demand-meta">
              <span><Users size={14} /> {booking.buyer_name}{booking.co_owner_name ? ` + ${booking.co_owner_name}` : ''}</span>
              <span><Phone size={14} /> {booking.phone}</span>
              <span><CalendarDays size={14} /> {formatDate(booking.booked_at)}</span>
            </div>
          </div>
          <button type="button" className="icon-btn glass-circle" onClick={onClose} aria-label="Close booking"><X size={18} /></button>
        </div>

        <div className="drawer-body">
          {!cancelled && <BookingSteps booking={booking} onBooking={onBooking} />}
          {cancelled
            ? <p>This booking was cancelled on {formatDate(booking.cancelled_at)}. The token of {formatRupees(booking.token_amount)} is refunded and the flat is free again.</p>
            : <p className="p3-hint"><ShieldCheck size={15} /> A demand letter can be issued only after the site engineer verifies the stage with a photo.</p>}

          {loading && <div className="center-state"><div className="spinner" /></div>}
          {!loading && error && (
            <div className="error-box">
              <p>{error}</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => load()}>Try again</button>
            </div>
          )}

          {!loading && !error && !cancelled && milestones.map((m) => {
            const demand = demands.find((d) => d.milestone_id === m.id);
            const hasProof = m.status === 'done' && !!m.proof_url;
            return (
              <div key={m.id} className="adm-ms">
                <div className="adm-ms-head">
                  <div>
                    <p className="adm-ms-name">{m.seq}. {m.name}</p>
                    <p className="muted small">{m.percent_due}% of the property cost</p>
                  </div>
                  <span className={`proof-flag ${hasProof ? 'is-ready' : 'is-missing'}`}>
                    {hasProof ? '📸 Verified' : 'Not verified yet'}
                  </span>
                </div>

                {m.seq === 1 && <p className="muted small">Paid through the token and agreement.</p>}
                {demand && <DemandCard demand={demand} compact onBankPaid={(reference) => recordBank(demand, reference)} />}
                {m.seq !== 1 && !demand && (
                  <div className="raise-row">
                    <label className="field">
                      <span className="field-label">Due date</span>
                      <input
                        type="date"
                        className="input--box"
                        value={dates[m.id] ?? defaultDueDate()}
                        onChange={(e) => setDates((s) => ({ ...s, [m.id]: e.target.value }))}
                      />
                    </label>
                    <button type="button" className="btn btn-primary" onClick={() => raise(m)} disabled={raisingId === m.id}>
                      {raisingId === m.id ? <span className="spinner spinner--sm" /> : <Send size={16} />} Issue demand letter
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </motion.aside>
    </>
  );
}
