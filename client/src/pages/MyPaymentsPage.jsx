import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { ArrowUpRight, Building2, CalendarDays, Wallet, KeyRound, ShieldCheck, Home, FileText } from 'lucide-react';
import { decideVisit, getMilestones, getMyBooking, getSiteVisits, payMyShare } from '../api/api.js';
import { formatDate, formatRupees } from '../utils/format.js';
import AgreementCard from '../components/AgreementCard.jsx';
import CancelBooking from '../components/CancelBooking.jsx';
import DemandCard from '../components/DemandCard.jsx';
import JourneySteps from '../components/JourneySteps.jsx';
import PaymentPlanCard from '../components/PaymentPlanCard.jsx';
import PaymentList from '../components/PaymentList.jsx';
import MyDocuments from '../components/MyDocuments.jsx';
import MilestoneTimeline from '../components/MilestoneTimeline.jsx';
import VisitDecisionCard from '../components/VisitDecisionCard.jsx';
import VisitList from '../components/VisitList.jsx';
import '../styles/phase3.css';
import '../styles/phase4.css';
import '../styles/phase5.css';

const rise = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] },
});

export default function MyPaymentsPage() {
  const [mine, setMine] = useState(null);           // MyBooking
  const [milestones, setMilestones] = useState([]);
  const [msError, setMsError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('home');
  const [visits, setVisits] = useState([]);
  const [visitsError, setVisitsError] = useState('');

  const loadVisits = useCallback(() => getSiteVisits()
    .then((list) => { setVisits(list); setVisitsError(''); })
    .catch((e) => setVisitsError(e.message)), []);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) { setLoading(true); setError(''); }
    try {
      const data = await getMyBooking();
      setMine(data);
      if (data.unit) {
        getMilestones(data.unit.project_id)
          .then((list) => { setMilestones(list); setMsError(''); })
          .catch((e) => setMsError(e.message));
      }
    } catch (e) {
      if (!quiet) setError(e.message);   // a failed background refresh keeps the page as it is
    } finally {
      setLoading(false);
    }
  }, []);

  // Refresh in the background, so the admin's check-in and letters appear without a reload.
  useEffect(() => {
    load();
    loadVisits();
    const timer = setInterval(() => { load(true); loadVisits(); }, 5000);
    return () => clearInterval(timer);
  }, [load, loadVisits, attempt]);

  async function payShare(demand, reference) {
    await payMyShare(demand.id, reference);   // errors are shown by ShareForm
    await load(true);
  }

  const reloadVisits = () => Promise.all([loadVisits(), load(true)]);
  async function skippedOtp() {
    await reloadVisits();
    window.scrollTo({ top: 0, behavior: 'smooth' });   // the token question is at the top
  }

  async function decide(visit, decision) {
    try {
      await decideVisit(visit.id, decision);
      toast.success(decision === 'interested' ? 'Booking is open – choose your flat' : 'No problem. You can change your answer any time');
      await reloadVisits();
    } catch (e) {
      toast.error(e.message);
    }
  }

  const header = (
    <div className="section-head">
      <motion.h1 className="section-title" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
        My <em>Home</em>
      </motion.h1>
      <p className="section-lead">
        Every instalment is linked to a construction milestone. You see the site engineer's photo before you pay a rupee.
      </p>
    </div>
  );

  if (loading) {
    return (
      <section className="section p3-page">
        {header}
        <div className="center-state"><div className="spinner" /><p className="muted">Loading your home…</p></div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="section p3-page">
        {header}
        <div className="error-box">
          <p>{error}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      </section>
    );
  }

  const decisionCards = visits
    .filter((v) => v.status === 'checked_in' && v.decision === 'pending')
    .map((v) => <VisitDecisionCard key={v.id} visit={v} onDecide={decide} onSkip={reloadVisits} />);

  // Phase 4: "My site visits" – shown with or without a booking.
  const visitsSection = (
    <motion.div className="card" style={{ padding: '1.8rem', marginTop: '1rem' }} {...rise(0.2)}>
      <h2 className="section-title-sm" style={{ fontSize: '1.3rem', marginBottom: '1.2rem' }}>My site <em>visits</em></h2>
      {visitsError && <p className="field-error">{visitsError}</p>}
      {!visitsError && visits.length === 0 && (
        <p className="muted">No visits booked yet. Open any flat on the tower and tap "Book a FREE site visit".</p>
      )}
      {visits.length > 0 && <VisitList visits={visits} onDecide={decide} onSkipped={skippedOtp} />}
    </motion.div>
  );

  const journey = mine && <JourneySteps current={mine.current_step} nextStep={mine.next_step} />;
  const cancelled = mine && mine.booking && mine.booking.status === 'cancelled' ? mine.booking : null;

  if (!mine || !mine.booking || cancelled) {
    return (
      <section className="section p3-page">
        {header}
        {journey}
        {decisionCards}
        {cancelled && (
          <motion.div className="card receipts-card" {...rise()}>
            <h2 className="section-title-sm">Booking {cancelled.booking_no} is <em>cancelled</em></h2>
            <p>Flat {cancelled.unit_no} was cancelled on {formatDate(cancelled.cancelled_at)}. Your full token of {formatRupees(cancelled.token_amount)} is refunded.</p>
          </motion.div>
        )}
        {cancelled && <MyDocuments mine={mine} />}
        <motion.div className="card p3-empty" {...rise()}>
          <span className="p3-empty-icon"><Home size={28} /></span>
          <h2 className="section-title">{cancelled ? <>Looking for <em>another home?</em></> : <>You haven't booked <em>a flat yet</em></>}</h2>
          <p className="section-lead">Start with a free site visit. Once you have seen the building and said yes, you can book – your payments and the builder's photo proof will show up here.</p>
          <Link to="/#explore" className="btn btn-primary">Explore flats <ArrowUpRight size={16} /></Link>
        </motion.div>
        {visitsSection}
      </section>
    );
  }

  const { booking, unit, project, demands, payments, summary } = mine;
  const paidPct = summary && summary.total_price > 0 ? Math.min(100, (summary.paid_amount / summary.total_price) * 100) : 0;

  return (
    <section className="section p3-page">
      {header}
      {journey}
      {decisionCards}

      <div className="segmented glass-pill desk-tabs" role="tablist" aria-label="My Home" style={{ margin: '1rem 0' }}>
        <button type="button" role="tab" aria-selected={tab === 'home'} className={tab === 'home' ? 'active' : ''} onClick={() => setTab('home')}><Home size={15} /> My Home</button>
        <button type="button" role="tab" aria-selected={tab === 'documents'} className={tab === 'documents' ? 'active' : ''} onClick={() => setTab('documents')}><FileText size={15} /> My Documents</button>
      </div>

      {tab === 'documents' && <MyDocuments mine={mine} />}
      {tab === 'home' && (
      <div className="p3-stack">
        <motion.div className="card pay-head" {...rise()}>
          <div>
            <p className="eyebrow">Your home</p>
            <h2 className="pay-unit">{booking.unit_no}</h2>
            <div className="pay-head-meta">
              <span><Building2 size={15} /> {project.name}</span>
              <span><CalendarDays size={15} /> Booked {formatDate(booking.booked_at)}</span>
              <span><KeyRound size={15} /> {booking.booking_no}</span>
              {unit && <span className="muted small">{unit.bhk} BHK · {unit.carpet_area} sq ft carpet</span>}
            </div>
          </div>

          {summary && (
            <div className="pay-stats">
              <div className="pay-stat"><span>Total price</span><strong>{formatRupees(summary.total_price)}</strong></div>
              <div className="pay-stat is-paid"><span>Paid</span><strong>{formatRupees(summary.paid_amount)}</strong></div>
              <div className="pay-stat is-pending"><span>Pending</span><strong>{formatRupees(summary.pending_amount)}</strong></div>
              <div className="pay-progress">
                <div className="pay-progress-row">
                  <span>Paid so far</span>
                  <strong>{Math.round(paidPct)}%</strong>
                </div>
                <div className="progress" role="progressbar" aria-valuenow={Math.round(paidPct)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="progress-fill" style={{ width: `${paidPct}%` }} />
                </div>
              </div>
            </div>
          )}
        </motion.div>

        <AgreementCard booking={booking} dues={mine.agreement_dues} onPaid={() => load(true)} />
        <PaymentPlanCard booking={booking} loan={mine.loan_summary} onSaved={() => load(true)} />

        <motion.div className="card receipts-card" {...rise(0.05)}>
          <h2 className="section-title-sm">Payments and <em>receipts</em></h2>
          <PaymentList payments={payments} />
          {booking.cancel_until && <CancelBooking booking={booking} onCancelled={() => load(true)} />}
        </motion.div>

        <motion.div {...rise(0.08)}>
          <div className="section-head" style={{ marginBottom: '1.2rem', marginTop: '1.5rem' }}>
            <h2 className="section-title" style={{ fontSize: 'clamp(1.8rem, 3vw, 2.4rem)' }}>Demand <em>letters</em></h2>
            <p className="p3-hint"><ShieldCheck size={15} /> A demand letter needs a stage photo verified by the site engineer.</p>
          </div>
          {demands.length === 0 ? (
            <div className="card">
              <p className="muted"><Wallet size={16} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} />No demand letters yet. You'll see each one here with its photo proof.</p>
            </div>
          ) : (
            <div className="demand-list">
              {demands.map((d) => (
                <DemandCard key={d.id} demand={d} booking={booking} projectName={project.name} onPayShare={(reference) => payShare(d, reference)} />
              ))}
            </div>
          )}
        </motion.div>

        <motion.div className="card" style={{ padding: '1.8rem', marginTop: '1rem' }} {...rise(0.16)}>
          <h2 className="section-title-sm" style={{ fontSize: '1.3rem', marginBottom: '1.2rem' }}>Construction <em>progress</em></h2>
          {msError && <p className="field-error">{msError}</p>}
          {!msError && milestones.length === 0 && <p className="muted">No milestones yet.</p>}
          {milestones.length > 0 && <MilestoneTimeline milestones={milestones} />}
        </motion.div>

        {visitsSection}
      </div>
      )}
    </section>
  );
}
