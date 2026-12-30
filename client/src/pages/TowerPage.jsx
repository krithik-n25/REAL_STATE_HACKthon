import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { getProjects } from '../api/api.js';
import { useLoad } from '../utils/useLoad.js';
import BuildingExplorer from '../components/BuildingExplorer.jsx';
import Hero from '../components/Hero.jsx';
import LiveTower from '../components/LiveTower.jsx';
import LoadState from '../components/LoadState.jsx';
import IndiaMap from '../components/map/IndiaMap.jsx';

// Explore: Hero → India map → the chosen building in 3D → its flat types.
export default function TowerPage() {
  // The building lives in the URL (?project=2), so refresh, back and shared links work.
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const projectId = Number(params.get('project')) || null;
  const newId = Number(params.get('pin')) || null;   // set after an admin adds a building
  const buildings = useLoad(getProjects);
  const open = (id) => navigate(`/?project=${id}#explore`);

  return (
    <>
      <Hero />
      <section className="section explore" id="explore">
        <div className="section-head">
          <motion.h2 className="section-title" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.7 }}>
            {projectId ? <>Live <em>Tower</em></> : <>Find your <em>Aashray home</em></>}
          </motion.h2>
          <p className="section-lead">
            {projectId
              ? 'Every flat, live. Green is free, amber is being held for 15 minutes, red is sold, see-through is still being built. Tap a flat to see its real area, true price and floor plan.'
              : 'Every pin is an Aashray building. Search or pick a city, then open the building to walk around it in 3D.'}
          </p>
        </div>
        <BuildingExplorer
          projectId={projectId}
          map={buildings.data
            ? <IndiaMap projects={buildings.data} newId={newId} onView={(p) => open(p.id)} />
            : <LoadState {...buildings} text="Loading the map…" />}
        >
          <button type="button" className="btn btn-outline btn-sm back-to-map" onClick={() => navigate('/#explore')}>
            <ArrowLeft size={15} /> Back to India map
          </button>
          <LiveTower key={projectId} projectId={projectId} onPick={open} />
        </BuildingExplorer>
      </section>
    </>
  );
}
