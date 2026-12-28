// Custom bottom tab bar used by every role shell.
import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React, { useContext, useEffect, useMemo } from 'react';
import { Pressable, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useInsets } from '../../hooks/useInsets';
import { type Accent, type Theme, useRoleAccent, useTheme } from '../../theme';

/** The tint behind the chosen tab's icon. It always has its background (only its opacity and width change): on Android a
 * view that gains its first background after mount drew square corners (seen on the emulator). */
function TabHighlight({ focused, duration, style }: { focused: boolean; duration: number; style: StyleProp<ViewStyle> }) {
  const shown = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    shown.set(withTiming(focused ? 1 : 0, { duration, reduceMotion: ReduceMotion.System }));
  }, [focused, duration, shown]);
  const grow = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ scaleX: 0.5 + shown.get() / 2 }] }));
  return <Animated.View style={[style, grow]} />;
}

/** Each role's bottom navigation (passed as a bottom-tab navigator's `tabBar`): three to five destinations, the active
 * one in the shell's tint. A tab's `tabBarBadge` shows as the amber dot. `large` (the farmer's shell, D20) draws bigger
 * icons and bolder words in a taller bar, for people who find their way by the picture first. */
export function TabBar({ state, descriptors, navigation, large = false }: BottomTabBarProps & { large?: boolean }) {
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme, accent, large), [theme, accent, large]);
  const insets = useInsets();
  // A custom bar reports its own height. Without this React Navigation assumes its default bar, which is shorter, and
  // whatever sits above the tabs (the snackbar) lands on the screen's action button.
  const reportHeight = useContext(BottomTabBarHeightCallbackContext);

  return (
    <View
      style={[styles.bar, { paddingBottom: insets.bottom }]}
      accessibilityRole="tablist"
      onLayout={event => reportHeight?.(event.nativeEvent.layout.height)}
    >
      {state.routes.map((route, index) => {
        const descriptor = descriptors[route.key];
        if (!descriptor) return null;
        const { options } = descriptor;
        const focused = state.index === index;
        const label = typeof options.tabBarLabel === 'string' ? options.tabBarLabel : (options.title ?? route.name);
        const colour = focused ? accent.ink : theme.colors.ink2;
        // "Crop check" on one shrinking line showed only "Crop" at large text: Android wraps at the space and hides the
        // rest. Words get a line each instead. Urdu keeps its one-line rule (`singleLine`).
        const lines = !theme.singleLine && label.includes(' ') ? 2 : 1;
        // Opens the tab unless it is already open or the press was cancelled.
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={options.tabBarBadge ? `${label}, new` : label}
            testID={options.tabBarButtonTestID}
            // Every tab ripples when pressed (D15); the tab fills its slot, so the ripple is its whole 64 dp cell.
            android_ripple={{ color: theme.colors.ripple }}
            style={styles.tab}
          >
            <View style={styles.pill}>
              <TabHighlight focused={focused} duration={theme.motion.duration.base} style={styles.highlight} />
              {options.tabBarIcon?.({ focused, color: colour, size: large ? theme.size.iconLg : theme.size.iconMd })}
              {options.tabBarBadge ? <View style={styles.dot} /> : null}
            </View>
            {/* Five tabs at a large font scale do not fit "Moderation" whole; the label shrinks a little to fit instead of
                being cut to "Moderat..". TalkBack reads the full label either way. */}
            <Text style={[styles.label, lines > 1 && styles.stacked, { color: colour }]} numberOfLines={lines} adjustsFontSizeToFit minimumFontScale={0.75}>
              {theme.fitText(label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Theme-based styles for the tab bar (normal or large).
function makeStyles({ colors, space, size, radius, borders, components, typography, fontWeight }: Theme, accent: Accent, large: boolean) {
  return StyleSheet.create({
    bar: { flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: borders.hairline, borderTopColor: colors.line },
    tab: { flex: 1, minHeight: large ? size.tabBar + space[4] : size.tabBar, alignItems: 'center', justifyContent: 'flex-start', gap: space[1], paddingVertical: space[2], paddingHorizontal: space[1] },
    pill: {
      width: large ? components.tab.pill.width + space[2] : components.tab.pill.width,
      height: large ? components.tab.pill.height + space[3] : components.tab.pill.height,
      alignItems: 'center',
      justifyContent: 'center',
    },
    highlight: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: radius.pill, backgroundColor: accent.soft },
    dot: {
      position: 'absolute',
      top: 0,
      right: space[2],
      width: size.dot,
      height: size.dot,
      borderRadius: radius.pill,
      // The amber alone is 2:1 on the surface; the ring gives the only visual "new" cue its 3:1 edge (WCAG 1.4.11).
      backgroundColor: colors.module.notifications,
      borderWidth: borders.selected,
      borderColor: colors.module.notificationsInk,
    },
    label: large ? { ...typography.bodyStrong } : { ...typography.caption, fontWeight: fontWeight.semibold },
    stacked: { textAlign: 'center' },
  });
}
