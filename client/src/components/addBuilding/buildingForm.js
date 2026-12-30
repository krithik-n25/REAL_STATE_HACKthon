import { DEFAULT_ROOMS } from '../flat/defaultRooms.js';
import { typeOf } from '../flat/layoutRooms.js';
import { sceneColors } from '../tower/sceneColors.js';

// Everything the Add Building wizard knows: start values, checks per step and what is sent to the API.
export const STEPS = [
  { id: 'location', title: 'Location' },
  { id: 'size', title: 'Building size' },
  { id: 'look', title: 'Look' },
  { id: 'types', title: 'Flat types' },
  { id: 'plans', title: 'Floor plans' },
  { id: 'review', title: 'Review' },
];
export const LETTERS = ['A', 'B', 'C', 'D'];
export const FACINGS = ['north', 'south', 'east', 'west'];
export const STYLE_CARDS = [
  { id: 'courtyard', title: 'Courtyard', text: 'Plaster, wooden pillars, sloped roof' },
  { id: 'modern_glass', title: 'Modern glass', text: 'Glass walls, thin edges, flat roof' },
  { id: 'brick_classic', title: 'Brick classic', text: 'Brick walls, white windows, chimneys' },
  { id: 'slim_tower', title: 'Slim tower', text: 'Round balconies, crown on top' },
];
export const COLOR_FIELDS = [['primary_color', 'Walls'], ['secondary_color', 'Trims'], ['roof_color', 'Roof']];

// "Fill typical values": carpet / super / base (lakh) / parking (lakh) per BHK.
export const TYPICAL = {
  1: { carpet_area: '520', super_area: '730', base_lakh: '28', parking_lakh: '1.5' },
  2: { carpet_area: '780', super_area: '1090', base_lakh: '45', parking_lakh: '2.5' },
  3: { carpet_area: '1150', super_area: '1600', base_lakh: '68', parking_lakh: '3.5' },
};

// Position defaults follow the seed: 1 = 2BHK north lift · 2 = 2BHK south lift · 3 = 1BHK west · 4 = 3BHK east.
const ROW_DEFAULTS = [
  { bhk: 2, facing: 'north', near_lift: true },
  { bhk: 2, facing: 'south', near_lift: true },
  { bhk: 1, facing: 'west', near_lift: false },
  { bhk: 3, facing: 'east', near_lift: false },
];
export const startRows = () => Array.from({ length: 8 }, (_, i) => (
  { ...ROW_DEFAULTS[i % 4], carpet_area: '', super_area: '', base_lakh: '', parking_lakh: '' }));

export function startBuilding() {
  const c = sceneColors();
  return {
    name: '', locality: '', city: '', state: '', lat: '', lng: '', date: '',
    towerCount: 2, towerNames: [...LETTERS], floors: '8', perFloor: 4, builtFloors: '0', floorRise: '20000', deposit: '60000',
    style: 'courtyard', primary_color: c.wall, secondary_color: c.wood, roof_color: c.roof,
  };
}

// Sizes stay text while typing. file + url = the builder's own plan image (optional).
export const startPlans = () => Object.fromEntries([1, 2, 3].map((bhk) => [bhk, {
  rooms: DEFAULT_ROOMS[bhk].map((r) => ({ name: r.name, length_ft: String(r.length_ft), width_ft: String(r.width_ft) })),
  file: null,
  url: null,
}]));

export const num = (v) => (v === '' || v === null ? NaN : Number(v));
const lakhToRupees = (v) => Math.round(num(v) * 100000);
const isSide = (v) => num(v) >= 1 && num(v) <= 60;
const isRoom = (r) => r.name.trim() !== '' && isSide(r.length_ft) && isSide(r.width_ft);

export const usedBhks = (b, rows) => [...new Set(rows.slice(0, b.perFloor).map((r) => r.bhk))].sort();
export const carpetOf = (b, rows, bhk) => Math.min(...rows.slice(0, b.perFloor).filter((r) => r.bhk === bhk).map((r) => num(r.carpet_area)));
export const cleanRooms = (rooms) => rooms.filter(isRoom)
  .map((r) => ({ name: r.name.trim(), length_ft: num(r.length_ft), width_ft: num(r.width_ft) }));
// RERA carpet area does not include balconies, so they are left out of the total.
export const roomTotal = (rooms) => Math.round(cleanRooms(rooms).filter((r) => typeOf(r.name) !== 'balcony')
  .reduce((sum, r) => sum + r.length_ft * r.width_ft, 0));

// { stepId: { field: message } }
export function validate(b, rows, plans) {
  const location = {};
  if (!b.name.trim()) location.name = 'name is required';
  if (!b.locality.trim()) location.locality = 'locality is required';
  if (!b.city.trim()) location.city = 'city is required';
  if (!(num(b.lat) >= 6 && num(b.lat) <= 37 && num(b.lng) >= 68 && num(b.lng) <= 98)) location.pin = 'Pick the building location on the map';

  const size = {};
  if (!b.date) size.date = 'possession date is required';
  const names = b.towerNames.slice(0, b.towerCount).map((n) => n.trim());
  if (names.some((n) => !n)) size.towers = 'Every tower needs a name';
  else if (names.some((n) => n.includes(','))) size.towers = 'Tower names cannot have commas';
  else if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) size.towers = 'Tower names must be different';
  const floors = num(b.floors);
  const floorsOk = Number.isInteger(floors) && floors >= 1 && floors <= 20;
  if (!floorsOk) size.floors = 'Floors must be 1 to 20';
  const built = num(b.builtFloors);
  if (!Number.isInteger(built) || built < 0 || (floorsOk && built > floors)) size.builtFloors = `Built floors must be 0 to ${floorsOk ? floors : 20}`;
  if (!(num(b.floorRise) >= 0)) size.floorRise = 'Floor rise must be 0 or more';
  if (!(num(b.deposit) >= 0)) size.deposit = 'Deposit must be 0 or more';

  const types = {};
  rows.slice(0, b.perFloor).forEach((r, i) => {
    const carpet = num(r.carpet_area);
    const sup = num(r.super_area);
    if (!(carpet > 0)) types[`r${i}.carpet_area`] = 'Carpet area must be more than 0';
    else if (carpet > sup) types[`r${i}.carpet_area`] = 'Carpet area cannot be more than super area';
    if (!(sup > 0)) types[`r${i}.super_area`] = 'Super area must be more than 0';
    if (!(num(r.base_lakh) > 0)) types[`r${i}.base_lakh`] = 'Price must be more than 0';
    if (!(num(r.parking_lakh) >= 0)) types[`r${i}.parking_lakh`] = 'Parking must be 0 or more';
  });

  const planErrors = {};
  for (const bhk of usedBhks(b, rows)) {
    if (plans[bhk].rooms.length < 2) planErrors[bhk] = 'Add at least 2 rooms';
    else if (!plans[bhk].rooms.every(isRoom)) planErrors[bhk] = 'Each room needs a name, and a length and width of 1 to 60 ft';
  }
  return { location, size, look: {}, types, plans: planErrors, review: {} };
}

// Body of POST /api/projects (CONTRACT 8.2 + 9.3).
export function toProject(b, rows) {
  return {
    name: b.name.trim(),
    location: `${b.locality.trim()}, ${b.city.trim()}`,
    locality: b.locality.trim(),
    city: b.city.trim(),
    state: b.state.trim(),
    lat: num(b.lat),
    lng: num(b.lng),
    possession_date: `${b.date}T00:00:00Z`,
    towers: b.towerNames.slice(0, b.towerCount).map((n) => n.trim()),
    floors_per_tower: num(b.floors),
    units_per_floor: b.perFloor,
    built_floors: num(b.builtFloors),
    floor_rise_per_floor: Math.round(num(b.floorRise)),
    maintenance_deposit: Math.round(num(b.deposit)),
    style: b.style,
    primary_color: b.primary_color,
    secondary_color: b.secondary_color,
    roof_color: b.roof_color,
    unit_types: rows.slice(0, b.perFloor).map((r, i) => ({
      position: i + 1,
      bhk: r.bhk,
      carpet_area: Math.round(num(r.carpet_area)),
      super_area: Math.round(num(r.super_area)),
      base_price: lakhToRupees(r.base_lakh),
      parking_charge: lakhToRupees(r.parking_lakh),
      facing: r.facing,
      near_lift: r.near_lift,
    })),
  };
}

// ---------- live preview: the same flats the backend will create (CONTRACT 8.2), all available ----------
export function previewTowers(b) {
  const towers = [];
  b.towerNames.slice(0, b.towerCount).forEach((n, i) => {
    let name = n.replaceAll(',', '').trim() || LETTERS[i];
    while (towers.includes(name)) name += "'";
    towers.push(name);
  });
  return towers;
}

export function previewUnits(towers, floors, rows) {
  const units = [];
  for (const tower of towers) {
    for (let floor = 0; floor < floors; floor++) {
      rows.forEach((t, i) => units.push({
        id: units.length + 1, tower, floor, position: i + 1, status: 'available',
        unit_no: `${tower}-${floor === 0 ? 'G' : floor}0${i + 1}`, bhk: t.bhk, facing: t.facing,
      }));
    }
  }
  return units;
}
