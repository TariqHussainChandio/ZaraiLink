// Email code screen for sign-up or password reset, with a resend timer.
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, CodeField } from '../../components';
import {
  useResendRecoveryOtp,
  useResendSignupOtp,
  useVerifyRecoveryOtp,
  useVerifySignupOtp,
} from '../hooks/auth';
import { AuthScreen } from '../components/AuthScreen';
import { formatCountdown, useResendCooldown } from '../hooks/useResendCooldown';
import { useTheme, type Theme } from '../../../theme';
import { mapAuthErrorMessage } from './mapAuthError';
import type { AuthScreenProps } from '../../../navigation/stacks/AuthNavigator';
import { useAuthText } from '../i18n/translations';

// Code entry screen with a resend button and a cooldown.
export function VerifyOtpScreen({ route, navigation }: AuthScreenProps<'VerifyOtp'>) {
  const theme = useTheme();
  const t = useAuthText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { mutateAsync: verifyRecoveryOtp } = useVerifyRecoveryOtp();
  const { mutateAsync: verifySignupOtp } = useVerifySignupOtp();
  const { mutateAsync: resendRecoveryOtp } = useResendRecoveryOtp();
  const { mutateAsync: resendSignupOtp } = useResendSignupOtp();
  const { purpose, email } = route.params;
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  // What the last resend did, on a line of its own: it is not a fault of the code in the box.
  const [resendResult, setResendResult] = useState<{ ok: boolean; text: string } | null>(null);
  // The code that brought the person here was sent a moment ago, so the wait starts now (Supabase allows one email a
  // minute); a resend sooner would only be refused.
  const { remaining, restart } = useResendCooldown();

  // Checks the code; success signs the user in or starts the password reset.
  const onVerify = async (token: string) => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      // On success this signs the user in (or, for recovery, starts a password-recovery
      // session); authStore's onAuthStateChange listener picks up the result automatically and
      // RootNavigator swaps screens with no further action needed here.
      if (purpose === 'recovery') {
        await verifyRecoveryOtp({ email, token });
      } else {
        await verifySignupOtp({ email, token });
      }
    } catch (err) {
      setError(mapAuthErrorMessage(err, t('verifyOtp.verifyFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  // Sends a new code and restarts the cooldown.
  const onResend = async () => {
    setError(null);
    setResendResult(null);
    setResending(true);
    try {
      if (purpose === 'recovery') {
        await resendRecoveryOtp(email);
      } else {
        await resendSignupOtp(email);
      }
      restart();
      setCode('');
      setResendResult({ ok: true, text: t('verifyOtp.newCodeSent') });
    } catch (err) {
      setResendResult({ ok: false, text: mapAuthErrorMessage(err, t('verifyOtp.resendFailed')) });
    } finally {
      setResending(false);
    }
  };

  const title = t(purpose === 'recovery' ? 'verifyOtp.recoveryTitle' : 'verifyOtp.signupTitle');
  const subtitle =
    purpose === 'recovery' ? t('verifyOtp.recoverySubtitle', { email }) : t('verifyOtp.signupSubtitle', { email });
  const backLabel = purpose === 'recovery' ? t('common.back') : t('verifyOtp.backToSignUp');

  return (
    <AuthScreen title={title} subtitle={subtitle} onBack={navigation.goBack}>
      <View>
        <CodeField
          label={t('common.codeFromEmail')}
          value={code}
          onChange={setCode}
          onComplete={onVerify}
          error={error ?? undefined}
        />
        {/* supabase/config.toml: `otp_expiry = 900`. Said so a person who comes back late knows to ask for a new one. */}
        <Text style={styles.helper}>{t('verifyOtp.codeLifetime')}</Text>
      </View>

      <Button label={t('common.verify')} size="lg" loading={submitting} disabled={code.length !== 6} onPress={() => onVerify(code)} />

      <View style={styles.resend}>
        {remaining > 0 ? (
          <Text style={styles.countdown} accessibilityLabel={t('verifyOtp.countdownLabel', { seconds: remaining })}>
            {t('verifyOtp.countdown', { time: formatCountdown(remaining) })}
          </Text>
        ) : (
          <Button label={t('verifyOtp.resend')} variant="secondary" fullWidth={false} loading={resending} onPress={onResend} />
        )}
        {resendResult ? (
          <Text
            style={[styles.result, resendResult.ok ? styles.resultOk : styles.resultFail]}
            accessibilityLiveRegion="polite"
          >
            {resendResult.text}
          </Text>
        ) : null}
      </View>

      <Button label={backLabel} variant="quiet" fullWidth={false} onPress={() => navigation.goBack()} style={styles.back} />
    </AuthScreen>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    helper: { ...typography.caption, color: colors.ink3 },
    resend: { gap: space[2], alignItems: 'flex-start' },
    countdown: { ...typography.body, color: colors.ink2 },
    result: { ...typography.caption },
    resultOk: { color: colors.status.success.ink },
    resultFail: { color: colors.status.danger.ink },
    back: { alignSelf: 'flex-start' },
  });
}
