import { useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle2, Info } from 'lucide-react';
import { choosePaymentPlan } from '../api/api.js';
import { formatRupees } from '../utils/format.js';
import { BANKS } from '../utils/booking.js';
import '../styles/phase5b.css';

const STEP = 10000;

function SplitBar({ loan, own }) {
  const bank = (loan / (loan + own)) * 100;
  return (
    <div>
      <div className="split-bar" aria-hidden="true">
        <span style={{ width: `${bank}%` }} />
        <span style={{ width: `${100 - bank}%` }} />
      </div>
      <div className="split-legend">
        <span>🏦 Bank <strong>{formatRupees(loan)}</strong></span>
        <span>💰 You <strong>{formatRupees(own)}</strong></span>
      </div>
    </div>
  );
}

// After the agreement: home loan or own money (CONTRACT 10.5). Chosen once; then it shows the plan.
export default function PaymentPlanCard({ booking, loan, onSaved }) {
  const [plan, setPlan] = useState('home_loan');
  const [form, setForm] = useState({
    bank_name: BANKS[0], loan_amount: loan.max_loan, interest_rate: '8.5', tenure_years: '20', sanction_reference: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  if (booking.payment_plan) {
    const isLoan = booking.payment_plan === 'home_loan';
    return (
      <div className="card receipts-card">
        <h2 className="section-title-sm">Your payment <em>plan</em></h2>
        {isLoan ? (
          <>
            <dl className="receipt-rows">
              <div><dt>Home loan</dt><dd>{booking.bank_name}</dd></div>
              <div><dt>Interest and tenure</dt><dd>{booking.interest_rate}% · {booking.tenure_years} years</dd></div>
              <div><dt>Sanction reference</dt><dd>{booking.sanction_reference}</dd></div>
            </dl>
            <SplitBar loan={loan.loan_amount} own={loan.own_contribution} />
          </>
        ) : <p>You pay the full property cost of {formatRupees(loan.property_cost)} yourself, stage by stage.</p>}
      </div>
    );
  }
  if (booking.stage !== 'agreement_signed') return null;

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await choosePaymentPlan(booking.id, plan === 'self' ? { plan } : {
        plan,
        bank_name: form.bank_name,
        loan_amount: Number(form.loan_amount),
        interest_rate: Number(form.interest_rate),
        tenure_years: Math.round(Number(form.tenure_years)),
        sanction_reference: form.sanction_reference,
      });
      toast.success('Payment plan saved');
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const amount = Number(form.loan_amount);
  return (
    <form className="card receipts-card" onSubmit={save} noValidate>
      <h2 className="section-title-sm">Set up your <em>payment plan</em></h2>
      <div className="plan-form">
        <div className="segmented glass-pill" role="radiogroup" aria-label="Payment plan">
          <button type="button" role="radio" aria-checked={plan === 'home_loan'} className={plan === 'home_loan' ? 'active' : ''} onClick={() => setPlan('home_loan')}>🏦 Home loan</button>
          <button type="button" role="radio" aria-checked={plan === 'self'} className={plan === 'self' ? 'active' : ''} onClick={() => setPlan('self')}>💰 My own money</button>
        </div>

        {plan === 'self' && <p>You pay the full property cost of <strong>{formatRupees(loan.property_cost)}</strong> yourself, stage by stage, after each photo proof.</p>}

        {plan === 'home_loan' && (
          <>
            <div>
              <label className="field">
                <span className="loan-amount">
                  <span className="field-label">Loan amount</span>
                  <strong>{formatRupees(amount)}</strong>
                </span>
                {/* The first step is uneven, so the last one lands exactly on the RBI limit. */}
                <input
                  type="range"
                  className="range"
                  min={(loan.max_loan % STEP) + STEP}
                  max={loan.max_loan}
                  step={STEP}
                  value={amount}
                  aria-valuetext={formatRupees(amount)}
                  onChange={set('loan_amount')}
                />
              </label>
              <p className="field-help">Max loan as per RBI: up to {loan.max_ltv_percent}% = <strong>{formatRupees(loan.max_loan)}</strong></p>
            </div>
            <SplitBar loan={amount} own={loan.property_cost - amount} />

            <div className="form-grid">
              <label className="field">
                <span className="field-label">Bank</span>
                <select className="input input--box" value={form.bank_name} onChange={set('bank_name')}>
                  {BANKS.map((b) => <option key={b}>{b}</option>)}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Sanction letter reference *</span>
                <input className="input--box" placeholder="HDFC/HL/2026/77812" maxLength={40} value={form.sanction_reference} onChange={set('sanction_reference')} />
              </label>
              <label className="field">
                <span className="field-label">Interest rate (% per year)</span>
                <input className="input--box" type="number" min="5" max="15" step="0.05" value={form.interest_rate} onChange={set('interest_rate')} />
              </label>
              <label className="field">
                <span className="field-label">Tenure (years)</span>
                <input className="input--box" type="number" min="5" max="30" step="1" value={form.tenure_years} onChange={set('tenure_years')} />
              </label>
            </div>
          </>
        )}

        <p className="token-rule"><Info size={18} /> Stamp duty and registration are never part of the loan.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <span className="spinner spinner--sm" /> : <CheckCircle2 size={17} />} Save payment plan
          </button>
          <p className="field-help">You choose the plan once. It decides who pays each stage.</p>
        </div>
      </div>
    </form>
  );
}
