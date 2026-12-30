// Indicative floor plans per flat type (1 unit = 1 metre). Used by the 2D plan and the 3D walk-in view.
// x → right, z → down. The balcony side (z < 0) is the side the flat FACES.
// Real carpet area always comes from the backend (unit.carpet_area); these layouts are illustrative.
//
// openings: axis 'x' = a wall running along x at z = at (from/to are x values)
//           axis 'z' = a wall running along z at x = at (from/to are z values)
//           kind: door | entry | open | window
// furniture: rot in degrees, 0 = front faces +z, 90 = faces +x, 180 = faces -z, -90 = faces -x

export const M_TO_FT = 3.28084;

const PLANS = {
  1: {
    bhk: 1,
    width: 8,
    depth: 6,
    rooms: [
      { id: 'living', name: 'Living room', type: 'living', x: 0, z: 0, w: 5, d: 3.4, floor: 'wood' },
      { id: 'kitchen', name: 'Kitchen', type: 'kitchen', x: 5, z: 0, w: 3, d: 3.4, floor: 'tile' },
      { id: 'bed1', name: 'Bedroom', type: 'bedroom', x: 0, z: 3.4, w: 4.4, d: 2.6, floor: 'wood' },
      { id: 'bath1', name: 'Bathroom', type: 'bath', x: 4.4, z: 3.4, w: 1.8, d: 2.6, floor: 'tile' },
      { id: 'utility', name: 'Utility', type: 'utility', x: 6.2, z: 3.4, w: 1.8, d: 2.6, floor: 'tile' },
      { id: 'balcony', name: 'Balcony', type: 'balcony', x: 0, z: -1.2, w: 3.6, d: 1.2, floor: 'terracotta', rail: ['n', 'w', 'e'] },
    ],
    openings: [
      { axis: 'z', at: 0, from: 0.5, to: 1.4, kind: 'entry' },
      { axis: 'x', at: 0, from: 0.5, to: 3.1, kind: 'door' },
      { axis: 'z', at: 5, from: 0.6, to: 2.8, kind: 'open' },
      { axis: 'x', at: 3.4, from: 1.4, to: 2.3, kind: 'door' },
      { axis: 'x', at: 3.4, from: 4.5, to: 5.3, kind: 'door' },
      { axis: 'x', at: 3.4, from: 6.6, to: 7.5, kind: 'door' },
      { axis: 'x', at: 6, from: 0.9, to: 3.2, kind: 'window' },
      { axis: 'z', at: 8, from: 0.8, to: 2.4, kind: 'window' },
      { axis: 'z', at: 8, from: 4.2, to: 5.2, kind: 'window' },
    ],
    furniture: [
      { type: 'rug', x: 3.45, z: 1.9, w: 2.2, d: 1.6 },
      { type: 'sofa', x: 3.45, z: 2.97, rot: 180, w: 2.0 },
      { type: 'coffee', x: 3.45, z: 2.05 },
      { type: 'tv', x: 4.1, z: 0.22, w: 1.4 },
      { type: 'plant', x: 0.4, z: 3.0 },
      { type: 'counter', x: 7.7, z: 1.5, rot: -90, w: 2.6 },
      { type: 'fridge', x: 5.4, z: 0.4 },
      { type: 'dining', x: 6.2, z: 2.2, w: 0.8, d: 0.8, seats: 2 },
      { type: 'bed', x: 1.0, z: 4.7, rot: 90, w: 1.6 },
      { type: 'side', x: 0.25, z: 5.75, rot: 90 },
      { type: 'wardrobe', x: 4.1, z: 4.9, rot: -90, w: 1.6 },
      { type: 'shower', x: 5.75, z: 5.55 },
      { type: 'toilet', x: 4.85, z: 5.67, rot: 180 },
      { type: 'basin', x: 5.98, z: 4.2, rot: -90 },
      { type: 'washer', x: 7.6, z: 5.6, rot: 180 },
      { type: 'counter', x: 7.7, z: 4.4, rot: -90, w: 1.0 },
      { type: 'lounger', x: 0.9, z: -0.6 },
      { type: 'lounger', x: 2.0, z: -0.6 },
      { type: 'plant', x: 3.2, z: -0.85 },
    ],
  },

  2: {
    bhk: 2,
    width: 10,
    depth: 7.6,
    rooms: [
      { id: 'living', name: 'Living & dining', type: 'living', x: 0, z: 0, w: 6, d: 4, floor: 'wood' },
      { id: 'kitchen', name: 'Kitchen', type: 'kitchen', x: 6, z: 0, w: 4, d: 2.6, floor: 'tile' },
      { id: 'passage', name: 'Passage', type: 'passage', x: 6, z: 2.6, w: 2.2, d: 1.4, floor: 'wood' },
      { id: 'bath2', name: 'Common bath', type: 'bath', x: 8.2, z: 2.6, w: 1.8, d: 1.4, floor: 'tile' },
      { id: 'bed1', name: 'Master bedroom', type: 'bedroom', x: 0, z: 4, w: 4.2, d: 3.6, floor: 'wood' },
      { id: 'bath1', name: 'Attached bath', type: 'bath', x: 4.2, z: 4, w: 1.8, d: 3.6, floor: 'tile' },
      { id: 'bed2', name: 'Bedroom 2', type: 'bedroom', x: 6, z: 4, w: 4, d: 3.6, floor: 'wood' },
      { id: 'balcony', name: 'Balcony', type: 'balcony', x: 0, z: -1.4, w: 4, d: 1.4, floor: 'terracotta', rail: ['n', 'w', 'e'] },
    ],
    openings: [
      { axis: 'z', at: 0, from: 0.6, to: 1.5, kind: 'entry' },
      { axis: 'x', at: 0, from: 0.6, to: 3.4, kind: 'door' },
      { axis: 'z', at: 6, from: 2.9, to: 3.8, kind: 'door' },
      { axis: 'x', at: 2.6, from: 6.4, to: 7.4, kind: 'door' },
      { axis: 'z', at: 8.2, from: 3.0, to: 3.8, kind: 'door' },
      { axis: 'x', at: 4, from: 6.6, to: 7.6, kind: 'door' },
      { axis: 'x', at: 4, from: 1.4, to: 2.3, kind: 'door' },
      { axis: 'z', at: 4.2, from: 4.6, to: 5.4, kind: 'door' },
      { axis: 'x', at: 7.6, from: 1.0, to: 3.2, kind: 'window' },
      { axis: 'x', at: 7.6, from: 7.8, to: 9.6, kind: 'window' },
      { axis: 'z', at: 10, from: 0.5, to: 1.5, kind: 'window' },
      { axis: 'z', at: 0, from: 2.2, to: 3.4, kind: 'window' },
    ],
    furniture: [
      { type: 'rug', x: 4.3, z: 2.5, w: 2.4, d: 1.8 },
      { type: 'sofa', x: 4.3, z: 3.55, rot: 180 },
      { type: 'coffee', x: 4.3, z: 2.6 },
      { type: 'tv', x: 4.6, z: 0.22 },
      { type: 'dining', x: 1.7, z: 2.5, rot: 90, seats: 4 },
      { type: 'plant', x: 5.6, z: 0.4 },
      { type: 'counter', x: 8.0, z: 0.3, w: 3.6 },
      { type: 'fridge', x: 9.6, z: 2.15, rot: -90 },
      { type: 'toilet', x: 9.67, z: 3.55, rot: -90 },
      { type: 'basin', x: 9.0, z: 2.82 },
      { type: 'bed', x: 1.0, z: 5.9, rot: 90, w: 1.8 },
      { type: 'side', x: 0.25, z: 4.65, rot: 90 },
      { type: 'side', x: 0.25, z: 7.15, rot: 90 },
      { type: 'wardrobe', x: 3.9, z: 6.6, rot: -90, w: 1.6 },
      { type: 'shower', x: 5.5, z: 4.5 },
      { type: 'toilet', x: 5.1, z: 7.27, rot: 180 },
      { type: 'basin', x: 4.42, z: 6.3, rot: 90 },
      { type: 'bed', x: 9.0, z: 5.9, rot: -90 },
      { type: 'side', x: 9.75, z: 4.65, rot: -90 },
      { type: 'side', x: 9.75, z: 7.15, rot: -90 },
      { type: 'desk', x: 6.9, z: 7.3, rot: 180 },
      { type: 'wardrobe', x: 6.3, z: 5.5, rot: 90, w: 1.4 },
      { type: 'lounger', x: 1.0, z: -0.7 },
      { type: 'lounger', x: 2.1, z: -0.7 },
      { type: 'plant', x: 3.5, z: -1.0 },
    ],
  },

  3: {
    bhk: 3,
    width: 12,
    depth: 8.8,
    rooms: [
      { id: 'living', name: 'Living room', type: 'living', x: 0, z: 0, w: 5.4, d: 4.6, floor: 'wood' },
      { id: 'dining', name: 'Dining', type: 'dining', x: 5.4, z: 0, w: 3, d: 4.6, floor: 'wood' },
      { id: 'kitchen', name: 'Kitchen', type: 'kitchen', x: 8.4, z: 0, w: 3.6, d: 3, floor: 'tile' },
      { id: 'passage', name: 'Passage', type: 'passage', x: 8.4, z: 3, w: 3.6, d: 1.6, floor: 'wood' },
      { id: 'bed1', name: 'Master bedroom', type: 'bedroom', x: 0, z: 4.6, w: 4.2, d: 4.2, floor: 'wood' },
      { id: 'bath2', name: 'Common bath', type: 'bath', x: 4.2, z: 4.6, w: 1.6, d: 2, floor: 'tile' },
      { id: 'bath1', name: 'Master bath', type: 'bath', x: 4.2, z: 6.6, w: 1.6, d: 2.2, floor: 'tile' },
      { id: 'bed2', name: 'Bedroom 2', type: 'bedroom', x: 5.8, z: 4.6, w: 3.2, d: 4.2, floor: 'wood' },
      { id: 'bed3', name: 'Bedroom 3', type: 'bedroom', x: 9, z: 4.6, w: 3, d: 4.2, floor: 'wood' },
      { id: 'balcony', name: 'Balcony', type: 'balcony', x: 0, z: -1.4, w: 4.6, d: 1.4, floor: 'terracotta', rail: ['n', 'w', 'e'] },
    ],
    openings: [
      { axis: 'z', at: 0, from: 0.8, to: 1.8, kind: 'entry' },
      { axis: 'x', at: 0, from: 0.6, to: 3.8, kind: 'door' },
      { axis: 'z', at: 5.4, from: 0.4, to: 4.2, kind: 'open' },
      { axis: 'z', at: 8.4, from: 1.0, to: 2.0, kind: 'door' },
      { axis: 'z', at: 8.4, from: 3.3, to: 4.3, kind: 'door' },
      { axis: 'x', at: 3, from: 9.0, to: 10.0, kind: 'door' },
      { axis: 'x', at: 4.6, from: 9.4, to: 10.3, kind: 'door' },
      { axis: 'x', at: 4.6, from: 1.4, to: 2.3, kind: 'door' },
      { axis: 'x', at: 4.6, from: 4.4, to: 5.2, kind: 'door' },
      { axis: 'z', at: 4.2, from: 7.2, to: 8.0, kind: 'door' },
      { axis: 'x', at: 4.6, from: 6.4, to: 7.3, kind: 'door' },
      { axis: 'z', at: 12, from: 0.6, to: 2.2, kind: 'window' },
      { axis: 'x', at: 8.8, from: 0.8, to: 3.2, kind: 'window' },
      { axis: 'x', at: 8.8, from: 6.4, to: 8.4, kind: 'window' },
      { axis: 'z', at: 12, from: 5.6, to: 7.4, kind: 'window' },
      { axis: 'x', at: 0, from: 6.0, to: 7.8, kind: 'window' },
    ],
    furniture: [
      { type: 'rug', x: 3.35, z: 2.9, w: 2.6, d: 2.0 },
      { type: 'sofa', x: 3.35, z: 4.17, rot: 180, w: 2.0 },
      { type: 'armchair', x: 1.0, z: 2.7, rot: 90 },
      { type: 'coffee', x: 3.35, z: 3.1 },
      { type: 'tv', x: 4.6, z: 0.22, w: 1.4 },
      { type: 'plant', x: 0.4, z: 4.2 },
      { type: 'dining', x: 6.9, z: 2.3, rot: 90, w: 1.8, d: 0.95, seats: 6 },
      { type: 'plant', x: 8.05, z: 4.25 },
      { type: 'counter', x: 10.2, z: 0.3, w: 3.2 },
      { type: 'counter', x: 11.7, z: 1.6, rot: -90, w: 1.4 },
      { type: 'fridge', x: 8.8, z: 2.6, rot: 90 },
      { type: 'bed', x: 1.0, z: 6.7, rot: 90, w: 1.8 },
      { type: 'side', x: 0.25, z: 5.45, rot: 90 },
      { type: 'side', x: 0.25, z: 7.95, rot: 90 },
      { type: 'wardrobe', x: 3.9, z: 5.8, rot: -90, w: 1.8 },
      { type: 'toilet', x: 5.47, z: 6.1, rot: -90 },
      { type: 'basin', x: 4.42, z: 5.9, rot: 90 },
      { type: 'shower', x: 5.35, z: 7.05 },
      { type: 'toilet', x: 5.0, z: 8.47, rot: 180 },
      { type: 'bed', x: 8.0, z: 6.9, rot: -90 },
      { type: 'side', x: 8.75, z: 5.65, rot: -90 },
      { type: 'side', x: 8.75, z: 8.15, rot: -90 },
      { type: 'wardrobe', x: 6.1, z: 5.9, rot: 90, w: 1.4 },
      { type: 'desk', x: 6.6, z: 8.5, rot: 180, w: 1.0 },
      { type: 'bed', x: 10.5, z: 7.8, rot: 180 },
      { type: 'side', x: 9.45, z: 8.55, rot: 180 },
      { type: 'side', x: 11.55, z: 8.55, rot: 180 },
      { type: 'wardrobe', x: 9.3, z: 5.9, rot: 90, w: 1.4 },
      { type: 'lounger', x: 1.0, z: -0.7 },
      { type: 'lounger', x: 2.1, z: -0.7 },
      { type: 'plant', x: 4.1, z: -1.0 },
    ],
  },
};

export function getPlan(bhk) {
  return PLANS[bhk] || PLANS[2];
}

export function roomSizeLabel(room) {
  const w = Math.round(room.w * M_TO_FT);
  const d = Math.round(room.d * M_TO_FT);
  return `${w}' × ${d}'`;
}

export function roomAreaSqft(room) {
  return Math.round(room.w * room.d * M_TO_FT * M_TO_FT);
}

// Rotation of the north arrow in the plan, from the direction the flat faces (balcony side = up).
export function northRotation(facing) {
  return { north: 0, east: -90, south: 180, west: 90 }[facing] ?? 0;
}

// Merge every room edge into wall lines, then cut doors/windows out of them.
// Returns segments: { axis, at, from, to, exterior, kind: 'wall' | 'window' }
export function buildWalls(plan) {
  const EPS = 0.001;
  const lines = new Map(); // key "x|at" → [[from,to], ...]
  const add = (axis, at, from, to) => {
    const key = `${axis}|${at.toFixed(3)}`;
    if (!lines.has(key)) lines.set(key, []);
    lines.get(key).push([Math.min(from, to), Math.max(from, to)]);
  };
  for (const r of plan.rooms) {
    if (r.type === 'balcony') continue;
    add('x', r.z, r.x, r.x + r.w);
    add('x', r.z + r.d, r.x, r.x + r.w);
    add('z', r.x, r.z, r.z + r.d);
    add('z', r.x + r.w, r.z, r.z + r.d);
  }

  const segments = [];
  for (const [key, ranges] of lines) {
    const [axis, atStr] = key.split('|');
    const at = Number(atStr);
    // union of ranges
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const r of ranges) {
      const last = merged[merged.length - 1];
      if (last && r[0] <= last[1] + EPS) last[1] = Math.max(last[1], r[1]);
      else merged.push([...r]);
    }
    const exterior = axis === 'x'
      ? Math.abs(at) < EPS || Math.abs(at - plan.depth) < EPS
      : Math.abs(at) < EPS || Math.abs(at - plan.width) < EPS;
    const cuts = plan.openings
      .filter((o) => o.axis === axis && Math.abs(o.at - at) < EPS)
      .sort((a, b) => a.from - b.from);

    for (const [from, to] of merged) {
      let cursor = from;
      for (const o of cuts) {
        if (o.to <= from || o.from >= to) continue;
        const s = Math.max(from, o.from);
        const e = Math.min(to, o.to);
        if (s > cursor + EPS) segments.push({ axis, at, from: cursor, to: s, exterior, kind: 'wall' });
        if (o.kind === 'window') segments.push({ axis, at, from: s, to: e, exterior, kind: 'window' });
        cursor = Math.max(cursor, e);
      }
      if (to > cursor + EPS) segments.push({ axis, at, from: cursor, to, exterior, kind: 'wall' });
    }
  }
  return segments;
}

// Bounds including the balcony – used to centre the plan.
export function planBounds(plan) {
  let minX = 0, minZ = 0, maxX = plan.width, maxZ = plan.depth;
  for (const r of plan.rooms) {
    minX = Math.min(minX, r.x);
    minZ = Math.min(minZ, r.z);
    maxX = Math.max(maxX, r.x + r.w);
    maxZ = Math.max(maxZ, r.z + r.d);
  }
  return { minX, minZ, maxX, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, w: maxX - minX, d: maxZ - minZ };
}
