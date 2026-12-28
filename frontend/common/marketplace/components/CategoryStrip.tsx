// The market's categories as pictures to tap, on the home screens.
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Photo } from '../../components';
import { type Theme, useTheme } from '../../../theme';
import { useMarketplaceText } from '../i18n/translations';
import { CategoryPlaceholder } from './CategoryPlaceholder';
import type { Category } from '../types/marketplace';

/** One tile per category: the admin's picture, or the category's icon without one. */
export function CategoryStrip({ categories, onOpen }: { categories: Category[]; onOpen: (categoryId: string) => void }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useMarketplaceText();
  // The tile grows with the reader's font size, or a long word ("Equipment") breaks in the middle.
  const { fontScale } = useWindowDimensions();
  const width = (theme.size.photoMd + theme.space[4]) * Math.max(1, fontScale);
  if (categories.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text style={styles.title} accessibilityRole="header">
        {t('home.categories')}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {categories.map(category => (
          <Pressable
            key={category.id}
            style={[styles.tile, { width }]}
            onPress={() => onOpen(category.id)}
            android_ripple={{ color: theme.colors.ripple }}
            accessibilityRole="button"
            accessibilityLabel={t('home.openCategory', { name: category.name })}
          >
            {category.image_url ? (
              <Photo uri={category.image_url} style={styles.picture} accessible={false} importantForAccessibility="no" />
            ) : (
              <CategoryPlaceholder slug={category.slug} style={styles.picture} />
            )}
            <Text style={styles.name} numberOfLines={2}>
              {category.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, size, radius, typography }: Theme) {
  return StyleSheet.create({
    section: { gap: space[2] },
    title: { ...typography.title, color: colors.ink },
    row: { gap: space[3] },
    // Wider than the picture: in Urdu a Latin category name is set in Nastaliq, and "Equipment" broke mid-word.
    tile: { alignItems: 'center', gap: space[1] },
    picture: { width: size.photoMd, height: size.photoMd, borderRadius: radius.lg, backgroundColor: colors.surfaceSunken },
    name: { ...typography.caption, color: colors.ink, textAlign: 'center' },
  });
}
