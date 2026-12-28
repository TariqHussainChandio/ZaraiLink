// The drawings (D29): the geometry of the logo and of the field picture behind empty, failed and finished states. It
// lives with the other tokens so the art changes in one place; the colours come from colors.ts.

/** The Furrow Z, on a 96 unit square. scripts/gen_app_icons.py draws the launcher and splash images from the same
 * numbers: change both together. */
export const logoArt = {
  canvas: 96,
  corner: 24,
  stroke: 11,
  furrow: 'M26 30h44L28 68h44',
  seed: { x: 72, y: 47, radius: 7 },
} as const;

/** A field under a sun with a young plant, on a 176 by 128 canvas. */
export const fieldArt = {
  viewBox: '0 0 176 128',
  ground: { x: 88, y: 84, radiusX: 86, radiusY: 40 },
  sun: { x: 140, y: 30, radius: 13 },
  furrowStroke: 3,
  /** Furrows running towards the reader: the last one is the nearest and darkest. */
  furrows: ['M20 104 Q56 82 100 92', 'M46 116 Q86 96 140 100'],
  nearFurrow: 'M92 120 Q122 110 156 108',
  stemStroke: 4,
  stem: 'M30 84 V64',
  leaves: ['M30 70 C18 70 14 62 15 56 C25 56 30 62 30 70 Z', 'M30 64 C40 64 46 57 46 50 C36 50 30 56 30 64 Z'],
} as const;
