// Average rating and number of reviews.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RatingStars } from './RatingStars';
import { useTheme, type Theme } from '../../../theme';
import { useReviewsText } from '../i18n/translations';
import type { Review } from '../types/reviews';

// Props for RatingSummary.
export interface RatingSummaryProps {
  reviews: Review[];
}

// Shows the average star rating and the review count.
export function RatingSummary({ reviews }: RatingSummaryProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useReviewsText();

  const { average, count } = useMemo(() => {
    if (reviews.length === 0) return { average: 0, count: 0 };
    const total = reviews.reduce((sum, review) => sum + review.rating, 0);
    return { average: total / reviews.length, count: reviews.length };
  }, [reviews]);

  if (count === 0) {
    return <Text style={styles.empty}>{t('summary.none')}</Text>;
  }

  return (
    <View style={styles.row}>
      <RatingStars value={average} />
      <Text style={styles.text}>{t('summary.count', { average: average.toFixed(1), count })}</Text>
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[1],
    },
    text: {
      ...typography.body,
      color: colors.ink2,
    },
    empty: {
      ...typography.body,
      color: colors.ink2,
    },
  });
}
