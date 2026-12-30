import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MapPin, CalendarDays } from 'lucide-react';
import { getProject, getUnits } from '../api/api.js';
import { formatDate } from '../utils/format.js';
import Hero from '../components/Hero.jsx';
import Legend from '../components/Legend.jsx';
import FlatPanel from '../components/FlatPanel.jsx';
import FlatTypes from '../components/FlatTypes.jsx';
import Tower3D from '../components/tower/Tower3D.jsx';

const PROJECT_ID = 1;
const POLL_MS = 4000;

export default function TowerPage() {
  const [project, setProject] = useState(null);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 900px)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)');
    const onChange = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // First load: project + units.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all([getProject(PROJECT_ID), getUnits()])
      .then(([p, u]) => {
        if (cancelled) return;
        setProject(p);
        setUnits(u);
      })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [attempt]);

  // Live tower: poll every 4 s so bookings in other tabs show up without a refresh.
  useEffect(() => {
    if (loading || error) return undefined;
    const id = setInterval(() => {
      getUnits().then(setUnits).catch(() => { /* keep showing the last good data */ });
    }, POLL_MS);
    return () => clearInterval(id);
  }, [loading, error]);

  const counts = useMemo(() => {
    const c = { available: 0, on_hold: 0, booked: 0 };
    for (const u of units) c[u.status] = (c[u.status] || 0) + 1;
    return c;
  }, [units]);

  const selectedUnit = units.find((u) => u.id === selectedId) || null;
  const closePanel = useCallback(() => setSelectedId(null), []);

  return (
    <>
      <Hero project={project} />

      <section className="section explore" id="explore">
        <div className="section-head">
          <motion.h2 className="section-title" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.7 }}>
            Live <em>Tower</em>
          </motion.h2>
          <p className="section-lead">
            Every flat, live. Green is free, amber is being held for 15 minutes, red is sold. Tap a flat to see its real area, true price and floor plan.
          </p>
        </div>

        <div className={`explore-grid ${selectedId ? 'has-panel' : ''}`}>
          <aside className="explore-sidebar">
            {project && (
              <div className="card project-card">
                <p className="eyebrow">Project</p>
                <h3 className="project-name">{project.name}</h3>
                <p className="project-meta"><MapPin size={15} /> {project.location}</p>
                <p className="project-meta"><CalendarDays size={15} /> Possession {formatDate(project.possession_date)}</p>
                <p className="project-meta muted small">{project.towers.length} towers · {project.floors_per_tower} floors · {project.units_per_floor} flats per floor</p>
              </div>
            )}
            <div className="card">
              <p className="eyebrow">Live status</p>
              <Legend counts={counts} />
              <p className="muted small live-note"><span className="live-pulse" /> Updates every 4 seconds</p>
            </div>
            {/* Phase 2: FilterBar goes here */}
            <div className="filters-slot" />
          </aside>

          <div className="explore-stage">
            {loading && (
              <div className="center-state">
                <div className="spinner" />
                <p className="muted">Loading the tower…</p>
              </div>
            )}
            {!loading && error && (
              <div className="center-state">
                <div className="error-box">
                  <p>{error}</p>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
                </div>
              </div>
            )}
            {!loading && !error && units.length === 0 && (
              <div className="center-state"><p className="muted">No flats found</p></div>
            )}
            {!loading && !error && units.length > 0 && (
              <Tower3D
                units={units}
                selectedId={selectedId}
                onSelect={setSelectedId}
                highlightIds={null}
                builtFloors={project ? project.built_floors : null}
              />
            )}
          </div>

          <AnimatePresence>
            {selectedId && (
              <motion.aside
                key="panel"
                className="explore-panel"
                initial={isMobile ? { y: '100%' } : { x: 60, opacity: 0 }}
                animate={isMobile ? { y: 0 } : { x: 0, opacity: 1 }}
                exit={isMobile ? { y: '100%' } : { x: 60, opacity: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              >
                <FlatPanel unitId={selectedId} liveStatus={selectedUnit?.status} onClose={closePanel} />
              </motion.aside>
            )}
          </AnimatePresence>
        </div>
      </section>

      {!loading && !error && <FlatTypes units={units} />}
    </>
  );
}
