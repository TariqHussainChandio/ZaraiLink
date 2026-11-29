// Screen telling a dealer or expert they are approved and must sign in again.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, ScreenScaffold, StatusBadge } from '../../components';
import { useInsets } from '../../../hooks/useInsets';
import { useAuthStore } from '../../../state/authStore';
import { useTheme, type Theme } from '../../../theme';
import { useLoginNotice } from '../state/loginNotice';
import { useAuthText } from '../i18n/translations';

/**
 * Shown when a dealer's or expert's application is approved while they are signed in (A3a; SRDS §8: an approved
 * account logs in again before its dashboard). The API refuses their old session with `sign_in_again` until they do,
 * so this is the only way forward: signing out returns them to the sign-in screen, which then has their email ready.
 */
export function ApprovalGrantedScreen() {
  const theme = useTheme();
  const t = useAuthText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const insets = useInsets();
  const role = useAuthStore(state => state.role);
  const email = useAuthStore(state => state.user?.email);
  const signOut = useAuthStore(state => state.signOut);
  const leaveNotice = useLoginNotice(state => state.leave);
  const roleName = role === 'expert' ? 'expert' : 'dealer';

  // Leaves a welcome notice for the sign-in screen, then signs the user out.
  const signInAgain = () => {
    leaveNotice({
      tone: 'success',
      title: t('approval.title'),
      message: t(`approval.noticeMessage.${roleName}`),
      email: email ?? undefined,
    });
    return signOut();
  };

  return (
    <ScreenScaffold contentStyle={{ paddingTop: insets.top }}>
      <View style={styles.heading}>
        <Text style={styles.title} accessibilityRole="header">
          {t('approval.title')}
        </Text>
        <View style={styles.badge}>
          <StatusBadge kind="application" status="approved" />
        </View>
        <Text style={styles.description}>{t(`approval.description.${roleName}`)}</Text>
      </View>
      <Button label={t('approval.signInAgain')} size="lg" onPress={signInAgain} />
    </ScreenScaffold>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    heading: { gap: space[2] },
    title: { ...typography.headline, color: colors.ink },
    badge: { alignSelf: 'flex-start' },
    description: { ...typography.body, color: colors.ink2 },
  });
}
