// Icons that point along the reading direction, mirrored when the app runs right to left (D21).
import { ArrowLeft, ChevronLeft, ChevronRight, type LucideIcon, type LucideProps } from 'lucide-react-native';
import React from 'react';
import { I18nManager, StyleSheet } from 'react-native';

// React Native mirrors layout in right-to-left on its own, but not the drawing inside an icon, so an arrow that means
// "back" or "next" would still point the English way. The direction is fixed for the app's whole run (it changes only
// with a restart), so reading I18nManager at render is enough.
function mirrored(Icon: LucideIcon, name: string): LucideIcon {
  // Draws the icon, flipped left to right when the layout runs right to left.
  const Mirrored = ({ style, ...props }: LucideProps) => <Icon {...props} style={I18nManager.isRTL ? [style, styles.flip] : style} />;
  Mirrored.displayName = name;
  return Mirrored as unknown as LucideIcon;
}

const styles = StyleSheet.create({ flip: { transform: [{ scaleX: -1 }] } });

/** "Back": points left in English, right in Urdu. */
export const BackIcon = mirrored(ArrowLeft, 'BackIcon');
/** "Previous" in a sequence (photos). */
export const PreviousIcon = mirrored(ChevronLeft, 'PreviousIcon');
/** "Next" in a sequence, or "opens" at the end of a row. */
export const NextIcon = mirrored(ChevronRight, 'NextIcon');
