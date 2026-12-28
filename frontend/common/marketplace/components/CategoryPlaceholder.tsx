// What a listing without a photo shows: its category's picture on a soft ground.
import { Apple, Carrot, FlaskConical, type LucideIcon, Milk, Package, PawPrint, Sprout, Tractor, Wheat } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { type Theme, useRoleAccent, useTheme } from '../../../theme';

// By category slug (supabase/seed.sql). A category an admin adds later shows the box.
const ICONS: Record<string, LucideIcon> = {
  'seeds-saplings': Sprout,
  fertilizers: FlaskConical,
  vegetables: Carrot,
  fruits: Apple,
  'grains-cereals': Wheat,
  dairy: Milk,
  'farm-equipment': Tractor,
  livestock: PawPrint,
};

/** Decorative: the listing's name is read beside it. */
export function CategoryPlaceholder({ slug, style }: { slug?: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const Icon = (slug && ICONS[slug]) || Package;
  return (
    <View style={[styles.ground, { backgroundColor: accent.soft }, style]}>
      <Icon color={accent.ink} size={theme.size.iconLg} strokeWidth={theme.size.iconStroke} />
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles(_theme: Theme) {
  return StyleSheet.create({ ground: { alignItems: 'center', justifyContent: 'center' } });
}
