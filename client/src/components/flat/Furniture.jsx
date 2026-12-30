import { RoundedBox } from '@react-three/drei';
import { sceneColors } from '../tower/sceneColors.js';

// Simple low-poly furniture. Local front = +z, back = -z. Sizes in metres.
function Box({ size, position, color, roughness = 0.7, metalness = 0, radius = 0, ...rest }) {
  if (radius > 0) {
    return (
      <RoundedBox args={size} radius={radius} smoothness={3} position={position} castShadow receiveShadow {...rest}>
        <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
      </RoundedBox>
    );
  }
  return (
    <mesh position={position} castShadow receiveShadow {...rest}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
    </mesh>
  );
}

function Bed({ w = 1.6, d = 2.0, c }) {
  return (
    <group>
      <Box size={[w + 0.08, 0.28, d]} position={[0, 0.14, 0]} color={c.woodLight} />
      <Box size={[w - 0.04, 0.18, d - 0.1]} position={[0, 0.37, 0.03]} color={c.white} radius={0.06} roughness={0.95} />
      <Box size={[w - 0.04, 0.06, d * 0.55]} position={[0, 0.47, d * 0.2]} color={c.fabric} radius={0.02} roughness={0.95} />
      <Box size={[w + 0.08, 0.75, 0.08]} position={[0, 0.375, -d / 2 + 0.04]} color={c.wood} />
      {[-w / 4, w / 4].map((x) => (
        <Box key={x} size={[w / 2 - 0.15, 0.12, 0.35]} position={[x, 0.52, -d / 2 + 0.32]} color={c.soft} radius={0.05} roughness={1} />
      ))}
    </group>
  );
}

function Sofa({ w = 2.2, d = 0.85, c }) {
  return (
    <group>
      <Box size={[w, 0.24, d]} position={[0, 0.2, 0]} color={c.fabric} radius={0.05} roughness={1} />
      <Box size={[w, 0.5, 0.2]} position={[0, 0.4, -d / 2 + 0.1]} color={c.fabric} radius={0.06} roughness={1} />
      {[-w / 2 + 0.09, w / 2 - 0.09].map((x) => (
        <Box key={x} size={[0.18, 0.38, d]} position={[x, 0.32, 0]} color={c.fabric} radius={0.05} roughness={1} />
      ))}
      {[-w / 4, w / 4].map((x) => (
        <Box key={x} size={[w / 2 - 0.25, 0.1, d - 0.3]} position={[x, 0.37, 0.08]} color={c.soft} radius={0.04} roughness={1} />
      ))}
      <Box size={[0.32, 0.28, 0.1]} position={[-w / 2 + 0.4, 0.5, -d / 2 + 0.25]} color={c.accent} radius={0.04} roughness={1} />
    </group>
  );
}

function Armchair({ c }) {
  return (
    <group>
      <Box size={[0.8, 0.26, 0.8]} position={[0, 0.2, 0]} color={c.accent} radius={0.06} roughness={1} />
      <Box size={[0.8, 0.45, 0.18]} position={[0, 0.42, -0.31]} color={c.accent} radius={0.06} roughness={1} />
    </group>
  );
}

function Lounger({ c }) {
  return (
    <group>
      <Box size={[0.6, 0.06, 0.6]} position={[0, 0.36, 0]} color={c.woodLight} />
      <Box size={[0.6, 0.45, 0.06]} position={[0, 0.6, -0.27]} color={c.woodLight} />
      {[[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]].map(([x, z]) => (
        <Box key={`${x}${z}`} size={[0.05, 0.36, 0.05]} position={[x, 0.18, z]} color={c.wood} />
      ))}
      <Box size={[0.5, 0.06, 0.5]} position={[0, 0.42, 0.02]} color={c.fabric} radius={0.02} />
    </group>
  );
}

function Table({ w, d, h, c, top = c.woodLight }) {
  return (
    <group>
      <Box size={[w, 0.05, d]} position={[0, h, 0]} color={top} roughness={0.5} />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
        <Box key={`${sx}${sz}`} size={[0.05, h, 0.05]} position={[sx * (w / 2 - 0.06), h / 2, sz * (d / 2 - 0.06)]} color={c.wood} />
      ))}
    </group>
  );
}

function Chair({ position, rotation = 0, c }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Box size={[0.42, 0.05, 0.42]} position={[0, 0.44, 0]} color={c.woodLight} />
      <Box size={[0.42, 0.45, 0.05]} position={[0, 0.68, -0.19]} color={c.wood} />
      {[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([x, z]) => (
        <Box key={`${x}${z}`} size={[0.04, 0.44, 0.04]} position={[x, 0.22, z]} color={c.wood} />
      ))}
    </group>
  );
}

function Dining({ w = 1.4, d = 0.9, seats = 4, c }) {
  const chairs = [];
  const perSide = Math.max(1, Math.floor(seats / 2));
  for (let i = 0; i < perSide; i++) {
    const x = perSide === 1 ? 0 : -w / 2 + (w / perSide) * (i + 0.5);
    chairs.push(<Chair key={`f${i}`} position={[x, 0, d / 2 + 0.28]} rotation={Math.PI} c={c} />);
    chairs.push(<Chair key={`b${i}`} position={[x, 0, -d / 2 - 0.28]} c={c} />);
  }
  return (
    <group>
      <Table w={w} d={d} h={0.74} c={c} />
      {chairs}
      <mesh position={[0, 0.84, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.06, 0.16, 12]} />
        <meshStandardMaterial color={c.accentDeep} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Counter({ w = 2, d = 0.6, c }) {
  return (
    <group>
      <Box size={[w, 0.86, d]} position={[0, 0.43, 0]} color={c.white} roughness={0.6} />
      <Box size={[w + 0.02, 0.04, d + 0.02]} position={[0, 0.88, 0]} color={c.dark} roughness={0.3} metalness={0.2} />
      {/* sink + hob */}
      <Box size={[0.5, 0.02, 0.38]} position={[-w / 4, 0.905, 0]} color={c.glass} roughness={0.2} metalness={0.6} />
      {w > 1.6 && [[-0.12, -0.1], [0.12, -0.1], [-0.12, 0.12], [0.12, 0.12]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[w / 4 + x, 0.905, z]}>
          <cylinderGeometry args={[0.07, 0.07, 0.015, 16]} />
          <meshStandardMaterial color={c.text} roughness={0.4} />
        </mesh>
      ))}
      {/* cabinet lines */}
      {Array.from({ length: Math.max(1, Math.floor(w / 0.6)) - 1 }, (_, i) => (
        <Box key={i} size={[0.01, 0.7, 0.01]} position={[-w / 2 + 0.6 * (i + 1), 0.42, d / 2 + 0.005]} color={c.soft} />
      ))}
    </group>
  );
}

function Wardrobe({ w = 1.6, d = 0.6, c }) {
  return (
    <group>
      <Box size={[w, 1.15, d]} position={[0, 0.575, 0]} color={c.woodLight} roughness={0.55} />
      <Box size={[0.012, 1.05, 0.01]} position={[0, 0.58, d / 2 + 0.005]} color={c.wood} />
      {[-0.06, 0.06].map((x) => (
        <Box key={x} size={[0.02, 0.18, 0.03]} position={[x, 0.62, d / 2 + 0.02]} color={c.accentDeep} metalness={0.6} roughness={0.3} />
      ))}
    </group>
  );
}

function Tv({ w = 1.6, c }) {
  return (
    <group>
      <Box size={[w, 0.42, 0.4]} position={[0, 0.21, 0]} color={c.wood} roughness={0.6} />
      <Box size={[w * 0.72, 0.5, 0.04]} position={[0, 0.72, -0.1]} color={c.dark} roughness={0.25} metalness={0.3} />
    </group>
  );
}

function Plant({ c }) {
  return (
    <group>
      <mesh position={[0, 0.18, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.12, 0.36, 14]} />
        <meshStandardMaterial color={c.roof} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <icosahedronGeometry args={[0.3, 1]} />
        <meshStandardMaterial color={c.leaf} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0.12, 0.85, 0.05]} castShadow>
        <icosahedronGeometry args={[0.18, 1]} />
        <meshStandardMaterial color={c.grass} roughness={0.9} flatShading />
      </mesh>
    </group>
  );
}

function Toilet({ c }) {
  return (
    <group>
      <Box size={[0.38, 0.4, 0.2]} position={[0, 0.45, -0.22]} color={c.white} radius={0.04} roughness={0.3} />
      <mesh position={[0, 0.2, 0.04]} castShadow>
        <cylinderGeometry args={[0.18, 0.15, 0.4, 18]} />
        <meshStandardMaterial color={c.white} roughness={0.3} />
      </mesh>
    </group>
  );
}

function Basin({ c }) {
  return (
    <group>
      <Box size={[0.55, 0.12, 0.42]} position={[0, 0.8, 0]} color={c.white} radius={0.03} roughness={0.3} />
      <Box size={[0.5, 0.74, 0.38]} position={[0, 0.37, 0]} color={c.woodLight} />
    </group>
  );
}

function Shower({ c }) {
  return (
    <group>
      <Box size={[0.9, 0.04, 0.9]} position={[0, 0.02, 0]} color={c.white} roughness={0.3} />
      <mesh position={[0, 0.6, 0.45]}>
        <boxGeometry args={[0.9, 1.1, 0.02]} />
        <meshStandardMaterial color={c.glass} transparent opacity={0.35} roughness={0.05} metalness={0.2} />
      </mesh>
    </group>
  );
}

function Washer({ c }) {
  return (
    <group>
      <Box size={[0.6, 0.85, 0.6]} position={[0, 0.425, 0]} color={c.white} radius={0.03} roughness={0.4} />
      <mesh position={[0, 0.45, 0.305]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.18, 0.18, 0.02, 24]} />
        <meshStandardMaterial color={c.glass} roughness={0.1} metalness={0.4} />
      </mesh>
    </group>
  );
}

function Fridge({ c }) {
  return (
    <group>
      <Box size={[0.7, 1.2, 0.68]} position={[0, 0.6, 0]} color={c.soft} radius={0.04} roughness={0.35} metalness={0.3} />
      <Box size={[0.02, 0.3, 0.03]} position={[0.28, 0.75, 0.35]} color={c.dark} />
    </group>
  );
}

function Desk({ w = 1.2, c }) {
  return (
    <group>
      <Table w={w} d={0.55} h={0.74} c={c} />
      <Chair position={[0, 0, 0.45]} rotation={Math.PI} c={c} />
      <Box size={[0.3, 0.02, 0.22]} position={[0.25, 0.775, -0.05]} color={c.dark} />
    </group>
  );
}

function Rug({ w = 2, d = 1.5, c }) {
  return (
    <group>
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={c.fabric} roughness={1} />
      </mesh>
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w - 0.25, d - 0.25]} />
        <meshStandardMaterial color={c.glow} roughness={1} />
      </mesh>
    </group>
  );
}

const MODELS = {
  bed: Bed, sofa: Sofa, armchair: Armchair, lounger: Lounger,
  coffee: ({ c }) => <Table w={1.0} d={0.55} h={0.4} c={c} top={c.wood} />,
  side: ({ c }) => <Table w={0.45} d={0.4} h={0.5} c={c} />,
  dining: Dining, counter: Counter, wardrobe: Wardrobe, tv: Tv, plant: Plant,
  toilet: Toilet, basin: Basin, shower: Shower, washer: Washer, fridge: Fridge, desk: Desk, rug: Rug,
};

export default function Furniture({ item, offset }) {
  const c = sceneColors();
  const Model = MODELS[item.type];
  if (!Model) return null;
  return (
    <group position={[item.x - offset[0], 0.02, item.z - offset[1]]} rotation={[0, ((item.rot || 0) * Math.PI) / 180, 0]}>
      <Model c={c} w={item.w} d={item.d} seats={item.seats} />
    </group>
  );
}
