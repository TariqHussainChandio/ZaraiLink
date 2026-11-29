// Asks for the authenticator app code to finish signing in.
import React, { useState } from 'react';
import { Button, CodeField } from '../../components';
import { useVerifySecondFactor } from '../hooks/mfa';
import { useAuthStore } from '../../../state/authStore';
import { AuthScreen } from '../components/AuthScreen';
import { mapMfaErrorMessage } from './mapAuthError';
import { useAuthText } from '../i18n/translations';

/**
 * The second factor at sign-in, for anyone who turned on two-step verification in their Account (optional; the admin
 * has none, D19). Their shell opens only after the code. A correct code makes Supabase issue the stronger session, which
 * the auth store picks up from its own listener.
 */
export function SecondFactorScreen() {
  const t = useAuthText();
  const signOut = useAuthStore(state => state.signOut);
  const verify = useVerifySecondFactor();
  const [code, setCode] = useState('');

  // Checks the code unless a check is already running.
  const submit = (value: string) => {
    if (!verify.isPending) verify.mutate(value);
  };

  return (
    <AuthScreen title={t('secondFactor.title')} subtitle={t('secondFactor.subtitle')}>
      <CodeField
        label={t('common.authenticationCode')}
        value={code}
        onChange={setCode}
        onComplete={submit}
        error={verify.error ? mapMfaErrorMessage(verify.error, t('secondFactor.failed')) : undefined}
      />
      <Button label={t('common.verify')} size="lg" onPress={() => submit(code)} loading={verify.isPending} disabled={code.length !== 6} />
      <Button label={t('common.signOut')} variant="secondary" onPress={signOut} />
    </AuthScreen>
  );
}
