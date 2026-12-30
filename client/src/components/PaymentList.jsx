import { formatDate, formatRupees } from '../utils/format.js';
import { RECORDED_NOTE } from '../utils/booking.js';
import '../styles/phase5b.css';

export const KIND_LABEL = {
  token: 'Booking token',
  agreement: 'Agreement amount',
  govt_charges: 'Stamp duty & registration (to the Government)',
  stage: 'Stage payment',
  refund: 'Refund to you',
};

// Every recorded payment with its receipt number and bank reference.
export default function PaymentList({ payments }) {
  return (
    <>
      <ul className="payment-list">
        {payments.map((p) => (
          <li key={p.id}>
            <span>
              <strong>{KIND_LABEL[p.kind]}{p.payer === 'bank' ? ' · paid by bank' : ''}</strong>
              <span className="muted small">{p.receipt_no} · Ref {p.reference_no} · {formatDate(p.paid_at)}</span>
            </span>
            <strong className="num">{formatRupees(Math.abs(p.amount))}</strong>
          </li>
        ))}
      </ul>
      <p className="muted small">{RECORDED_NOTE}</p>
    </>
  );
}
