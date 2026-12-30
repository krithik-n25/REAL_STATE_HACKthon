import { fileUrl } from '../api/api.js';
import { formatDate, formatDateTime, formatRupees } from '../utils/format.js';
import PrintSheet from './PrintSheet.jsx';

// The demand letter the buyer gives to the bank: stage, photo proof and who pays what.
export default function DemandLetter({ demand, booking, projectName, onClose }) {
  return (
    <PrintSheet title="Demand letter" number={demand.letter_no} date={demand.created_at} onClose={onClose}>
      <dl className="receipt-rows">
        <div><dt>Buyer</dt><dd>{booking.buyer_name}{booking.co_owner_name ? ` and ${booking.co_owner_name}` : ''}</dd></div>
        <div><dt>Flat</dt><dd>{booking.unit_no}, {projectName}</dd></div>
        <div><dt>Booking</dt><dd>{booking.booking_no}</dd></div>
        <div><dt>Agreement registration no.</dt><dd>{booking.agreement_registration_no}</dd></div>
        {booking.payment_plan === 'home_loan' && (
          <div><dt>Home loan</dt><dd>{booking.bank_name}, sanction {booking.sanction_reference}</dd></div>
        )}
      </dl>
      <p>This stage is due: {demand.milestone_name}. Please pay it by {formatDate(demand.due_date)}.</p>
      <dl className="receipt-rows">
        <div><dt>Buyer's share{demand.buyer_paid_at ? `, paid ${formatDate(demand.buyer_paid_at)}` : ''}</dt><dd>{formatRupees(demand.buyer_share)}</dd></div>
        <div><dt>Bank's share{demand.bank_paid_at ? `, paid ${formatDate(demand.bank_paid_at)}` : ''}</dt><dd>{formatRupees(demand.bank_share)}</dd></div>
        <div className="is-total"><dt>Stage amount</dt><dd>{formatRupees(demand.amount)}</dd></div>
      </dl>
      <figure className="sheet-photo">
        <img src={fileUrl(demand.proof_url)} alt={`Site photo: ${demand.milestone_name}`} />
        <figcaption>Verified by site engineer {demand.verified_by} on {formatDateTime(demand.verified_at)}</figcaption>
      </figure>
    </PrintSheet>
  );
}
