// The shared button: primary, secondary, quiet and danger styles, sizes, icon and loading state.
import type { LucideIcon } from 'lucide-react-native';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { type Accent, type Theme, useRoleAccent, useTheme } from '../../theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** primary: the one main action on a screen; secondary: an alternative; quiet: low emphasis; danger: destructive (it
 * always opens a confirm sheet first); dangerQuiet: a text-only destructive entry point ("Cancel this order") that opens
 * the confirm sheet from inside the content. */
type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'dangerQuiet';
/** lg (56) for sticky bars and form ends, md (48) inside cards, rows and banners, sm (40) in dense admin and inventory rows. */
type ButtonSize = 'lg' | 'md' | 'sm';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  /** Starts with a verb that names the result: "Place order", "Talk to an expert". */
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  /** Keeps the label and adds a spinner beside it (in place of the icon), so a full-width bar does not jump. */
  loading?: boolean;
  /** Stretch to the container's width (default). */
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

// Pressable button in the role's accent, with a spinner while loading and a 48 dp target.
export function Button({
  label,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  loading = false,
  fullWidth = true,
  disabled,
  style,
  onPressIn,
  onPressOut,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme, accent), [theme, accent]);
  const isDisabled = disabled || loading;
  const { button } = theme.components;
  const height = button.height[size];
  // Urdu only: a first letter's strokes can reach past its advance width and Android cuts them off (the kaf of "کوڈ"); padding
  // does not help, a leading space does.
  const drawn = theme.singleLine ? ` ${theme.fitText(label)}` : theme.fitText(label);
  const filled = variant === 'primary' || variant === 'danger';
  const tone = isDisabled ? styles.disabled : styles[variant];
  const labelColor = isDisabled ? theme.colors.inkDisabled : foreground(theme, accent, variant);
  // D29: the button gives a little under the finger. With the phone set to remove animations it jumps instead.
  const scale = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const scaleTo = (value: number) =>
    scale.set(withTiming(value, { duration: theme.motion.duration.instant, reduceMotion: ReduceMotion.System }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      hitSlop={theme.components.hitSlop(height)}
      android_ripple={{ color: filled ? theme.colors.rippleOnFill : theme.colors.ripple }}
      onPressIn={event => {
        scaleTo(theme.motion.pressScale);
        onPressIn?.(event);
      }}
      onPressOut={event => {
        scaleTo(1);
        onPressOut?.(event);
      }}
      style={[styles.base, fullWidth && styles.fullWidth, { minHeight: height, paddingHorizontal: button.paddingX[size] }, tone, style, pressed]}
      {...rest}
    >
      <View style={styles.content}>
        {loading ? (
          // Decorative: the button's own "busy" state is what a screen reader announces.
          <ActivityIndicator color={labelColor} size="small" importantForAccessibility="no" />
        ) : Icon ? (
          <Icon color={labelColor} size={theme.size.iconButton} />
        ) : null}
        {/* One line for a short Urdu label: Android can wrap Nastaliq that fits and hide the last word ("آرڈر دیں"). */}
        <Text
          numberOfLines={label.length <= SHORT_LABEL ? theme.singleLine : undefined}
          style={[size === 'sm' ? styles.labelSm : styles.label, { color: labelColor }]}
        >
          {drawn}
        </Text>
      </View>
    </AnimatedPressable>
  );
}

// Longer labels may need two lines, so they are left to wrap.
const SHORT_LABEL = 20;

// Picks the label and icon colour for a button variant.
function foreground({ colors }: Theme, accent: Accent, variant: ButtonVariant): string {
  if (variant === 'primary' || variant === 'danger') return colors.onAccent;
  if (variant === 'dangerQuiet') return colors.status.danger.ink;
  return accent.ink;
}

// Theme-based styles for each button variant and size.
function makeStyles({ colors, components, borders, typography, fontWeight }: Theme, accent: Accent) {
  return StyleSheet.create({
    fullWidth: { alignSelf: 'stretch' },
    base: {
      borderRadius: components.button.radius,
      borderWidth: borders.control,
      borderColor: 'transparent',
      paddingVertical: components.button.paddingY,
      alignItems: 'center',
      justifyContent: 'center',
      // The ripple is clipped to the rounded corners.
      overflow: 'hidden',
    },
    content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: components.button.gap },
    primary: { backgroundColor: accent.fill },
    secondary: { backgroundColor: colors.surface, borderColor: colors.lineStrong },
    quiet: { backgroundColor: 'transparent' },
    danger: { backgroundColor: colors.status.danger.fill },
    dangerQuiet: { backgroundColor: 'transparent' },
    disabled: { backgroundColor: colors.surfaceSunken },
    label: { ...typography.label, textAlign: 'center', flexShrink: 1 },
    labelSm: { ...typography.caption, fontWeight: fontWeight.semibold, textAlign: 'center', flexShrink: 1 },
  });
}
