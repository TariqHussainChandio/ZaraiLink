// The home screen's search box: a button that opens the market, where the search happens.
import { Search } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { APP_TABS, MARKETPLACE_ROUTES } from '../../constants/routes';
import { navigateInTab } from '../../../navigation/navigateInTab';
import { useAppTabNavigation } from '../../../navigation/stacks/useAppTabNavigation';
import { useMarketplaceStore } from '../../../state/marketplaceStore';
import { type Theme, useTheme } from '../../../theme';
import { useMarketplaceText } from '../i18n/translations';

export function HomeSearch() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useMarketplaceText();
  const tabs = useAppTabNavigation();
  const resetFilters = useMarketplaceStore(state => state.resetFilters);
  return (
    <Pressable
      style={styles.box}
      onPress={() => {
        resetFilters();
        navigateInTab(tabs, APP_TABS.Marketplace, MARKETPLACE_ROUTES.Browse);
      }}
      android_ripple={{ color: theme.colors.ripple }}
      accessibilityRole="search"
      accessibilityLabel={t('home.search')}
    >
      <Search color={theme.colors.ink2} size={theme.size.iconMd} strokeWidth={theme.size.iconStroke} />
      <Text style={styles.text} numberOfLines={1}>
        {/* Android cuts off a Nastaliq first letter that reaches past the text's start; spaces give it room. */}
        {theme.singleLine ? `  ${t('home.search')}` : t('home.search')}
      </Text>
    </Pressable>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, size, radius, borders, typography }: Theme) {
  return StyleSheet.create({
    box: {
      width: '100%',
      maxWidth: size.contentMax,
      height: size.input,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[2],
      paddingHorizontal: space[4],
      borderRadius: radius.pill,
      borderWidth: borders.control,
      borderColor: colors.lineStrong,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    text: { ...typography.body, flex: 1, color: colors.ink2 },
  });
}
