// Change password screen; asks for an email code when Supabase requires it.
import { zodResolver } from '@hookform/resolvers/zod';
import { AuthError } from '@supabase/supabase-js';
import React, { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';
import { Banner, Button, CodeField, ScreenScaffold, TextField, useSnackbar } from '../../components';
import { formatCountdown, isSendRateLimited, mapAuthErrorMessage, mapPasswordFlowErrorMessage, useResendCooldown } from '../../auth';
import { newPasswordSchema, PASSWORD_HELPER } from '../../validation/password';
import { useRequestReauthentication, useUpdatePassword } from '../hooks/profile';
import { useTheme, type Theme } from '../../../theme';
import type { ProfileScreenProps } from '../../../navigation/stacks/ProfileNavigator';
import { useProfileText } from '../i18n/translations';

const changePasswordSchema = z.object({ password: newPasswordSchema });

type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

/**
 * The new password, and then, only when Supabase asks for it, the code it emails to confirm the account's owner (A3a).
 * The project requires that code for a session older than a day (secure_password_change, answered with
 * `reauthentication_needed`); for a fresher session Supabase ignores the code, so asking for one would be a step that
 * checks nothing (A3a verification, M1).
 */
export function ChangePasswordScreen({ navigation }: ProfileScreenProps<'ChangePassword'>) {
  const theme = useTheme();
  const t = useProfileText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const snackbar = useSnackbar();
  const { mutateAsync: updatePassword } = useUpdatePassword();
  const reauthenticate = useRequestReauthentication();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingPassword, setPendingPassword] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [resendResult, setResendResult] = useState<{ ok: boolean; text: string } | null>(null);
  // The code goes out when the form is sent, so the minute before another may be asked for starts then.
  const { remaining, restart } = useResendCooldown();
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { password: '' },
  });

  // Shows a success message and goes back.
  const done = () => {
    snackbar.show(t('changePassword.updated'));
    navigation.goBack();
  };

  // Tries the new password; if a code is needed, sends one and shows the code field.
  const submit = async (values: ChangePasswordFormValues) => {
    setSubmitError(null);
    try {
      await updatePassword(values.password);
      done();
    } catch (error) {
      if (!(error instanceof AuthError && error.code === 'reauthentication_needed')) {
        setSubmitError(mapPasswordFlowErrorMessage(error, t('changePassword.failed')));
        return;
      }
      try {
        await reauthenticate.mutateAsync();
        setPendingPassword(values.password);
        restart();
      } catch (sendError) {
        setSubmitError(mapPasswordFlowErrorMessage(sendError, t('changePassword.sendCodeFailed')));
      }
    }
  };

  // Saves the new password using the code from the email.
  const confirm = async (token: string) => {
    if (!pendingPassword || confirming) return;
    setSubmitError(null);
    setConfirming(true);
    try {
      await updatePassword({ password: pendingPassword, nonce: token.trim() });
      done();
    } catch (error) {
      setSubmitError(mapPasswordFlowErrorMessage(error, t('changePassword.failed')));
    } finally {
      setConfirming(false);
    }
  };

  // Sends a new code and restarts the cooldown.
  const resend = async () => {
    setResendResult(null);
    try {
      await reauthenticate.mutateAsync();
      restart();
      setCode('');
      setResendResult({ ok: true, text: t('changePassword.newCodeSent') });
    } catch (error) {
      // A send refused as too soon leaves the earlier code valid; say that, not "failed".
      setResendResult({
        ok: false,
        text: isSendRateLimited(error) ? t('changePassword.sentMomentAgo') : mapAuthErrorMessage(error, t('changePassword.resendFailed')),
      });
    }
  };

  if (pendingPassword) {
    return (
      <ScreenScaffold>
        <Text style={styles.text}>{t('changePassword.codeIntro')}</Text>
        <View>
          <CodeField label={t('changePassword.codeLabel')} value={code} onChange={setCode} onComplete={confirm} error={submitError ?? undefined} />
          <Text style={styles.helper}>{t('changePassword.codeLifetime')}</Text>
        </View>
        <Button label={t('changePassword.confirm')} size="lg" loading={confirming} disabled={code.length !== 6} onPress={() => confirm(code)} />
        <View style={styles.resend}>
          {remaining > 0 ? (
            <Text style={styles.text}>{t('changePassword.countdown', { time: formatCountdown(remaining) })}</Text>
          ) : (
            <Button label={t('changePassword.resend')} variant="secondary" fullWidth={false} loading={reauthenticate.isPending} onPress={resend} />
          )}
          {resendResult ? (
            <Text style={[styles.result, resendResult.ok ? styles.ok : styles.fail]} accessibilityLiveRegion="polite">
              {resendResult.text}
            </Text>
          ) : null}
        </View>
      </ScreenScaffold>
    );
  }

  return (
    <ScreenScaffold>
      <Controller
        control={control}
        name="password"
        render={({ field: { ref, onChange, onBlur, value } }) => (
          <TextField
            ref={ref}
            label={t('changePassword.newPassword')}
            helper={PASSWORD_HELPER}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={handleSubmit(submit)}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.password?.message}
          />
        )}
      />

      {submitError ? <Banner tone="danger" title={submitError} /> : null}

      <Button label={t('changePassword.submit')} size="lg" loading={isSubmitting || reauthenticate.isPending} onPress={handleSubmit(submit)} />
    </ScreenScaffold>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    text: { ...typography.body, color: colors.ink2 },
    helper: { ...typography.caption, color: colors.ink3 },
    resend: { gap: space[2], alignItems: 'flex-start' },
    result: { ...typography.caption },
    ok: { color: colors.status.success.ink },
    fail: { color: colors.status.danger.ink },
  });
}
