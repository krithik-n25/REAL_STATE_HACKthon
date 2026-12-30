import { formatRupees } from '../utils/format.js';
import '../styles/phase5b.css';

// The chosen payment plan and how much of the property cost is paid (CONTRACT 10.5).
export default function MyLoanCard({ booking, loan }) {
  const isLoan = booking.payment_plan === 'home_loan';
  const remaining = Math.max(0, loan.property_cost - loan.buyer_paid - loan.bank_disbursed);
  const width = (amount) => ({ width: `${(amount / loan.property_cost) * 100}%` });

  return (
    <div className="card receipts-card">
      <h2 className="section-title-sm">My <em>{isLoan ? 'loan' : 'payments'}</em></h2>
      <div>
        <div className="split-bar" aria-hidden="true">
          <span className="is-buyer" style={width(loan.buyer_paid)} />
          {isLoan && <span className="is-bank" style={width(loan.bank_disbursed)} />}
        </div>
        <div className="split-legend">
          <span><i className="split-key is-buyer" /> Paid by you <strong>{formatRupees(loan.buyer_paid)}</strong></span>
          {isLoan && <span><i className="split-key is-bank" /> Disbursed by bank <strong>{formatRupees(loan.bank_disbursed)}</strong></span>}
          <span><i className="split-key" /> Remaining <strong>{formatRupees(remaining)}</strong></span>
        </div>
      </div>
      <dl className="receipt-rows">
        <div><dt>Property cost</dt><dd>{formatRupees(loan.property_cost)}</dd></div>
        {isLoan && (
          <>
            <div><dt>Home loan, {booking.bank_name}</dt><dd>{formatRupees(loan.loan_amount)}</dd></div>
            <div><dt>Your own contribution</dt><dd>{formatRupees(loan.own_contribution)}</dd></div>
            <div><dt>Interest and tenure</dt><dd>{booking.interest_rate}% for {booking.tenure_years} years</dd></div>
            <div><dt>Sanction reference</dt><dd>{booking.sanction_reference}</dd></div>
            {!booking.possession_at && <div><dt>Pre-EMI this month (interest only)</dt><dd>{formatRupees(loan.pre_emi)}</dd></div>}
          </>
        )}
      </dl>
      <p className="muted small">
        {!isLoan ? 'You pay each stage yourself, after its photo proof.'
          : booking.possession_at ? 'You have possession, so the full EMI starts now. Your bank tells you the exact amount.'
            : 'Full EMI after possession. Until then you pay interest only on the money the bank has disbursed.'}
      </p>
    </div>
  );
}
