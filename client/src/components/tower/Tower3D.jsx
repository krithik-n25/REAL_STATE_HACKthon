import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, Sky } from '@react-three/drei';
import * as THREE from 'three';
import { RotateCcw, Move3d } from 'lucide-react';
import FlatBox, { FLAT } from './FlatBox.jsx';
import { sceneColors } from './sceneColors.js';
import { isUnbuilt, shownStatus } from '../../utils/format.js';
import { LabelLayer, LabelProjector, useLabelRefs } from './ScreenLabels.jsx';
import '../../styles/phase4.css';

// ---- Layout constants (1 unit ≈ 4 m) ----
const GAP = 0.1;
const CELL = FLAT.w + GAP;              // flat pitch inside a floor
const SLAB = 0.12;
const FLOOR_H = FLAT.h + SLAB;          // one storey
const PLINTH = 0.3;
const TOWER_GAP = 6;

// Footprint of one floor for 1–8 flats:
// 1 → single box · 2 → side by side · 3 → 2 front + 1 back · 4 → 2 × 2 · 5–8 → two rows (front row first).
// Each slot: x/z offset inside the tower + which outer walls get the window (outX) and balcony (outZ).
const SLOTS = {
  1: { cols: 1, rows: 1, at: { 1: [0, 0, 1, 1] } },
  2: { cols: 2, rows: 1, at: { 1: [-0.5, 0, -1, 1], 2: [0.5, 0, 1, 1] } },
  3: { cols: 2, rows: 2, at: { 1: [-0.5, 0.5, -1, 1], 2: [0.5, 0.5, 1, 1], 3: [0, -0.5, 1, -1] } },
  4: { cols: 2, rows: 2, at: { 1: [-0.5, 0.5, -1, 1], 2: [0.5, 0.5, 1, 1], 3: [-0.5, -0.5, -1, -1], 4: [0.5, -0.5, 1, -1] } },
  5: twoRows(5), 6: twoRows(6), 7: twoRows(7), 8: twoRows(8),
};
function twoRows(count) {
  const cols = Math.ceil(count / 2);
  const at = {};
  for (let i = 0; i < count; i++) {
    const front = i < cols;
    const inRow = front ? cols : count - cols;
    const x = (front ? i : i - cols) - (inRow - 1) / 2;
    at[i + 1] = [x, front ? 0.5 : -0.5, x < 0 ? -1 : 1, front ? 1 : -1];
  }
  return { cols, rows: 2, at };
}

// Everything the scene needs, from the project's numbers (towers, floors, flats per floor).
function buildingShape(project, units) {
  let towers;
  let floors;
  let perFloor;
  if (project) {
    towers = project.towers;
    floors = project.floors_per_tower;
    perFloor = project.units_per_floor;
  } else {
    towers = [...new Set(units.map((u) => u.tower))];
    floors = Math.max(1, ...units.map((u) => u.floor + 1));
    perFloor = Math.max(1, ...units.map((u) => u.position));
  }
  perFloor = Math.min(8, Math.max(1, perFloor));
  floors = Math.min(20, Math.max(1, floors));
  const slot = SLOTS[perFloor];
  const w = slot.cols * CELL;
  const d = slot.rows * CELL;
  const step = w + TOWER_GAP;
  const towerX = {};
  towers.forEach((name, i) => { towerX[name] = (i - (towers.length - 1) / 2) * step; });
  const spanW = towers.length * w + (towers.length - 1) * TOWER_GAP;
  const height = PLINTH + floors * FLOOR_H + SLAB;
  return { towers, floors, perFloor, slot, w, d, towerX, spanW, height, key: `${towers.join(',')}|${floors}|${perFloor}` };
}

// Stable positions per unit (so polling never resets the 3D objects).
const layoutCache = new Map();
function flatLayout(shape, u) {
  const key = `${shape.key}|${u.id}-${u.tower}-${u.floor}-${u.position}`;
  if (!layoutCache.has(key)) {
    if (layoutCache.size > 6000) layoutCache.clear();
    const [cx, cz, outX, outZ] = shape.slot.at[u.position] || [0, 0, 1, 1];
    const x = (shape.towerX[u.tower] ?? 0) + cx * CELL;
    const z = cz * CELL;
    const y = PLINTH + u.floor * FLOOR_H + SLAB + FLAT.h / 2;
    layoutCache.set(key, { position: [x, y, z], outX, outZ });
  }
  return layoutCache.get(key);
}

// Procedural red courtyard tiles (like the photo) – drawn on a tiny canvas, no image files.
function useTileTexture(color, grout) {
  return useMemo(() => {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = grout;
    ctx.fillRect(0, 0, size, size);
    const n = 4;
    const s = size / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.86 + ((i * 7 + j * 3) % 5) * 0.035;
        ctx.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
      }
    }
    ctx.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 7);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, [color, grout]);
}

function Ground({ shape }) {
  const c = sceneColors();
  const tiles = useTileTexture(c.floorTile, c.wall);
  const single = shape.towers.length === 1;
  const plazaW = shape.spanW + 7 + (single ? 8 : 0);
  const plazaD = shape.d + 8;
  const hw = plazaW / 2;
  const hd = plazaD / 2;
  // Planters sit in the gaps between towers (or beside a single tower).
  const planters = single
    ? [shape.w / 2 + 3.4]
    : shape.towers.slice(1).map((name, i) => (shape.towerX[name] + shape.towerX[shape.towers[i]]) / 2);
  const trees = [
    [-hw - 2.7, 4], [-hw - 2.2, -5], [hw + 2.7, 4.5], [hw + 2.3, -4.6], [-hw * 0.68, hd + 3.6], [hw * 0.68, hd + 3.6],
    [-hw * 0.39, -hd - 3.1], [hw * 0.49, -hd - 3.4], [-hw - 6.7, 0], [hw + 6.7, -0.5],
  ];
  return (
    <group>
      {/* lawn */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <circleGeometry args={[Math.max(70, shape.spanW * 3, shape.height * 4), 64]} />
        <meshStandardMaterial color={c.grass} roughness={1} />
      </mesh>
      {/* raised tiled courtyard */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <boxGeometry args={[plazaW, 0.12, plazaD]} />
        <meshStandardMaterial map={tiles} roughness={0.35} metalness={0.05} />
      </mesh>
      {/* cream border of the courtyard */}
      <mesh position={[0, 0.05, 0]} receiveShadow>
        <boxGeometry args={[plazaW + 0.6, 0.1, plazaD + 0.6]} />
        <meshStandardMaterial color={c.wall} roughness={0.9} />
      </mesh>
      {/* path to the entrance */}
      <mesh position={[0, 0.02, hd + 5]} receiveShadow>
        <boxGeometry args={[2.4, 0.04, 10]} />
        <meshStandardMaterial color={c.ground} roughness={0.9} />
      </mesh>
      {/* courtyard planter with banana plants + tree between the towers */}
      {planters.map((x) => <Planter key={x} position={[x, 0.12, 0]} />)}
      {/* trees around */}
      {trees.map(([x, z], i) => (
        <Tree key={i} position={[x, 0, z]} scale={0.9 + (i % 3) * 0.18} />
      ))}
    </group>
  );
}

function Planter({ position }) {
  const c = sceneColors();
  return (
    <group position={position}>
      <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.2, 0.36, 3.2]} />
        <meshStandardMaterial color={c.floorTile} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.37, 0]} receiveShadow>
        <boxGeometry args={[2.9, 0.04, 2.9]} />
        <meshStandardMaterial color={c.leaf} roughness={1} />
      </mesh>
      <Tree position={[0.5, 0.36, -0.4]} scale={1.15} />
      <Banana position={[-0.8, 0.36, 0.6]} />
      <Banana position={[0.9, 0.36, 0.9]} rotation={1.3} />
    </group>
  );
}

function Tree({ position, scale = 1 }) {
  const c = sceneColors();
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 1, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.18, 2, 8]} />
        <meshStandardMaterial color={c.wood} roughness={0.9} />
      </mesh>
      <mesh position={[0, 2.4, 0]} castShadow>
        <icosahedronGeometry args={[1.15, 1]} />
        <meshStandardMaterial color={c.leaf} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0.55, 2.0, 0.3]} castShadow>
        <icosahedronGeometry args={[0.7, 1]} />
        <meshStandardMaterial color={c.grass} roughness={0.9} flatShading />
      </mesh>
    </group>
  );
}

function Banana({ position, rotation = 0 }) {
  const c = sceneColors();
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.6, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.09, 1.2, 6]} />
        <meshStandardMaterial color={c.woodLight} roughness={0.9} />
      </mesh>
      {[0, 1.25, 2.5, 3.75, 5].map((a) => (
        <mesh key={a} position={[Math.cos(a) * 0.35, 1.25, Math.sin(a) * 0.35]} rotation={[0.9 * Math.sin(a), a, 0.9 * Math.cos(a)]} castShadow>
          <boxGeometry args={[0.85, 0.02, 0.26]} />
          <meshStandardMaterial color={c.leaf} roughness={0.8} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

// Structure of one tower: plinth, slabs (wooden bands), carved-wood pillars, lanterns, terracotta hip roof.
function TowerShell({ shape, name }) {
  const c = sceneColors();
  const { floors, w, d } = shape;
  const x = shape.towerX[name] ?? 0;
  const height = floors * FLOOR_H + SLAB;
  const roofBaseY = PLINTH + height;
  const hx = w / 2 + 0.22;
  const hz = d / 2 + 0.22;
  const pillars = [[-hx, hz], [hx, hz], [-hx, -hz], [hx, -hz]];
  if (w > CELL) pillars.push([0, hz + 0.02], [0, -hz - 0.02]);
  const roofSize = Math.max(w, d) + 1.6;
  return (
    <group>
      {/* plinth step */}
      <mesh position={[x, PLINTH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w + 1.2, PLINTH, d + 1.2]} />
        <meshStandardMaterial color={c.floorTile} roughness={0.55} />
      </mesh>
      {/* floor slabs = wooden beam bands */}
      {Array.from({ length: floors + 1 }, (_, f) => (
        <mesh key={f} position={[x, PLINTH + f * FLOOR_H + SLAB / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[w + 0.5, SLAB, d + 0.5]} />
          <meshStandardMaterial color={f === 0 ? c.wall : c.woodLight} roughness={0.7} />
        </mesh>
      ))}
      {/* pillars */}
      {pillars.map(([px, pz], i) => (
        <group key={i} position={[x + px, PLINTH, pz]}>
          <mesh position={[0, height / 2, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.12, height, 12]} />
            <meshStandardMaterial color={c.wood} roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.12, 0]} castShadow>
            <boxGeometry args={[0.32, 0.24, 0.32]} />
            <meshStandardMaterial color={c.wood} roughness={0.6} />
          </mesh>
          {/* carved rings every floor */}
          {Array.from({ length: floors }, (_, f) => (
            <mesh key={f} position={[0, f * FLOOR_H + 0.55, 0]}>
              <torusGeometry args={[0.12, 0.03, 6, 14]} />
              <meshStandardMaterial color={c.woodLight} roughness={0.5} />
            </mesh>
          ))}
          {/* lantern on the ground floor pillars */}
          {pz > 0 && (
            <mesh position={[0, 0.85, 0.14]}>
              <sphereGeometry args={[0.07, 12, 12]} />
              <meshStandardMaterial color={c.glow} emissive={c.accent} emissiveIntensity={2.2} />
            </mesh>
          )}
        </group>
      ))}
      {/* eave + hip roof */}
      <mesh position={[x, roofBaseY + 0.06, 0]} castShadow>
        <boxGeometry args={[w + 1.3, 0.12, d + 1.3]} />
        <meshStandardMaterial color={c.wood} roughness={0.6} />
      </mesh>
      {/* square pyramid, stretched to the footprint (outer group scales after the 45° turn) */}
      <group position={[x, roofBaseY + 0.12 + 0.75, 0]} scale={[(w + 1.6) / roofSize, 1, (d + 1.6) / roofSize]}>
        <mesh rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[roofSize / Math.SQRT2, 1.5, 4, 1]} />
          <meshStandardMaterial color={c.roof} roughness={0.75} flatShading />
        </mesh>
      </group>
    </group>
  );
}

// Camera + controls follow the building size, so a 1-floor bungalow and a 20-floor, 4-tower
// project both fit the view. Runs again whenever the building shape changes.
function frameBuilding(shape) {
  const size = Math.max(shape.spanW + 4, shape.height * 1.15, 12);
  const dist = Math.max(24, size * 1.4);
  return {
    target: [0, Math.max(2.5, shape.height * 0.42), 0],
    position: [dist * 0.56, Math.max(10, shape.height * 0.62 + dist * 0.22), dist * 0.74],
    maxDistance: Math.max(48, dist * 2),
    shadow: Math.max(20, size * 0.75),
  };
}

function CameraRig({ controls, view, shapeKey }) {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(...view.position);
    camera.updateProjectionMatrix();
    const ctl = controls.current;
    if (ctl) {
      ctl.target.set(...view.target);
      ctl.update();
      ctl.saveState(); // "Reset view" returns here
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shapeKey]);
  return null;
}

export default function Tower3D({ units, selectedId, onSelect, highlightIds = null, builtFloors = null, project = null }) {
  // Ghost floors (CONTRACT 8.8): floor >= built_floors is not built yet → drawn "under construction".
  const built = Number.isInteger(builtFloors) ? builtFloors : null;
  const isGhost = (u) => isUnbuilt(u, built);
  const controls = useRef();
  const labelRefs = useLabelRefs();
  const [hoverId, setHoverId] = useState(null);
  const highlightSet = useMemo(() => (highlightIds ? new Set(highlightIds) : null), [highlightIds]);
  const c = sceneColors();

  // Shape comes from the project (towers, floors, flats per floor); units only fill it.
  const shapeKey = project
    ? `${project.towers.join(',')}|${project.floors_per_tower}|${project.units_per_floor}`
    : `${units.length}|${units[0]?.id ?? 0}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shape = useMemo(() => buildingShape(project, units), [shapeKey]);
  const view = useMemo(() => frameBuilding(shape), [shape]);

  // Overlay labels: "Tower A/B" above each roof + the hovered / selected flat.
  const labels = useMemo(() => {
    const list = shape.towers.map((name) => ({
      id: `tower-${name}`,
      position: [shape.towerX[name] ?? 0, shape.height + 2.4, 0],
      content: <div className="tower-label">Tower {name}</div>,
    }));
    // "Under construction" tag beside the unbuilt floors of each tower.
    if (built !== null && built < shape.floors) {
      const midFloor = (built + shape.floors) / 2;
      for (const name of shape.towers) {
        list.push({
          id: `ghost-${name}`,
          position: [(shape.towerX[name] ?? 0) + shape.w / 2 + 0.9, PLINTH + midFloor * FLOOR_H, shape.d / 2],
          content: <div className="ghost-tag">🏗️ Under construction</div>,
        });
      }
    }
    for (const id of new Set([hoverId, selectedId])) {
      const u = id != null && units.find((x) => x.id === id);
      if (!u) continue;
      const p = flatLayout(shape, u).position;
      list.push({
        id: `flat-${u.id}`,
        position: [p[0], p[1] + FLAT.h / 2 + 0.5 + (u.id === selectedId ? 0.16 : 0), p[2]],
        content: (
          <div className="tower-tag">
            <span className={shownStatus(u, built) === 'under_construction' ? 'legend-ghost' : `dot dot--${u.status}`} />
            {u.unit_no}
            {isGhost(u) && <span className="ghost-tag-note">· Under construction</span>}
          </div>
        ),
      });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, hoverId, selectedId, units, built]);

  return (
    <div className="tower3d">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: view.position, fov: 45, near: 0.1, far: 400 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      >
        <Suspense fallback={null}>
          <fog attach="fog" args={[c.soft, view.maxDistance * 0.95, view.maxDistance * 2.3]} />
          <Sky distance={450} sunPosition={[60, 14, 40]} turbidity={7} rayleigh={1.6} mieCoefficient={0.006} mieDirectionalG={0.86} />
          <hemisphereLight args={[c.glow, c.grass, 0.55]} />
          <ambientLight intensity={0.35} color={c.white} />
          <directionalLight
            position={[view.shadow * 0.8, view.shadow * 1.1, view.shadow * 0.6]}
            intensity={2.1}
            color={c.glow}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-view.shadow}
            shadow-camera-right={view.shadow}
            shadow-camera-top={view.shadow}
            shadow-camera-bottom={-view.shadow}
            shadow-camera-far={view.shadow * 3.5}
            shadow-bias={-0.0004}
          />

          <Ground shape={shape} />
          {shape.towers.map((name) => (
            <TowerShell key={name} shape={shape} name={name} />
          ))}
          {units.map((u) => {
            const l = flatLayout(shape, u);
            return (
              <FlatBox
                key={u.id}
                unit={u}
                position={l.position}
                outX={l.outX}
                outZ={l.outZ}
                selected={u.id === selectedId}
                hovered={u.id === hoverId}
                onHover={setHoverId}
                highlighted={highlightSet ? highlightSet.has(u.id) : false}
                dimmed={highlightSet ? !highlightSet.has(u.id) : false}
                ghost={isGhost(u)}
                onSelect={onSelect}
              />
            );
          })}

          <OrbitControls
            ref={controls}
            makeDefault
            target={view.target}
            enableDamping
            dampingFactor={0.08}
            minDistance={8}
            maxDistance={view.maxDistance}
            maxPolarAngle={Math.PI / 2.12}
            autoRotate={false}
          />
          <CameraRig controls={controls} view={view} shapeKey={shape.key} />
          <LabelProjector items={labels} refs={labelRefs} />
        </Suspense>
      </Canvas>
      <LabelLayer items={labels} refs={labelRefs} />

      <div className="tower3d-hint glass-pill">
        <Move3d size={16} /> Drag to rotate · Scroll to zoom · Tap a flat
      </div>
      <button
        type="button"
        className="icon-btn glass-circle tower3d-reset"
        onClick={() => controls.current?.reset()}
        aria-label="Reset view"
        title="Reset view"
      >
        <RotateCcw size={18} />
      </button>
    </div>
  );
}
