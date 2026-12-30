import { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock } from 'lucide-react';
import { visitDay } from './SiteVisitForm.jsx';
import TokenQuestion from './TokenQuestion.jsx';
import '../styles/phase5b.css';

// Shown after the visit is verified, or its OTP skipped: the buyer's "yes" opens booking in that building.
// onDecide(visit, decision) must return a promise. onSkip() runs after "Skip for now".
export default function VisitDecisionCard({ visit, onDecide, onSkip }) {
  const [busy, setBusy] = useState('');

  async function answer(decision) {
    setBusy(decision);
    try { await onDecide(visit, decision); } finally { setBusy(''); }
  }

  if (visit.otp_skipped) {
    return (
      <article className="card visit-ask">
        <p className="eyebrow">OTP skipped · {visit.project_name}, {visit.unit_no}</p>
        <TokenQuestion visit={visit} onSkip={onSkip} />
      </article>
    );
  }

  return (
    <motion.article
      className="card visit-ask"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
    >
      <p className="eyebrow">Visit verified · {visitDay(visit.visit_at)}</p>
      <h2 className="section-title">How was your visit to <em>{visit.project_name}?</em></h2>
      <p className="section-lead">There is no pressure. Booking opens only if you say yes, and you can change your answer later.</p>
      <div className="p3-actions">
        <button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={() => answer('interested')}>
          {busy === 'interested' ? <span className="spinner spinner--sm" /> : <CheckCircle2 size={17} />} Yes, I want to book
        </button>
        <button type="button" className="btn btn-outline" disabled={Boolean(busy)} onClick={() => answer('not_interested')}>
          {busy === 'not_interested' ? <span className="spinner spinner--sm" /> : <Clock size={16} />} Not now
        </button>
      </div>
    </motion.article>
  );
}
