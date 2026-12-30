import { useMemo } from 'react';
import * as THREE from 'three';
import { sceneColors } from './sceneColors.js';
import { BALCONY, CELL, FLOOR_H, PLINTH, SLAB, brickTexture, roundRing, roundSlab } from './shapes.js';

// The part of a tower that is not a flat: base, floor slabs, pillars and roof. One shell per building style.
// Props: shape = size of the building · x = where this tower stands · look = colours.

function Block({ at, size, color, roughness = 0.7, metalness = 0, map = null, rotation }) {
  return (
    <mesh position={at} rotation={rotation} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} map={map} />
    </mesh>
  );
}

const levels = (count) => Array.from({ length: count }, (_, i) => i);
const slabY = (f) => PLINTH + f * FLOOR_H + SLAB / 2;
const roofY = (floors) => PLINTH + floors * FLOOR_H + SLAB;

// Wooden beam bands, carved pillars, lanterns and a hip roof.
function CourtyardShell({ shape, look }) {
  const c = sceneColors();
  const { floors, w, d } = shape;
  const height = floors * FLOOR_H + SLAB;
  const top = roofY(floors);
  const hx = w / 2 + 0.22;
  const hz = d / 2 + 0.22;
  const pillars = [[-hx, hz], [hx, hz], [-hx, -hz], [hx, -hz]];
  if (w > CELL) pillars.push([0, hz + 0.02], [0, -hz - 0.02]);
  const roofSize = Math.max(w, d) + 1.6;
  return (
    <>
      <Block at={[0, PLINTH / 2, 0]} size={[w + 1.2, PLINTH, d + 1.2]} color={c.floorTile} roughness={0.55} />
      {levels(floors + 1).map((f) => (
        <Block key={f} at={[0, slabY(f), 0]} size={[w + 0.5, SLAB, d + 0.5]} color={f === 0 ? look.wall : c.woodLight} />
      ))}
      {pillars.map(([px, pz]) => (
        <group key={`${px},${pz}`} position={[px, PLINTH, pz]}>
          <mesh position={[0, height / 2, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.12, height, 12]} />
            <meshStandardMaterial color={look.trim} roughness={0.55} />
          </mesh>
          <Block at={[0, 0.12, 0]} size={[0.32, 0.24, 0.32]} color={look.trim} roughness={0.6} />
          {levels(floors).map((f) => (
            <mesh key={f} position={[0, f * FLOOR_H + 0.55, 0]}>
              <torusGeometry args={[0.12, 0.03, 6, 14]} />
              <meshStandardMaterial color={c.woodLight} roughness={0.5} />
            </mesh>
          ))}
          {pz > 0 && (
            <mesh position={[0, 0.85, 0.14]}>
              <sphereGeometry args={[0.07, 12, 12]} />
              <meshStandardMaterial color={c.glow} emissive={c.accent} emissiveIntensity={2.2} />
            </mesh>
          )}
        </group>
      ))}
      <Block at={[0, top + 0.06, 0]} size={[w + 1.3, 0.12, d + 1.3]} color={look.trim} roughness={0.6} />
      {/* square pyramid, stretched to the footprint (outer group scales after the 45° turn) */}
      <group position={[0, top + 0.87, 0]} scale={[(w + 1.6) / roofSize, 1, (d + 1.6) / roofSize]}>
        <mesh rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[roofSize / Math.SQRT2, 1.5, 4, 1]} />
          <meshStandardMaterial color={look.roof} roughness={0.75} flatShading />
        </mesh>
      </group>
    </>
  );
}

// Thin slab edges, slim corner columns, flat roof with parapet and a glass plant room.
function ModernGlassShell({ shape, look }) {
  const c = sceneColors();
  const { floors, w, d } = shape;
  const top = roofY(floors);
  const height = top - PLINTH;
  const pw = w + 0.24;
  const pd = d + 0.24;
  const wall = 0.12;
  return (
    <>
      <Block at={[0, PLINTH / 2, 0]} size={[w + 1.6, PLINTH, d + 1.6]} color={c.tileFloor} roughness={0.4} />
      {levels(floors + 1).map((f) => (
        <Block key={f} at={[0, slabY(f), 0]} size={[pw, 0.07, pd]} color={look.wall} roughness={0.4} metalness={0.15} />
      ))}
      {[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => (
        <Block key={`${sx},${sz}`} at={[sx * (w / 2 + 0.03), PLINTH + height / 2, sz * (d / 2 + 0.03)]} size={[0.14, height, 0.14]} color={look.wall} roughness={0.35} metalness={0.3} />
      ))}
      {/* parapet */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Block at={[0, top + 0.22, side * (pd - wall) / 2]} size={[pw, 0.44, wall]} color={look.roof} roughness={0.5} />
          <Block at={[side * (pw - wall) / 2, top + 0.22, 0]} size={[wall, 0.44, pd]} color={look.roof} roughness={0.5} />
        </group>
      ))}
      {/* stepped plant room */}
      <Block at={[0, top + 0.5, 0]} size={[w * 0.62, 1, d * 0.6]} color={look.trim} roughness={0.15} metalness={0.35} />
      <Block at={[0, top + 1.03, 0]} size={[w * 0.66, 0.07, d * 0.64]} color={look.wall} roughness={0.4} />
      <Block at={[-w * 0.12, top + 1.35, 0]} size={[w * 0.26, 0.6, d * 0.32]} color={look.roof} roughness={0.5} />
    </>
  );
}

// Triangle end wall, extruded from side to side (the ridge runs along x).
function gable(width, depth, height) {
  const shape = new THREE.Shape();
  shape.moveTo(-depth / 2, 0);
  shape.lineTo(depth / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geometry.translate(0, 0, -width / 2);
  geometry.rotateY(Math.PI / 2);
  return geometry;
}

// Stone base and bands, cornice, sloped roof with chimneys.
const ROOF_H = 1.35;
function BrickShell({ shape, look }) {
  const c = sceneColors();
  const { floors, w, d } = shape;
  const top = roofY(floors);
  const depth = d + 0.3;
  const attic = useMemo(() => gable(w + 0.1, depth, ROOF_H), [w, depth]);
  const slope = Math.atan2(ROOF_H, depth / 2);
  const length = Math.hypot(ROOF_H, depth / 2) + 0.3;
  const teeth = Math.round((w + 0.3) / 0.38);
  return (
    <>
      <Block at={[0, PLINTH / 2, 0]} size={[w + 0.7, PLINTH, d + 0.7]} color={c.ground} roughness={0.9} />
      {[0, 1, 2].map((i) => (
        <Block key={i} at={[0, PLINTH * (0.5 - i * 0.17), d / 2 + 0.5 + i * 0.22]} size={[1.3, PLINTH * (1 - i * 0.33), 0.3]} color={look.trim} roughness={0.9} />
      ))}
      {levels(floors + 1).map((f) => (
        <group key={f}>
          <Block at={[0, slabY(f), 0]} size={[w + 0.02, SLAB, d + 0.02]} color={look.wall} roughness={0.9} />
          <Block at={[0, slabY(f), 0]} size={[w + 0.12, 0.05, d + 0.12]} color={look.trim} roughness={0.85} />
        </group>
      ))}
      {/* cornice with little brackets */}
      <Block at={[0, top + 0.1, 0]} size={[w + 0.5, 0.2, d + 0.5]} color={look.trim} roughness={0.8} />
      {[-1, 1].flatMap((side) => levels(teeth).map((i) => (
        <Block key={`${side},${i}`} at={[(i - (teeth - 1) / 2) * 0.38, top - 0.07, side * (d / 2 + 0.12)]} size={[0.12, 0.16, 0.2]} color={look.trim} roughness={0.8} />
      )))}
      <mesh geometry={attic} position={[0, top + 0.2, 0]} castShadow>
        <meshStandardMaterial color={look.wall} roughness={0.9} />
      </mesh>
      {[-1, 1].map((side) => (
        <Block
          key={side}
          at={[0, top + 0.27 + ROOF_H / 2 - 0.06, side * (depth / 4 + 0.1)]}
          size={[w + 0.6, 0.12, length]}
          rotation={[side * slope, 0, 0]}
          color={look.roof}
          roughness={0.8}
        />
      ))}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * w * 0.3, top + 1.35, -d * 0.16]}>
          <Block at={[0, 0, 0]} size={[0.42, 1.1, 0.42]} color={look.wall} map={brickTexture()} roughness={0.9} />
          <Block at={[0, 0.57, 0]} size={[0.52, 0.09, 0.52]} color={look.trim} roughness={0.8} />
        </group>
      ))}
    </>
  );
}

// Curved balcony floors all round every storey, stepped crown and a spire.
function SlimShell({ shape, look }) {
  const c = sceneColors();
  const { floors, w, d } = shape;
  const top = roofY(floors);
  const bw = w + 2 * BALCONY;
  const bd = d + 2 * BALCONY;
  const slab = useMemo(() => roundSlab(bw, bd, SLAB), [bw, bd]);
  const handrail = useMemo(() => roundRing(bw - 0.06, bd - 0.06, 0.035, 0.09), [bw, bd]);
  const base = useMemo(() => roundSlab(bw + 0.9, bd + 0.9, PLINTH), [bw, bd]);
  const crown = useMemo(() => [
    roundSlab(w + 0.5, d + 0.5, 0.75, 0.8),
    roundSlab(w * 0.72, d * 0.72, 0.7, 0.6),
    roundSlab(w * 0.42, d * 0.42, 0.6, 0.35),
  ], [w, d]);
  const fins = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  return (
    <>
      <mesh geometry={base} receiveShadow><meshStandardMaterial color={c.ground} roughness={0.6} /></mesh>
      {levels(floors + 1).map((f) => (
        <group key={f} position={[0, PLINTH + f * FLOOR_H, 0]}>
          <mesh geometry={slab} castShadow receiveShadow><meshStandardMaterial color={look.wall} roughness={0.6} /></mesh>
          {f < floors && (
            <mesh geometry={handrail} position={[0, SLAB + 0.27, 0]}><meshStandardMaterial color={look.trim} roughness={0.4} metalness={0.3} /></mesh>
          )}
        </group>
      ))}
      {/* crown */}
      {[[0, look.wall], [0.75, look.roof], [1.45, look.wall]].map(([y, color], i) => (
        <mesh key={y} geometry={crown[i]} position={[0, top + y, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={color} roughness={0.45} metalness={color === look.roof ? 0.35 : 0} />
        </mesh>
      ))}
      {fins.map(([sx, sz]) => (
        <Block key={`${sx},${sz}`} at={[sx * w * 0.42, top + 0.95, sz * d * 0.42]} size={[0.12, 1.9, 0.12]} color={look.roof} roughness={0.4} metalness={0.35} />
      ))}
      <mesh position={[0, top + 2.7, 0]} castShadow>
        <coneGeometry args={[0.12, 1.4, 10]} />
        <meshStandardMaterial color={look.roof} roughness={0.35} metalness={0.4} />
      </mesh>
    </>
  );
}

const SHELLS = {
  courtyard: CourtyardShell,
  modern_glass: ModernGlassShell,
  brick_classic: BrickShell,
  slim_tower: SlimShell,
};

export function TowerShell({ shape, x, look }) {
  const Shell = SHELLS[look.style];
  return <group position={[x, 0, 0]}><Shell shape={shape} look={look} /></group>;
}
