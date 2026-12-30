import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, Clock, ShieldCheck } from 'lucide-react';
import { visitDay, visitSlot } from './SiteVisitForm.jsx';
import VisitOtp from './VisitOtp.jsx';
import '../styles/phase3.css';
import '../styles/phase4.css';
import '../styles/phase5b.css';

const NEED_LABEL = {
  wheelchair: 'Wheelchair',
  pickup: 'Pickup',
  gujarati_speaker: 'Gujarati speaker',
  senior_assistance: 'Senior assistance',
};

function StatusChip({ visit }) {
  if (visit.otp_skipped) return <span className="chip chip--visit-due"><span className="dot dot--visit-due" /> OTP skipped</span>;
  return visit.status === 'checked_in'
    ? <span className="chip chip--visit-ok"><span className="dot dot--visit-ok" /> Verified ✅</span>
    : <span className="chip chip--visit-due"><span className="dot dot--visit-due" /> Scheduled</span>;
}

const DECISION_LABEL = { interested: 'Wants to book', not_interested: 'Not now', pending: 'No answer yet' };

function Needs({ list }) {
  if (!list || list.length === 0) return <span className="muted">–</span>;
  return (
    <span className="need-chips">
      {list.map((n) => <span key={n} className="chip chip--soft">{NEED_LABEL[n] || n}</span>)}
    </span>
  );
}

// Buyer: cards with the OTP to show at the site; afterwards the answer, which can be changed (onDecide).
// Admin (onCheckIn given): table + OTP input per scheduled visit. The admin types the OTP the buyer shows.
export default function VisitList({ visits, onCheckIn, onDecide, onSkipped }) {
  if (onCheckIn) return <AdminVisitTable visits={visits} onCheckIn={onCheckIn} />;

  return (
    <div className="visit-cards">
      {visits.map((v) => (
        <article key={v.id} className={`card visit-card ${v.status === 'checked_in' ? 'is-done' : ''}`}>
          <div className="visit-card-top">
            <div>
              <p className="eyebrow">{v.project_name || 'Flat'}</p>
              <h3 className="visit-unit">{v.unit_no || '–'}</h3>
            </div>
            <StatusChip visit={v} />
          </div>
          <div className="demand-meta">
            <span><CalendarDays size={14} /> {visitDay(v.visit_at)}</span>
            <span><Clock size={14} /> {visitSlot(v.visit_at)}</span>
          </div>
          <Needs list={v.visit_needs} />
          {v.status === 'scheduled' && v.otp && (
            <VisitOtp visit={v} onSkipped={onSkipped} />
          )}
          {v.decision === 'interested' && (
            <div className="visit-answer">
              <p className="muted small">You said: Yes, I want to book</p>
              <Link to={`/?project=${v.project_id}#explore`} className="btn btn-primary btn-sm">Choose your flat <ArrowUpRight size={15} /></Link>
            </div>
          )}
          {v.decision === 'not_interested' && (
            <div className="visit-answer">
              <p className="muted small">You said: Not now</p>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onDecide(v, 'interested')}>I want to book after all</button>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

function AdminVisitTable({ visits, onCheckIn }) {
  const [otps, setOtps] = useState({});
  const [busyId, setBusyId] = useState(null);

  async function check(v) {
    setBusyId(v.id);
    try {
      await onCheckIn(v, (otps[v.id] || '').trim());
      setOtps((s) => ({ ...s, [v.id]: '' }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="table-scroll">
      <table className="data-table data-table--static">
        <thead>
          <tr>
            <th>Buyer</th>
            <th>Flat</th>
            <th>Day · slot</th>
            <th>Needs</th>
            <th>Status</th>
            <th>Buyer's answer</th>
            <th>Check in</th>
          </tr>
        </thead>
        <tbody>
          {visits.map((v) => (
            <tr key={v.id}>
              <td>{v.buyer_name}</td>
              <td className="unit-cell">{v.unit_no || '–'}</td>
              <td className="num">{visitDay(v.visit_at)} · {visitSlot(v.visit_at)}</td>
              <td><Needs list={v.visit_needs} /></td>
              <td><StatusChip visit={v} /></td>
              <td>{v.status === 'checked_in' ? DECISION_LABEL[v.decision] : <span className="muted">–</span>}</td>
              <td>
                {v.status === 'scheduled' ? (
                  <form className="otp-check" onSubmit={(e) => { e.preventDefault(); check(v); }}>
                    <input
                      className="input--box otp-input"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="OTP"
                      aria-label={`OTP for ${v.buyer_name}`}
                      value={otps[v.id] || ''}
                      onChange={(e) => setOtps((s) => ({ ...s, [v.id]: e.target.value.replace(/\D/g, '') }))}
                    />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={busyId === v.id}>
                      {busyId === v.id ? <span className="spinner spinner--sm" /> : <ShieldCheck size={15} />} Check in
                    </button>
                  </form>
                ) : (
                  <span className="muted small">Done</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
