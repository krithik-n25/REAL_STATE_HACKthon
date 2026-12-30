import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Box, Image as ImageIcon, Map as MapIcon, Ruler } from 'lucide-react';
import FlatCanvas from './FlatCanvas.jsx';
import FloorPlan2D from './FloorPlan2D.jsx';
import { roomAreaLabel, roomSizeLabel } from './floorPlans.js';
import { fileUrl } from '../../api/api.js';

// Full-screen interactive walk-in view of one flat. plan comes from flatPlan().
// floor is optional: a flat type has no floor, so it has no window view.
export default function FlatInterior3D({ plan, facing = 'north', floor = null, title, subtitle, carpetArea, onClose }) {
  const [view, setView] = useState('3d');
  const [mode, setMode] = useState('3d'); // '3d' canvas, '2d' drawing or 'image' = the builder's own plan
  const [selectedId, setSelectedId] = useState(null);
  const selectedRoom = plan.rooms.find((r) => r.id === selectedId);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <motion.div className="interior-modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true" aria-label={title}>
      <motion.div
        className="interior-sheet"
        initial={{ y: 30, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="interior-top">
          <div>
            <p className="eyebrow">Walk-in view</p>
            <h2 className="interior-title">{title}</h2>
            {subtitle && <p className="muted small">{subtitle}</p>}
          </div>
          <div className="interior-actions">
            <div className="segmented glass-pill" role="tablist" aria-label="View">
              <button type="button" className={mode === '3d' && view === '3d' ? 'active' : ''} onClick={() => { setMode('3d'); setView('3d'); }}>
                <Box size={15} /> 3D
              </button>
              <button type="button" className={mode === '3d' && view === 'top' ? 'active' : ''} onClick={() => { setMode('3d'); setView('top'); }}>
                <MapIcon size={15} /> Top view
              </button>
              <button type="button" className={mode === '2d' ? 'active' : ''} onClick={() => setMode('2d')}>
                <Ruler size={15} /> Plan
              </button>
              {plan.imageUrl && (
                <button type="button" className={mode === 'image' ? 'active' : ''} onClick={() => { setMode('image'); setSelectedId(null); }}>
                  <ImageIcon size={15} /> Builder's plan
                </button>
              )}
            </div>
            <button type="button" className="icon-btn glass-circle" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="interior-stage">
          {mode === 'image' && <img className="builder-plan" src={fileUrl(plan.imageUrl)} alt={`Builder's floor plan for the ${plan.bhk} BHK`} />}
          {mode === '3d' && <FlatCanvas plan={plan} view={view} facing={facing} floor={floor} selectedId={selectedId} onSelect={setSelectedId} />}
          {mode === '2d' && (
            <div className="interior-plan2d">
              <FloorPlan2D plan={plan} facing={facing} activeRoomId={selectedId} onRoomClick={setSelectedId} />
            </div>
          )}

          {selectedRoom && (
            <motion.div className="room-card glass-panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} key={selectedRoom.id}>
              <p className="eyebrow">Room</p>
              <h3>{selectedRoom.name}</h3>
              <p className="room-card-size">{selectedRoom.length_ft ? `${roomSizeLabel(selectedRoom)} · ${roomAreaLabel(selectedRoom)}` : 'Connects the rooms'}</p>
              <p className="muted small">{selectedRoom.floor === 'wood' ? 'Wooden flooring' : selectedRoom.floor === 'tile' ? 'Anti-skid tiles' : 'Terracotta tiles'}</p>
            </motion.div>
          )}
        </div>

        <p className="interior-note muted small">
          {plan.fromBuilder ? "Indicative layout from builder's room list" : 'Typical layout – the builder has not added a room list yet'}
          {carpetArea ? ` · RERA carpet area: ${carpetArea} sq ft` : ''}
        </p>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
