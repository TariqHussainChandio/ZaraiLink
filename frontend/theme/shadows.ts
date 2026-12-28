// Elevation tokens: the shadows for things that float above content (bars, sheets, menus).
import type { ViewStyle } from 'react-native';

// Depth (D29). Cards and list groups lift softly off the ground; bars, menus and sheets that float over content use the
// stronger levels. Android draws `elevation`; the shadow* keys are its iOS/web equivalent.
type Shadow = Pick<ViewStyle, 'shadowColor' | 'shadowOffset' | 'shadowOpacity' | 'shadowRadius' | 'elevation'>;

// Builds one shadow level with matching Android elevation and iOS/web shadow values.
function elevation(level: number, offsetY: number, radius: number, opacity: number): Shadow {
  return {
    shadowColor: '#171A10',
    shadowOffset: { width: 0, height: offsetY },
    shadowOpacity: opacity,
    shadowRadius: radius,
    elevation: level,
  };
}

// The elevation levels components use, from none up to floating sheets.
export const shadows = {
  none: {} as Shadow,
  /** Sticky bottom action bar; an app bar with content scrolled under it. */
  elev1: elevation(2, 1, 3, 0.14),
  /** Snackbars and menus. */
  elev2: elevation(6, 4, 14, 0.16),
  /** Bottom sheets and dialogs over the scrim. */
  elev3: elevation(12, -6, 28, 0.2),
  /** A card resting on the ground: a soft CSS box shadow, which React Native draws on Android under the New
   * Architecture. */
  card: { boxShadow: '0px 5px 14px -9px rgba(23, 26, 16, 0.28)' } as Pick<ViewStyle, 'boxShadow'>,
} as const;
