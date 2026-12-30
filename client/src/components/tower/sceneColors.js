// Reads colours from theme.css ONCE (three.js materials need real colour values, not var()).
// Fallbacks are the same hex values as theme.css, used only if a variable is missing.
const FALLBACK = {
  '--status-available': '#6DBE8C',
  '--status-hold': '#E9A25F',
  '--status-booked': '#D9695F',
  '--glow': '#FFD9A8',
  '--accent': '#F6C28B',
  '--accent-deep': '#E9A25F',
  '--bg': '#FFFFFF',
  '--bg-soft': '#F3F1EE',
  '--text': '#141414',
  '--scene-wall': '#F4EBDD',
  '--scene-wood': '#6B3A26',
  '--scene-wood-light': '#A0643F',
  '--scene-roof': '#A9533A',
  '--scene-floor-tile': '#9A4A34',
  '--scene-grass': '#7E9B5B',
  '--scene-leaf': '#4F7A3A',
  '--scene-ground': '#E8DCCB',
  '--scene-wood-floor': '#C89B6D',
  '--scene-tile-floor': '#E9E3DA',
  '--scene-fabric': '#E6D3BC',
  '--scene-dark': '#2B2522',
  '--scene-glass': '#CFE3E8',
  '--scene-water': '#8FC3CF',
};

let cache = null;

export function sceneColors() {
  if (cache) return cache;
  const style = typeof window !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const read = (name) => {
    const v = style ? style.getPropertyValue(name).trim() : '';
    return /^#|^rgb/.test(v) ? v : FALLBACK[name];
  };
  cache = {
    available: read('--status-available'),
    on_hold: read('--status-hold'),
    booked: read('--status-booked'),
    glow: read('--glow'),
    accent: read('--accent'),
    accentDeep: read('--accent-deep'),
    white: read('--bg'),
    soft: read('--bg-soft'),
    text: read('--text'),
    wall: read('--scene-wall'),
    wood: read('--scene-wood'),
    woodLight: read('--scene-wood-light'),
    roof: read('--scene-roof'),
    floorTile: read('--scene-floor-tile'),
    grass: read('--scene-grass'),
    leaf: read('--scene-leaf'),
    ground: read('--scene-ground'),
    woodFloor: read('--scene-wood-floor'),
    tileFloor: read('--scene-tile-floor'),
    fabric: read('--scene-fabric'),
    dark: read('--scene-dark'),
    glass: read('--scene-glass'),
    water: read('--scene-water'),
  };
  return cache;
}
