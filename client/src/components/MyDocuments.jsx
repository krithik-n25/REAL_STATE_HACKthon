import { useCallback, useState } from 'react';
import { FileText, Printer } from 'lucide-react';
import { capitalize, floorLabel, formatDate, formatRupees } from '../utils/format.js';
import { RECORDED_NOTE, REFUND_RULE } from '../utils/booking.js';
import DemandLetter from './DemandLetter.jsx';
import { KIND_LABEL } from './PaymentList.jsx';
import PrintSheet from './PrintSheet.jsx';
import '../styles/phase5b.css';

function Rows({ rows }) {
  return (
    <dl className="receipt-rows">
      {rows.filter(Boolean).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

function Parties({ booking, project }) {
  return (
    <Rows rows={[
      ['Buyer', booking.buyer_name],
      booking.co_owner_name && ['Co-owner', booking.co_owner_name],
      ['Phone', booking.phone],
      ['Flat', `${booking.unit_no}, ${project.name}, ${project.location}`],
      ['Booking', booking.booking_no],
    ]}
    />
  );
}

function PaymentReceipt({ payment, demand }) {
  return (
    <>
      <Rows rows={[
        [payment.kind === 'refund' ? 'Refund' : 'Payment for', payment.kind === 'refund' ? 'Booking token' : KIND_LABEL[payment.kind]],
        demand && ['Stage', `${demand.milestone_name} (${demand.letter_no})`],
        [payment.kind === 'refund' ? 'Paid to' : 'Paid by', payment.payer === 'bank' ? 'Bank' : 'Buyer'],
        ['Reference number', payment.reference_no],
        ['Date', formatDate(payment.paid_at)],
        ['Amount', formatRupees(Math.abs(payment.amount))],
      ]}
      />
      {payment.kind === 'govt_charges' && <p>This money goes to the Government, not to Aashray. It is not part of the property cost.</p>}
      <p className="muted small">{RECORDED_NOTE}</p>
    </>
  );
}

// Everything the buyer has so far, in the order of the journey. Built only from GET /api/bookings/mine.
function listDocuments({ booking, unit, project, demands, payments, agreement_dues: dues, loan_summary: loan }) {
  const receipts = payments.map((p) => ({
    id: p.receipt_no,
    title: p.kind === 'token' ? 'Booking receipt' : p.kind === 'refund' ? 'Refund receipt' : 'Payment receipt',
    about: `${p.kind === 'refund' ? 'Booking token' : KIND_LABEL[p.kind]}${p.payer === 'bank' ? ', paid by bank' : ''} · ${formatRupees(Math.abs(p.amount))}`,
    date: p.paid_at,
    body: (
      <>
        <PaymentReceipt payment={p} demand={demands.find((d) => d.id === p.demand_id)} />
        {p.kind === 'token' && <p>The token is part of the property cost. {REFUND_RULE}</p>}
      </>
    ),
  }));
  const isLoan = booking.payment_plan === 'home_loan';

  return [
    ...receipts.filter((r) => r.title === 'Booking receipt'),
    booking.allotted_at && {
      id: booking.allotment_no,
      title: 'Allotment letter',
      about: `Flat ${booking.unit_no}`,
      date: booking.allotted_at,
      body: (
        <>
          <p>Aashray has allotted this flat to the buyer.</p>
          <Rows rows={[
            ['Tower and floor', `${unit.tower}, ${floorLabel(unit.floor)}`],
            ['Flat type', `${unit.bhk} BHK, ${capitalize(unit.facing)} facing`],
            ['Carpet area', `${unit.carpet_area} sq ft`],
            ['Super built-up area', `${unit.super_area} sq ft`],
            ['Property cost, with GST', formatRupees(dues.property_cost)],
            ['Token received', formatRupees(booking.token_amount)],
            ['Planned possession', formatDate(project.possession_date)],
          ]}
          />
          <p>Next step: the Agreement for Sale. Before it, the buyer pays Aashray no more than {dues.rera_percent}% of the property cost (RERA limit).</p>
        </>
      ),
    },
    booking.agreement_signed_at && {
      id: booking.agreement_registration_no,
      title: 'Agreement summary',
      about: 'Agreement for Sale, registered',
      date: booking.agreement_signed_at,
      body: (
        <>
          <Rows rows={[
            ['Registration number', booking.agreement_registration_no],
            ['Registered on', formatDate(booking.agreement_signed_at)],
            ['Property cost, with GST', formatRupees(dues.property_cost)],
            [`Paid to Aashray (${dues.rera_percent}%)`, formatRupees(dues.ten_percent)],
            ['Stamp duty, to the Government', formatRupees(dues.stamp_duty)],
            ['Registration fee, to the Government', formatRupees(dues.registration_fee)],
          ]}
          />
          <p>This is a summary. The registered Agreement for Sale is the legal document.</p>
        </>
      ),
    },
    ...demands.map((d) => ({ id: d.letter_no, title: 'Demand letter', about: `${d.milestone_name} · ${formatRupees(d.amount)}`, date: d.created_at, demand: d })),
    ...receipts.filter((r) => r.title !== 'Booking receipt'),
    booking.possession_at && {
      id: booking.possession_letter_no,
      title: 'Possession letter',
      about: `Flat ${booking.unit_no} is handed over`,
      date: booking.possession_at,
      body: (
        <>
          <p>Every construction stage is verified and paid. Aashray hands over this flat to the buyer.</p>
          <Rows rows={[
            ['Possession date', formatDate(booking.possession_at)],
            ['Agreement registration no.', booking.agreement_registration_no],
            ['Property cost, with GST', formatRupees(loan.property_cost)],
            ['Paid by buyer', formatRupees(loan.buyer_paid)],
            isLoan && [`Paid by ${booking.bank_name}`, formatRupees(loan.bank_disbursed)],
          ]}
          />
        </>
      ),
    },
  ].filter(Boolean);
}

// "My Documents": a list; each one opens as a clean printable page (CONTRACT 10.7).
export default function MyDocuments({ mine }) {
  const [openId, setOpenId] = useState(null);
  const close = useCallback(() => setOpenId(null), []);
  const { booking, project } = mine;
  const documents = listDocuments(mine);
  const open = documents.find((d) => d.id === openId);

  return (
    <div className="card receipts-card">
      <h2 className="section-title-sm">My <em>documents</em></h2>
      <ul className="payment-list doc-list">
        {documents.map((d) => (
          <li key={d.id}>
            <FileText size={20} aria-hidden="true" />
            <span>
              <strong>{d.title}</strong>
              <span>{d.about}</span>
              <span className="muted small">{d.id} · {formatDate(d.date)}</span>
            </span>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpenId(d.id)} aria-label={`Open ${d.title} ${d.id}`}>
              <Printer size={15} /> Open
            </button>
          </li>
        ))}
      </ul>
      {open && (open.demand
        ? <DemandLetter demand={open.demand} booking={booking} projectName={project.name} onClose={close} />
        : (
          <PrintSheet title={open.title} number={open.id} date={open.date} onClose={close}>
            <Parties booking={booking} project={project} />
            {open.body}
          </PrintSheet>
        ))}
    </div>
  );
}
