import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import { sceneColors } from './sceneColors.js';

// One flat = cream plaster block + lit glass windows on its outer sides + a balcony.
// Glass + balcony rail take the status colour, so the tower reads like a live map.
export const FLAT = { w: 1.8, h: 1.0, d: 1.8 };

export default function FlatBox({
  unit,
  position,            // [x, y, z] centre of the flat
  outX,                // -1 = outer wall faces left, +1 = right
  outZ,                // +1 = front, -1 = back
  selected,
  hovered,
  highlighted,         // true = glow (search match)
  dimmed,              // true = fade out (not a search match)
  ghost = false,       // true = floor not built yet (CONTRACT 8.8): see-through + wireframe
  onSelect,
  onHover,             // onHover(unitId | null)
}) {
  const c = sceneColors();
  const group = useRef();
  // Ghost floors show no status colour on the glass; the balcony rail still tells the status.
  const railColor = c[unit.status] || c.available;
  const statusColor = ghost && !highlighted ? c.glass : railColor;

  // Selected flat lifts a little; smooth movement every frame.
  useFrame((_, dt) => {
    if (!group.current) return;
    const targetY = position[1] + (selected ? 0.16 : 0);
    group.current.position.y += (targetY - group.current.position.y) * Math.min(1, dt * 10);
  });

  const opacity = dimmed ? 0.15 : ghost ? (highlighted ? 0.6 : 0.25) : 1;
  const transparent = dimmed || ghost;

  // three.js only picks up a change of `transparent` after the material recompiles,
  // so without this the non-matching flats never fade when a search highlights others.
  useEffect(() => {
    group.current?.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  }, [transparent]);   // also covers ghost floors
  const glassEmissive = highlighted ? c.glow : statusColor;
  const glassIntensity = highlighted ? 1.1 : hovered || selected ? 0.95 : ghost ? 0.1 : 0.42;
  const bodyEmissive = highlighted ? c.glow : c.accent;
  const bodyIntensity = highlighted ? 0.35 : hovered ? 0.18 : 0;

  const winW = 1.28;
  const winH = 0.6;
  const balconyY = -FLAT.h / 2 + 0.03;

  return (
    <group ref={group} position={position}>
      {/* Invisible hit box: the only thing that receives pointer events */}
      <mesh
        onPointerOver={(e) => { e.stopPropagation(); onHover(unit.id); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { onHover(null); document.body.style.cursor = ''; }}
        onClick={(e) => { e.stopPropagation(); onSelect(unit.id); }}
      >
        <boxGeometry args={[FLAT.w + 0.06, FLAT.h + 0.06, FLAT.d + 0.06]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Plaster body */}
      <mesh castShadow={!transparent} receiveShadow>
        <boxGeometry args={[FLAT.w, FLAT.h, FLAT.d]} />
        <meshStandardMaterial
          color={c.wall}
          roughness={0.85}
          emissive={bodyEmissive}
          emissiveIntensity={bodyIntensity}
          transparent={transparent}
          opacity={opacity}
          depthWrite={!transparent}
        />
        {selected && <Edges color={c.white} lineWidth={2.5} scale={1.02} />}
        {ghost && !selected && !dimmed && <Edges color={c.accentDeep} lineWidth={1.2} />}
      </mesh>

      {/* Side window (left or right outer wall) */}
      <group position={[outX * (FLAT.w / 2 + 0.006), 0.06, 0]} rotation={[0, outX * Math.PI / 2, 0]}>
        <mesh position={[0, 0, -0.002]}>
          <planeGeometry args={[winW + 0.12, winH + 0.12]} />
          <meshStandardMaterial color={c.wood} roughness={0.7} transparent={transparent} opacity={opacity} />
        </mesh>
        <mesh>
          <planeGeometry args={[winW, winH]} />
          <meshStandardMaterial
            color={statusColor}
            emissive={glassEmissive}
            emissiveIntensity={glassIntensity}
            roughness={0.18}
            metalness={0.25}
            transparent={transparent}
            opacity={opacity}
          />
        </mesh>
        {/* mullion */}
        <mesh position={[0, 0, 0.003]}>
          <planeGeometry args={[0.04, winH]} />
          <meshStandardMaterial color={c.wood} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>

      {/* Front/back: tall glass door + balcony */}
      <group position={[0, 0, outZ * (FLAT.d / 2)]} rotation={[0, outZ > 0 ? 0 : Math.PI, 0]}>
        <mesh position={[0, 0.02, 0.004]}>
          <planeGeometry args={[1.42, 0.86]} />
          <meshStandardMaterial color={c.wood} roughness={0.7} transparent={transparent} opacity={opacity} />
        </mesh>
        <mesh position={[0, 0.03, 0.007]}>
          <planeGeometry args={[1.3, 0.76]} />
          <meshStandardMaterial
            color={statusColor}
            emissive={glassEmissive}
            emissiveIntensity={glassIntensity}
            roughness={0.18}
            metalness={0.25}
            transparent={transparent}
            opacity={opacity}
          />
        </mesh>
        {[-0.33, 0, 0.33].map((x) => (
          <mesh key={x} position={[x, 0.03, 0.01]}>
            <planeGeometry args={[0.035, 0.76]} />
            <meshStandardMaterial color={c.wood} transparent={transparent} opacity={opacity} />
          </mesh>
        ))}
        {/* balcony slab */}
        <mesh position={[0, balconyY, 0.2]} castShadow={!transparent} receiveShadow>
          <boxGeometry args={[1.62, 0.06, 0.4]} />
          <meshStandardMaterial color={c.wall} roughness={0.8} transparent={transparent} opacity={opacity} />
        </mesh>
        {/* balcony rail in status colour + wooden top rail */}
        <mesh position={[0, balconyY + 0.17, 0.39]}>
          <boxGeometry args={[1.62, 0.26, 0.025]} />
          <meshStandardMaterial
            color={railColor}
            emissive={glassEmissive}
            emissiveIntensity={highlighted ? 0.8 : hovered ? 0.5 : 0.15}
            roughness={0.5}
            transparent={transparent}
            opacity={opacity}
          />
        </mesh>
        <mesh position={[0, balconyY + 0.31, 0.39]}>
          <boxGeometry args={[1.66, 0.035, 0.06]} />
          <meshStandardMaterial color={c.wood} roughness={0.6} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>
    </group>
  );
}
