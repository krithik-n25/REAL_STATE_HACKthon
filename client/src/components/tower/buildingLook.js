import { sceneColors } from './sceneColors.js';

export const STYLES = ['courtyard', 'modern_glass', 'brick_classic', 'slim_tower'];

// Height of the roof or crown above the last slab, so labels and the camera leave room for it.
const TOP = { courtyard: 1.7, modern_glass: 1.9, brick_classic: 2.2, slim_tower: 3.4 };

// Style + colours of one building. A preview without them gets the classic Aashray look.
//   wall = primary_color · trim = secondary_color (pillars, glass tint, frames) · roof = roof_color
export function buildingLook(project) {
  const c = sceneColors();
  const style = STYLES.includes(project?.style) ? project.style : 'courtyard';
  return {
    style,
    wall: project?.primary_color || c.wall,
    trim: project?.secondary_color || c.wood,
    roof: project?.roof_color || c.roof,
    top: TOP[style],
  };
}
