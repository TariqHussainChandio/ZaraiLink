// The photo being checked, with a line passing over it while the app works (U7). Still when less motion is asked for.
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Photo } from '../../common/components';
import { useTheme, type Theme } from '../../theme';

// One pass of the line takes this many of the theme's slow steps.
const PASS_STEPS = 6;

export function ScanningPhoto({ uri, label }: { uri: string; label: string }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const travel = theme.size.photoHero;
  const position = useSharedValue(0);

  useEffect(() => {
    position.set(
      withRepeat(withTiming(1, { duration: theme.motion.duration.slow * PASS_STEPS }), -1, true, undefined, ReduceMotion.System),
    );
  }, [position, theme]);

  const line = useAnimatedStyle(() => ({ transform: [{ translateY: position.get() * travel }] }));

  return (
    <View style={styles.frame} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Photo uri={uri} style={styles.photo} accessible={false} importantForAccessibility="no" />
      <Animated.View style={[styles.line, line]} />
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, size, radius, borders }: Theme) {
  return StyleSheet.create({
    frame: { height: size.photoHero, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceSunken },
    photo: { width: '100%', height: size.photoHero },
    line: { position: 'absolute', top: 0, start: 0, end: 0, height: borders.band, backgroundColor: colors.gold },
  });
}
