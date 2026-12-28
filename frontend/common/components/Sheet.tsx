// Popup card with a title, scrolling body and footer, growing over a dimmed screen from where it was opened.
import { X } from 'lucide-react-native';
import React, { useLayoutEffect, useMemo } from 'react';
import {
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  type ModalProps,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { lastTouch } from '../../hooks/lastTouch';
import { useInsets } from '../../hooks/useInsets';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { type Theme, useTheme } from '../../theme';
import { useCommonText } from '../../config/commonText';
import { IconButton } from './TopAppBar';

// How small the card is as it leaves the tapped spot.
const START_SCALE = 0.2;

export interface SheetProps extends Pick<ModalProps, 'visible'> {
  onClose: () => void;
  /** Names the dialog; with a title the sheet is announced as a dialog with that name. Optional in the type while screens
   * migrate; every sheet should have one. */
  title?: string;
  children: React.ReactNode;
  /** A sticky action row (a primary Button, or Cancel and Save), kept above the keyboard and the gesture inset however
   * long the body is. */
  footer?: React.ReactNode;
  /** Scroll the body (default). Turn off for a body that scrolls itself, such as a list: a list inside a scroll view
   * loses its virtualisation. */
  scroll?: boolean;
}

/** A popup for a task that belongs to the screen behind it: filters, a reason, recording stock, a confirmation. It grows
 * from the spot that was tapped to the middle of the screen, over the scrim with elevation 3. The body scrolls and the card
 * stops at 90% of the space left by the system bars and the keyboard, so a long form never pushes its footer off a small
 * phone. System back, the backdrop and the close button dismiss it. With reduced motion on it appears without moving. */
export function Sheet({ visible, onClose, title, children, footer, scroll = true }: SheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useCommonText();
  const insets = useInsets();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(1);
  // Where the card starts, measured from the middle of the window, where it comes to rest.
  const from = useSharedValue({ x: 0, y: 0 });
  const grown = useAnimatedStyle(() => {
    const left = 1 - progress.get();
    return {
      transform: [
        { translateX: from.get().x * left },
        { translateY: from.get().y * left },
        { scale: 1 - (1 - START_SCALE) * left },
      ],
    };
  });
  const { base } = theme.motion.duration;

  // Before the first frame, so the card is never seen at rest and then jumping back to the tapped spot.
  useLayoutEffect(() => {
    if (!visible || reduceMotion) {
      progress.set(1);
      return;
    }
    const touch = lastTouch();
    // Read here, not watched: turning the phone must not replay the opening.
    const window = Dimensions.get('window');
    from.set(touch ? { x: touch.x - window.width / 2, y: touch.y - window.height / 2 } : { x: 0, y: 0 });
    progress.set(0);
    progress.set(withTiming(1, { duration: base, reduceMotion: ReduceMotion.System }));
  }, [visible, reduceMotion, progress, from, base]);

  const margin = theme.components.sheet.margin;
  const clear = {
    paddingTop: insets.top + margin,
    paddingBottom: insets.bottom + margin,
    paddingLeft: insets.left + margin,
    paddingRight: insets.right + margin,
  };

  return (
    <Modal
      // The fade is the closing animation too; the growth from the tapped spot is added on the card below.
      animationType={reduceMotion ? 'none' : 'fade'}
      transparent
      visible={visible}
      onRequestClose={onClose}
      // Edge to edge (Android 15+): the modal window covers the status and navigation bars too, so the scrim reaches both
      // edges (A8 accessibility run, dark mode), and the insets keep the card clear of both bars.
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* A modal is its own window on Android, so gestures need their own root inside it. */}
      <GestureHandlerRootView style={styles.root}>
        <Pressable
          testID="sheet-backdrop"
          style={[StyleSheet.absoluteFill, styles.scrim]}
          onPress={onClose}
          // A full-screen "Close" stop was the first thing TalkBack found (A8). On Android the backdrop is hidden from
          // accessibility; the Close button and the back gesture close the sheet. iOS keeps it as the escape.
          accessible={Platform.OS !== 'android'}
          importantForAccessibility="no-hide-descendants"
          accessibilityRole="button"
          accessibilityLabel={title ? t('sheet.closeNamed', { title }) : t('sheet.close')}
        />
        {/* `padding` takes the keyboard's height off the space the card is centred in. box-none: a tap around the card
            reaches the backdrop. */}
        <KeyboardAvoidingView behavior="padding" style={styles.root} pointerEvents="box-none">
          <View testID="sheet-frame" style={[styles.frame, clear]} pointerEvents="box-none">
            <Animated.View
              style={[styles.sheet, grown]}
              accessibilityViewIsModal
              accessibilityLabel={title}
              collapsable={false}
            >
              {/* The Close button is always there, titled or not: on Android it is the one way to close by touch that
              TalkBack offers besides the back gesture (A8). */}
              <View style={styles.head}>
                {title ? (
                  <Text style={styles.title} accessibilityRole="header">
                    {title}
                  </Text>
                ) : (
                  <View style={styles.titleSpace} />
                )}
                <IconButton icon={X} label={t('sheet.close')} onPress={onClose} />
              </View>
              {scroll ? (
                <ScrollView
                  testID="sheet-body"
                  style={styles.body}
                  contentContainerStyle={styles.bodyContent}
                  keyboardShouldPersistTaps="handled"
                >
                  {children}
                </ScrollView>
              ) : (
                <View style={styles.body}>{children}</View>
              )}
              {footer ? <View style={styles.footer}>{footer}</View> : null}
            </Animated.View>
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

// Theme-based styles for the sheet.
function makeStyles({ colors, space, size, components, shadows, typography, borders }: Theme) {
  const { sheet } = components;
  return StyleSheet.create({
    root: { flex: 1 },
    scrim: { backgroundColor: colors.scrim },
    frame: { flex: 1, justifyContent: 'center' },
    sheet: {
      // On a tablet the card is a centred column, like the screens behind it.
      alignSelf: 'center',
      width: '100%',
      maxWidth: size.contentMax,
      maxHeight: sheet.maxHeight,
      backgroundColor: colors.surface,
      borderRadius: sheet.radius,
      padding: sheet.padding,
      paddingTop: space[2],
      ...shadows.elev3,
    },
    head: { flexDirection: 'row', alignItems: 'center', minHeight: size.touchMin, marginBottom: space[2] },
    title: { ...typography.title, flex: 1, color: colors.ink },
    titleSpace: { flex: 1 },
    body: { flexShrink: 1 },
    bodyContent: { paddingBottom: space[2] },
    footer: { paddingTop: space[3], borderTopWidth: borders.hairline, borderTopColor: colors.line },
  });
}
