import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { CameraControls, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { Building2, RotateCcw, Trees } from 'lucide-react';
import Furniture from './Furniture.jsx';
import { buildWalls, planBounds, roomAreaLabel, roomSizeLabel, viewLabel } from './floorPlans.js';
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
const fullScreen = () => window.innerWidth / (window.innerHeight * 0.7);
function cameraPreset(view, b, aspect) {
  const size = Math.max(b.w, b.d) * Math.max(1, 1.15 / aspect);
  if (view === 'top') return [0, size * 1.45, 0.001, 0, 0, 0];
  return [size * 0.62, size * 0.95, size * 1.12, 0, -0.3, size * 0.04];
}

// The furnished flat in 3D with room labels. Fills its parent (position: relative).
// view = '3d' or 'top'. aspect = width / height of the parent (default: the full-screen view).
// floor is optional: a flat type has no floor, so it has no window view.
export default function FlatCanvas({ plan, view = '3d', facing = 'north', floor = null, selectedId, onSelect, aspect = fullScreen() }) {
  const b = useMemo(() => planBounds(plan), [plan]);
  const controls = useRef();
  const labelRefs = useLabelRefs();
  const [hoverId, setHoverId] = useState(null);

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
    controls.current?.setLookAt(...cameraPreset(view, b, aspect), true);
  }, [view, b, aspect]);
  useEffect(() => () => { document.body.style.cursor = ''; }, []);

  return (
    <>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: cameraPreset('3d', b, aspect).slice(0, 3), fov: 40, near: 0.1, far: 200 }}
        gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping }}
        onPointerMissed={() => onSelect(null)}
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
          <FlatScene plan={plan} hoverId={hoverId} selectedId={selectedId} setHoverId={setHoverId} setSelectedId={onSelect} />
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
        onClick={() => controls.current?.setLookAt(...cameraPreset(view, b, aspect), true)}
        aria-label="Reset view"
        title="Reset view"
      >
        <RotateCcw size={18} />
      </button>
    </>
  );
}
