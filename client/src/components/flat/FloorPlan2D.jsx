import { useMemo, useState } from 'react';
import { buildWalls, getPlan, northRotation, planBounds, roomSizeLabel } from './floorPlans.js';

const FLOOR_FILL = {
  wood: 'var(--scene-wood-floor)',
  tile: 'var(--scene-tile-floor)',
  terracotta: 'var(--scene-floor-tile)',
};

// Architect-style plan drawn in SVG (units = metres). Hover a room to see its size.
export default function FloorPlan2D({ bhk, facing = 'north', activeRoomId = null, onRoomClick, compact = false }) {
  const plan = getPlan(bhk);
  const walls = useMemo(() => buildWalls(plan), [plan]);
  const b = planBounds(plan);
  const [hoverId, setHoverId] = useState(null);
  const pad = 0.7;
  const viewBox = `${b.minX - pad} ${b.minZ - pad} ${b.w + pad * 2} ${b.d + pad * 2}`;
  const focus = hoverId || activeRoomId;

  return (
    <svg className={`floorplan2d ${compact ? 'floorplan2d--compact' : ''}`} viewBox={viewBox} role="img" aria-label={`${bhk} BHK floor plan`}>
      {/* rooms */}
      {plan.rooms.map((r) => (
        <g
          key={r.id}
          className={`fp-room ${focus === r.id ? 'is-focus' : ''}`}
          onMouseEnter={() => setHoverId(r.id)}
          onMouseLeave={() => setHoverId(null)}
          onClick={onRoomClick ? () => onRoomClick(r.id) : undefined}
        >
          <rect x={r.x} y={r.z} width={r.w} height={r.d} style={{ fill: FLOOR_FILL[r.floor] }} className="fp-room-fill" />
          <rect x={r.x} y={r.z} width={r.w} height={r.d} className="fp-room-glow" />
        </g>
      ))}

      {/* balcony rails */}
      {plan.rooms.filter((r) => r.rail).map((r) =>
        r.rail.map((side) => {
          const p = { n: [r.x, r.z, r.x + r.w, r.z], s: [r.x, r.z + r.d, r.x + r.w, r.z + r.d], w: [r.x, r.z, r.x, r.z + r.d], e: [r.x + r.w, r.z, r.x + r.w, r.z + r.d] }[side];
          return <line key={r.id + side} x1={p[0]} y1={p[1]} x2={p[2]} y2={p[3]} className="fp-rail" />;
        }),
      )}

      {/* walls + windows */}
      {walls.map((s, i) => {
        const [x1, y1, x2, y2] = s.axis === 'x' ? [s.from, s.at, s.to, s.at] : [s.at, s.from, s.at, s.to];
        if (s.kind === 'window') {
          return (
            <g key={i}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="fp-window-bg" />
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="fp-window" />
            </g>
          );
        }
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={s.exterior ? 'fp-wall fp-wall--ext' : 'fp-wall'} strokeLinecap="square" />;
      })}

      {/* door swings */}
      {plan.openings.filter((o) => o.kind === 'door' || o.kind === 'entry').map((o, i) => {
        const len = o.to - o.from;
        if (len > 1.3) return null; // wide sliding doors: no swing arc
        const path = o.axis === 'x'
          ? `M ${o.from} ${o.at} L ${o.from} ${o.at + len} A ${len} ${len} 0 0 0 ${o.to} ${o.at}`
          : `M ${o.at} ${o.from} L ${o.at + len} ${o.from} A ${len} ${len} 0 0 1 ${o.at} ${o.to}`;
        return <path key={i} d={path} className={o.kind === 'entry' ? 'fp-door fp-door--entry' : 'fp-door'} />;
      })}

      {/* labels */}
      {plan.rooms.map((r) => {
        // shrink the text so a long name always fits inside a small room
        const base = compact ? 0.34 : 0.3;
        const fs = Math.min(base, (r.w - 0.25) / (r.name.length * 0.56));
        return (
          <g key={r.id + 'label'} className="fp-label" transform={`translate(${r.x + r.w / 2} ${r.z + r.d / 2})`}>
            <text className="fp-label-name" textAnchor="middle" y={compact ? fs * 0.3 : -0.05} style={{ fontSize: `${fs}px` }}>{r.name}</text>
            {!compact && <text className="fp-label-size" textAnchor="middle" y={0.1 + fs} style={{ fontSize: `${Math.min(0.24, fs * 0.85)}px` }}>{roomSizeLabel(r)}</text>}
          </g>
        );
      })}

      {/* entry marker */}
      {plan.openings.filter((o) => o.kind === 'entry').map((o, i) => (
        <text key={'e' + i} className="fp-entry" x={o.axis === 'z' ? o.at - 0.18 : (o.from + o.to) / 2} y={o.axis === 'z' ? (o.from + o.to) / 2 : o.at - 0.18} textAnchor="end" dominantBaseline="middle">
          Entry
        </text>
      ))}

      {/* north arrow */}
      <g transform={`translate(${b.maxX + pad * 0.1} ${b.minZ + 0.2})`} className="fp-north">
        <circle r="0.36" />
        <path transform={`rotate(${northRotation(facing)})`} d="M 0 -0.26 L 0.12 0.12 L 0 0.04 L -0.12 0.12 Z" />
        {(() => {
          const a = (northRotation(facing) * Math.PI) / 180;
          return <text x={Math.sin(a) * 0.5} y={-Math.cos(a) * 0.5} textAnchor="middle" dominantBaseline="middle">N</text>;
        })()}
      </g>
    </svg>
  );
}
