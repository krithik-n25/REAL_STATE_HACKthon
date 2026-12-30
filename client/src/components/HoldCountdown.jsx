import { useEffect, useState } from 'react';
import { Timer, TimerOff, RotateCcw } from 'lucide-react';
import '../styles/phase3.css';

const HOLD_MS = 15 * 60 * 1000;

function msLeft(holdUntil) {
  return Math.max(0, new Date(holdUntil).getTime() - Date.now());
}
function mmss(ms) {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// "Flat reserved for you: 14:32". Counts down from the SERVER's hold_until, so every tab agrees.
// Amber under 2 min, red under 1 min. At 0 → onExpire() once + a "Hold again" button.
export default function HoldCountdown({ holdUntil, onExpire, onHoldAgain, holding }) {
  const [left, setLeft] = useState(() => msLeft(holdUntil));

  useEffect(() => {
    setLeft(msLeft(holdUntil));
    const id = setInterval(() => setLeft(msLeft(holdUntil)), 250);
    return () => clearInterval(id);
  }, [holdUntil]);

  const expired = left <= 0;
  useEffect(() => {
    if (expired && onExpire) onExpire();
  }, [expired, onExpire]);

  if (expired) {
    return (
      <div className="hold-bar is-expired" role="status">
        <div className="hold-bar-text">
          <span className="hold-bar-icon"><TimerOff size={24} /></span>
          <div>
            <p className="hold-bar-title">Your hold has expired</p>
            <p className="muted small">The flat is free for others again. Hold it again to continue.</p>
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={onHoldAgain} disabled={holding}>
          {holding ? <span className="spinner spinner--sm" /> : <RotateCcw size={17} />} Hold again
        </button>
      </div>
    );
  }

  const tone = left < 60 * 1000 ? 'is-danger' : left < 2 * 60 * 1000 ? 'is-warn' : '';
  const pct = Math.min(100, (left / HOLD_MS) * 100);

  return (
    <div className={`hold-bar ${tone}`} role="timer" aria-live="off">
      <div className="hold-bar-text">
        <span className="hold-bar-icon"><Timer size={24} /></span>
        <div>
          <p className="hold-bar-title">Flat reserved for you</p>
          <p className="muted small">Nobody else can book it while the timer runs.</p>
        </div>
      </div>
      <span className="hold-time" aria-label={`${mmss(left)} left`}>{mmss(left)}</span>
      <div className="hold-progress" aria-hidden="true">
        <div className="hold-progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
