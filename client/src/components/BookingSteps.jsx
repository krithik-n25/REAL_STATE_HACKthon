import { useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, KeyRound, Stamp } from 'lucide-react';
import { givePossession, issueAllotment, registerAgreement } from '../api/api.js';
import { formatDate } from '../utils/format.js';
import '../styles/phase5b.css';

// Admin: where this booking stands, with the button for the admin's next step.
export default function BookingSteps({ booking, onBooking }) {
  const [regNo, setRegNo] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(action, message) {
    setBusy(true);
    try {
      onBooking(await action());
      toast.success(message);
    } catch (e) {
      toast.error(e.message, { duration: 5000 });
    } finally {
      setBusy(false);
    }
  }

  const steps = [
    { name: 'Token paid', done: true, info: formatDate(booking.booked_at) },
    {
      name: 'Allotment letter',
      done: Boolean(booking.allotted_at),
      info: booking.allotted_at && `${booking.allotment_no} · ${formatDate(booking.allotted_at)}`,
      action: (
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => run(() => issueAllotment(booking.id), 'Allotment letter issued')}>
          <FileText size={15} /> Issue allotment letter
        </button>
      ),
    },
    { name: 'Agreement amount paid', done: booking.agreement_paid, waiting: 'Waiting for the buyer' },
    {
      name: 'Agreement registered',
      done: Boolean(booking.agreement_signed_at),
      info: booking.agreement_signed_at && `${booking.agreement_registration_no} · ${formatDate(booking.agreement_signed_at)}`,
      action: (
        <form className="raise-row" onSubmit={(e) => { e.preventDefault(); run(() => registerAgreement(booking.id, regNo), 'Agreement registered'); }}>
          <label className="field">
            <span className="field-label">Registration number</span>
            <input className="input--box" placeholder="AHM/2026/4471" maxLength={40} value={regNo} onChange={(e) => setRegNo(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}><Stamp size={15} /> Mark agreement registered</button>
        </form>
      ),
    },
    {
      name: 'Payment plan',
      done: Boolean(booking.payment_plan),
      info: booking.payment_plan && (booking.payment_plan === 'home_loan' ? `Home loan · ${booking.bank_name}` : 'Self-funded'),
      waiting: 'Waiting for the buyer',
    },
    {
      name: 'Possession',
      done: Boolean(booking.possession_at),
      info: booking.possession_at && `${booking.possession_letter_no} · ${formatDate(booking.possession_at)}`,
      // Always enabled: the backend refuses it until every stage is verified and paid.
      action: (
        <>
          <p className="muted small">After every stage below is verified and paid.</p>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => run(() => givePossession(booking.id), 'Possession letter issued')}>
            <KeyRound size={15} /> Issue possession letter
          </button>
        </>
      ),
    },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li key={s.name} className={s.done ? 'is-done' : i === current ? 'is-current' : ''} aria-current={i === current ? 'step' : undefined}>
          <span className="steps-dot" aria-hidden="true">{s.done ? '✓' : i + 1}</span>
          <div>
            <strong>{s.name}</strong>
            {s.done && s.info && <p className="muted small">{s.info}</p>}
            {i === current && (s.action || <p className="muted small">{s.waiting}</p>)}
          </div>
        </li>
      ))}
    </ol>
  );
}
