// The average, large, beside one bar for each number of stars.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RatingStars } from './RatingStars';
import { useTheme, type Theme } from '../../../theme';
import { useReviewsText } from '../i18n/translations';
import type { Review } from '../types/reviews';

const STARS = [5, 4, 3, 2, 1];

/** Counted from the reviews shown below it, so the bars and the list never disagree. */
export function RatingBreakdown({ reviews }: { reviews: Review[] }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useReviewsText();
  const count = reviews.length;
  if (count === 0) return <Text style={styles.muted}>{t('summary.none')}</Text>;
  const average = reviews.reduce((sum, review) => sum + review.rating, 0) / count;
  const tallies = STARS.map(stars => ({ stars, count: reviews.filter(review => review.rating === stars).length }));
  const spoken = [t('summary.count', { average: average.toFixed(1), count }), ...tallies.map(tally => t('summary.stars', tally))].join(', ');

  return (
    <View style={styles.row} accessible accessibilityLabel={spoken}>
      <View style={styles.total}>
        <Text style={styles.average}>{average.toFixed(1)}</Text>
        <RatingStars value={average} />
        <Text style={styles.muted}>{t('summary.total', { count })}</Text>
      </View>
      <View style={styles.bars}>
        {tallies.map(tally => (
          <View key={tally.stars} style={styles.line}>
            <Text style={styles.muted}>{tally.stars}</Text>
            <View style={styles.track}>
              <View style={[styles.fill, { flex: tally.count }]} />
              <View style={{ flex: count - tally.count }} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography, radius }: Theme) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
    total: { alignItems: 'center', gap: space[1] },
    average: { ...typography.figureXl, color: colors.ink },
    muted: { ...typography.caption, color: colors.ink2 },
    bars: { flex: 1, gap: space[1] },
    line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    track: { flex: 1, flexDirection: 'row', height: space[2], borderRadius: radius.pill, backgroundColor: colors.surfaceSunken, overflow: 'hidden' },
    fill: { backgroundColor: colors.gold },
  });
}
