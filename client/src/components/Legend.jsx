import { STATUS_LABEL } from '../utils/format.js';
import '../styles/phase4.css';

const ORDER = ['available', 'on_hold', 'booked'];

// counts (optional): { available: 24, on_hold: 0, booked: 0, under_construction: 40 }
// ghost (optional, Phase 4): show the "Under construction" key for unbuilt floors.
export default function Legend({ counts, ghost = false }) {
  return (
    <ul className="legend">
      {ORDER.map((s) => (
        <li key={s} className="legend-item">
          <span className={`dot dot--${s}`} />
          <span className="legend-label">{STATUS_LABEL[s]}</span>
          {counts && <span className="legend-count">{counts[s] ?? 0}</span>}
        </li>
      ))}
      {ghost && (
        <li className="legend-item">
          <span className="legend-ghost" aria-hidden="true" />
          <span className="legend-label">{STATUS_LABEL.under_construction}</span>
          {counts && <span className="legend-count">{counts.under_construction ?? 0}</span>}
        </li>
      )}
    </ul>
  );
}
