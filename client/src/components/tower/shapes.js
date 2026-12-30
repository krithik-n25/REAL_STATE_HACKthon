import * as THREE from 'three';

// Size of one flat in the tower (1 unit is about 4 m).
export const FLAT = { w: 1.8, h: 1.0, d: 1.8 };
export const CELL = FLAT.w + 0.1;       // flat pitch inside a floor
export const SLAB = 0.12;
export const FLOOR_H = FLAT.h + SLAB;   // one storey
export const PLINTH = 0.3;

// Distance from the wall line to the edge of the wrap-around balcony (slim_tower).
export const BALCONY = 0.55;
const CORNER = 1.1;        // corner radius of the balcony
const RAIL_IN = 0.06;      // the rail stands a little inside the edge

// Rectangle with round corners around (0, 0), as a THREE.Path-like outline.
function roundRect(path, w, d, r) {
  const x = w / 2;
  const y = d / 2;
  path.moveTo(-x + r, -y);
  path.lineTo(x - r, -y);
  path.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x, y - r);
  path.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  path.lineTo(-x + r, y);
  path.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(-x, -y + r);
  path.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

// Flat shape on the ground, `height` thick, bottom at y = 0.
function extrude(shape, height) {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 8 });
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

export const roundSlab = (w, d, height, r = CORNER) => extrude(roundRect(new THREE.Shape(), w, d, r), height);

export function roundRing(w, d, height, thickness) {
  const shape = roundRect(new THREE.Shape(), w, d, CORNER);
  shape.holes.push(roundRect(new THREE.Path(), w - 2 * thickness, d - 2 * thickness, CORNER - thickness));
  return extrude(shape, height);
}

// Balcony rail of a corner flat: along the front, round the corner, along the side.
// Drawn for the +x / +z corner; the other corners are the same shape mirrored.
export function cornerRail(cell, height) {
  const outer = cell / 2 + BALCONY - RAIL_IN;
  const inner = outer - 0.035;
  const start = -cell / 2;
  const centre = outer - (CORNER - RAIL_IN);
  const shape = new THREE.Shape();
  shape.moveTo(start, outer);
  shape.lineTo(centre, outer);
  shape.absarc(centre, centre, outer - centre, Math.PI / 2, 0, true);
  shape.lineTo(outer, start);
  shape.lineTo(inner, start);
  shape.lineTo(inner, centre);
  shape.absarc(centre, centre, inner - centre, 0, Math.PI / 2, false);
  shape.lineTo(start, inner);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 8 });
  geometry.rotateX(Math.PI / 2);         // shape y becomes +z (the front)
  geometry.translate(0, height, 0);
  return geometry;
}

// One brick wall picture in greys; the material multiplies it with the building's own wall colour.
let bricks = null;
export function brickTexture() {
  if (bricks) return bricks;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grey = (v) => `rgb(${v},${v},${v})`;
  ctx.fillStyle = grey(170);
  ctx.fillRect(0, 0, size, size);
  const rows = 12;
  const cols = 6;
  const h = size / rows;
  const w = size / cols;
  for (let r = 0; r < rows; r++) {
    for (let i = -1; i < cols; i++) {
      ctx.fillStyle = grey(225 + ((r * 7 + ((i + cols) % cols) * 11) % 4) * 10);
      ctx.fillRect(i * w + (r % 2 ? w / 2 : 0) + 1.5, r * h + 1.5, w - 3, h - 3);
    }
  }
  bricks = new THREE.CanvasTexture(canvas);
  bricks.wrapS = bricks.wrapT = THREE.RepeatWrapping;
  bricks.colorSpace = THREE.SRGBColorSpace;
  bricks.anisotropy = 4;
  return bricks;
}
