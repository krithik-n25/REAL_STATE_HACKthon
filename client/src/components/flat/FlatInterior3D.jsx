import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Canvas } from '@react-three/fiber';
import { CameraControls, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { motion } from 'framer-motion';
import { X, Box, Building2, Image as ImageIcon, Map as MapIcon, RotateCcw, Ruler, Trees } from 'lucide-react';
import Furniture from './Furniture.jsx';
import FloorPlan2D from './FloorPlan2D.jsx';
import { buildWalls, planBounds, roomAreaLabel, roomSizeLabel, viewLabel } from './floorPlans.js';
import { fileUrl } from '../../api/api.js';
import { sceneColors } from '../tower/sceneColors.js';
import { LabelLayer, LabelProjector, useLabelRefs } from '../tower/ScreenLabels.jsx';

const WALL_H = 1.25;      // cut-away height so you can look inside
const WALL_T = 0.15;      // 0.5 ft
const SILL_H = 0.45;

// ---- procedural floor textures (no image files) ----
function makeTexture(draw, repeat) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function useFloorTextures() {
  const c = sceneColors();
  return useMemo(() => ({
    wood: makeTexture((ctx, s) => {
      ctx.fillStyle = c.woodFloor;
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      for (let r = 0; r < rows; r++) {
        const y = (s / rows) * r;
        ctx.globalAlpha = 0.08 + (r % 3) * 0.05;
        ctx.fillStyle = r % 2 ? c.woodLight : c.wood;
        ctx.fillRect(0, y, s, s / rows);
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = c.wood;
        ctx.fillRect(0, y, s, 1.5);
        const off = (r * 97) % s;
        ctx.fillRect(off, y, 1.5, s / rows);
        ctx.fillRect((off + s / 2) % s, y, 1.5, s / rows);
      }
      ctx.globalAlpha = 1;
    }, 0.5),
    tile: makeTexture((ctx, s) => {
      ctx.fillStyle = c.soft;
      ctx.fillRect(0, 0, s, s);
      const n = 4;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        ctx.fillStyle = c.tileFloor;
        ctx.fillRect((s / n) * i + 2, (s / n) * j + 2, s / n - 4, s / n - 4);
      }
    }, 0.6),
    terracotta: makeTexture((ctx, s) => {
      ctx.fillStyle = c.wall;
      ctx.fillRect(0, 0, s, s);
      const n = 4;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        ctx.fillStyle = c.floorTile;
        ctx.globalAlpha = 0.85 + ((i + j) % 3) * 0.05;
        ctx.fillRect((s / n) * i + 3, (s / n) * j + 3, s / n - 6, s / n - 6);
      }
      ctx.globalAlpha = 1;
    }, 0.7),
  }), [c]);
}

function RoomFloor({ room, offset, textures, hovered, selected, onHover, onSelect }) {
  const c = sceneColors();
  const tex = useMemo(() => {
    const t = textures[room.floor].clone();
    t.repeat.set(room.w * textures[room.floor].repeat.x, room.d * textures[room.floor].repeat.y);
    t.needsUpdate = true;
    return t;
  }, [room, textures]);
  const lit = hovered || selected;
  return (
    <mesh
      position={[room.x + room.w / 2 - offset[0], 0.004, room.z + room.d / 2 - offset[1]]}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
      onPointerOver={(e) => { e.stopPropagation(); onHover(room.id); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { onHover(null); document.body.style.cursor = ''; }}
      onClick={(e) => { e.stopPropagation(); onSelect(room.id); }}
    >
      <planeGeometry args={[room.w, room.d]} />
      <meshStandardMaterial map={tex} roughness={room.floor === 'wood' ? 0.6 : 0.3} emissive={c.glow} emissiveIntensity={selected ? 0.45 : hovered ? 0.25 : 0} />
    </mesh>
  );
}

function Walls({ plan, offset }) {
  const c = sceneColors();
  const segments = useMemo(() => buildWalls(plan), [plan]);
  return (
    <group>
      {segments.map((s, i) => {
        const len = s.to - s.from;
        const t = WALL_T;
        const mid = (s.from + s.to) / 2;
        const ext = s.kind === 'wall' ? t : 0; // overlap at corners
        const [x, z] = s.axis === 'x' ? [mid - offset[0], s.at - offset[1]] : [s.at - offset[0], mid - offset[1]];
        const size = (h) => (s.axis === 'x' ? [len + ext, h, t] : [t, h, len + ext]);
        if (s.kind === 'window') {
          return (
            <group key={i} position={[x, 0, z]}>
              <mesh position={[0, SILL_H / 2, 0]} castShadow receiveShadow>
                <boxGeometry args={size(SILL_H)} />
                <meshStandardMaterial color={c.wall} roughness={0.9} />
              </mesh>
              <mesh position={[0, SILL_H + (WALL_H - SILL_H) / 2, 0]}>
                <boxGeometry args={s.axis === 'x' ? [len, WALL_H - SILL_H, 0.03] : [0.03, WALL_H - SILL_H, len]} />
                <meshStandardMaterial color={c.glass} transparent opacity={0.35} roughness={0.05} metalness={0.3} />
              </mesh>
              <mesh position={[0, WALL_H, 0]}>
                <boxGeometry args={size(0.04)} />
                <meshStandardMaterial color={c.wood} roughness={0.6} />
              </mesh>
            </group>
          );
        }
        return (
          <group key={i} position={[x, 0, z]}>
            <mesh position={[0, WALL_H / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={size(WALL_H)} />
              <meshStandardMaterial color={c.wall} roughness={0.9} />
            </mesh>
            {/* cut line on top of the wall (like an architect's model) */}
            <mesh position={[0, WALL_H + 0.006, 0]}>
              <boxGeometry args={size(0.012)} />
              <meshStandardMaterial color={c.dark} roughness={0.8} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function BalconyRails({ plan, offset }) {
  const c = sceneColors();
  return plan.rooms.filter((r) => r.rail).flatMap((r) =>
    r.rail.map((side) => {
      const horizontal = side === 'n' || side === 's';
      const len = horizontal ? r.w : r.d;
      const x = (side === 'w' ? r.x : side === 'e' ? r.x + r.w : r.x + r.w / 2) - offset[0];
      const z = (side === 'n' ? r.z : side === 's' ? r.z + r.d : r.z + r.d / 2) - offset[1];
      const size = (h, t) => (horizontal ? [len, h, t] : [t, h, len]);
      return (
        <group key={r.id + side} position={[x, 0, z]}>
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={size(0.8, 0.02)} />
            <meshStandardMaterial color={c.glass} transparent opacity={0.3} roughness={0.05} />
          </mesh>
          <mesh position={[0, 0.88, 0]} castShadow>
            <boxGeometry args={size(0.05, 0.08)} />
            <meshStandardMaterial color={c.wood} roughness={0.5} />
          </mesh>
        </group>
      );
    }),
  );
}

function FlatScene({ plan, hoverId, selectedId, setHoverId, setSelectedId }) {
  const c = sceneColors();
  const b = planBounds(plan);
  const offset = [b.cx, b.cz];
  const textures = useFloorTextures();
  return (
    <group>
      {/* slab under the flat */}
      <mesh position={[0, -0.08, 0]} receiveShadow castShadow>
        <boxGeometry args={[b.w + 0.5, 0.16, b.d + 0.5]} />
        <meshStandardMaterial color={c.wall} roughness={0.9} />
      </mesh>
      <mesh position={[0, -0.17, 0]} receiveShadow>
        <boxGeometry args={[b.w + 0.62, 0.02, b.d + 0.62]} />
        <meshStandardMaterial color={c.woodLight} roughness={0.7} />
      </mesh>
      {plan.rooms.map((r) => (
        <RoomFloor
          key={r.id}
          room={r}
          offset={offset}
          textures={textures}
          hovered={hoverId === r.id}
          selected={selectedId === r.id}
          onHover={setHoverId}
          onSelect={setSelectedId}
        />
      ))}
      <Walls plan={plan} offset={offset} />
      <BalconyRails plan={plan} offset={offset} />
      {plan.furniture.map((f, i) => <Furniture key={i} item={f} offset={offset} />)}
      <ContactShadows position={[0, -0.181, 0]} opacity={0.35} scale={Math.max(b.w, b.d) * 2.2} blur={2.6} far={4} />
    </group>
  );
}

// On a narrow phone screen the camera steps back. The stage fills about 70% of the window height.
function cameraPreset(view, b) {
  const aspect = window.innerWidth / (window.innerHeight * 0.7);
  const size = Math.max(b.w, b.d) * Math.max(1, 1.15 / aspect);
  if (view === 'top') return [0, size * 1.45, 0.001, 0, 0, 0];
  return [size * 0.62, size * 0.95, size * 1.12, 0, -0.3, size * 0.04];
}

// Full-screen interactive walk-in view of one flat. plan comes from flatPlan().
// floor is optional: a flat type has no floor, so it has no window view.
export default function FlatInterior3D({ plan, facing = 'north', floor = null, title, subtitle, carpetArea, onClose }) {
  const b = useMemo(() => planBounds(plan), [plan]);
  const controls = useRef();
  const labelRefs = useLabelRefs();
  const [view, setView] = useState('3d');
  const [mode, setMode] = useState('3d'); // '3d' canvas, '2d' drawing or 'image' = the builder's own plan
  const [hoverId, setHoverId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const selectedRoom = plan.rooms.find((r) => r.id === selectedId);

  const outside = floor === null ? '' : viewLabel(floor);
  const labels = useMemo(() => {
    const list = plan.rooms.map((r) => ({
      id: r.id,
      position: [r.x + r.w / 2 - b.cx, WALL_H + 0.35, r.z + r.d / 2 - b.cz],
      content: (
        <div className={`room-tag ${hoverId === r.id || selectedId === r.id ? 'is-active' : ''}`}>
          <strong>{r.name}</strong>
          {r.length_ft && <span>{roomSizeLabel(r)} · {roomAreaLabel(r)}</span>}
        </div>
      ),
    }));
    if (outside) {
      const balcony = plan.rooms.find((r) => r.type === 'balcony');
      list.push({
        id: 'view',
        position: [(balcony ? balcony.x + balcony.w / 2 : plan.width / 2) - b.cx, WALL_H + 0.9, b.minZ - 1.6 - b.cz],
        content: <div className="view-tag">{floor <= 2 ? <Trees size={15} /> : <Building2 size={15} />} {outside} · {facing}</div>,
      });
    }
    return list;
  }, [plan, b, hoverId, selectedId, outside, floor, facing]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      document.body.style.cursor = '';
    };
  }, [onClose]);

  useEffect(() => {
    if (mode !== '3d') return;
    controls.current?.setLookAt(...cameraPreset(view, b), true);
  }, [view, mode, b]);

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
          {mode === '3d' && (
            <>
              <Canvas
                shadows
                dpr={[1, 2]}
                camera={{ position: cameraPreset('3d', b).slice(0, 3), fov: 40, near: 0.1, far: 200 }}
                gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping }}
                onPointerMissed={() => setSelectedId(null)}
              >
                <Suspense fallback={null}>
                  <hemisphereLight args={[sceneColors().white, sceneColors().glow, 0.9]} />
                  <ambientLight intensity={0.3} />
                  <directionalLight
                    position={[6, 12, 8]}
                    intensity={1.7}
                    color={sceneColors().glow}
                    castShadow
                    shadow-mapSize={[2048, 2048]}
                    shadow-camera-left={-10}
                    shadow-camera-right={10}
                    shadow-camera-top={10}
                    shadow-camera-bottom={-10}
                    shadow-bias={-0.0005}
                  />
                  <FlatScene plan={plan} hoverId={hoverId} selectedId={selectedId} setHoverId={setHoverId} setSelectedId={setSelectedId} />
                  <CameraControls
                    ref={controls}
                    makeDefault
                    minDistance={4}
                    maxDistance={50}
                    maxPolarAngle={Math.PI / 2.15}
                    smoothTime={0.35}
                  />
                  <LabelProjector items={labels} refs={labelRefs} />
                </Suspense>
              </Canvas>
              <LabelLayer items={labels} refs={labelRefs} />
              <div className="tower3d-hint glass-pill">Drag to look around · Scroll to zoom · Tap a room</div>
              <button
                type="button"
                className="icon-btn glass-circle tower3d-reset"
                onClick={() => controls.current?.setLookAt(...cameraPreset(view, b), true)}
                aria-label="Reset view"
                title="Reset view"
              >
                <RotateCcw size={18} />
              </button>
            </>
          )}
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
