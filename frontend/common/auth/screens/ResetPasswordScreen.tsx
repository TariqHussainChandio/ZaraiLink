// Set-new-password screen shown after the reset code is accepted.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Banner, Button, TextField, useToast } from '../../components';
import { useUpdatePassword } from '../../profile';
import { newPasswordSchema, PASSWORD_HELPER } from '../../validation/password';
import { useAuthStore } from '../../../state/authStore';
import { AuthScreen } from '../components/AuthScreen';
import { mapPasswordFlowErrorMessage } from './mapAuthError';
import { useAuthText } from '../i18n/translations';

// Typed once, with Show: a second field would repeat nothing the person cannot already see.
const resetPasswordSchema = z.object({ password: newPasswordSchema });

type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

// Rendered directly by RootNavigator when authStore's status is 'passwordRecovery' (the reset code was just entered and
// exchanged for a session): no navigation props and no route params, unlike ChangePasswordScreen, its signed-in
// counterpart. On success, `updatePassword` triggers a USER_UPDATED auth event that authStore's existing applySession
// path picks up, flipping status to 'authenticated'; RootNavigator then swaps to the app shell with nothing more to do
// here.
export function ResetPasswordScreen() {
  const t = useAuthText();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const updatePassword = useUpdatePassword();
  const toast = useToast();
  // The recovery session is a real session and this screen has nothing behind it, so Cancel ends the session.
  const signOut = useAuthStore(state => state.signOut);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '' },
  });

  // Saves the new password and shows a toast.
  const onSubmit = async (values: ResetPasswordFormValues) => {
    setSubmitError(null);
    try {
      await updatePassword.mutateAsync(values.password);
      toast.success(t('resetPassword.changed'));
    } catch (error) {
      setSubmitError(mapPasswordFlowErrorMessage(error, t('resetPassword.failed')));
    }
  };

  return (
    <AuthScreen title={t('resetPassword.title')} subtitle={t('resetPassword.subtitle')}>
      <Controller
        control={control}
        name="password"
        render={({ field: { ref, onChange, onBlur, value } }) => (
          <TextField
            ref={ref}
            label={t('resetPassword.newPassword')}
            helper={PASSWORD_HELPER}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={handleSubmit(onSubmit)}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.password?.message}
          />
        )}
      />

      {submitError ? <Banner tone="danger" title={submitError} /> : null}

      <Button label={t('resetPassword.submit')} size="lg" loading={isSubmitting} onPress={handleSubmit(onSubmit)} />
      <Button label={t('resetPassword.cancel')} variant="quiet" fullWidth={false} onPress={signOut} />
    </AuthScreen>
  );
}
