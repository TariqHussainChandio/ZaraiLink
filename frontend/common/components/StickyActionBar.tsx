// Bar fixed to the bottom of a screen holding its main action buttons.
import { NavigationContext } from '@react-navigation/native';
import React, { useContext, useEffect, useId, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useComposerInsets } from '../../hooks/useComposerInsets';
import { type Theme, useTheme } from '../../theme';
import { SnackbarFooterContext } from './Snackbar';

export interface StickyActionBarProps {
  /** The figure the action acts on: a QuantityStepper, or a Price with the total. Takes the room the button leaves. */
  leading?: React.ReactNode;
  /** Puts `leading` on its own line above a full-width button, for a button whose label carries a total. */
  stacked?: boolean;
  /** The screen's one primary action: a `Button` at `lg`. Show only the actions this viewer can take at this status. */
  children: React.ReactNode;
}

/** The screen's one primary action, pinned to the bottom with the figure it acts on: `surface`, a top hairline and
 * elevation 1. It clears the gesture area itself on a screen with no tab bar under it. Pass it to ScreenScaffold's
 * `footer`, which lays it out below the scrolling content, so nothing hides behind it. A second, destructive action goes
 * in the content as a quiet button that opens a confirm sheet. */
export function StickyActionBar({ leading, stacked = false, children }: StickyActionBarProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { bottom } = useComposerInsets();

  // While this screen is in front, the snackbar is told how tall the bar is, so it never covers the button.
  const report = useContext(SnackbarFooterContext);
  const navigation = useContext(NavigationContext);
  const id = useId();
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!report) return undefined;
    const show = () => report(id, height);
    const hide = () => report(id, 0);
    if (!navigation || navigation.isFocused()) show();
    const focus = navigation?.addListener('focus', show);
    const blur = navigation?.addListener('blur', hide);
    return () => {
      focus?.();
      blur?.();
      hide();
    };
  }, [report, navigation, id, height]);

  return (
    <View onLayout={event => setHeight(event.nativeEvent.layout.height)} style={[styles.bar, stacked && styles.stacked, { paddingBottom: theme.space[3] + bottom }]}>
      {leading ? <View style={stacked ? styles.above : styles.leading}>{leading}</View> : null}
      <View style={stacked ? styles.stack : leading ? styles.action : styles.alone}>{children}</View>
    </View>
  );
}

// Theme-based styles for the action bar.
function makeStyles({ colors, space, borders, shadows }: Theme) {
  return StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[3],
      paddingHorizontal: space[4],
      paddingTop: space[3],
      backgroundColor: colors.surface,
      borderTopWidth: borders.hairline,
      borderTopColor: colors.line,
      ...shadows.elev1,
    },
    stacked: { flexDirection: 'column', alignItems: 'stretch' },
    above: { alignSelf: 'center' },
    stack: { gap: space[2] },
    leading: { flexShrink: 1, minWidth: 0 },
    action: { flex: 1, minWidth: 0 },
    alone: { flex: 1 },
  });
}
