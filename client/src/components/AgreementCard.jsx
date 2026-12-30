import { useState } from 'react';
import toast from 'react-hot-toast';
import { FileCheck2, Landmark, ShieldCheck, Wallet } from 'lucide-react';
import { payAgreement } from '../api/api.js';
import { formatDate, formatRupees } from '../utils/format.js';
import { RECORDED_NOTE, isReference } from '../utils/booking.js';
import ReferenceField from './ReferenceField.jsx';
import '../styles/phase5b.css';

// Buyer: allotment letter → agreement payment → registered agreement (CONTRACT 10.4).
export default function AgreementCard({ booking, dues, onPaid }) {
  const [reference, setReference] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function pay(e) {
    e.preventDefault();
    setTried(true);
    setError('');
    if (!isReference(reference)) return;
    setBusy(true);
    try {
      await payAgreement(booking.id, reference);
      toast.success('Agreement payment recorded');
      await onPaid();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (booking.stage === 'token_paid') {
    return (
      <div className="card receipts-card">
        <h2 className="section-title-sm">Your <em>allotment letter</em></h2>
        <p>Your token is received. Aashray is preparing your allotment letter – it will appear here. There is nothing to pay now.</p>
      </div>
    );
  }

  const letter = (
    <dl className="receipt-rows">
      <div><dt>Allotment letter</dt><dd>{booking.allotment_no} · {formatDate(booking.allotted_at)}</dd></div>
      {booking.agreement_signed_at && (
        <div><dt>Agreement registration no.</dt><dd>{booking.agreement_registration_no} · {formatDate(booking.agreement_signed_at)}</dd></div>
      )}
    </dl>
  );

  if (booking.agreement_paid) {
    return (
      <div className="card receipts-card">
        <h2 className="section-title-sm">Agreement <em>for Sale</em></h2>
        {letter}
        <p className="token-rule"><FileCheck2 size={18} /> {booking.agreement_signed_at
          ? 'Your agreement is registered with the Government.'
          : 'Payment received. Aashray is registering your agreement with the Government.'}
        </p>
      </div>
    );
  }

  return (
    <form className="card receipts-card" onSubmit={pay} noValidate>
      <h2 className="section-title-sm">Allotment letter <em>received</em></h2>
      {letter}
      <p>Next: sign the Agreement for Sale. You pay two parties, and we record them separately.</p>

      <div className="dues-grid">
        <section className="dues">
          <h3><Wallet size={17} /> To Aashray</h3>
          <dl className="receipt-rows">
            <div><dt>{dues.rera_percent}% of property cost {formatRupees(dues.property_cost)}</dt><dd>{formatRupees(dues.ten_percent)}</dd></div>
            <div><dt>Token already paid</dt><dd>– {formatRupees(dues.token_paid)}</dd></div>
            <div className="is-total"><dt>Agreement amount</dt><dd>{formatRupees(dues.agreement_amount)}</dd></div>
          </dl>
        </section>
        <section className="dues">
          <h3><Landmark size={17} /> To the Government</h3>
          <dl className="receipt-rows">
            <div><dt>Stamp duty</dt><dd>{formatRupees(dues.stamp_duty)}</dd></div>
            <div><dt>Registration fee</dt><dd>{formatRupees(dues.registration_fee)}</dd></div>
            <div className="is-total"><dt>Government charges</dt><dd>{formatRupees(dues.govt_charges)}</dd></div>
          </dl>
        </section>
      </div>

      <p className="token-rule"><ShieldCheck size={18} /> Total paid to Aashray before the agreement = {dues.rera_percent}% (RERA limit)</p>

      <div className="token-box">
        <p className="token-box-amount">Pay {formatRupees(dues.total_to_pay)}</p>
        <p>After this payment the 15-day free cancellation ends.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <ReferenceField value={reference} onChange={setReference} showError={tried} />
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? <span className="spinner spinner--sm" /> : <Wallet size={17} />} Pay agreement amount
        </button>
        <p className="muted small">{RECORDED_NOTE}</p>
      </div>
    </form>
  );
}
