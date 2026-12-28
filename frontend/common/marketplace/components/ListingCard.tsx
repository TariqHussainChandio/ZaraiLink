// Grid card for one listing: photo, price, name, rating and city, with save and quick add.
import { Plus } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Price, StatusBadge, Photo, useSnackbar } from '../../components';
import { statusMeta } from '../../constants/status';
import { useRoleAccent, useTheme, type Theme } from '../../../theme';
import { useMarketplaceText } from '../i18n/translations';
import { formatRs } from '../../../utils/money';
import { useUnitLabel } from '../../reference-data';
import { useAddToCart, useCanBuy } from '../hooks/quickAdd';
import { CategoryPlaceholder } from './CategoryPlaceholder';
import { RatingLine } from './RatingLine';
import { WishlistButton } from './WishlistButton';
import type { ListingWithRelations } from '../types/marketplace';

// Props for ListingCard.
export interface ListingCardProps {
  listing: ListingWithRelations;
  onPress: () => void;
}

/** One listing in a market grid or row. The photo leads; then the price with its unit, the name, and the seller's stars
 * and city. Stock is said only when it is low or gone. The card is one button whose spoken label carries all of it; the
 * heart and the add button are buttons of their own. */
export function ListingCard({ listing, onPress }: ListingCardProps) {
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useMarketplaceText();
  const unitLabel = useUnitLabel();
  const snackbar = useSnackbar();
  const canBuy = useCanBuy();
  const addToCart = useAddToCart();
  const imageUri = listing.images[0];
  const city = listing.location?.city ?? null;
  const count = listing.rating_count ?? 0;
  const scarce = listing.availability === 'low_stock' || listing.availability === 'out_of_stock';
  const spoken = [
    listing.title,
    t('shared.pricePerUnit', { price: formatRs(listing.price), unit: unitLabel(listing.unit) }),
    count > 0 ? t('card.rating', { average: (listing.rating_avg ?? 0).toFixed(1), count }) : null,
    city,
    scarce ? statusMeta('stock', listing.availability ?? '').label : null,
  ]
    .filter(Boolean)
    .join(', ');

  const add = () => {
    addToCart(listing);
    snackbar.show(t('detail.added', { quantity: 1, title: listing.title }));
  };

  return (
    <View style={styles.card}>
      <Pressable onPress={onPress} android_ripple={{ color: theme.colors.ripple }} accessibilityRole="button" accessibilityLabel={spoken}>
        {imageUri ? (
          // Decorative: the card's label names the listing, so TalkBack skips the photo.
          <Photo uri={imageUri} style={styles.image} accessible={false} importantForAccessibility="no" accessibilityIgnoresInvertColors />
        ) : (
          <CategoryPlaceholder slug={listing.category?.slug} style={styles.image} />
        )}
        <View style={styles.body}>
          <Price amount={listing.price} unit={t('shared.perUnit', { unit: unitLabel(listing.unit) })} size="md" />
          <Text style={styles.title} numberOfLines={2}>
            {listing.title}
          </Text>
          <RatingLine average={listing.rating_avg ?? 0} count={count} extra={city} />
          {scarce && listing.availability ? (
            <View style={styles.tag}>
              <StatusBadge kind="stock" status={listing.availability} size="sm" />
            </View>
          ) : null}
        </View>
      </Pressable>
      {/* A buyer saves the listing from the card; nothing is drawn for anyone else (D20). */}
      <View style={styles.wishlist}>
        <WishlistButton listing={listing} />
      </View>
      {canBuy(listing) ? (
        <Pressable
          style={[styles.add, { backgroundColor: accent.fill }]}
          onPress={add}
          android_ripple={{ color: theme.colors.rippleOnFill, borderless: true, radius: theme.size.touchMin / 2 }}
          accessibilityRole="button"
          accessibilityLabel={t('card.add', { title: listing.title })}
        >
          <Plus color={theme.colors.onAccent} size={theme.size.iconMd} strokeWidth={theme.size.iconStrokeBold} />
        </Pressable>
      ) : null}
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography, size, radius, shadows, components }: Theme) {
  return StyleSheet.create({
    card: {
      flex: 1,
      // Each card keeps space[2] on every side, so two cards side by side, or one above another, sit space[4] apart.
      margin: space[2],
      backgroundColor: colors.surface,
      borderRadius: components.card.radius,
      ...shadows.card,
    },
    // The loading skeleton uses this same height, so the grid does not jump when data arrives.
    image: {
      width: '100%',
      height: size.cardImage,
      backgroundColor: colors.surfaceSunken,
      borderTopLeftRadius: components.card.radius,
      borderTopRightRadius: components.card.radius,
    },
    wishlist: { position: 'absolute', top: space[2], right: space[2] },
    // Room on the right of the text so the add button never covers a word.
    body: { padding: space[3], paddingBottom: size.touchMin + space[3], gap: space[1] },
    title: { ...typography.bodyStrong, color: colors.ink },
    tag: { flexDirection: 'row' },
    add: {
      position: 'absolute',
      right: space[2],
      bottom: space[2],
      width: size.touchMin,
      height: size.touchMin,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
