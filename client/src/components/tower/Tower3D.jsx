import { Suspense, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Sky } from '@react-three/drei';
import * as THREE from 'three';
import { RotateCcw, Move3d } from 'lucide-react';
import FlatBox, { FLAT } from './FlatBox.jsx';
import { sceneColors } from './sceneColors.js';
import { LabelLayer, LabelProjector, useLabelRefs } from './ScreenLabels.jsx';

// ---- Layout constants (1 unit ≈ 4 m) ----
const GAP = 0.1;
const CELL = FLAT.w + GAP;              // flat pitch inside a floor
const SLAB = 0.12;
const FLOOR_H = FLAT.h + SLAB;          // one storey
const PLINTH = 0.3;
const TOWER_W = CELL * 2;               // 2 x 2 flats per floor
const TOWER_GAP = 6;
const TOWER_X = { A: -(TOWER_W / 2 + TOWER_GAP / 2), B: TOWER_W / 2 + TOWER_GAP / 2 };

// Stable positions per unit id (so polling never resets the 3D objects).
const layoutCache = new Map();
function flatLayout(u) {
  const key = `${u.id}-${u.tower}-${u.floor}-${u.position}`;
  if (!layoutCache.has(key)) {
    const col = (u.position - 1) % 2;           // 0 = left, 1 = right
    const front = u.position <= 2;              // 1,2 front · 3,4 back
    const x = (TOWER_X[u.tower] ?? 0) + (col === 0 ? -CELL / 2 : CELL / 2);
    const z = front ? CELL / 2 : -CELL / 2;
    const y = PLINTH + u.floor * FLOOR_H + SLAB + FLAT.h / 2;
    layoutCache.set(key, { position: [x, y, z], outX: col === 0 ? -1 : 1, outZ: front ? 1 : -1 });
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

function Ground() {
  const c = sceneColors();
  const tiles = useTileTexture(c.floorTile, c.wall);
  const plazaW = TOWER_W * 2 + TOWER_GAP + 7;
  return (
    <group>
      {/* lawn */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <circleGeometry args={[70, 64]} />
        <meshStandardMaterial color={c.grass} roughness={1} />
      </mesh>
      {/* raised tiled courtyard */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <boxGeometry args={[plazaW, 0.12, TOWER_W + 8]} />
        <meshStandardMaterial map={tiles} roughness={0.35} metalness={0.05} />
      </mesh>
      {/* cream border of the courtyard */}
      <mesh position={[0, 0.05, 0]} receiveShadow>
        <boxGeometry args={[plazaW + 0.6, 0.1, TOWER_W + 8.6]} />
        <meshStandardMaterial color={c.wall} roughness={0.9} />
      </mesh>
      {/* path to the entrance */}
      <mesh position={[0, 0.02, TOWER_W / 2 + 4 + 5]} receiveShadow>
        <boxGeometry args={[2.4, 0.04, 10]} />
        <meshStandardMaterial color={c.ground} roughness={0.9} />
      </mesh>
      {/* courtyard planter with banana plants + tree between the towers */}
      <Planter position={[0, 0.12, 0]} />
      {/* trees around */}
      {[[-13, 4], [-12.5, -5], [13, 4.5], [12.6, -4.6], [-7, 9.5], [7, 9.5], [-4, -9], [5, -9.3], [-17, 0], [17, -0.5]].map(([x, z], i) => (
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
function TowerShell({ name, floors }) {
  const c = sceneColors();
  const x = TOWER_X[name];
  const height = floors * FLOOR_H + SLAB;
  const roofBaseY = PLINTH + height;
  const half = TOWER_W / 2 + 0.22;
  const pillars = [
    [-half, half], [half, half], [-half, -half], [half, -half], [0, half + 0.02], [0, -half - 0.02],
  ];
  return (
    <group>
      {/* plinth step */}
      <mesh position={[x, PLINTH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[TOWER_W + 1.2, PLINTH, TOWER_W + 1.2]} />
        <meshStandardMaterial color={c.floorTile} roughness={0.55} />
      </mesh>
      {/* floor slabs = wooden beam bands */}
      {Array.from({ length: floors + 1 }, (_, f) => (
        <mesh key={f} position={[x, PLINTH + f * FLOOR_H + SLAB / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[TOWER_W + 0.5, SLAB, TOWER_W + 0.5]} />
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
        <boxGeometry args={[TOWER_W + 1.3, 0.12, TOWER_W + 1.3]} />
        <meshStandardMaterial color={c.wood} roughness={0.6} />
      </mesh>
      <mesh position={[x, roofBaseY + 0.12 + 0.75, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[(TOWER_W + 1.6) / Math.SQRT2, 1.5, 4, 1]} />
        <meshStandardMaterial color={c.roof} roughness={0.75} flatShading />
      </mesh>
    </group>
  );
}

export default function Tower3D({ units, selectedId, onSelect, highlightIds = null, builtFloors = null }) {
  // TODO (Phase 4): builtFloors – floors above this number are shown ghosted (under construction).
  void builtFloors;
  const controls = useRef();
  const labelRefs = useLabelRefs();
  const [hoverId, setHoverId] = useState(null);
  const highlightSet = useMemo(() => (highlightIds ? new Set(highlightIds) : null), [highlightIds]);
  const c = sceneColors();

  const towers = useMemo(() => {
    const map = new Map();
    for (const u of units) map.set(u.tower, Math.max(map.get(u.tower) ?? 0, u.floor + 1));
    return [...map.entries()];
  }, [units]);
  const maxFloors = Math.max(1, ...towers.map(([, f]) => f));
  const centreY = PLINTH + (maxFloors * FLOOR_H) / 2;

  // Overlay labels: "Tower A/B" above each roof + the hovered / selected flat.
  const labels = useMemo(() => {
    const list = towers.map(([name, floors]) => ({
      id: `tower-${name}`,
      position: [TOWER_X[name] ?? 0, PLINTH + floors * FLOOR_H + SLAB + 2.4, 0],
      content: <div className="tower-label">Tower {name}</div>,
    }));
    for (const id of new Set([hoverId, selectedId])) {
      const u = id != null && units.find((x) => x.id === id);
      if (!u) continue;
      const p = flatLayout(u).position;
      list.push({
        id: `flat-${u.id}`,
        position: [p[0], p[1] + FLAT.h / 2 + 0.5 + (u.id === selectedId ? 0.16 : 0), p[2]],
        content: (
          <div className="tower-tag">
            <span className={`dot dot--${u.status}`} />
            {u.unit_no}
          </div>
        ),
      });
    }
    return list;
  }, [towers, hoverId, selectedId, units]);

  return (
    <div className="tower3d">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [14, 10, 18], fov: 45, near: 0.1, far: 300 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      >
        <Suspense fallback={null}>
          <fog attach="fog" args={[c.soft, 45, 110]} />
          <Sky distance={450} sunPosition={[60, 14, 40]} turbidity={7} rayleigh={1.6} mieCoefficient={0.006} mieDirectionalG={0.86} />
          <hemisphereLight args={[c.glow, c.grass, 0.55]} />
          <ambientLight intensity={0.35} color={c.white} />
          <directionalLight
            position={[16, 22, 12]}
            intensity={2.1}
            color={c.glow}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-20}
            shadow-camera-right={20}
            shadow-camera-top={20}
            shadow-camera-bottom={-20}
            shadow-camera-far={70}
            shadow-bias={-0.0004}
          />

          <Ground />
          {towers.map(([name, floors]) => (
            <TowerShell key={name} name={name} floors={floors} />
          ))}
          {units.map((u) => {
            const l = flatLayout(u);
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
                onSelect={onSelect}
              />
            );
          })}

          <OrbitControls
            ref={controls}
            makeDefault
            target={[0, centreY, 0]}
            enableDamping
            dampingFactor={0.08}
            minDistance={8}
            maxDistance={48}
            maxPolarAngle={Math.PI / 2.12}
            autoRotate={false}
          />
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
