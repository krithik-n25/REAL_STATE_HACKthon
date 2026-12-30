import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import { sceneColors } from './sceneColors.js';
import { FACADES } from './Facades.jsx';
import { FLAT, brickTexture } from './shapes.js';

// One flat = a block in the building's colours + the facade of the building's style (Facades.jsx).
// Glass + balcony rail take the status colour in every style, so the tower reads like a live map.

export default function FlatBox({
  unit,
  position,            // [x, y, z] centre of the flat
  outX,                // -1 = outer wall faces left, +1 = right
  outZ,                // +1 = front, -1 = back
  corner,              // true = the side wall is on the edge of the building
  look,                // style + colours of the building (buildingLook.js)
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

  // A flat can disappear under the mouse (filter): give the normal cursor back.
  useEffect(() => () => { document.body.style.cursor = ''; }, []);

  // Selected flat lifts a little; smooth movement every frame.
  useFrame((_, dt) => {
    if (!group.current) return;
    const targetY = position[1] + (selected ? 0.16 : 0);
    group.current.position.y += (targetY - group.current.position.y) * Math.min(1, dt * 10);
  });

  const opacity = dimmed ? 0.08 : ghost ? (highlighted ? 0.6 : 0.25) : 1;
  const transparent = dimmed || ghost;

  // three.js only picks up a change of `transparent` after the material recompiles,
  // so without this the non-matching flats never fade when a search highlights others.
  useEffect(() => {
    group.current?.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  }, [transparent, look.style]);   // also covers ghost floors
  const glassEmissive = highlighted ? c.glow : statusColor;
  const glassIntensity = highlighted ? 1.1 : hovered || selected ? 0.95 : ghost ? 0.1 : 0.42;
  // Tinted glass gets a little light of its own colour, or it would look black without reflections.
  const isGlass = look.style === 'modern_glass';
  const bodyEmissive = highlighted ? c.glow : isGlass && !hovered ? look.trim : c.accent;
  const bodyIntensity = highlighted ? 0.35 : hovered ? 0.18 : isGlass ? 0.7 : 0;

  // Shared by every facade: how the status glass, the status rail and the plain parts look right now.
  const fade = { transparent, opacity };
  const glass = { color: statusColor, emissive: glassEmissive, emissiveIntensity: glassIntensity, roughness: 0.18, metalness: 0.25, ...fade };
  const rail = { color: railColor, emissive: highlighted ? c.glow : railColor, emissiveIntensity: highlighted ? 0.8 : hovered ? 0.5 : 0.15, roughness: 0.5, ...fade };
  const Facade = FACADES[look.style];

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

      {/* Body: plaster, brick or tinted glass */}
      <mesh castShadow={!transparent} receiveShadow>
        <boxGeometry args={[FLAT.w, FLAT.h, FLAT.d]} />
        <meshStandardMaterial
          color={isGlass ? look.trim : look.wall}
          map={look.style === 'brick_classic' ? brickTexture() : null}
          roughness={isGlass ? 0.2 : 0.85}
          metalness={isGlass ? 0.1 : 0}
          emissive={bodyEmissive}
          emissiveIntensity={bodyIntensity}
          transparent={transparent}
          opacity={opacity}
          depthWrite={!transparent}
        />
        {selected && <Edges color={c.white} lineWidth={2.5} scale={1.02} />}
        {ghost && !selected && !dimmed && <Edges color={c.accentDeep} lineWidth={1.2} />}
      </mesh>

      <Facade look={look} glass={glass} rail={rail} fade={fade} outX={outX} outZ={outZ} corner={corner} />
    </group>
  );
}
