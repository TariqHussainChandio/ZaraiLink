// One star, the average and how many reviews, small enough for a card.
import { Star } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { type Theme, useTheme } from '../../../theme';

/** "★ 4.5 (3)". Read by the card or row that holds it, so it has no label of its own. */
export function RatingLine({ average, count, extra }: { average: number; count: number; extra?: string | null }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <View style={styles.row}>
      {count > 0 ? (
        <>
          <Star color={theme.colors.gold} fill={theme.colors.gold} size={theme.size.iconSm} />
          <Text style={styles.value}>{average.toFixed(1)}</Text>
          <Text style={styles.muted}>({count})</Text>
        </>
      ) : null}
      {extra ? (
        <Text style={styles.extra} numberOfLines={1}>
          {count > 0 ? `· ${extra}` : extra}
        </Text>
      ) : null}
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
    value: { ...typography.label, color: colors.ink },
    muted: { ...typography.caption, color: colors.ink2 },
    extra: { ...typography.caption, color: colors.ink2, flexShrink: 1 },
  });
}
