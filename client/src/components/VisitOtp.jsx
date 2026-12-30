import { useState } from 'react';
import toast from 'react-hot-toast';
import { KeyRound } from 'lucide-react';
import { skipVisitOtp } from '../api/api.js';
import '../styles/phase4.css';
import '../styles/phase5b.css';

// The visit OTP. In this prototype nobody at the site can check it yet, so the buyer may skip it (CONTRACT 10.8).
export default function VisitOtp({ visit, onSkipped }) {
  const [busy, setBusy] = useState(false);

  async function skip() {
    setBusy(true);
    try {
      await onSkipped(await skipVisitOtp(visit.id));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="otp-step">
      <div className="visit-otp">
        <span><KeyRound size={14} /> Your visit OTP</span>
        <strong>{visit.otp}</strong>
      </div>
      <p className="muted small">Our team will verify this OTP at the site.</p>
      <button type="button" className="btn btn-outline btn-block" onClick={skip} disabled={busy}>
        {busy && <span className="spinner spinner--sm" />} Skip OTP
      </button>
    </div>
  );
}
