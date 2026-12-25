// Forgot password screen: asks for the email and sends a reset code.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Banner, Button, TextField } from '../../components';
import { AUTH_ROUTES } from '../../constants/routes';
import { useResetPassword } from '../hooks/auth';
import { AuthScreen } from '../components/AuthScreen';
import { emailSchema } from '../../validation/email';
import { mapPasswordFlowErrorMessage } from './mapAuthError';
import type { AuthScreenProps } from '../../../navigation/stacks/AuthNavigator';
import { useAuthText } from '../i18n/translations';

// Trimmed first (emailSchema): a space after a pasted address is the commonest reason an email "is not valid".
const forgotPasswordSchema = z.object({
  email: emailSchema,
});

type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

// Email form that sends a reset code and opens the code screen.
export function ForgotPasswordScreen({ navigation }: AuthScreenProps<'ForgotPassword'>) {
  const t = useAuthText();
  const { mutateAsync: resetPassword } = useResetPassword();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  // P4 (4B.4): a numeric code (VerifyOtpScreen), not a link — resetPassword() no longer takes a
  // redirectTo, so there's nothing to wait for here; move straight to entering the code.
  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setSubmitError(null);
    const email = values.email.trim();
    try {
      await resetPassword(email);
      navigation.navigate(AUTH_ROUTES.VerifyOtp, { purpose: 'recovery', email });
    } catch (error) {
      setSubmitError(mapPasswordFlowErrorMessage(error, t('forgotPassword.sendCodeFailed')));
    }
  };

  return (
    <AuthScreen
      title={t('forgotPassword.title')}
      subtitle={t('forgotPassword.subtitle')}
      onBack={navigation.goBack}
    >
      <Controller
        control={control}
        name="email"
        render={({ field: { ref, onChange, onBlur, value } }) => (
          <TextField
            ref={ref}
            label={t('common.email')}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="go"
            onSubmitEditing={handleSubmit(onSubmit)}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.email?.message}
          />
        )}
      />

      {submitError ? <Banner tone="danger" title={submitError} /> : null}

      <Button label={t('forgotPassword.sendCode')} size="lg" loading={isSubmitting} onPress={handleSubmit(onSubmit)} />
      <Button label={t('forgotPassword.backToSignIn')} variant="quiet" fullWidth={false} onPress={() => navigation.goBack()} />
    </AuthScreen>
  );
}
