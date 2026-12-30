// Typical rooms per BHK (feet) – same lists as server/app/default_floor_plans.py.
// Used only while a building has no floor plan from the builder.
const room = (name, length_ft, width_ft) => ({ name, length_ft, width_ft });

export const DEFAULT_ROOMS = {
  1: [
    room('Living', 14, 12), room('Dining', 8, 7), room('Kitchen', 9, 8), room('Bedroom 1', 12, 11),
    room('Bath 1', 7, 5), room('Balcony', 8, 4),
  ],
  2: [
    room('Living', 16, 12), room('Dining', 10, 8), room('Kitchen', 10, 8), room('Bedroom 1', 12, 11),
    room('Bedroom 2', 11, 10), room('Bath 1', 7, 5), room('Bath 2', 7, 5), room('Utility', 6, 5), room('Balcony', 10, 4),
  ],
  3: [
    room('Living', 18, 14), room('Dining', 12, 10), room('Kitchen', 11, 9), room('Bedroom 1', 14, 12),
    room('Bedroom 2', 12, 11), room('Bedroom 3', 12, 10), room('Bath 1', 8, 5), room('Bath 2', 7, 5),
    room('Bath 3', 7, 5), room('Utility', 7, 5), room('Balcony', 12, 5),
  ],
};
