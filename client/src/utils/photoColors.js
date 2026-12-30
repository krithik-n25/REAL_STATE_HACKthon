// The 3 main colours of a photo, found in the browser: shrink to 64×64, group similar pixels, take the biggest groups.
// Nothing is sent anywhere and no AI is used.
const SIZE = 64;
const SKIP_TOP = 0.15;          // mostly sky
const SKIP_SIDE = 0.12;
const DIFFERENT = 70;           // how far apart two colours must be to count as two

const hex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const brightness = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('This photo cannot be opened'));
    image.src = url;
  });
}

// pixels = RGBA bytes of a 64×64 picture → [[r, g, b], ...] biggest group first, at most 3
export function mainColors(pixels) {
  const groups = new Map();
  for (let y = Math.floor(SIZE * SKIP_TOP); y < SIZE; y++) {
    for (let x = Math.floor(SIZE * SKIP_SIDE); x < SIZE * (1 - SKIP_SIDE); x++) {
      const i = (y * SIZE + x) * 4;
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      const key = `${r >> 5},${g >> 5},${b >> 5}`;       // 8 steps per channel
      const group = groups.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      group.n += 1; group.r += r; group.g += g; group.b += b;
      groups.set(key, group);
    }
  }
  const sorted = [...groups.values()].sort((a, b) => b.n - a.n).map(({ n, r, g, b }) => [r / n, g / n, b / n]);
  const picked = [];
  for (const color of sorted) {
    if (picked.length < 3 && picked.every((p) => distance(p, color) >= DIFFERENT)) picked.push(color);
  }
  return picked;
}

// url of the chosen photo → { primary_color, secondary_color, roof_color }.
// Walls = the most common colour, roof = the darker of the other two. A plain photo can give fewer than 3.
export async function photoColors(url) {
  const image = await loadImage(url);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, SIZE, SIZE);
  const [wall, ...others] = mainColors(ctx.getImageData(0, 0, SIZE, SIZE).data);
  const [roof, trim] = others.sort((a, b) => brightness(a) - brightness(b));
  const found = { primary_color: wall, roof_color: roof, secondary_color: trim };
  return Object.fromEntries(Object.entries(found).filter(([, color]) => color).map(([key, color]) => [key, hex(color)]));
}
