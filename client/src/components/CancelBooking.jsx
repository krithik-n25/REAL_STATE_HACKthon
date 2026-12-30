import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { RotateCcw, X } from 'lucide-react';
import { cancelBooking } from '../api/api.js';
import { formatDate, formatRupees } from '../utils/format.js';
import { RECORDED_NOTE } from '../utils/booking.js';
import '../styles/phase4.css';
import '../styles/phase5b.css';

// Shown while the backend still allows a full refund (booking.cancel_until). Asks once before cancelling.
export default function CancelBooking({ booking, onCancelled }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await cancelBooking(booking.id);
      toast.success('Booking cancelled – refund recorded');
      setOpen(false);
      await onCancelled();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cancel-row">
      <p className="muted small">Full refund of {formatRupees(booking.token_amount)} if you cancel by {formatDate(booking.cancel_until)}, before the agreement.</p>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(true)}><X size={15} /> Cancel booking</button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div className="modal-backdrop" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <motion.div
                className="modal-sheet"
                role="dialog"
                aria-modal="true"
                aria-label="Cancel booking"
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16 }}
              >
                <header className="modal-head">
                  <div>
                    <p className="eyebrow">{booking.booking_no}</p>
                    <h2 className="modal-title">Cancel <em>{booking.unit_no}?</em></h2>
                  </div>
                </header>
                <div className="visit-form">
                  {error && <p className="form-error" role="alert">{error}</p>}
                  <p>You get your full token of <strong>{formatRupees(booking.token_amount)}</strong> back, and the flat opens for other buyers at once.</p>
                  <p className="muted small">{RECORDED_NOTE}</p>
                  <div className="p3-actions">
                    <button type="button" className="btn btn-primary" onClick={confirm} disabled={busy}>
                      {busy ? <span className="spinner spinner--sm" /> : <RotateCcw size={16} />} Yes, cancel and refund
                    </button>
                    <button type="button" className="btn btn-outline" onClick={() => setOpen(false)} disabled={busy}>Keep my flat</button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
