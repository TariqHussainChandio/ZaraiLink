// Fixed sizes and spacing for each shared component (button, input, chip, card, and so on).
import { size } from './dimensions';
import { radius, space } from './spacing';

// Component recipes (D15, D29): the measurements each shared component is built from, in one place, so a component
// never picks its own number.
export const components = {
  screen: { margin: space[4], sectionGap: space[6], headingGap: space[3] },
  button: {
    height: { lg: size.buttonLg, md: size.buttonMd, sm: size.buttonSm },
    paddingX: { lg: space[6], md: space[4], sm: space[3] },
    // Only felt when a label wraps: the height is a minimum, and two lines of text touched the border without it.
    paddingY: space[1],
    gap: space[2],
    radius: radius.sm,
  },
  input: { height: size.input, paddingX: space[3], gap: space[2], radius: radius.sm },
  chip: { height: size.chip, paddingX: space[4], gap: space[1], radius: radius.pill },
  /** A two-column grid laid out by wrapping, for lists too short to need recycling. */
  grid: { half: '50%' },
  card: { padding: space[4], paddingCompact: space[3], gap: space[3], radius: radius.md },
  row: { minHeight: size.row, paddingX: space[4], paddingY: space[3], gap: space[3] },
  badge: { paddingX: space[2], paddingY: 2, gap: space[1], radius: radius.pill },
  // A popup form stops at 90% of the room left, so a long one never pushes its footer off a small phone.
  sheet: { radius: radius.lg, padding: space[4], margin: space[4], maxHeight: '90%' },
  /** A price (D20): "Rs" is drawn at this share of the figure's size. */
  price: { currencyScale: 0.6 },
  /** A snackbar floats above the tab bar, which is `gap` above the content's bottom edge. It stays 6 s, longer with an
   * action to read and reach. */
  snackbar: {
    minHeight: size.input,
    paddingLeft: space[4],
    paddingRight: space[1],
    gap: space[2],
    margin: space[4],
    radius: radius.sm,
    duration: { message: 6000, withAction: 10000 },
  },
  banner: { padding: space[4], gap: space[3], radius: radius.md },
  /** A dropdown opens at the field it belongs to (D19), `gap` from it, never closer than `margin` to the screen's edge;
   * its list grows to `maxHeight` and then scrolls; a search box appears above `searchFrom` options. */
  dropdown: { gap: space[1], margin: space[2], radius: radius.sm, padding: space[1], maxHeight: size.sheetListMax, searchFrom: 9 },
  /** The admin's menu (D19; a dropdown card under the Menu bar since D20). */
  menu: { padding: space[4], groupGap: space[1] },
  tab: { pill: { width: 56, height: 30 } },
  /** How far a hit area is extended around a control smaller than touchMin. */
  hitSlop: (controlSize: number) => Math.max(0, Math.ceil((size.touchMin - controlSize) / 2)),
} as const;
