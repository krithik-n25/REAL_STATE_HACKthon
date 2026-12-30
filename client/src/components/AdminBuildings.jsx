import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { getAdminSummary, getProjects } from '../api/api.js';
import { useLoad } from '../utils/useLoad.js';
import BuildingExplorer from './BuildingExplorer.jsx';
import IndiaMap from './map/IndiaMap.jsx';
import LiveTower from './LiveTower.jsx';
import LoadState from './LoadState.jsx';
import SummaryCards from './SummaryCards.jsx';

async function loadBuildings() {
  const projects = await getProjects();
  const summaries = await Promise.all(projects.map((p) => getAdminSummary(p.id)));
  return projects.map((p, i) => ({ ...p, summary: summaries[i] }));
}

const pinStats = ({ summary: s }) => (
  <dl className="pin-stats">
    <div><dt>Booked</dt><dd>{s.booked_units}</dd></div>
    <div><dt>Available</dt><dd>{s.available_units}</dd></div>
    <div><dt>Pending proofs</dt><dd>{s.pending_proofs}</dd></div>
  </dl>
);

// Admin Desk → "Our buildings": the map with numbers, then one building in 3D with its summary.
export default function AdminBuildings() {
  const buildings = useLoad(loadBuildings);
  const [projectId, setProjectId] = useState(null);
  return (
    <BuildingExplorer
      projectId={projectId}
      map={buildings.data
        ? <IndiaMap projects={buildings.data} renderStats={pinStats} onView={(p) => setProjectId(p.id)} />
        : <LoadState {...buildings} text="Loading our buildings…" />}
    >
      <button type="button" className="btn btn-outline btn-sm back-to-map" onClick={() => { setProjectId(null); buildings.retry(); }}>
        <ArrowLeft size={15} /> Back to India map
      </button>
      <div className="card summary-panel"><SummaryCards projectId={projectId} /></div>
      <LiveTower key={projectId} projectId={projectId} onPick={setProjectId} />
    </BuildingExplorer>
  );
}
