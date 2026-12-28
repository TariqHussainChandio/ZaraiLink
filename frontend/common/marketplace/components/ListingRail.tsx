// A titled sideways row of listing cards, on the home screens and under a listing.
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { type Theme, useTheme } from '../../../theme';
import { ListingCard } from './ListingCard';
import type { ListingWithRelations } from '../types/marketplace';

/** Nothing is drawn for an empty row, title included. */
export function ListingRail({ title, items, onOpen }: { title: string; items: ListingWithRelations[]; onOpen: (listingId: string) => void }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  if (items.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {items.map(item => (
          <View key={item.id} style={styles.card}>
            <ListingCard listing={item} onPress={() => onOpen(item.id)} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, size, typography }: Theme) {
  return StyleSheet.create({
    section: { gap: space[2] },
    title: { ...typography.title, color: colors.ink },
    card: { width: size.railCard },
  });
}
