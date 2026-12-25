// Account settings sections: password, two-step verification, theme and delete account.
import { KeyRound, ShieldCheck } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Chip, ListGroup, ListRow } from '../../components';
import { useVerifiedTotpFactor } from '../../auth';
import { PROFILE_ROUTES } from '../../constants/routes';
import { ENV } from '../../../config/env';
import type { Language } from '../../../config/i18n';
import { useLanguage } from '../../../hooks/useLanguage';
import { useAuthStore } from '../../../state/authStore';
import { useThemeStore, type ThemeMode } from '../../../state/themeStore';
import { type Theme, useTheme } from '../../../theme';
import { useProfileText } from '../i18n/translations';

// Each mode's name is `appearance.<mode>` in the profile text.
const THEME_MODES: ThemeMode[] = ['light', 'dark', 'system'];

// Each language is named in itself, so a person can find their own whichever language the app is in (D21).
const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'ur', label: 'اردو' },
];

/** English or Urdu, under the theme choice in the Appearance tile, for every role. Shown only while the Urdu preview
 * is on (D21; AGENTS.md rule 6). Choosing a language that runs the other way restarts the app (useApplyLanguage). */
function LanguageChoice({ styles }: { styles: ReturnType<typeof makeStyles> }) {
  const t = useProfileText();
  const { chosen, setLanguage } = useLanguage();
  return (
    <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={t('language.title')}>
      <Text style={styles.appearanceLabel}>{t('language.title')}</Text>
      <View style={styles.chips}>
        {LANGUAGES.map(({ value, label }) => (
          <Chip key={value} label={label} selected={chosen === value} onPress={() => setLanguage(value)} />
        ))}
      </View>
      <Text style={styles.note}>{t('language.restartNote')}</Text>
    </View>
  );
}

type Navigate = (
  route: typeof PROFILE_ROUTES.ChangePassword | typeof PROFILE_ROUTES.MfaEnrollment | typeof PROFILE_ROUTES.DeleteAccount,
) => void;

/** Whether the optional two-step verification is on, as the row's second line. */
function TwoStepRow({ navigate, icon }: { navigate: Navigate; icon: React.ReactNode }) {
  const t = useProfileText();
  const factor = useVerifiedTotpFactor();
  const meta = t(
    factor.isPending
      ? 'account.twoStepChecking'
      : factor.isError
        ? 'account.twoStepCheckFailed'
        : factor.data
          ? 'account.twoStepOn'
          : 'account.twoStepOff',
  );
  return <ListRow title={t('account.twoStep')} meta={meta} leading={icon} onPress={() => navigate(PROFILE_ROUTES.MfaEnrollment)} />;
}

/** How the app looks, how the person signs in, and the ways out: the lower half of the Account tab. Sign out is an
 * ordinary secondary button and never red, because signing out is not a loss; deleting the account is a quiet row with a
 * danger-coloured label, last, that leads to its own confirmation.
 * The admin (D19) is the platform's one administrator, set up by the system: only the password changes, there is no
 * two-step verification, and the account cannot be deleted. */
export function AccountSections({ navigate }: { navigate: Navigate }) {
  const theme = useTheme();
  const t = useProfileText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const isAdmin = useAuthStore(state => state.role === 'admin');
  const signOut = useAuthStore(state => state.signOut);
  const themeMode = useThemeStore(state => state.mode);
  const setThemeMode = useThemeStore(state => state.setMode);
  // Draws a settings icon in the theme's colour and size.
  const icon = (Icon: typeof KeyRound) => <Icon color={theme.colors.ink2} size={theme.size.iconMd} strokeWidth={theme.size.iconStroke} />;

  return (
    <>
      <View style={styles.appearance}>
        <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={t('appearance.title')}>
          <Text style={styles.appearanceLabel}>{t('appearance.title')}</Text>
          {/* The chips wrap, so at 130% text on a narrow phone all three stay on screen. */}
          <View style={styles.chips}>
            {THEME_MODES.map(value => (
              <Chip key={value} label={t(`appearance.${value}`)} selected={themeMode === value} onPress={() => setThemeMode(value)} />
            ))}
          </View>
        </View>
        {ENV.urduPreview ? <LanguageChoice styles={styles} /> : null}
      </View>

      <ListGroup>
        <ListRow title={t('account.password')} meta={t('account.changePassword')} leading={icon(KeyRound)} onPress={() => navigate(PROFILE_ROUTES.ChangePassword)} />
        {isAdmin ? null : <TwoStepRow navigate={navigate} icon={icon(ShieldCheck)} />}
      </ListGroup>

      <View style={styles.leave}>
        <Button label={t('account.signOut')} variant="secondary" onPress={signOut} />
        {isAdmin ? null : <Button label={t('account.deleteAccount')} variant="dangerQuiet" onPress={() => navigate(PROFILE_ROUTES.DeleteAccount)} />}
      </View>
    </>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ colors, space, typography, borders, components }: Theme) {
  return StyleSheet.create({
    appearance: {
      gap: space[4],
      padding: components.card.padding,
      backgroundColor: colors.surface,
      borderRadius: components.card.radius,
      borderWidth: borders.hairline,
      borderColor: colors.line,
    },
    group: { gap: space[2] },
    appearanceLabel: { ...typography.bodyStrong, color: colors.ink },
    note: { ...typography.caption, color: colors.ink2 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
    leave: { gap: space[1] },
  });
}
