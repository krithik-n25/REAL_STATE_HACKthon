// Turns the builder's room list (name, length_ft, width_ft) into a drawn flat: rooms, doors, windows, furniture.
//
//        balcony                      z < 0 = the side the flat faces
//   ┌────────┬────────┬─────────┐     front row: living, dining, kitchen
//   │ living │ dining │ kitchen │
//   │        ├────────┴─────────┤
//   │        │ passage          │
//   ├────────┴─┬──────┬─────────┤     back row: bedrooms with the small rooms between them
//   │ bedroom  │ baths│ bedroom │
//   └──────────┴──────┴─────────┘
//
// Every room keeps exactly the AREA from the list. Its sides are stretched a little so that the rooms fit
// together; we try many widths and keep the one closest to the builder's own shapes.
//
// Result (metres, x → right, z → down):
//   rooms    { id, name, type, x, z, w, d, floor, rail?, length_ft?, width_ft? }
//   openings { axis, at, from, to, kind }   axis 'x' = wall along x at z = at · 'z' = wall along z at x = at
//   furniture { type, x, z, rot, w, d, seats }   rot 0 faces +z, 90 faces +x

const FT = 0.3048;
const PASSAGE = 1;
const EPS = 0.001;
const SMALL = 6;          // m²: baths, utility and stores below this size are stacked in pairs
const WALL_GAP = 0.12;    // furniture keeps this distance from the wall line

const TYPES = [
  ['balcony', /balcon|terrace|deck|sit.?out/i],
  ['bath', /bath|toilet|wash.?room|powder|\bwc\b/i],
  ['bedroom', /bed|master|guest|kids/i],
  ['kitchen', /kitchen|pantry/i],
  ['dining', /dining/i],
  ['living', /living|hall|drawing|lounge|family/i],
  ['utility', /utility|laundry|wash|store/i],
];
const FLOOR = { kitchen: 'tile', bath: 'tile', utility: 'tile', balcony: 'terracotta' };
export const typeOf = (name) => (TYPES.find(([, words]) => words.test(name)) || ['other'])[0];
const sum = (list, f) => list.reduce((total, x) => total + f(x), 0);
const area = (r) => r.area;

export function layoutRooms(list, mirrored = false) {
  const all = list.map((r, i) => ({
    id: `room-${i}`,
    name: r.name,
    type: typeOf(r.name),
    length_ft: r.length_ft,
    width_ft: r.width_ft,
    area: r.length_ft * r.width_ft * FT * FT,
    ratio: Math.max(r.length_ft, r.width_ft) / Math.min(r.length_ft, r.width_ft),
  }));
  let inside = all.filter((r) => r.type !== 'balcony');
  let balconies = all.filter((r) => r.type === 'balcony');
  if (inside.length === 0) { inside = all.map((r) => ({ ...r, type: 'other' })); balconies = []; }

  let best = null;
  for (const option of rowOptions(inside)) {
    const total = sum(inside, area);
    for (let ratio = 0.8; ratio <= 2.4; ratio += 0.05) {
      const placed = placeRows(option, Math.sqrt(total * ratio));
      const score = sum(placed.rooms, shapePenalty) + total * 0.08 * Math.abs(Math.log(placed.width / placed.depth / 1.3));
      if (!best || score < best.score) best = { ...placed, score };
    }
  }

  const plan = { width: best.width, depth: best.depth, rooms: best.rooms, openings: [], furniture: [] };
  for (const r of plan.rooms) r.floor = FLOOR[r.type] || 'wood';
  addBalconies(plan, balconies);
  connectRooms(plan);
  addWindows(plan);
  for (const r of plan.rooms) furnish(plan, r);
  return mirrored ? mirror(plan) : plan;
}

// ---------- rows ----------
// Different ways to split the rooms in a front and a back row. A row is a list of columns, a column is a
// list of rooms from top (z small) to bottom.
function rowOptions(inside) {
  const of = (type) => inside.filter((r) => r.type === type);
  const living = of('living')[0] || of('other')[0] || inside[0];
  const rest = inside.filter((r) => r !== living);
  const pick = (type) => rest.filter((r) => r.type === type);
  const dining = pick('dining');
  const kitchens = pick('kitchen');
  const utility = pick('utility');
  const others = [...pick('other'), ...pick('living')];
  const smallOthers = others.filter((r) => r.area < SMALL);
  const bigOthers = others.filter((r) => r.area >= SMALL);
  const bigBaths = pick('bath').filter((r) => r.area >= SMALL);
  const smallBaths = pick('bath').filter((r) => r.area < SMALL);

  const options = [];
  for (const stackDining of [false, true]) {
    for (const utilityFront of [false, true]) {
      const canStack = stackDining && dining.length > 0 && kitchens.length > 0;
      const front = canStack
        ? [[kitchens[0], dining[0]], ...[...dining.slice(1), ...kitchens.slice(1)].map((r) => [r])]
        : [...dining, ...kitchens].map((r) => [r]);
      if (utilityFront && utility.length > 0) {
        const kitchenColumn = front.find((column) => column.length === 1 && column[0].type === 'kitchen');
        if (kitchenColumn) kitchenColumn.push(utility[0]);
        else front.push([utility[0]]);
      }
      const smalls = [...smallBaths, ...(utilityFront ? utility.slice(1) : utility), ...smallOthers];
      const stacks = [];
      // The first of a pair goes to the bottom: it opens into the bedroom beside it (attached bath).
      for (let i = 0; i < smalls.length; i += 2) stacks.push(smalls.slice(i, i + 2).reverse());
      const bigs = [...pick('bedroom'), ...bigOthers, ...bigBaths].map((r) => [r]);
      const back = [];
      while (bigs.length || stacks.length) {
        if (bigs.length) back.push(bigs.shift());
        if (stacks.length) back.push(stacks.shift());
      }
      // Nothing to put beside the living room: draw everything in one row.
      options.push(front.length ? { living, front, back } : { living, front: back, back: [] });
    }
  }
  return options;
}

function placeRows({ living, front, back }, width) {
  const frontArea = sum(front.flat(), area);
  const backArea = sum(back.flat(), area);
  const passage = front.length && back.length ? PASSAGE : 0;
  // Depth of the front row: living is deeper (it also covers the passage), so solve by halving.
  let low = 0.01;
  let high = 100;
  for (let i = 0; i < 50; i++) {
    const depth = (low + high) / 2;
    if (living.area / (depth + passage) + frontArea / depth > width) low = depth; else high = depth;
  }
  const frontDepth = high;
  const livingDepth = frontDepth + passage;
  const livingWidth = living.area / livingDepth;
  const backDepth = backArea / width;

  const rooms = [{ ...living, x: 0, z: 0, w: livingWidth, d: livingDepth }];
  const placeColumns = (columns, x, z, depth) => {
    for (const column of columns) {
      const w = sum(column, area) / depth;
      let top = z;
      for (const r of column) {
        rooms.push({ ...r, x, z: top, w, d: r.area / w });
        top += r.area / w;
      }
      x += w;
    }
  };
  placeColumns(front, livingWidth, 0, frontDepth);
  placeColumns(back, 0, livingDepth, backDepth);
  if (passage) {
    rooms.push({ id: 'passage', name: 'Passage', type: 'passage', ratio: 1, area: 0, x: livingWidth, z: frontDepth, w: width - livingWidth, d: passage });
  }
  return { rooms, width, depth: livingDepth + backDepth };
}

// 0 = drawn with the builder's own proportions. Very narrow rooms cost a lot.
function shapePenalty(r) {
  if (r.type === 'passage') return 0;
  const drawn = Math.max(r.w, r.d) / Math.min(r.w, r.d);
  const least = { bedroom: 2.5, living: 2.8, bath: 1.2, utility: 1.1 }[r.type] || 1.8;
  return r.area * Math.abs(Math.log(drawn / r.ratio)) + 40 * Math.max(0, Math.min(least, Math.sqrt(r.area)) - Math.min(r.w, r.d));
}

// ---------- balconies ----------
function addBalconies(plan, balconies) {
  const front = plan.rooms.filter((r) => r.z < EPS);
  const back = plan.rooms.filter((r) => Math.abs(r.z + r.d - plan.depth) < EPS && r.z > EPS);
  const hosts = [...front.map((r) => [r, 'front']), ...back.map((r) => [r, 'back'])];
  // More balconies than rooms: the extra ones go further out, reached through the first.
  balconies.forEach((b, i) => {
    const [host, side] = hosts[i % hosts.length];
    const w = Math.min(host.w, Math.max(b.length_ft, b.width_ft) * FT);
    const d = b.area / w;
    const inner = plan.rooms.filter((r) => r.hostId === host.id && r.side === side);
    const before = sum(inner, (r) => r.d);
    const z = side === 'front' ? -before - d : plan.depth + before;
    plan.rooms.push({ ...b, hostId: host.id, side, x: host.x, z, w, d, floor: FLOOR.balcony, rail: [side === 'front' ? 'n' : 's', 'w', 'e'] });
    const wall = Math.min(w, ...inner.map((r) => r.w));
    const door = Math.min(2.4, wall * 0.8);
    plan.openings.push({ axis: 'x', at: side === 'front' ? -before : plan.depth + before, from: host.x + (wall - door) / 2, to: host.x + (wall + door) / 2, kind: 'door' });
  });
}

// ---------- doors ----------
function sharedWall(a, b) {
  for (const [p, q] of [[a, b], [b, a]]) {
    if (Math.abs(p.x + p.w - q.x) < EPS) {
      const from = Math.max(p.z, q.z);
      const to = Math.min(p.z + p.d, q.z + q.d);
      if (to - from > 0.75) return { axis: 'z', at: q.x, from, to };
    }
    if (Math.abs(p.z + p.d - q.z) < EPS) {
      const from = Math.max(p.x, q.x);
      const to = Math.min(p.x + p.w, q.x + q.w);
      if (to - from > 0.75) return { axis: 'x', at: q.z, from, to };
    }
  }
  return null;
}

// Which neighbour a room opens into, best first.
const OPENS_INTO = {
  passage: ['living'],
  dining: ['living', 'passage'],
  kitchen: ['dining', 'passage', 'living'],
  bedroom: ['passage', 'living', 'dining'],
  other: ['passage', 'living', 'dining'],
  living: ['living', 'passage', 'dining'],
  utility: ['kitchen', 'passage', 'living'],
  bath: ['passage', 'living', 'bedroom'],
};
const OPEN_PLAN = ['living', 'dining', 'passage'];

function connectRooms(plan) {
  const [living, ...others] = plan.rooms.filter((r) => r.type !== 'balcony');
  const entryTo = living.d - Math.min(0.35, living.d * 0.1);
  plan.openings.push({ axis: 'z', at: 0, from: entryTo - Math.min(0.95, living.d * 0.6), to: entryTo, kind: 'entry' });

  const order = Object.keys(OPENS_INTO);
  let waiting = others.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  const reached = [living];
  const kindOf = (r) => (r === living ? 'living' : r.type);
  // First only the preferred neighbours, then any neighbour, so no room is ever left without a door.
  for (const anyNeighbour of [false, true]) {
    let found = true;
    while (found) {
      found = false;
      for (const room of waiting) {
        const likes = OPENS_INTO[room.type];
        const options = reached
          .map((to) => ({ to, wall: sharedWall(room, to), rank: likes.indexOf(kindOf(to)) }))
          .filter((o) => o.wall && (anyNeighbour || o.rank >= 0))
          .sort((a, b) => a.rank - b.rank || (b.wall.to - b.wall.from) - (a.wall.to - a.wall.from));
        if (options.length === 0) continue;
        addDoor(plan, room, options[0].to, options[0].wall);
        reached.push(room);
        waiting = waiting.filter((r) => r !== room);
        found = true;
        break;
      }
    }
  }
}

function addDoor(plan, room, to, wall) {
  const length = wall.to - wall.from;
  if (OPEN_PLAN.includes(room.type) && OPEN_PLAN.includes(to.type)) {
    plan.openings.push({ axis: wall.axis, at: wall.at, from: wall.from + 0.12, to: wall.to - 0.12, kind: 'open' });
    return;
  }
  const size = Math.min(room.type === 'bath' || room.type === 'utility' ? 0.7 : 0.9, length - 0.2);
  const from = wall.from + Math.min(0.25, (length - size) / 2);
  plan.openings.push({ axis: wall.axis, at: wall.at, from, to: from + size, kind: 'door' });
}

// ---------- windows ----------
function addWindows(plan) {
  const { width, depth } = plan;
  const balconies = plan.rooms.filter((r) => r.type === 'balcony');
  for (const r of plan.rooms) {
    if (r.type === 'balcony' || r.type === 'passage') continue;
    const walls = [
      { axis: 'x', at: 0, from: r.x, to: r.x + r.w, on: r.z < EPS, side: 'front' },
      { axis: 'x', at: depth, from: r.x, to: r.x + r.w, on: Math.abs(r.z + r.d - depth) < EPS, side: 'back' },
      { axis: 'z', at: 0, from: r.z, to: r.z + r.d, on: r.x < EPS },
      { axis: 'z', at: width, from: r.z, to: r.z + r.d, on: Math.abs(r.x + r.w - width) < EPS },
    ].filter((w) => w.on
      && !balconies.some((b) => b.hostId === r.id && b.side === w.side)
      && !plan.openings.some((o) => o.kind === 'entry' && o.axis === w.axis && Math.abs(o.at - w.at) < EPS && o.from < w.to && o.to > w.from));
    const most = r.type === 'bath' || r.type === 'utility' ? 0.6 : 1.9;
    for (const w of walls) {
      const length = w.to - w.from;
      const size = Math.min(most, length * 0.55);
      const middle = (w.from + w.to) / 2;
      plan.openings.push({ axis: w.axis, at: w.at, from: middle - size / 2, to: middle + size / 2, kind: 'window' });
      if (most < 1) break;      // one small window is enough for a bath
    }
  }
}

// ---------- furniture ----------
const overlaps = (a, b) => a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.z < b.z + b.d - EPS && b.z < a.z + a.d - EPS;

function furnish(plan, room) {
  const inner = { x: room.x + WALL_GAP, z: room.z + WALL_GAP, w: room.w - 2 * WALL_GAP, d: room.d - 2 * WALL_GAP };
  // Keep the space in front of every door free (a wide open side only needs a small gap).
  const taken = plan.openings.filter((o) => o.kind !== 'window').map((o) => {
    const gap = o.kind === 'open' ? 0.2 : 0.7;
    return o.axis === 'x'
      ? { x: o.from, z: o.at - gap, w: o.to - o.from, d: 2 * gap }
      : { x: o.at - gap, z: o.from, w: 2 * gap, d: o.to - o.from };
  });

  const fits = (box) => box.x >= inner.x - EPS && box.z >= inner.z - EPS
    && box.x + box.w <= inner.x + inner.w + EPS && box.z + box.d <= inner.z + inner.d + EPS
    && !taken.some((t) => overlaps(box, t));
  const put = (type, box, rot, extra) => {
    taken.push(box);
    plan.furniture.push({ type, x: box.x + box.w / 2, z: box.z + box.d / 2, rot, ...extra });
    return box;
  };
  // Back against a wall, first free spot. walls: n = top, s = bottom, w = left, e = right.
  const againstWall = (type, w, d, walls = 'nswe', extra = {}) => {
    for (const wall of walls) {
      const flat = wall === 'n' || wall === 's';
      const [bw, bd] = flat ? [w, d] : [d, w];
      const free = flat ? inner.w - bw : inner.d - bd;
      if (free < 0) continue;
      for (const t of [0.5, 0, 1, 0.25, 0.75]) {
        const box = {
          x: flat ? inner.x + free * t : wall === 'w' ? inner.x : inner.x + inner.w - bw,
          z: !flat ? inner.z + free * t : wall === 'n' ? inner.z : inner.z + inner.d - bd,
          w: bw,
          d: bd,
        };
        if (fits(box)) return { ...put(type, box, { n: 0, s: 180, w: 90, e: -90 }[wall], extra), wall };
      }
    }
    return null;
  };
  // Dining table with chairs on both long sides (they add 1 m), as near to the middle as possible.
  const table = (sizes) => {
    for (const [seats, w, d] of sizes) {
      for (const [rot, bw, bd] of [[0, w, d + 1], [90, d + 1, w]]) {
        for (const tx of [0.5, 0.25, 0.75, 0, 1]) {
          for (const tz of [0.5, 0.25, 0.75, 0, 1]) {
            const box = { x: inner.x + (inner.w - bw) * tx, z: inner.z + (inner.d - bd) * tz, w: bw, d: bd };
            if (fits(box)) return put('dining', box, rot, { w, d, seats });
          }
        }
      }
    }
    return null;
  };
  const SMALL_TABLES = [[4, 1.3, 0.8], [4, 1.1, 0.55], [2, 0.7, 0.55]];
  const opposite = { n: 's', s: 'n', w: 'e', e: 'w' };

  if (room.type === 'living') {
    const sofa = againstWall('sofa', 2.1, 0.85, 'swen', { w: 2.1 }) || againstWall('sofa', 1.5, 0.85, 'swen', { w: 1.5 });
    if (sofa) {
      againstWall('tv', 1.4, 0.4, opposite[sofa.wall] + 'nwes', { w: 1.4 });
      const [dx, dz] = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[sofa.wall];
      const cx = sofa.x + sofa.w / 2 + dx * 1.05;
      const cz = sofa.z + sofa.d / 2 + dz * 1.05;
      const turned = dx !== 0;
      const box = { x: cx - (turned ? 0.28 : 0.5), z: cz - (turned ? 0.5 : 0.28), w: turned ? 0.56 : 1, d: turned ? 1 : 0.56 };
      if (fits(box)) {
        put('coffee', box, turned ? 90 : 0);
        plan.furniture.push({ type: 'rug', x: cx, z: cz, rot: turned ? 90 : 0, w: 2, d: 1.3 });
      }
    }
    if (!plan.rooms.some((r) => r.type === 'dining')) table(SMALL_TABLES);
    againstWall('armchair', 0.8, 0.8, 'wens');
    againstWall('plant', 0.45, 0.45, 'nwes');
  }
  if (room.type === 'dining') {
    table(room.area > 9 ? [[6, 1.7, 0.85], ...SMALL_TABLES] : SMALL_TABLES);
  }
  if (room.type === 'kitchen') {
    const long = room.w >= room.d;
    const w = Math.min(3.2, (long ? inner.w : inner.d) - 0.1);
    againstWall('counter', w, 0.6, long ? 'nsew' : 'ewns', { w }) || againstWall('counter', 1.3, 0.6, 'nsew', { w: 1.3 });
    againstWall('fridge', 0.7, 0.68, 'wesn');
  }
  if (room.type === 'bedroom') {
    const bed = room.area > 11 ? 1.8 : 1.5;
    againstWall('bed', bed + 0.1, 2.05, 'wesn', { w: bed }) || againstWall('bed', 1, 2.05, 'wesn', { w: 0.95 });
    againstWall('wardrobe', 1.5, 0.6, 'nswe', { w: 1.5 }) || againstWall('wardrobe', 0.9, 0.6, 'nswe', { w: 0.9 });
    againstWall('side', 0.45, 0.4, 'wesn');
    againstWall('desk', 1.1, 1.1, 'sewn', { w: 1.1 });
  }
  if (room.type === 'bath') {
    againstWall('toilet', 0.4, 0.66, 'swen');
    againstWall('basin', 0.55, 0.42, 'ewsn');
    againstWall('shower', 0.9, 0.95, 'nesw');
  }
  if (room.type === 'utility') {
    againstWall('washer', 0.6, 0.6, 'sewn');
    againstWall('counter', 0.8, 0.6, 'ewsn', { w: 0.8 });
  }
  if (room.type === 'balcony') {
    againstWall('lounger', 0.6, 0.65, 'wens');
    againstWall('plant', 0.45, 0.45, 'enws');
  }
  if (room.type === 'other') {
    againstWall('desk', 1.1, 1.1, 'nswe', { w: 1.1 });
    againstWall('plant', 0.45, 0.45, 'swen');
  }
}

// ---------- mirror (left ↔ right) ----------
function mirror(plan) {
  const { width } = plan;
  return {
    ...plan,
    rooms: plan.rooms.map((r) => ({ ...r, x: width - r.x - r.w })),
    openings: plan.openings.map((o) => (o.axis === 'x' ? { ...o, from: width - o.to, to: width - o.from } : { ...o, at: width - o.at })),
    furniture: plan.furniture.map((f) => ({ ...f, x: width - f.x, rot: f.rot === 0 ? 0 : -f.rot })),
  };
}
