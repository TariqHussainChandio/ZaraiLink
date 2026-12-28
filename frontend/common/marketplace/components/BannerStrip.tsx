// The admin's home banners, side by side, swiped one at a time.
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Photo } from '../../components';
import { type Theme, useTheme } from '../../../theme';
import type { Banner } from '../types/marketplace';

/** A banner that names a category opens it; one that does not is a picture with its title. Nothing moves by itself. */
export function BannerStrip({ banners, onOpenCategory }: { banners: Banner[]; onOpenCategory: (categoryId: string) => void }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const window = useWindowDimensions();
  if (banners.length === 0) return null;
  const width = Math.min(window.width, theme.size.contentMax) - theme.components.screen.margin * 2;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={width + theme.space[3]} decelerationRate="fast" contentContainerStyle={styles.row}>
      {banners.map(banner => {
        const categoryId = banner.category_id;
        return (
          <Pressable
            key={banner.id}
            style={[styles.banner, { width: banners.length > 1 ? width - theme.space[6] : width }]}
            onPress={categoryId ? () => onOpenCategory(categoryId) : undefined}
            disabled={!categoryId}
            accessibilityRole={categoryId ? 'button' : 'image'}
            accessibilityLabel={banner.title}
          >
            <Photo uri={banner.image_url} style={styles.picture} accessible={false} importantForAccessibility="no" />
            <View style={styles.caption}>
              <Text style={styles.title} numberOfLines={2}>
                {banner.title}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, size, radius, typography, shadows }: Theme) {
  return StyleSheet.create({
    row: { gap: space[3] },
    banner: { borderRadius: radius.lg, backgroundColor: colors.surface, ...shadows.card },
    picture: { width: '100%', height: size.cardImage, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.surfaceSunken },
    caption: { padding: space[3] },
    title: { ...typography.bodyStrong, color: colors.ink },
  });
}
