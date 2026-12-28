// Standard screen frame: background, margins, safe areas, scrolling and an optional footer.
import React, { useMemo } from 'react';
import { KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useComposerInsets } from '../../hooks/useComposerInsets';
import { useInsets } from '../../hooks/useInsets';
import { type Theme, useRoleAccent, useTheme } from '../../theme';

export interface ScreenScaffoldProps {
  children: React.ReactNode;
  /** Stays under the app bar while a scrolling body moves beneath it (a home screen's search box). */
  header?: React.ReactNode;
  /** Scroll the content (default). Turn off for a screen whose body is a list that scrolls itself (FlashList). */
  scroll?: boolean;
  /** A StickyActionBar, laid out below the content so nothing scrolls behind it; it stays above the keyboard. */
  footer?: React.ReactNode;
  /** Adds pull-to-refresh to a scrolling screen. */
  onRefresh?: () => void;
  refreshing?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** Centres the content in the height of the screen while it is shorter than the screen (a form card, D20); a longer
   * one scrolls from the top as usual. */
  centred?: boolean;
  /** For a screen with no app bar: keeps the whole body below the status bar, also once it scrolls. */
  clearStatusBar?: boolean;
  testID?: string;
}

/** The frame of a screen: `ground` behind everything (never `surface`), the screen margin and the gap between sections,
 * safe areas, and a body that scrolls clear of the keyboard and keeps taps on buttons while a field is focused
 * (`keyboardShouldPersistTaps="handled"`). On a tablet the content is a centred column of at most `contentMax`. */
export function ScreenScaffold({ children, header, scroll = true, footer, onRefresh, refreshing = false, contentStyle, centred = false, clearStatusBar = false, testID }: ScreenScaffoldProps) {
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const insets = useInsets();
  const composer = useComposerInsets();

  // Content clears the gesture area itself when no tab bar and no footer does it for it.
  const bottomClearance = footer ? 0 : composer.bottom;
  const sides = { paddingLeft: Math.max(insets.left, theme.components.screen.margin), paddingRight: Math.max(insets.right, theme.components.screen.margin) };

  return (
    <View style={[styles.screen, clearStatusBar && { paddingTop: insets.top }]} testID={testID}>
      {/* The offset is for an app bar above the screen. A screen without one (clearStatusBar) starts at the window's top,
          and the offset would leave that much empty space above the keyboard, hiding the fields under it. */}
      <KeyboardAvoidingView behavior="padding" style={styles.fill} keyboardVerticalOffset={clearStatusBar ? 0 : composer.keyboardOffset}>
        {header ? <View style={[styles.header, sides]}>{header}</View> : null}
        {scroll ? (
          <ScrollView
            testID={testID ? `${testID}-scroll` : undefined}
            style={styles.fill}
            contentContainerStyle={[styles.scrollContent, header ? styles.underHeader : null, sides, { paddingBottom: theme.components.screen.sectionGap * 2 + bottomClearance }]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  colors={[accent.mark]}
                  progressBackgroundColor={theme.colors.surface}
                />
              ) : undefined
            }
          >
            <View style={[styles.column, centred && styles.centredColumn, contentStyle]}>{children}</View>
          </ScrollView>
        ) : (
          <View style={[styles.fill, styles.centre, sides, styles.listTop, { paddingBottom: bottomClearance }]}>
            <View style={[styles.fillColumn, contentStyle]}>{children}</View>
          </View>
        )}
        {footer}
      </KeyboardAvoidingView>
    </View>
  );
}

// Theme-based styles for the screen frame.
function makeStyles({ colors, components, size }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.ground },
    fill: { flex: 1 },
    // The space below is the header's own, so scrolled content never runs up against what is pinned there.
    header: { alignItems: 'center', paddingVertical: components.screen.margin },
    underHeader: { paddingTop: components.screen.margin },
    centre: { alignItems: 'center' },
    // A screen whose list scrolls itself (the market grid) starts a little below the bar too.
    listTop: { paddingTop: components.screen.margin },
    // D20: a full section gap under the app bar, so the body does not crowd the bar.
    scrollContent: { flexGrow: 1, alignItems: 'center', paddingTop: components.screen.sectionGap },
    // The centred column of a tablet; on a phone it is simply the width of the screen.
    column: { width: '100%', maxWidth: size.contentMax, gap: components.screen.sectionGap },
    centredColumn: { flexGrow: 1, justifyContent: 'center' },
    fillColumn: { flex: 1, width: '100%', maxWidth: size.contentMax },
  });
}
