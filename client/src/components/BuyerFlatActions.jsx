import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { ArrowUpRight, CalendarDays, Clock, Home, KeyRound } from 'lucide-react';
import { getBookingEligibility, getSiteVisits } from '../api/api.js';
import { isMyHold } from '../utils/myHolds.js';
import SiteVisitForm, { visitDay, visitSlot } from './SiteVisitForm.jsx';
import '../styles/phase5b.css';

// What a buyer can do with this flat (CONTRACT 10.2): visit first, then decide, then book.
// The backend decides who may book; this only shows the next step.
export default function BuyerFlatActions({ unit, userId }) {
  const navigate = useNavigate();
  const [state, setState] = useState(null);   // {eligibility, visits}: visits = mine in this building
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [showVisit, setShowVisit] = useState(false);
  const { id: unitId, project_id: projectId } = unit;

  useEffect(() => {
    let cancelled = false;
    setState(null);
    setError('');
    Promise.all([getBookingEligibility(unitId), getSiteVisits()])
      .then(([eligibility, visits]) => {
        if (!cancelled) setState({ eligibility, visits: visits.filter((v) => v.project_id === projectId) });
      })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [unitId, projectId, attempt]);

  const closeVisit = useCallback(() => { setShowVisit(false); setAttempt((n) => n + 1); }, []);

  if (unit.status === 'booked') {
    return <button type="button" className="btn btn-block" disabled>Not available</button>;
  }
  if (unit.status === 'on_hold' && isMyHold(userId, unitId)) {
    return (
      <button type="button" className="btn btn-primary btn-block" onClick={() => navigate(`/book/${unitId}`)}>
        Continue your booking <ArrowUpRight size={18} />
      </button>
    );
  }
  if (error) {
    return (
      <div className="error-box">
        <p>{error}</p>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
      </div>
    );
  }
  if (!state) {
    return <button type="button" className="btn btn-block" disabled><span className="spinner spinner--sm" /> Checking your visit…</button>;
  }

  const { eligibility, visits } = state;
  const scheduled = visits.find((v) => v.status === 'scheduled');
  const visited = visits.some((v) => v.status === 'checked_in');

  let action;
  if (eligibility.can_book) {
    action = unit.status === 'on_hold' ? (
      <button type="button" className="btn btn-block" disabled>On hold by another buyer</button>
    ) : (
      <button type="button" className="btn btn-primary btn-block" onClick={() => navigate(`/book/${unitId}`)}>
        Book this flat <ArrowUpRight size={18} />
      </button>
    );
  } else if (visited) {
    action = (
      <>
        <p className="visit-gate">{eligibility.reason}</p>
        <Link to="/my-payments" className="btn btn-primary btn-block"><Home size={17} /> Answer in My Home</Link>
      </>
    );
  } else if (scheduled) {
    action = (
      <div className="visit-gate-card">
        <p className="visit-gate">{eligibility.reason}</p>
        <p className="visit-gate-facts">
          <span><CalendarDays size={15} /> {visitDay(scheduled.visit_at)}</span>
          <span><Clock size={15} /> {visitSlot(scheduled.visit_at)}</span>
        </p>
        <div className="visit-otp">
          <span><KeyRound size={14} /> OTP to show at the site</span>
          <strong>{scheduled.otp}</strong>
        </div>
      </div>
    );
  } else {
    action = (
      <>
        <button type="button" className="btn btn-primary btn-block" onClick={() => setShowVisit(true)}>
          <CalendarDays size={17} /> Book a FREE site visit
        </button>
        <p className="visit-gate">See the home first. Booking opens after your visit.</p>
      </>
    );
  }

  return (
    <>
      {action}
      <AnimatePresence>
        {showVisit && <SiteVisitForm key="visit" unit={unit} onClose={closeVisit} />}
      </AnimatePresence>
    </>
  );
}
