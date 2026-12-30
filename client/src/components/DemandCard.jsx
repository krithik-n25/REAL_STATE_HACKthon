import { useCallback, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { CalendarDays, CheckCircle2, Expand, FileDown, Landmark, ShieldCheck, Wallet } from 'lucide-react';
import { fileUrl } from '../api/api.js';
import { formatDate, formatDateTime, formatRupees } from '../utils/format.js';
import DemandLetter from './DemandLetter.jsx';
import PhotoLightbox from './PhotoLightbox.jsx';
import ShareForm from './ShareForm.jsx';
import '../styles/phase3.css';
import '../styles/phase5b.css';

export const DEMAND_LABEL = { due: 'Due', partially_paid: 'Partly paid', paid: 'Paid', overdue: 'Overdue' };

function Share({ name, amount, paidAt }) {
  return (
    <span>
      {name} <strong>{formatRupees(amount)}</strong>
      {paidAt && <span className="share-paid"><CheckCircle2 size={14} /> {formatDate(paidAt)}</span>}
    </span>
  );
}

// One demand letter with its PROOF PHOTO and who pays what.
// Buyer's page: booking, projectName and onPayShare(reference). Admin drawer: compact and onBankPaid(reference).
export default function DemandCard({ demand, booking, projectName, onPayShare, onBankPaid, compact }) {
  const [photo, setPhoto] = useState(false);
  const [letter, setLetter] = useState(false);
  const closeLetter = useCallback(() => setLetter(false), []);
  const src = fileUrl(demand.proof_url);
  const buyerOwes = demand.buyer_share > 0 && !demand.buyer_paid_at;
  const bankOwes = demand.bank_share > 0 && !demand.bank_paid_at;

  return (
    <article className={`card demand-card ${compact ? 'is-compact' : ''}`}>
      <div className="demand-photo">
        {src ? (
          <button type="button" className={`proof-thumb ${compact ? 'proof-thumb--sm' : ''}`} onClick={() => setPhoto(true)} aria-label={`Open proof photo for ${demand.milestone_name}`}>
            <img src={src} alt={`Proof: ${demand.milestone_name}`} loading="lazy" />
            {!compact && <span className="proof-thumb-zoom glass-pill"><Expand size={12} /> View</span>}
          </button>
        ) : (
          <div className="proof-empty">No photo</div>
        )}
        {!compact && src && (
          <p className="demand-photo-note"><ShieldCheck size={14} /> Verified by site engineer on {formatDateTime(demand.verified_at)}</p>
        )}
      </div>

      <div className="demand-body">
        <div className="demand-top">
          <div>
            <p className="muted small">Demand letter {demand.letter_no}</p>
            <h3 className="demand-name">{demand.milestone_name}</h3>
          </div>
          <span className={`chip chip--${demand.status}`}>
            <span className={`dot dot--${demand.status}`} /> {DEMAND_LABEL[demand.status] || demand.status}
          </span>
        </div>

        <p className="demand-amount">{formatRupees(demand.amount)}</p>

        <div className="demand-shares">
          <Share name={compact ? "Buyer's share" : 'Your share'} amount={demand.buyer_share} paidAt={demand.buyer_paid_at} />
          <Share name="Bank share" amount={demand.bank_share} paidAt={demand.bank_paid_at} />
        </div>

        <div className="demand-meta">
          <span><CalendarDays size={14} /> Due {formatDate(demand.due_date)}</span>
          {demand.paid_at && <span><CheckCircle2 size={14} /> Paid {formatDate(demand.paid_at)}</span>}
        </div>

        <div className="demand-pay">
          {onPayShare && buyerOwes && (
            <ShareForm button="Pay my share" icon={<Wallet size={17} />} label="UTR / reference number *" onSubmit={onPayShare} />
          )}
          {onBankPaid && bankOwes && (
            <ShareForm button="Record bank disbursement" icon={<Landmark size={17} />} label="Bank reference *" onSubmit={onBankPaid} />
          )}
          {booking && demand.bank_share > 0 && (
            <button type="button" className="btn btn-outline" onClick={() => setLetter(true)}><FileDown size={17} /> Download for bank</button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {photo && src && (
          <PhotoLightbox src={src} caption={`${demand.milestone_name} – verified by ${demand.verified_by}`} onClose={() => setPhoto(false)} />
        )}
      </AnimatePresence>
      {letter && <DemandLetter demand={demand} booking={booking} projectName={projectName} onClose={closeLetter} />}
    </article>
  );
}
