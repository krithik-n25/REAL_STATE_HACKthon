import { capitalize, floorLabel, formatLakh } from './format.js';

// SearchFilters → short words: ["3 BHK", "under ₹90 L"]. Same text for the filter panel and the AI chat.
export function filterWords(f) {
  if (!f) return [];
  const out = [];
  if (f.bhk) out.push(`${f.bhk} BHK`);
  if (f.min_price != null) out.push(`from ${formatLakh(f.min_price)}`);
  if (f.max_price != null) out.push(`under ${formatLakh(f.max_price)}`);
  if (f.floor_min != null && f.floor_min === f.floor_max) out.push(floorLabel(f.floor_min));
  else {
    if (f.floor_min != null) out.push(`${floorLabel(f.floor_min)} and up`);
    if (f.floor_max != null) out.push(`up to ${floorLabel(f.floor_max).toLowerCase()}`);
  }
  if (f.facing) out.push(`${capitalize(f.facing)} facing`);
  if (f.senior_friendly) out.push('Senior friendly');
  return out;
}

// "12 flats match · 3 BHK · under ₹90 L"
export const matchLine = (count, filters) => [`${count} ${count === 1 ? 'flat matches' : 'flats match'}`, ...filterWords(filters)].join(' · ');
