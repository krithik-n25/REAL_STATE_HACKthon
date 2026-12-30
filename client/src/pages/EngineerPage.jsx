import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { ArrowLeft, CheckCircle2, Camera, Expand, HardHat } from 'lucide-react';
import { fileUrl, getMilestones, getProjects, uploadMilestoneProof } from '../api/api.js';
import { formatDate } from '../utils/format.js';
import { useLoad } from '../utils/useLoad.js';
import BuildingExplorer from '../components/BuildingExplorer.jsx';
import LoadState from '../components/LoadState.jsx';
import IndiaMap from '../components/map/IndiaMap.jsx';
import ProjectPicker from '../components/ProjectPicker.jsx';
import ProofUploader from '../components/ProofUploader.jsx';
import PhotoLightbox from '../components/PhotoLightbox.jsx';
import '../styles/phase3.css';

// Site engineer: upload a photo when a milestone is done. No bookings or money on this page.
export default function EngineerPage() {
  const [projectId, setProjectId] = useState(null);   // null = still choosing on the map
  const buildings = useLoad(getProjects);
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [photo, setPhoto] = useState(null);
  const closePhoto = useCallback(() => setPhoto(null), []);

  useEffect(() => {
    if (!projectId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    getMilestones(projectId)
      .then((list) => { if (!cancelled) setMilestones(list); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [projectId, attempt]);

  async function upload(m, file) {
    const updated = await uploadMilestoneProof(m.id, file);   // errors are shown by ProofUploader
    setMilestones((list) => list.map((x) => (x.id === updated.id ? updated : x)));
    toast.success('Proof uploaded – milestone done');
  }

  const done = milestones.filter((m) => m.status === 'done').length;
  const pct = milestones.length ? (done / milestones.length) * 100 : 0;

  return (
    <section className="section p3-page">
      <div className="section-head">
        <motion.h1 className="section-title" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
          Engineer <em>Desk</em>
        </motion.h1>
        <p className="section-lead">
          When a stage is finished on site, upload one clear photo. That photo is what unlocks the buyer's next payment – no photo, no demand.
        </p>
      </div>

      <BuildingExplorer
        projectId={projectId}
        map={buildings.data
          ? <IndiaMap compact projects={buildings.data} actionLabel="See its stages" onView={(p) => setProjectId(p.id)} />
          : <LoadState {...buildings} text="Loading buildings…" />}
      >
      <button type="button" className="btn btn-outline btn-sm back-to-map" onClick={() => setProjectId(null)}>
        <ArrowLeft size={15} /> Back to India map
      </button>
      <div className="eng-layout">
        <aside className="card eng-side">
          <ProjectPicker value={projectId} onChange={setProjectId} />
          {!loading && !error && milestones.length > 0 && (
            <div className="eng-progress">
              <p className="eyebrow">Progress</p>
              <p><strong style={{ fontFamily: 'var(--font-heading)', fontSize: '1.6rem' }}>{done}</strong> <span className="muted">of {milestones.length} milestones done</span></p>
              <div className="progress"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
            </div>
          )}
          <p className="p3-hint" style={{ marginTop: '1rem' }}><HardHat size={15} /> Photo must be JPG or PNG, under 5 MB.</p>
        </aside>

        <div>
          {loading && <div className="center-state"><div className="spinner" /><p className="muted">Loading milestones…</p></div>}
          {!loading && error && (
            <div className="error-box">
              <p>{error}</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
            </div>
          )}
          {!loading && !error && milestones.length === 0 && <div className="card"><p className="muted">No milestones for this building yet.</p></div>}

          {!loading && !error && milestones.length > 0 && (
            <div className="ms-list">
              {milestones.map((m, i) => {
                const isDone = m.status === 'done';
                const src = fileUrl(m.proof_url);
                return (
                  <motion.article
                    key={m.id}
                    className={`card ms-row ${isDone ? 'is-done' : ''}`}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <div>
                      <div className="ms-head">
                        <span className="step-badge">{m.seq}</span>
                        <div>
                          <h3 className="ms-title">{m.name}</h3>
                          <div className="ms-sub">
                            <span className={`chip chip--${m.status}`}>
                              <span className={`dot dot--${m.status}`} /> {isDone ? 'Done' : 'Pending'}
                            </span>
                            <span className="chip">{m.percent_due}% stage</span>
                          </div>
                        </div>
                      </div>
                      {isDone && (
                        <p className="ms-done-at"><CheckCircle2 size={15} /> Completed {formatDate(m.completed_at)}</p>
                      )}
                      {!isDone && (
                        <p className="muted small" style={{ marginTop: '0.7rem' }}>
                          <Camera size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                          Upload a photo of the finished work to mark this milestone done.
                        </p>
                      )}
                    </div>

                    {isDone ? (
                      src ? (
                        <button type="button" className="proof-thumb" onClick={() => setPhoto({ src, caption: `${m.name} – proof photo` })} aria-label={`Open proof photo for ${m.name}`}>
                          <img src={src} alt={`Proof: ${m.name}`} loading="lazy" />
                          <span className="proof-thumb-zoom glass-pill"><Expand size={12} /> View</span>
                        </button>
                      ) : <div className="proof-empty">Done</div>
                    ) : (
                      <ProofUploader onUpload={(file) => upload(m, file)} />
                    )}
                  </motion.article>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </BuildingExplorer>

      <AnimatePresence>
        {photo && <PhotoLightbox src={photo.src} caption={photo.caption} onClose={closePhoto} />}
      </AnimatePresence>
    </section>
  );
}
