import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/phase5.css';

const SWAP = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 1.04 },
  transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
};

// Fades between the India map and one building: map = what to show without a building, children = the building.
export default function BuildingExplorer({ projectId, map, children }) {
  const box = useRef(null);
  const shown = useRef(projectId);

  // Opening or leaving a building brings it to the top of the screen (not on the first page load).
  useEffect(() => {
    if (shown.current === projectId) return;
    shown.current = projectId;
    box.current.scrollIntoView({ behavior: 'smooth' });
  }, [projectId]);

  return (
    <div ref={box} className="building-explorer">
      <AnimatePresence mode="wait" initial={false}>
        {projectId ? <motion.div key="building" {...SWAP}>{children}</motion.div> : <motion.div key="map" {...SWAP}>{map}</motion.div>}
      </AnimatePresence>
    </div>
  );
}
