// Everything the 2D plan and the 3D walk-in view need to know about one flat.
// The rooms come from the builder's room list (GET /api/projects/{id}/floor-plans), layoutRooms.js draws them.
import { DEFAULT_ROOMS } from './defaultRooms.js';
import { layoutRooms } from './layoutRooms.js';

// floorPlans = list from the API. position = unit.position: even flats are the mirror image of odd flats.
export function flatPlan(floorPlans, bhk, position = 1) {
  const saved = (floorPlans || []).find((p) => p.bhk === bhk);
  const fromBuilder = !!saved && saved.rooms.length > 0;
  const rooms = fromBuilder ? saved.rooms : DEFAULT_ROOMS[bhk] || DEFAULT_ROOMS[2];
  return { ...layoutRooms(rooms, position % 2 === 0), bhk, fromBuilder, imageUrl: saved ? saved.image_url : null };
}

// "12×11 ft" and "132 sq ft" – always the builder's own numbers. The passage is drawn by us, so it has none.
export const roomSizeLabel = (room) => (room.length_ft ? `${room.length_ft}×${room.width_ft} ft` : '');
export const roomAreaLabel = (room) => (room.length_ft ? `${Math.round(room.length_ft * room.width_ft)} sq ft` : '');

// What you see from the window.
export const viewLabel = (floor) => (floor <= 2 ? 'Garden view' : 'City view');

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
