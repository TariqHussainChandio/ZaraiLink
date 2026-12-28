// The picture at the top of an empty, failed or finished state: a field under a sun, with the state's icon over it.
import type { LucideIcon } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { type Theme, useRoleAccent, useTheme } from '../../theme';
import { fieldArt } from '../../theme/artwork';

/** empty: nothing here yet; error: something could not be done; success: it was. */
export type StateTone = 'empty' | 'error' | 'success';

/** Decorative: the title under it says what happened. The sun and ground change with the tone; the icon says what the
 * list or action was. */
export function StateArt({ icon: Icon, tone = 'empty' }: { icon: LucideIcon; tone?: StateTone }) {
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { colors, size } = theme;
  const look = {
    empty: { ground: accent.soft, sun: colors.gold, icon: accent.ink },
    error: { ground: colors.status.danger.soft, sun: colors.art.red, icon: colors.status.danger.ink },
    success: { ground: colors.goldSoft, sun: colors.gold, icon: colors.status.success.ink },
  }[tone];

  return (
    <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size.artWidth} height={size.artHeight} viewBox={fieldArt.viewBox}>
        <Ellipse
          cx={fieldArt.ground.x}
          cy={fieldArt.ground.y}
          rx={fieldArt.ground.radiusX}
          ry={fieldArt.ground.radiusY}
          fill={look.ground}
        />
        <Circle cx={fieldArt.sun.x} cy={fieldArt.sun.y} r={fieldArt.sun.radius} fill={look.sun} />
        {fieldArt.furrows.map(d => (
          <Path key={d} d={d} stroke={colors.art.wood} strokeWidth={fieldArt.furrowStroke} strokeLinecap="round" fill="none" />
        ))}
        <Path d={fieldArt.nearFurrow} stroke={colors.art.woodDark} strokeWidth={fieldArt.furrowStroke} strokeLinecap="round" fill="none" />
        <Path d={fieldArt.stem} stroke={colors.art.leaf} strokeWidth={fieldArt.stemStroke} strokeLinecap="round" fill="none" />
        {fieldArt.leaves.map(d => (
          <Path key={d} d={d} fill={colors.art.leaf} />
        ))}
      </Svg>
      <View style={styles.disc}>
        <Icon color={look.icon} size={size.iconLg} />
      </View>
    </View>
  );
}

// Theme-based styles for the picture and the disc its icon sits on.
function makeStyles({ colors, size, radius, shadows }: Theme) {
  return StyleSheet.create({
    art: { width: size.artWidth, height: size.artHeight, alignItems: 'center', justifyContent: 'center' },
    disc: {
      position: 'absolute',
      width: size.iconDisc,
      height: size.iconDisc,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.card,
    },
  });
}
