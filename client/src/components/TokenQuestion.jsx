import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Wallet } from 'lucide-react';
import { decideVisit } from '../api/api.js';
import { BOOKING_TOKEN, REFUND_RULE } from '../utils/booking.js';
import { formatRupees } from '../utils/format.js';
import '../styles/phase5b.css';

// "Book with a token, or skip it?" Yes opens the booking page of this flat; skip can be changed later.
// onSkip() runs after the answer is saved.
export default function TokenQuestion({ visit, unitId = visit.unit_id, onSkip }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState('');
  const skipped = visit.decision === 'not_interested';

  async function answer(decision) {
    setBusy(decision);
    try {
      await decideVisit(visit.id, decision);
      if (decision === 'interested') navigate(`/book/${unitId}`);
      else await onSkip();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="otp-step">
      <p className="token-question">{skipped
        ? 'You skipped booking for now. You can still book with a token.'
        : 'Do you want to book the flat with a token, or do you want to skip it?'}
      </p>
      <p className="muted small">The token is {formatRupees(BOOKING_TOKEN)}. {REFUND_RULE}</p>
      <button type="button" className="btn btn-primary btn-block" onClick={() => answer('interested')} disabled={Boolean(busy)}>
        {busy === 'interested' ? <span className="spinner spinner--sm" /> : <Wallet size={17} />} Book with token
      </button>
      {!skipped && (
        <button type="button" className="btn btn-outline btn-block" onClick={() => answer('not_interested')} disabled={Boolean(busy)}>
          {busy === 'not_interested' && <span className="spinner spinner--sm" />} Skip for now
        </button>
      )}
    </div>
  );
}
