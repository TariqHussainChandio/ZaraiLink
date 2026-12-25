// Sign-up role picker: farmer, buyer, dealer or expert.
import { LogIn, ShoppingBag, Sprout, Stethoscope, Store, type LucideIcon } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, ListGroup, ListRow } from '../../components';
import { AUTH_ROUTES } from '../../constants/routes';
import { AuthScreen } from '../components/AuthScreen';
import type { AuthScreenProps } from '../../../navigation/stacks/AuthNavigator';
import { useTheme, type Theme } from '../../../theme';
import type { RegistrableRole } from '../../constants/roles';
import { useAuthText } from '../i18n/translations';

// SRDS §4: four ways to register, one per public role; there is no public path to admin (§50).
// Each role's name and line are `createAccount.<role>.title` and `.meta` in the auth text.
const CHOICES: { role: RegistrableRole; icon: LucideIcon }[] = [
  { role: 'farmer', icon: Sprout },
  { role: 'buyer', icon: ShoppingBag },
  { role: 'dealer', icon: Store },
  { role: 'expert', icon: Stethoscope },
];

// Shows one card per public role; picking one opens the registration form.
export function CreateAccountScreen({ navigation }: AuthScreenProps<typeof AUTH_ROUTES.CreateAccount>) {
  const theme = useTheme();
  const t = useAuthText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  return (
    <AuthScreen title={t('createAccount.title')} subtitle={t('createAccount.subtitle')} onBack={navigation.goBack}>
      <ListGroup>
        {CHOICES.map(choice => {
          const Icon = choice.icon;
          return (
            <ListRow
              key={choice.role}
              title={t(`createAccount.${choice.role}.title`)}
              meta={t(`createAccount.${choice.role}.meta`)}
              leading={<Icon color={theme.colors.ink2} size={theme.size.iconMd} strokeWidth={theme.size.iconStroke} />}
              onPress={() => navigation.navigate(AUTH_ROUTES.Register, { role: choice.role })}
            />
          );
        })}
      </ListGroup>
      <View style={styles.footer}>
        <Text style={styles.footerText}>{t('common.alreadyHaveAccount')}</Text>
        <Button label={t('common.logIn')} icon={LogIn} variant="quiet" fullWidth={false} onPress={() => navigation.navigate(AUTH_ROUTES.Login)} />
      </View>
    </AuthScreen>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: space[1] },
    footerText: { ...typography.body, color: colors.ink2 },
  });
}
