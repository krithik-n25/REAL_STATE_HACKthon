import { useMemo } from 'react';
import { sceneColors } from './sceneColors.js';
import { BALCONY, CELL, FLAT, cornerRail } from './shapes.js';

// What one flat shows on its outer walls, one facade per building style.
// Props (from FlatBox): look = building colours · glass / rail = status-coloured materials ·
// fade = see-through settings for every other part · outX / outZ = which sides are outside.

// A flat rectangle on the wall.
function Pane({ at, size, z = 0, material }) {
  return (
    <mesh position={[at[0], at[1], z]}>
      <planeGeometry args={size} />
      <meshStandardMaterial {...material} />
    </mesh>
  );
}

function Bar({ at, size, material }) {
  return (
    <mesh position={at} castShadow={!material.transparent}>
      <boxGeometry args={size} />
      <meshStandardMaterial {...material} />
    </mesh>
  );
}

// Children are drawn on the wall as if it faced the camera: x = right, y = up, z = out of the wall.
const Front = ({ outZ, children }) => (
  <group position={[0, 0, outZ * (FLAT.d / 2)]} rotation={[0, outZ > 0 ? 0 : Math.PI, 0]}>{children}</group>
);
const Side = ({ outX, children }) => (
  <group position={[outX * (FLAT.w / 2), 0, 0]} rotation={[0, (outX * Math.PI) / 2, 0]}>{children}</group>
);

const FLOOR_Y = -FLAT.h / 2 + 0.03;

// Plaster walls, wooden frames, small balcony.
function Courtyard({ look, glass, rail, fade, outX, outZ }) {
  const wood = { color: look.trim, roughness: 0.7, ...fade };
  return (
    <>
      <Side outX={outX}>
        <Pane at={[0, 0.06]} size={[1.4, 0.72]} z={0.004} material={wood} />
        <Pane at={[0, 0.06]} size={[1.28, 0.6]} z={0.006} material={glass} />
        <Pane at={[0, 0.06]} size={[0.04, 0.6]} z={0.009} material={wood} />
      </Side>
      <Front outZ={outZ}>
        <Pane at={[0, 0.02]} size={[1.42, 0.86]} z={0.004} material={wood} />
        <Pane at={[0, 0.03]} size={[1.3, 0.76]} z={0.007} material={glass} />
        {[-0.33, 0, 0.33].map((x) => <Pane key={x} at={[x, 0.03]} size={[0.035, 0.76]} z={0.01} material={wood} />)}
        <Bar at={[0, FLOOR_Y, 0.2]} size={[1.62, 0.06, 0.4]} material={{ color: look.wall, roughness: 0.8, ...fade }} />
        <Bar at={[0, FLOOR_Y + 0.17, 0.39]} size={[1.62, 0.26, 0.025]} material={rail} />
        <Bar at={[0, FLOOR_Y + 0.31, 0.39]} size={[1.66, 0.035, 0.06]} material={wood} />
      </Front>
    </>
  );
}

// Curtain wall: tinted glass from slab to slab, thin light mullions, the status glass in the middle.
function ModernGlass({ look, glass, rail, fade, outX, outZ }) {
  const line = { color: look.wall, roughness: 0.4, metalness: 0.3, ...fade };
  return (
    <>
      <Side outX={outX}>
        <Pane at={[0, 0.02]} size={[0.6, 0.9]} z={0.006} material={glass} />
        {[-0.88, -0.6, -0.3, 0.3, 0.6, 0.88].map((x) => <Bar key={x} at={[x, 0, 0.015]} size={[0.03, FLAT.h, 0.04]} material={line} />)}
      </Side>
      <Front outZ={outZ}>
        <Pane at={[0, 0.02]} size={[0.8, 0.9]} z={0.006} material={glass} />
        {[-0.88, -0.64, -0.4, 0, 0.4, 0.64, 0.88].map((x) => <Bar key={x} at={[x, 0, 0.015]} size={[0.03, FLAT.h, 0.04]} material={line} />)}
        <Bar at={[0, FLOOR_Y + 0.1, 0.13]} size={[0.9, 0.18, 0.02]} material={rail} />
      </Front>
    </>
  );
}

// One sash window: white frame, status glass, sill and lintel.
function SashWindow({ x, w, h, frame, stone, glass }) {
  return (
    <group position={[x, 0.05, 0]}>
      <Pane at={[0, 0]} size={[w + 0.12, h + 0.12]} z={0.006} material={frame} />
      <Pane at={[0, 0]} size={[w, h]} z={0.01} material={glass} />
      <Pane at={[0, 0]} size={[w, 0.035]} z={0.014} material={frame} />
      <Pane at={[0, 0]} size={[0.025, h]} z={0.014} material={frame} />
      <Bar at={[0, -h / 2 - 0.09, 0.03]} size={[w + 0.2, 0.05, 0.08]} material={stone} />
      <Bar at={[0, h / 2 + 0.1, 0.015]} size={[w + 0.2, 0.08, 0.04]} material={stone} />
    </group>
  );
}

// Brick wall with white sash windows and an iron balcony.
function BrickClassic({ look, glass, rail, fade, outX, outZ }) {
  const c = sceneColors();
  const frame = { color: c.white, roughness: 0.7, ...fade };
  const stone = { color: look.trim, roughness: 0.8, ...fade };
  const iron = { color: c.dark, roughness: 0.5, metalness: 0.4, ...fade };
  const shared = { frame, stone, glass };
  return (
    <>
      <Side outX={outX}>
        {[-0.42, 0.42].map((x) => <SashWindow key={x} x={x} w={0.34} h={0.5} {...shared} />)}
      </Side>
      <Front outZ={outZ}>
        {[-0.43, 0.43].map((x) => <SashWindow key={x} x={x} w={0.4} h={0.52} {...shared} />)}
        <Bar at={[0, FLOOR_Y, 0.15]} size={[1.44, 0.04, 0.3]} material={iron} />
        <Bar at={[0, FLOOR_Y + 0.1, 0.29]} size={[1.44, 0.14, 0.02]} material={rail} />
        <Bar at={[0, FLOOR_Y + 0.185, 0.29]} size={[1.48, 0.03, 0.04]} material={iron} />
      </Front>
    </>
  );
}

// Floor-to-ceiling glass behind a balcony that wraps round the corner (its floor is drawn by the shell).
const RAIL_H = 0.26;
function SlimTower({ look, glass, rail, fade, outX, outZ, corner }) {
  const curve = useMemo(() => cornerRail(CELL, RAIL_H), []);
  const frame = { color: look.trim, roughness: 0.5, ...fade };
  const bottom = -FLAT.h / 2 + 0.01;
  return (
    <>
      {corner && (
        <Side outX={outX}>
          <Pane at={[0, 0]} size={[1.6, 0.92]} z={0.006} material={glass} />
          {[-0.4, 0, 0.4].map((x) => <Pane key={x} at={[x, 0]} size={[0.035, 0.92]} z={0.01} material={frame} />)}
        </Side>
      )}
      <Front outZ={outZ}>
        <Pane at={[0, 0]} size={[1.6, 0.92]} z={0.006} material={glass} />
        {[-0.4, 0, 0.4].map((x) => <Pane key={x} at={[x, 0]} size={[0.035, 0.92]} z={0.01} material={frame} />)}
        {!corner && <Bar at={[0, bottom + RAIL_H / 2, CELL / 2 + BALCONY - 0.08 - FLAT.d / 2]} size={[CELL, RAIL_H, 0.035]} material={rail} />}
      </Front>
      {corner && (
        <mesh geometry={curve} position={[0, bottom, 0]} scale={[outX, 1, outZ]}>
          <meshStandardMaterial {...rail} />
        </mesh>
      )}
    </>
  );
}

export const FACADES = {
  courtyard: Courtyard,
  modern_glass: ModernGlass,
  brick_classic: BrickClassic,
  slim_tower: SlimTower,
};
