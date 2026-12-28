// Card for one review: reviewer, stars, date and comment.
import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Banner, Card, PhotoViewer } from '../../components';
import { RatingStars } from './RatingStars';
import { useTheme, type Theme } from '../../../theme';
import { useReviewsText } from '../i18n/translations';
import type { ReviewWithBuyer } from '../types/reviews';
import { formatDay } from '../../../utils/dates';

/**
 * One review. A hidden one reaches only its author (on their own order) and the admin (SRDS §14), so it says so: the
 * author learns why it is gone from the public pages instead of wondering, and is not offered to write it again.
 */
export function ReviewCard({ review }: { review: ReviewWithBuyer }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useReviewsText();
  const name = review.buyer?.full_name || t('card.aBuyer');
  const date = formatDay(review.created_at);
  const photos = review.photo_urls ?? [];
  const [viewing, setViewing] = useState<number | null>(null);
  // The review read as one TalkBack stop: who, how many stars, when, and what they said, instead of an avatar, a name,
  // a date and five stars in turn (A8 finding).
  const label = [
    name,
    t('stars.outOfFive', { rating: review.rating }),
    date,
    review.comment,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Card style={styles.card}>
      {review.hidden_at ? (
        <View style={styles.hidden}>
          <Banner tone="warning" title={t('card.hiddenTitle')}>
            {review.hidden_reason ? t('card.hiddenBodyReason', { reason: review.hidden_reason }) : t('card.hiddenBody')}
          </Banner>
        </View>
      ) : null}
      <View accessible accessibilityLabel={label} testID="review-body">
        <View style={styles.header}>
          <Avatar name={review.buyer?.full_name} uri={review.buyer?.avatar_url} size={theme.size.avatarSm} />
          <View style={styles.headerText}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.date}>{date}</Text>
          </View>
          <RatingStars value={review.rating} />
        </View>
        {review.comment ? <Text style={styles.comment}>{review.comment}</Text> : null}
      </View>
      {photos.length > 0 ? (
        <View style={styles.photos}>
          {photos.map((uri, index) => (
            <Pressable
              key={uri}
              onPress={() => setViewing(index)}
              accessibilityRole="imagebutton"
              accessibilityLabel={t('card.photo', { number: index + 1, count: photos.length })}
            >
              <Image source={{ uri }} style={styles.photo} accessibilityIgnoresInvertColors />
            </Pressable>
          ))}
          <PhotoViewer visible={viewing !== null} onClose={() => setViewing(null)} photos={photos.map(uri => ({ uri }))} initialIndex={viewing ?? 0} />
        </View>
      ) : null}
    </Card>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography, size, radius }: Theme) {
  return StyleSheet.create({
    card: {
      marginBottom: space[3],
    },
    hidden: {
      marginBottom: space[2],
    },
    photos: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[2] },
    photo: { width: size.photoMd, height: size.photoMd, borderRadius: radius.sm, backgroundColor: colors.surfaceSunken },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[2],
    },
    headerText: {
      flex: 1,
    },
    name: {
      ...typography.bodyStrong,
      color: colors.ink,
    },
    date: {
      ...typography.caption,
      color: colors.ink2,
    },
    comment: {
      marginTop: space[2],
      ...typography.body,
      color: colors.ink,
    },
  });
}
