import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { MapPin, CalendarDays, Hammer } from 'lucide-react';
import { getProject, getUnits } from '../api/api.js';
import { formatDate, shownStatus } from '../utils/format.js';
import Hero from '../components/Hero.jsx';
import Legend from '../components/Legend.jsx';
import FlatPanel from '../components/FlatPanel.jsx';
import FlatTypes from '../components/FlatTypes.jsx';
import Tower3D from '../components/tower/Tower3D.jsx';
import ProjectPicker from '../components/ProjectPicker.jsx';
import FilterBar from '../components/FilterBar.jsx';
import AIChatBox from '../components/AIChatBox.jsx';

const DEFAULT_PROJECT_ID = 1;
const POLL_MS = 4000;

export default function TowerPage() {
  // Selected building lives in the URL (?project=2), so Add Building can link straight to it.
  const [params, setParams] = useSearchParams();
  const projectId = Number(params.get('project')) || DEFAULT_PROJECT_ID;
  const [project, setProject] = useState(null);
  const [highlightIds, setHighlightIds] = useState(null);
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

  const pickProject = useCallback((id) => {
    setParams(id === DEFAULT_PROJECT_ID ? {} : { project: String(id) }, { preventScrollReset: true });
  }, [setParams]);

  // Load project + units (again when the building changes).
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setSelectedId(null);
    setHighlightIds(null);
    Promise.all([getProject(projectId), getUnits(projectId)])
      .then(([p, u]) => {
        if (cancelled) return;
        setProject(p);
        setUnits(u);
      })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [attempt, projectId]);

  // Live tower: poll every 4 s so bookings in other tabs show up without a refresh.
  useEffect(() => {
    if (loading || error) return undefined;
    let alive = true;
    const id = setInterval(() => {
      getUnits(projectId)
        .then((u) => { if (alive) setUnits(u); })
        .catch(() => { /* keep showing the last good data */ });
    }, POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, [loading, error, projectId]);

  const builtFloors = project ? project.built_floors : null;
  const counts = useMemo(() => {
    const c = { available: 0, on_hold: 0, booked: 0, under_construction: 0 };
    for (const u of units) c[shownStatus(u, builtFloors)] += 1;
    return c;
  }, [units, builtFloors]);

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
            Every flat, live. Green is free, amber is being held for 15 minutes, red is sold, see-through is still being built. Tap a flat to see its real area, true price and floor plan.
          </p>
        </div>

        <div className={`explore-grid ${selectedId ? 'has-panel' : ''}`}>
          <aside className="explore-sidebar">
            <div className="card project-card">
              <ProjectPicker value={projectId} onChange={pickProject} />
              {project && project.id === projectId && (
                <>
                  <p className="eyebrow">Project</p>
                  <h3 className="project-name">{project.name}</h3>
                  <p className="project-meta"><MapPin size={15} /> {project.location}</p>
                  <p className="project-meta"><CalendarDays size={15} /> Possession {formatDate(project.possession_date)}</p>
                  <p className="project-meta"><Hammer size={15} /> Built: {Math.min(project.built_floors, project.floors_per_tower)} of {project.floors_per_tower} floors</p>
                  <p className="project-meta muted small">
                    {plural(project.towers.length, 'tower')} · {plural(project.floors_per_tower, 'floor')} · {plural(project.units_per_floor, 'flat')} per floor
                  </p>
                </>
              )}
            </div>
            <div className="card">
              <p className="eyebrow">Live status</p>
              <Legend counts={counts} ghost={!!project && project.id === projectId && project.built_floors < project.floors_per_tower} />
              <p className="muted small live-note"><span className="live-pulse" /> Updates every 4 seconds</p>
            </div>
            <div className="filters-slot">
              <FilterBar
                projectId={projectId}
                floorsPerTower={project && project.id === projectId ? project.floors_per_tower : 8}
                onResult={setHighlightIds}
              />
            </div>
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
                highlightIds={highlightIds}
                builtFloors={builtFloors}
                project={project && project.id === projectId ? project : null}
              />
            )}
            {/* Ask Aashray: its answer glows in 3D. The AI and the FilterBar share highlightIds – the last one to run wins. */}
            {!loading && !error && (
              <AIChatBox projectId={projectId} units={units} onHighlight={setHighlightIds} onSelectUnit={setSelectedId} />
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
                <FlatPanel unitId={selectedId} liveStatus={selectedUnit?.status} builtFloors={builtFloors} onClose={closePanel} />
              </motion.aside>
            )}
          </AnimatePresence>
        </div>
      </section>

      {!loading && !error && <FlatTypes key={projectId} units={units} builtFloors={builtFloors} />}
    </>
  );
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}
