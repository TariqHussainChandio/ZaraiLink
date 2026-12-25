// Sign-in screen: email and password, then the app routes by role.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';
import { Banner, Button, TextField } from '../../components';
import { AUTH_ROUTES } from '../../constants/routes';
import { useResendSignupOtp, useSignIn } from '../hooks/auth';
import { AuthScreen } from '../components/AuthScreen';
import { useLoginNotice } from '../state/loginNotice';
import { useTheme, type Theme } from '../../../theme';
import { emailSchema } from '../../validation/email';
import { isEmailNotConfirmed, isSendRateLimited, mapPasswordFlowErrorMessage } from './mapAuthError';
import type { AuthScreenProps } from '../../../navigation/stacks/AuthNavigator';
import { type AuthText, useAuthText } from '../i18n/translations';

// Sign-in checks only that a password was given: an account may predate today's rules, and Supabase decides.
// Built at render time from `t`, so its message is in the language the app shows (D21).
function makeLoginSchema(t: AuthText) {
  return z.object({
    email: emailSchema,
    password: z.string().min(1, t('login.passwordRequired')),
  });
}

type LoginFormValues = z.infer<ReturnType<typeof makeLoginSchema>>;

// Sign-in form; also shows a notice left by the previous screen.
export function LoginScreen({ navigation }: AuthScreenProps<'Login'>) {
  const theme = useTheme();
  const t = useAuthText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const loginSchema = useMemo(() => makeLoginSchema(t), [t]);
  const { mutateAsync: signIn } = useSignIn();
  const { mutateAsync: resendSignupOtp } = useResendSignupOtp();
  const [submitError, setSubmitError] = useState<string | null>(null);
  // The email whose account is waiting for its code (AU-01): sign-in is refused until it is entered.
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [sendingCode, setSendingCode] = useState(false);
  const notice = useLoginNotice(state => state.notice);
  const clearNotice = useLoginNotice(state => state.clear);
  const {
    control,
    handleSubmit,
    setFocus,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  // An approved dealer or expert signing in again arrives with their email already in the box.
  useEffect(() => {
    if (notice?.email) setValue('email', notice.email);
  }, [notice, setValue]);

  // Signs in; if the email is not confirmed yet, offers to enter the code instead.
  const onSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    setUnconfirmedEmail(null);
    clearNotice();
    const email = values.email.trim();
    try {
      await signIn({ email, password: values.password });
    } catch (error) {
      if (isEmailNotConfirmed(error)) {
        setUnconfirmedEmail(email);
        return;
      }
      setSubmitError(mapPasswordFlowErrorMessage(error, t('login.signInFailed')));
    }
  };

  // The sign-up code may be long gone (the phone closed the app while the person fetched it from their mail), so a new one
  // is sent and the code screen opens. A send refused as too soon is fine: the code from a minute ago still works.
  const enterCode = async () => {
    if (!unconfirmedEmail || sendingCode) return;
    setSendingCode(true);
    setSubmitError(null);
    try {
      await resendSignupOtp(unconfirmedEmail);
    } catch (error) {
      if (!isSendRateLimited(error)) {
        setSubmitError(mapPasswordFlowErrorMessage(error, t('login.sendCodeFailed')));
        setSendingCode(false);
        return;
      }
    }
    setSendingCode(false);
    navigation.navigate(AUTH_ROUTES.VerifyOtp, { purpose: 'signup', email: unconfirmedEmail });
  };

  return (
    <AuthScreen brand title={t('login.title')} onBack={navigation.goBack}>
      {notice ? (
        <Banner tone={notice.tone} title={notice.title}>
          {notice.message}
        </Banner>
      ) : null}
      <View>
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
              returnKeyType="next"
              onSubmitEditing={() => setFocus('password')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.email?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field: { ref, onChange, onBlur, value } }) => (
            <TextField
              ref={ref}
              label={t('common.password')}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={handleSubmit(onSubmit)}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.password?.message}
            />
          )}
        />
      </View>

      {unconfirmedEmail ? (
        <Banner
          tone="info"
          title={t('login.unconfirmedTitle')}
          actionLabel={t('login.enterCode')}
          onAction={enterCode}
        >
          {t('login.unconfirmedBody', { email: unconfirmedEmail })}
        </Banner>
      ) : null}
      {submitError ? <Banner tone="danger" title={submitError} /> : null}

      <Button label={t('common.logIn')} size="lg" loading={isSubmitting} onPress={handleSubmit(onSubmit)} />

      <View style={styles.links}>
        <Button label={t('login.forgotPassword')} variant="quiet" fullWidth={false} onPress={() => navigation.navigate(AUTH_ROUTES.ForgotPassword)} />
        <Button label={t('common.createAccount')} variant="quiet" fullWidth={false} onPress={() => navigation.navigate(AUTH_ROUTES.CreateAccount)} />
      </View>
    </AuthScreen>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ space }: Theme) {
  return StyleSheet.create({
    links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: space[2] },
  });
}
