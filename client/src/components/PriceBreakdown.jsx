import { Info } from 'lucide-react';
import { formatRupees } from '../utils/format.js';

// Every rupee the buyer pays, from the contract's PriceBreakdown. Rates come from the API, never hard-coded.
export default function PriceBreakdown({ breakdown }) {
  const r = breakdown.rates || {};
  const rows = [
    { label: 'Base price', value: breakdown.base_price },
    { label: 'Floor rise charge', value: breakdown.floor_rise_charge },
    { label: 'Parking', value: breakdown.parking_charge },
    { label: `GST (${r.gst_percent}%)`, value: breakdown.gst },
    { label: `Stamp duty (${r.stamp_duty_percent}%)`, value: breakdown.stamp_duty },
    { label: `Registration (${r.registration_percent}%)`, value: breakdown.registration_fee },
    { label: 'Maintenance deposit', value: breakdown.maintenance_deposit },
  ];

  return (
    <div className="price-breakdown">
      <ul className="price-rows">
        {rows.map((row) => (
          <li key={row.label} className="price-row">
            <span>{row.label}</span>
            <span className="price-value">{formatRupees(row.value)}</span>
          </li>
        ))}
      </ul>
      <div className="price-total">
        <span>Total you pay</span>
        <strong>{formatRupees(breakdown.total_price)}</strong>
      </div>

      <div className="price-sqft">
        <div className="price-sqft-item is-real">
          <strong>{formatRupees(breakdown.price_per_carpet_sqft)}</strong>
          <span>per usable sq ft</span>
        </div>
        <div className="price-sqft-vs">vs</div>
        <div className="price-sqft-item">
          <strong>{formatRupees(breakdown.price_per_super_sqft)}</strong>
          <span>per advertised sq ft</span>
        </div>
      </div>
      <p className="info-line">
        <Info size={15} /> Most ads show the lower number. We show the real one.
      </p>
    </div>
  );
}
