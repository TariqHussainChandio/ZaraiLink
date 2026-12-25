// Delete account screen: confirm with the password, then the account is removed.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, Text } from 'react-native';
import { z } from 'zod';
import { Button, ConfirmSheet, ScreenScaffold, TextField } from '../../components';
import { useLoginNotice } from '../../auth';
import { useDeleteOwnAccount } from '../hooks/profile';
import { useAuthStore } from '../../../state/authStore';
import { useTheme, type Theme } from '../../../theme';
import { isApiError } from '../../../services/api/errors';
import { type ProfileText, useProfileText } from '../i18n/translations';

// Built at render time from `t`, so the message is in the language the app shows (D21).
function makeDeleteAccountSchema(t: ProfileText) {
  return z.object({ password: z.string().min(1, t('deleteAccount.passwordRequired')) });
}

type DeleteAccountFormValues = z.infer<ReturnType<typeof makeDeleteAccountSchema>>;

// P4 (4A.5). No navigation prop used — on success, signOut() flips authStore's status to
// 'unauthenticated' and RootNavigator swaps to the auth flow on its own, the same way every
// other sign-out in this app already works.
export function DeleteAccountScreen() {
  const theme = useTheme();
  const t = useProfileText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const deleteAccountSchema = useMemo(() => makeDeleteAccountSchema(t), [t]);
  const { mutateAsync: deleteOwnAccount } = useDeleteOwnAccount();
  const signOut = useAuthStore(state => state.signOut);
  const leaveNotice = useLoginNotice(state => state.leave);
  // The password is checked by the server when the deletion is confirmed; it is held here only for that one request.
  const [confirming, setConfirming] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<DeleteAccountFormValues>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: '' },
  });

  // Deletes the account with the entered password; the user is then signed out.
  const deleteNow = async () => {
    if (confirming === null) return;
    try {
      await deleteOwnAccount(confirming);
    } catch (error) {
      if (isApiError(error) && error.code === 'incorrect_password') {
        // The wrong password belongs on the password field, not in a banner: close the sheet and say it there.
        setConfirming(null);
        setError('password', { message: t('deleteAccount.wrongPassword') });
        return;
      }
      // Anything else stays in the sheet, with the reason, so the person can try again without retyping.
      throw error;
    }
    // Signing out swaps the whole navigator, so the sign-in screen is told what happened through this notice.
    leaveNotice({ tone: 'success', title: t('deleteAccount.deletedTitle'), message: t('deleteAccount.deletedMessage') });
    await signOut();
  };

  return (
    <ScreenScaffold>
      <Text style={styles.warning}>{t('deleteAccount.warning')}</Text>

      <Controller
        control={control}
        name="password"
        render={({ field: { ref, onChange, onBlur, value } }) => (
          <TextField
            ref={ref}
            label={t('deleteAccount.password')}
            helper={t('deleteAccount.passwordHelper')}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={handleSubmit(values => setConfirming(values.password))}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.password?.message}
          />
        )}
      />

      <Button
        label={t('deleteAccount.submit')}
        variant="danger"
        size="lg"
        onPress={handleSubmit(values => setConfirming(values.password))}
      />

      <ConfirmSheet
        visible={confirming !== null}
        onClose={() => setConfirming(null)}
        title={t('deleteAccount.confirmTitle')}
        message={t('deleteAccount.confirmMessage')}
        confirmLabel={t('deleteAccount.confirm')}
        keepLabel={t('deleteAccount.keep')}
        destructive
        onConfirm={deleteNow}
      />
    </ScreenScaffold>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, typography }: Theme) {
  return StyleSheet.create({
    warning: { ...typography.body, color: colors.status.danger.ink },
  });
}
