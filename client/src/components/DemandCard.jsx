import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { CalendarDays, CheckCircle2, Expand, ShieldCheck, Wallet } from 'lucide-react';
import { fileUrl } from '../api/api.js';
import { formatDate, formatRupees } from '../utils/format.js';
import PhotoLightbox from './PhotoLightbox.jsx';
import '../styles/phase3.css';

export const DEMAND_LABEL = { due: 'Due', paid: 'Paid', overdue: 'Overdue' };

// One payment demand with its PROOF PHOTO. onPay is passed only on the buyer's page.
// compact = smaller version for the admin drawer.
export default function DemandCard({ demand, onPay, paying, compact }) {
  const [open, setOpen] = useState(false);
  const src = fileUrl(demand.proof_url);
  const canPay = onPay && (demand.status === 'due' || demand.status === 'overdue');

  return (
    <article className={`card demand-card ${compact ? 'is-compact' : ''}`}>
      <div className="demand-photo">
        {src ? (
          <button type="button" className={`proof-thumb ${compact ? 'proof-thumb--sm' : ''}`} onClick={() => setOpen(true)} aria-label={`Open proof photo for ${demand.milestone_name}`}>
            <img src={src} alt={`Proof: ${demand.milestone_name}`} loading="lazy" />
            {!compact && <span className="proof-thumb-zoom glass-pill"><Expand size={12} /> View</span>}
          </button>
        ) : (
          <div className="proof-empty">No photo</div>
        )}
        {!compact && src && (
          <p className="demand-photo-note"><ShieldCheck size={14} /> Proof uploaded by the site engineer</p>
        )}
      </div>

      <div className="demand-body">
        <div className="demand-top">
          <div>
            <p className="eyebrow">Milestone</p>
            <h3 className="demand-name">{demand.milestone_name}</h3>
          </div>
          <span className={`chip chip--${demand.status}`}>
            <span className={`dot dot--${demand.status}`} /> {DEMAND_LABEL[demand.status] || demand.status}
          </span>
        </div>

        <p className="demand-amount">{formatRupees(demand.amount)}</p>

        <div className="demand-meta">
          <span><CalendarDays size={14} /> Due {formatDate(demand.due_date)}</span>
          {demand.paid_at && <span><CheckCircle2 size={14} /> Paid {formatDate(demand.paid_at)}</span>}
        </div>

        {canPay && (
          <div className="demand-pay">
            <button type="button" className="btn btn-primary" onClick={() => onPay(demand)} disabled={paying}>
              {paying ? <span className="spinner spinner--sm" /> : <Wallet size={17} />} Mark as paid
            </button>
            <span className="gateway-note">Payment gateway (Razorpay) can plug in here</span>
          </div>
        )}
      </div>

      <AnimatePresence>
        {open && src && (
          <PhotoLightbox src={src} caption={`${demand.milestone_name} – proof uploaded by the site engineer`} onClose={() => setOpen(false)} />
        )}
      </AnimatePresence>
    </article>
  );
}
