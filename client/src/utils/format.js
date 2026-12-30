// Money is integer rupees. Dates are ISO UTC strings ending in "Z".

export function formatRupees(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '–';
  return '₹' + Math.round(Number(n)).toLocaleString('en-IN');
}

export function formatLakh(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '–';
  const v = Number(n);
  if (v >= 10000000) return `₹${trim(v / 10000000)} Cr`;
  if (v >= 100000) return `₹${trim(v / 100000)} L`;
  return formatRupees(v);
}

function trim(x) {
  return (Math.round(x * 10) / 10).toString();
}

export function formatDate(iso) {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// With the time, in the reader's own time zone.
export function formatDateTime(iso) {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function floorLabel(floor) {
  if (floor === 0) return 'Ground floor';
  return `${ordinal(floor)} floor`;
}

export function capitalize(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

export const STATUS_LABEL = {
  available: 'Available',
  on_hold: 'On hold',
  booked: 'Booked',
  under_construction: 'Under construction',
};

// Floors below built_floors are ready (floor 0 counts as the first one).
export const isUnbuilt = (unit, builtFloors) => Number.isInteger(builtFloors) && unit.floor >= builtFloors;

// The status people see. A free flat on an unbuilt floor is "under construction";
// a held or booked flat keeps its own status. So every flat is counted exactly once.
export const shownStatus = (unit, builtFloors) =>
  (unit.status === 'available' && isUnbuilt(unit, builtFloors) ? 'under_construction' : unit.status);
