// One queue waiting on the admin (U8): how many, what they are, and the way to them. A queue with work in it stands out.
import type { LucideIcon } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { type Accent, type Theme, useRoleAccent, useTheme } from '../../theme';

export interface QueueCardProps {
  title: string;
  figure: string;
  waiting: boolean;
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress: () => void;
}

export function QueueCard({ title, figure, waiting, icon: Icon, accessibilityLabel, onPress }: QueueCardProps) {
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme, accent), [theme, accent]);
  // Two to a row until large text makes half a small screen narrower than a word ("Consultat/ions"): then one each.
  const { fontScale } = useWindowDimensions();
  const readable = theme.size.queueCard * fontScale;
  return (
    <Pressable
      style={[styles.card, { flexBasis: readable, minWidth: readable }, waiting && styles.waiting]}
      onPress={onPress}
      android_ripple={{ color: theme.colors.ripple }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <View style={styles.top}>
        <Icon color={waiting ? accent.ink : theme.colors.ink2} size={theme.size.iconMd} />
        <Text style={styles.figure}>{figure}</Text>
      </View>
      <Text style={styles.title}>{title}</Text>
    </Pressable>
  );
}

// Builds the styles from the theme and the admin accent.
function makeStyles({ colors, space, size, radius, shadows, typography }: Theme, accent: Accent) {
  return StyleSheet.create({
    card: {
      // The cards in a row share what is left after the gap.
      flexGrow: 1,
      minHeight: size.row,
      gap: space[2],
      padding: space[4],
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      overflow: 'hidden',
      ...shadows.card,
    },
    waiting: { backgroundColor: accent.soft },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    figure: { ...typography.figureLg, color: colors.ink },
    title: { ...typography.bodyStrong, color: colors.ink },
  });
}
