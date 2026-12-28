// Full-screen brand panel shown while the saved session loads.
import React, { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useStatusBarStyle } from '../../../hooks/useStatusBarStyle';
import { useTheme, type Theme } from '../../../theme';
import { BrandPanel } from '../components/BrandPanel';
import { useAuthText } from '../i18n/translations';

/** The board panel, full screen, while the session is restored. The spinner is chalk-coloured: an accent colour would be
 * lost on the olive. */
export function SplashScreen() {
  const theme = useTheme();
  const t = useAuthText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  useStatusBarStyle('light-content');

  return (
    <View style={styles.screen}>
      <BrandPanel fill />
      <View style={styles.spinner}>
        <ActivityIndicator testID="spinner" accessibilityLabel={t('splash.loading')} color={theme.colors.onBoard} size="large" />
      </View>
    </View>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, space }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.board },
    spinner: { position: 'absolute', left: 0, right: 0, bottom: space[12], alignItems: 'center' },
  });
}
