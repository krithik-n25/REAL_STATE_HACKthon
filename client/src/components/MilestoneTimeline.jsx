import { useCallback, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Expand } from 'lucide-react';
import { fileUrl } from '../api/api.js';
import { formatDateTime } from '../utils/format.js';
import PhotoLightbox from './PhotoLightbox.jsx';
import '../styles/phase3.css';

// All milestones of a project, in order: done ✅ (with its photo) or pending ⏳.
export default function MilestoneTimeline({ milestones }) {
  const [photo, setPhoto] = useState(null);
  const close = useCallback(() => setPhoto(null), []);

  return (
    <>
      <ol className="timeline">
        {milestones.map((m) => {
          const done = m.status === 'done';
          const src = fileUrl(m.proof_url);
          return (
            <li key={m.id} className={`timeline-item ${done ? 'is-done' : ''}`}>
              <span className="timeline-dot" aria-hidden="true">{done ? '✅' : '⏳'}</span>
              <div className="timeline-body">
                <div className="timeline-text">
                  <span className="timeline-name">{m.seq}. {m.name}</span>
                  <span className="muted small">
                    {m.percent_due}% of the property cost · {done ? `Verified by ${m.verified_by}, ${formatDateTime(m.completed_at)}` : 'Pending'}
                  </span>
                </div>
                {done && src && (
                  <button
                    type="button"
                    className="proof-thumb timeline-photo"
                    onClick={() => setPhoto({ src, caption: `${m.name} – verified by ${m.verified_by}` })}
                    aria-label={`Open proof photo for ${m.name}`}
                  >
                    <img src={src} alt={`Proof: ${m.name}`} loading="lazy" />
                    <span className="proof-thumb-zoom glass-pill"><Expand size={12} /></span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <AnimatePresence>
        {photo && <PhotoLightbox src={photo.src} caption={photo.caption} onClose={close} />}
      </AnimatePresence>
    </>
  );
}
