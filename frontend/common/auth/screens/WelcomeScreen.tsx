// Guest welcome screen with Sign up and Log in buttons.
import { CircleUserRound } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '../../components';
import { APP_TABS, AUTH_ROUTES } from '../../constants/routes';
import { AuthScreen } from '../components/AuthScreen';
import { useTheme, type Theme } from '../../../theme';
import type { AuthScreenProps } from '../../../navigation/stacks/AuthNavigator';
import { useAuthText } from '../i18n/translations';

/** Where a guest's profile button leads (D20): the profile mark, then Sign up and Log in. Browsing needs neither (D18),
 * so Back returns to the market. */
export function WelcomeScreen({ navigation }: AuthScreenProps<'Welcome'>) {
  const theme = useTheme();
  const t = useAuthText();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  return (
    <AuthScreen
      brand
      title={t('welcome.title')}
      subtitle={t('welcome.subtitle')}
      onBack={() => navigation.getParent()?.navigate(APP_TABS.Marketplace)}
    >
      <View style={styles.mark} accessible={false} importantForAccessibility="no-hide-descendants">
        <CircleUserRound color={theme.colors.accent.brand.mark} size={theme.size.avatarLg} strokeWidth={theme.size.iconStroke} />
      </View>
      <View style={styles.actions}>
        <Button label={t('welcome.signUp')} size="lg" onPress={() => navigation.navigate(AUTH_ROUTES.CreateAccount)} />
        <Button label={t('common.logIn')} variant="secondary" size="lg" onPress={() => navigation.navigate(AUTH_ROUTES.Login)} />
      </View>
    </AuthScreen>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, space, size, radius }: Theme) {
  return StyleSheet.create({
    // The profile mark on a soft olive disc, the picture of "your account".
    mark: {
      alignSelf: 'center',
      width: size.avatarLg + space[8],
      height: size.avatarLg + space[8],
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent.brand.soft,
    },
    actions: { gap: space[3] },
  });
}
