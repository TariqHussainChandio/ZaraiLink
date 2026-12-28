// Shows how to frame the photo (U7): one leaf, filling the corners. The phone's own camera takes it.
import { Leaf } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme, type Theme } from '../../theme';
import { useAiText } from '../i18n/translations';

export function LeafGuide() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAiText();

  return (
    <View style={styles.guide}>
      <View style={[styles.corner, styles.topStart]} />
      <View style={[styles.corner, styles.topEnd]} />
      <View style={[styles.corner, styles.bottomStart]} />
      <View style={[styles.corner, styles.bottomEnd]} />
      <Leaf color={theme.colors.ink3} size={theme.size.iconLg} />
      <Text style={styles.text}>{t('upload.frameGuide')}</Text>
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, size, radius, borders, typography }: Theme) {
  return StyleSheet.create({
    guide: {
      height: size.photoHero,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space[2],
      padding: space[5],
      borderRadius: radius.md,
      backgroundColor: colors.surfaceSunken,
    },
    corner: { position: 'absolute', width: space[6], height: space[6], borderColor: colors.ink2 },
    topStart: { top: space[3], start: space[3], borderTopWidth: borders.selected, borderStartWidth: borders.selected },
    topEnd: { top: space[3], end: space[3], borderTopWidth: borders.selected, borderEndWidth: borders.selected },
    bottomStart: { bottom: space[3], start: space[3], borderBottomWidth: borders.selected, borderStartWidth: borders.selected },
    bottomEnd: { bottom: space[3], end: space[3], borderBottomWidth: borders.selected, borderEndWidth: borders.selected },
    text: { ...typography.body, color: colors.ink2, textAlign: 'center' },
  });
}
