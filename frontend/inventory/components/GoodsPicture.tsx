// Inventory: the coloured picture tile that tells one product from another without reading (D30).
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { type Theme, useTheme } from '../../theme';

export interface GoodsPictureProps {
  productId: string;
  name: string;
  /** `lg` for the pick-the-goods tiles, `md` for rows. */
  size?: 'md' | 'lg';
}

/** A product keeps the same colour everywhere, so a dealer learns "green is urea". Its first letter tells apart two
 * that share a colour. Decorative: the name is beside it. */
export function GoodsPicture({ productId, name, size = 'md' }: GoodsPictureProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const colours = Object.values(theme.colors.art);
  const hash = [...productId].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return (
    <View
      style={[styles.tile, size === 'lg' ? styles.lg : styles.md, { backgroundColor: colours[hash % colours.length] }]}
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={size === 'lg' ? styles.letterLg : styles.letterMd}>{Array.from(name.trim())[0]?.toUpperCase()}</Text>
    </View>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ colors, size, radius, typography }: Theme) {
  return StyleSheet.create({
    tile: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
    md: { width: size.avatarMd, height: size.avatarMd },
    lg: { width: size.photoMd, height: size.photoMd },
    // The figure faces stay as they are in Urdu (D21); a Nastaliq line is taller than the tile and cut the letter off.
    letterMd: { ...typography.price, color: colors.onBoard },
    letterLg: { ...typography.figureXl, color: colors.onBoard },
  });
}
