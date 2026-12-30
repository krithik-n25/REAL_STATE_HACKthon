import { ArrowUpRight } from 'lucide-react';
import { fileUrl } from '../../api/api.js';
import { formatLakh } from '../../utils/format.js';
import StyleThumb from './StyleThumb.jsx';

// CONTRACT 9.2: flats on unbuilt floors are not "available", but they can already be booked.
export function availabilityText({ available_units: n, starting_price: price }) {
  if (n > 0) return `${n} ${n === 1 ? 'flat' : 'flats'} available`;
  return price === null ? 'Sold out' : 'Under construction · booking open';
}

// Photo, name, place, price and one button. Used in the map popup and on the company page.
export default function BuildingInfo({ project, actionLabel = 'View in 3D', onView, children }) {
  const { stats } = project;
  return (
    <>
      <div className="building-media">
        {project.photo_url ? <img src={fileUrl(project.photo_url)} alt={project.name} /> : <StyleThumb project={project} />}
      </div>
      <div className="building-body">
        <h3 className="building-name">{project.name}</h3>
        <p className="muted small">{project.location}</p>
        {children || (
          <p className="building-price">
            {stats.starting_price !== null && <strong>From {formatLakh(stats.starting_price)}</strong>}
            <span className="muted small">{availabilityText(stats)}</span>
          </p>
        )}
        <button type="button" className="btn btn-primary btn-sm btn-block" onClick={() => onView(project)}>
          {actionLabel} <ArrowUpRight size={15} />
        </button>
      </div>
    </>
  );
}
