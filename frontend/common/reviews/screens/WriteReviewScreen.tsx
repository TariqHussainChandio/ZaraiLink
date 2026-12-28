// Screen to rate and review an order.
import React, { useMemo, useState } from 'react';
import { Camera, X } from 'lucide-react-native';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Banner, Button, Card, IconButton, ScreenScaffold, StickyActionBar, TextField, useSnackbar } from '../../components';
import { pickPhotos, type PickedPhoto } from '../../../utils/photoPicker';
import { useOrderDetail } from '../../orders';
import { RatingStars } from '../components/RatingStars';
import { useCreateReview } from '../hooks/reviews';
import { useReviewsText } from '../i18n/translations';
import { useAuthStore } from '../../../state/authStore';
import { useTheme, type Theme } from '../../../theme';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';
import { errorMessage } from '../../../utils/errorMessage';

const MAX_PHOTOS = 3;

/** Rate an order. It starts unrated (a default of five stars made an unconsidered review the easy one) and Submit waits for
 * a rating. The header says what is being reviewed. */
export function WriteReviewScreen({ route, navigation }: OrdersScreenProps<'WriteReview'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useReviewsText();
  const { orderId, listingId } = route.params;
  const buyerId = useAuthStore(state => state.user?.id);
  const snackbar = useSnackbar();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const createReview = useCreateReview();
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);

  const addPhotos = async () => {
    const picked = await pickPhotos({ selectionLimit: MAX_PHOTOS - photos.length });
    setPhotos(current => [...current, ...picked].slice(0, MAX_PHOTOS));
  };
  const order = useOrderDetail(orderId).data?.order;
  const item = order?.order_items.find(candidate => candidate.listing_id === listingId) ?? order?.order_items[0];

  // Saves the review and goes back.
  const onSubmit = async () => {
    if (!buyerId || rating === 0) return;
    setFailure(null);
    try {
      await createReview.mutateAsync({ orderId, listingId, rating, comment: comment.trim() || null, buyerId, photos });
      snackbar.show(t('write.submitted'));
      navigation.goBack();
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  return (
    <ScreenScaffold
      footer={
        <StickyActionBar>
          <Button label={t('write.submit')} size="lg" disabled={rating === 0} loading={createReview.isPending} onPress={onSubmit} />
        </StickyActionBar>
      }
    >
      {failure ? (
        <Banner tone="danger" title={t('write.failed')}>
          {failure}
        </Banner>
      ) : null}
      {item ? (
        <Card style={styles.subject}>
          <Text style={styles.item}>{item.title ?? item.listing?.title ?? t('write.yourOrder')}</Text>
          {order?.seller?.full_name ? <Text style={styles.seller}>{t('write.from', { name: order.seller.full_name })}</Text> : null}
        </Card>
      ) : null}
      <View style={styles.rating}>
        <Text style={styles.label} accessibilityRole="header">
          {t('stars.yourRating')}
        </Text>
        <RatingStars value={rating} size={theme.size.iconLg} onChange={setRating} />
        {rating === 0 ? <Text style={styles.hint}>{t('write.tapToRate')}</Text> : null}
      </View>
      <TextField
        label={t('write.comment')}
        optional
        placeholder={t('write.commentPlaceholder')}
        value={comment}
        onChangeText={setComment}
        multiline
        numberOfLines={4}
        textAlignVertical="top"
      />
      <View style={styles.photos}>
        {photos.map((photo, index) => (
          <View key={photo.uri}>
            <Image source={{ uri: photo.uri }} style={styles.photo} accessibilityIgnoresInvertColors />
            <IconButton icon={X} label={t('write.removePhoto', { number: index + 1 })} onPress={() => setPhotos(current => current.filter((_, i) => i !== index))} />
          </View>
        ))}
      </View>
      {photos.length < MAX_PHOTOS ? <Button label={t('write.addPhotos')} icon={Camera} variant="secondary" onPress={addPhotos} /> : null}
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography, size, radius }: Theme) {
  return StyleSheet.create({
    subject: { gap: space[1] },
    photos: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
    photo: { width: size.photoMd, height: size.photoMd, borderRadius: radius.sm },
    item: { ...typography.bodyStrong, color: colors.ink },
    seller: { ...typography.caption, color: colors.ink2 },
    rating: { gap: space[2] },
    label: { ...typography.label, color: colors.ink },
    hint: { ...typography.caption, color: colors.ink3 },
  });
}
