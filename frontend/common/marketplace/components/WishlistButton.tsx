// Heart button that adds a listing to, or removes it from, the buyer's wishlist.
import { Heart } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { type Theme, useTheme } from '../../../theme';
import { useToggleWishlist, useWishlist } from '../hooks/wishlist';
import { useMarketplaceText } from '../i18n/translations';
import { hapticTap } from '../../../utils/haptics';
import type { ListingWithRelations } from '../types/marketplace';

/** The heart that saves a listing to the buyer's wishlist (D20), on a listing card's photo and on the listing page.
 * Only a buyer has a wishlist, so for anyone else it draws nothing. Saving makes the heart jump once. */
export function WishlistButton({ listing }: { listing: ListingWithRelations }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useMarketplaceText();
  const { userId, query } = useWishlist();
  const toggle = useToggleWishlist(userId);
  const scale = useSharedValue(1);
  const popped = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  if (!userId) return null;
  const saved = query.data?.some(item => item.id === listing.id) ?? false;

  const press = () => {
    hapticTap();
    if (!saved) {
      scale.set(
        withSequence(
          withTiming(theme.motion.popScale, { duration: theme.motion.duration.fast, reduceMotion: ReduceMotion.System }),
          withSpring(1, { reduceMotion: ReduceMotion.System }),
        ),
      );
    }
    toggle.mutate({ listing, saved: !saved });
  };

  return (
    <Pressable
      style={styles.button}
      onPress={press}
      android_ripple={{ color: theme.colors.ripple, borderless: true, radius: theme.size.touchMin / 2 }}
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={t(saved ? 'wishlist.remove' : 'wishlist.save', { title: listing.title })}
    >
      <Animated.View style={popped}>
        <Heart
          color={theme.colors.secondary.mark}
          fill={saved ? theme.colors.secondary.mark : 'transparent'}
          size={theme.size.iconMd}
          strokeWidth={theme.size.iconStroke}
        />
      </Animated.View>
    </Pressable>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, size, radius, shadows }: Theme) {
  return StyleSheet.create({
    // A paper disc, so the heart reads on any photo.
    button: {
      width: size.touchMin,
      height: size.touchMin,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      ...shadows.elev1,
    },
  });
}
