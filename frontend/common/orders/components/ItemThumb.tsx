// The small picture of an ordered item (U5): the photo kept on the order line, or a box when there was none.
import { Package } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Photo } from '../../components';
import { useTheme, type Theme } from '../../../theme';

export function ItemThumb({ uri }: { uri?: string | null }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  if (uri) {
    // Decorative: the row beside it names the item.
    return <Photo uri={uri} style={styles.thumb} accessible={false} importantForAccessibility="no" />;
  }
  return (
    <View style={[styles.thumb, styles.empty]} importantForAccessibility="no-hide-descendants">
      <Package color={theme.colors.ink3} size={theme.size.iconMd} />
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, size, radius }: Theme) {
  return StyleSheet.create({
    thumb: { width: size.thumb, height: size.thumb, borderRadius: radius.sm, backgroundColor: colors.surfaceSunken },
    empty: { alignItems: 'center', justifyContent: 'center' },
  });
}
