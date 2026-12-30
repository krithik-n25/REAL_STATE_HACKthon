import { STATUS_LABEL } from '../utils/format.js';

const ORDER = ['available', 'on_hold', 'booked'];

// counts (optional): { available: 52, on_hold: 1, booked: 11 }
export default function Legend({ counts }) {
  return (
    <ul className="legend">
      {ORDER.map((s) => (
        <li key={s} className="legend-item">
          <span className={`dot dot--${s}`} />
          <span className="legend-label">{STATUS_LABEL[s]}</span>
          {counts && <span className="legend-count">{counts[s] ?? 0}</span>}
        </li>
      ))}
    </ul>
  );
}
