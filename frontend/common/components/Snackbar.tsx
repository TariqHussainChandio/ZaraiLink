// The app's one feedback bar: what happened, with an optional action (like Undo), shown above the tab bar.
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { CircleAlert, CircleCheck, CircleX, type LucideIcon, X } from 'lucide-react-native';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useCommonText } from '../../config/commonText';
import { NoTabBarContext } from '../../hooks/useComposerInsets';
import { useInsets } from '../../hooks/useInsets';
import { type Theme, useTheme } from '../../theme';

/** What kind of news it is: the icon says it, and a failure is also drawn on the danger fill. */
export type SnackbarTone = 'success' | 'info' | 'error';

const TONE_ICON: Record<SnackbarTone, LucideIcon> = { success: CircleCheck, info: CircleAlert, error: CircleX };

export interface SnackbarAction {
  label: string;
  onPress: () => void;
}

export interface SnackbarProps {
  /** What just happened, in the action's past tense: "Listing published", "Request sent to Dr Ali". */
  message: string;
  /** One follow-up: "View", "Undo". */
  action?: SnackbarAction;
  tone?: SnackbarTone;
  /** Adds a close button. */
  onDismiss?: () => void;
}

/** Confirms what just happened, with one follow-up. `ink` ground with `surface` text; the action is bold and underlined,
 * so it needs no colour of its own. It replaces the blocking success Alert: an Alert is only for a real decision. */
export function Snackbar({ message, action, tone, onDismiss }: SnackbarProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useCommonText();
  const failed = tone === 'error';
  const Icon = tone ? TONE_ICON[tone] : null;
  const ink = failed ? theme.colors.onAccent : theme.colors.surface;

  return (
    // Announced politely: it is news, not an interruption. A failure is an alert.
    <View
      style={[styles.snackbar, failed && styles.failed]}
      accessibilityLiveRegion="polite"
      accessibilityRole={failed ? 'alert' : 'summary'}
    >
      {Icon ? <Icon color={ink} size={theme.size.iconMd} /> : null}
      <Text style={[styles.message, failed && styles.onFailed]}>{message}</Text>
      {action ? (
        <Pressable
          style={styles.action}
          onPress={action.onPress}
          android_ripple={{ color: theme.colors.rippleOnFill }}
          accessibilityRole="button"
          accessibilityLabel={action.label}
        >
          <Text style={[styles.actionLabel, failed && styles.onFailed]}>{theme.fitText(action.label)}</Text>
        </Pressable>
      ) : null}
      {onDismiss ? (
        <Pressable
          style={styles.action}
          onPress={onDismiss}
          android_ripple={{ color: theme.colors.rippleOnFill }}
          accessibilityRole="button"
          accessibilityLabel={t('toast.dismiss')}
        >
          <X color={ink} size={theme.size.iconButton} />
        </Pressable>
      ) : null}
    </View>
  );
}

interface SnackbarApi {
  /** Shows a message, replacing the one on screen. Stays 6 s, longer with an action. Pass 'error' for a failure: without
   * it the message reads as ordinary news. */
  show: (message: string, action?: SnackbarAction, tone?: SnackbarTone) => void;
  dismiss: () => void;
}

/** What the provider holds: `show` also takes how far up the caller's own bottom bar reaches. */
interface SnackbarHost {
  showAbove: (clearance: number, message: string, action?: SnackbarAction, tone?: SnackbarTone) => void;
  dismiss: () => void;
}

interface Shown {
  message: string;
  action?: SnackbarAction;
  tone?: SnackbarTone;
  id: number;
  /** How far up the screen's own bottom bar (the tab bar, gesture area included) reaches; 0 when it has none. */
  clearance: number;
}

const SnackbarContext = createContext<SnackbarHost | null>(null);

/** How an action bar at the bottom of the screen in front tells the snackbar how tall it is, so the message sits above
 * the button instead of over it. Null without a provider (an action bar rendered alone in a test). */
export const SnackbarFooterContext = createContext<((id: string, height: number) => void) | null>(null);

/** Mounted once, near the root (App.tsx), above navigation: it draws the one snackbar over whatever screen is open. */
export function SnackbarProvider({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const insets = useInsets();
  const [shown, setShown] = useState<Shown | null>(null);
  const lastId = useRef(0);
  // The action bars in front, by id, with their heights (the gesture area included where they clear it).
  const [footers, setFooters] = useState<Record<string, number>>({});
  const setFooter = useCallback((id: string, height: number) => {
    setFooters(current => {
      if ((current[id] ?? 0) === height) return current;
      const next = { ...current, [id]: height };
      if (!height) delete next[id];
      return next;
    });
  }, []);
  const footer = Math.max(0, ...Object.values(footers));
  // Above the tab bar and the action bar; with neither, above the gesture area.
  const lift = (clearance: number) => (clearance + footer > 0 ? clearance + footer : insets.bottom);

  // Hides the snackbar.
  const dismiss = useCallback(() => setShown(null), []);
  // Shows a message with an optional action at the given distance from the bottom.
  const showAbove = useCallback((clearance: number, message: string, action?: SnackbarAction, tone?: SnackbarTone) => {
    lastId.current += 1;
    setShown({ id: lastId.current, message, action, tone, clearance });
    // TalkBack does not reliably read a view that appears outside the focused screen, so the message is also announced.
    AccessibilityInfo.announceForAccessibility(message);
  }, []);

  const id = shown?.id;
  const hasAction = shown?.action !== undefined;
  const { duration } = theme.components.snackbar;
  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(() => setShown(null), hasAction ? duration.withAction : duration.message);
    return () => clearTimeout(timer);
  }, [id, hasAction, duration]);

  const host = useMemo(() => ({ showAbove, dismiss }), [showAbove, dismiss]);
  const action = shown?.action;

  return (
    <SnackbarContext.Provider value={host}>
      <SnackbarFooterContext.Provider value={setFooter}>{children}</SnackbarFooterContext.Provider>
      {shown ? (
        // box-none: only the snackbar itself takes touches; the screen under the rest of the overlay stays usable.
        <View style={styles.overlay} pointerEvents="box-none">
          <View style={[styles.slot, { paddingBottom: lift(shown.clearance) }]} pointerEvents="box-none">
            {/* Keyed, so each new message rises in; a phone set to remove animations shows it in place. */}
            <Animated.View key={shown.id} style={styles.rise} entering={FadeInDown.duration(theme.motion.duration.base)} pointerEvents="box-none">
            <Snackbar
              message={shown.message}
              tone={shown.tone}
              onDismiss={dismiss}
              action={
                action
                  ? {
                      label: action.label,
                      onPress: () => {
                        action.onPress();
                        dismiss();
                      },
                    }
                  : undefined
              }
            />
            </Animated.View>
          </View>
        </View>
      ) : null}
    </SnackbarContext.Provider>
  );
}

/** `show("Listing published", { label: "View", onPress })` from a screen or a mutation's `onSuccess`. The snackbar sits
 * above the tab bar when the calling screen is inside one, and above the gesture area when it is not. */
export function useSnackbar(): SnackbarApi {
  const host = useContext(SnackbarContext);
  const reported = useContext(BottomTabBarHeightContext) ?? 0;
  const noTabBar = useContext(NoTabBarContext);
  const tabBarHeight = noTabBar ? 0 : reported;
  if (!host) throw new Error('useSnackbar needs a SnackbarProvider above it (App.tsx mounts one)');
  const { showAbove, dismiss } = host;
  return useMemo(
    () => ({
      show: (message: string, action?: SnackbarAction, tone?: SnackbarTone) => showAbove(tabBarHeight, message, action, tone),
      dismiss,
    }),
    [showAbove, dismiss, tabBarHeight],
  );
}

// Theme-based styles for the snackbar.
function makeStyles({ colors, components, size, shadows, typography, space }: Theme) {
  const { snackbar } = components;
  return StyleSheet.create({
    overlay: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
    slot: { paddingHorizontal: snackbar.margin, paddingTop: space[2], alignItems: 'center' },
    rise: { alignSelf: 'stretch', alignItems: 'center' },
    failed: { backgroundColor: colors.status.danger.fill },
    onFailed: { color: colors.onAccent },
    snackbar: {
      flexDirection: 'row',
      alignItems: 'center',
      width: '100%',
      maxWidth: size.contentMax,
      gap: snackbar.gap,
      minHeight: snackbar.minHeight,
      paddingLeft: snackbar.paddingLeft,
      paddingRight: snackbar.paddingRight,
      marginBottom: snackbar.margin,
      backgroundColor: colors.ink,
      borderRadius: snackbar.radius,
      ...shadows.elev2,
    },
    message: { ...typography.body, flex: 1, color: colors.surface, paddingVertical: space[2] },
    action: { minHeight: size.touchMin, minWidth: size.touchMin, paddingHorizontal: space[3], alignItems: 'center', justifyContent: 'center' },
    actionLabel: { ...typography.label, color: colors.surface, textDecorationLine: 'underline' },
  });
}
