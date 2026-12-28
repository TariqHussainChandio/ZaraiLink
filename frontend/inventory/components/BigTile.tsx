// Inventory: one of Home's large action buttons: a big icon over the words for what happened (D30).
import type { LucideIcon } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { type Accent, type Theme, useRoleAccent, useTheme } from '../../theme';

export interface BigTileProps {
  label: string;
  icon: LucideIcon;
  /** `primary` for the commonest action, `success` for goods coming in, `plain` for the rest. */
  tone?: 'primary' | 'success' | 'plain';
  onPress: () => void;
}

export function BigTile({ label, icon: Icon, tone = 'plain', onPress }: BigTileProps) {
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme, accent), [theme, accent]);
  const onColour = tone === 'plain' ? theme.colors.ink : theme.colors.onAccent;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: tone === 'plain' ? theme.colors.ripple : theme.colors.rippleOnFill }}
      style={[styles.tile, styles[tone]]}
    >
      <Icon color={onColour} size={theme.space[12]} />
      <Text style={[styles.label, { color: onColour }]}>{theme.fitText(label)}</Text>
    </Pressable>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ colors, space, size, radius, borders, typography }: Theme, accent: Accent) {
  return StyleSheet.create({
    // Two to a row: each takes half, less the gap between them.
    tile: {
      flexBasis: '45%',
      flexGrow: 1,
      minHeight: size.photoLg,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space[2],
      padding: space[3],
      borderRadius: radius.lg,
      borderWidth: borders.control,
      overflow: 'hidden',
    },
    primary: { backgroundColor: accent.fill, borderColor: accent.fill },
    success: { backgroundColor: colors.status.success.ink, borderColor: colors.status.success.ink },
    plain: { backgroundColor: colors.surface, borderColor: colors.lineStrong },
    // The tile's full width, not a box hugging the words: Android hid the second Urdu word at large text.
    label: { ...typography.title, alignSelf: 'stretch', textAlign: 'center' },
  });
}
