import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MapPin, CalendarDays, Hammer } from 'lucide-react';
import { getFloorPlans, getProject, getUnits } from '../api/api.js';
import { formatDate, shownStatus } from '../utils/format.js';
import Legend from './Legend.jsx';
import FlatPanel from './FlatPanel.jsx';
import FlatTypes from './FlatTypes.jsx';
import Tower3D from './tower/Tower3D.jsx';
import ProjectPicker from './ProjectPicker.jsx';
import FilterBar from './FilterBar.jsx';
import AIChatBox from './AIChatBox.jsx';

const POLL_MS = 4000;

// One building, live: 3D tower, filters, AI, flat panel and flat types.
// Give it key={projectId}, so filters and the selected flat start fresh for every building.
export default function LiveTower({ projectId, onPick }) {
  const [project, setProject] = useState(null);
  const [highlightIds, setHighlightIds] = useState(null);
  const [units, setUnits] = useState([]);
  const [floorPlans, setFloorPlans] = useState(null);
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

  // Load project + units (again when the building changes).
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setSelectedId(null);
    setHighlightIds(null);
    Promise.all([getProject(projectId), getUnits(projectId), getFloorPlans(projectId)])
      .then(([p, u, plans]) => {
        if (cancelled) return;
        setProject(p);
        setUnits(u);
        setFloorPlans(plans);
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
        <div className={`explore-grid ${selectedId ? 'has-panel' : ''}`}>
          <aside className="explore-sidebar">
            <div className="card project-card">
              <ProjectPicker value={projectId} onChange={onPick} />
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
                <FlatPanel unitId={selectedId} liveStatus={selectedUnit?.status} builtFloors={builtFloors} floorPlans={floorPlans} onClose={closePanel} />
              </motion.aside>
            )}
          </AnimatePresence>
        </div>

      {!loading && !error && <FlatTypes key={projectId} units={units} builtFloors={builtFloors} floorPlans={floorPlans} />}
    </>
  );
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}
