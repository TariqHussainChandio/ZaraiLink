// Placeholder shown when a list is empty or failed, with an icon and an optional action.
import { Inbox, type LucideIcon } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { type Theme, useTheme } from '../../theme';
import { Button } from './Button';
import { StateArt, type StateTone } from './StateArt';

export interface EmptyStateProps {
  /** What is missing, plainly: "No orders yet". */
  title: string;
  /** Why, or what will appear here. */
  description?: string;
  icon?: LucideIcon;
  /** What kind of state this is; it colours the picture. */
  tone?: StateTone;
  actionLabel?: string;
  onAction?: () => void;
}

/** Fills a list that has nothing in it yet, or failed to load, and offers the next step. */
export function EmptyState({ title, description, icon = Inbox, tone, actionLabel, onAction }: EmptyStateProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  return (
    <View style={styles.container}>
      <StateArt icon={icon} tone={tone} />
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}
      {actionLabel && onAction ? (
        <View style={styles.action}>
          <Button label={actionLabel} onPress={onAction} fullWidth={false} />
        </View>
      ) : null}
    </View>
  );
}

// Theme-based styles for the empty state.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    container: { alignItems: 'center', justifyContent: 'center', paddingVertical: space[8], paddingHorizontal: space[4], gap: space[2] },
    title: { ...typography.title, color: colors.ink, textAlign: 'center' },
    description: { ...typography.body, color: colors.ink2, textAlign: 'center' },
    action: { marginTop: space[3] },
  });
}
