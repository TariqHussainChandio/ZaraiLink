// Two-step verification screen: turn the authenticator app on or off.
import { ShieldCheck } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Banner, Button, CodeField, ConfirmSheet, ScreenScaffold, Skeleton } from '../../components';
import {
  useEnrollTotp,
  useUnenrollTotp,
  useVerifiedTotpFactor,
  useVerifyTotpEnrollment,
  type TotpEnrollment,
  mapMfaErrorMessage,
} from '../../auth';
import { useTheme, type Theme } from '../../../theme';
import type { ProfileScreenProps } from '../../../navigation/stacks/ProfileNavigator';
import { useProfileText } from '../i18n/translations';

type ScreenState = 'loading' | 'enrolled' | 'not-enrolled' | 'enrolling';

// Optional sign-in protection for farmers, buyers, dealers and experts (D19): once on, the app asks for a code from the
// authenticator app after the password at every sign-in (authStore). The admin has no second factor and never sees this
// screen.
export function MfaEnrollmentScreen(_props: ProfileScreenProps<'MfaEnrollment'>) {
  const theme = useTheme();
  const t = useProfileText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  // What the user did on this screen (enrolled, disabled) overrides what was read on load.
  const [stateOverride, setState] = useState<ScreenState | null>(null);
  const [factorOverride, setVerifiedFactorId] = useState<string | null | undefined>(undefined);
  const [enrollment, setEnrollment] = useState<TotpEnrollment | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmingOff, setConfirmingOff] = useState(false);

  const factorQuery = useVerifiedTotpFactor();
  const { mutateAsync: enrollTotp } = useEnrollTotp();
  const { mutateAsync: verifyEnrollment } = useVerifyTotpEnrollment();
  const { mutateAsync: unenrollTotp } = useUnenrollTotp();

  const { data: loadedFactorId, error: loadError, isPending: loadingFactor } = factorQuery;
  // A factor enrolled in an earlier session (read on load) or one verified just now: either is what onDisable needs.
  const verifiedFactorId = factorOverride !== undefined ? factorOverride : (loadedFactorId ?? null);
  const loadedState: ScreenState = loadingFactor ? 'loading' : loadedFactorId ? 'enrolled' : 'not-enrolled';
  const state = stateOverride ?? loadedState;
  const loadErrorMessage = loadError ? t('mfa.loadFailed') : null;

  // Starts the setup and gets the key for the authenticator app.
  const onStartEnroll = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await enrollTotp();
      setEnrollment(result);
      setState('enrolling');
    } catch (err) {
      setError(mapMfaErrorMessage(err, t('mfa.startFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  // Confirms the setup with the first code from the authenticator app.
  const onVerify = async (token: string) => {
    if (!enrollment || submitting) return;
    setCodeError(null);
    setSubmitting(true);
    try {
      await verifyEnrollment({ factorId: enrollment.factorId, code: token });
      setVerifiedFactorId(enrollment.factorId);
      setState('enrolled');
    } catch (err) {
      setCodeError(mapMfaErrorMessage(err, t('mfa.codeWrong')));
    } finally {
      setSubmitting(false);
    }
  };

  // Opens the authenticator app with the key already in it: a phone cannot scan a QR code shown on its own screen.
  const openAuthenticator = async () => {
    if (!enrollment) return;
    setError(null);
    try {
      await Linking.openURL(enrollment.uri);
    } catch {
      setError(t('mfa.noAuthenticatorApp'));
    }
  };

  // Rethrows: the confirm sheet shows a refusal inside itself and stays open.
  const onDisable = async () => {
    if (!verifiedFactorId) return;
    try {
      await unenrollTotp(verifiedFactorId);
    } catch (err) {
      throw new Error(mapMfaErrorMessage(err, t('mfa.turnOffFailed')));
    }
    setVerifiedFactorId(null);
    setEnrollment(null);
    setCode('');
    setState('not-enrolled');
  };

  if (state === 'loading') {
    return (
      <ScreenScaffold>
        <View accessibilityLabel={t('mfa.checking')} accessibilityRole="progressbar" style={styles.loading}>
          <Skeleton style={styles.skeletonLine} />
          <Skeleton style={styles.skeletonButton} />
        </View>
      </ScreenScaffold>
    );
  }

  return (
    <ScreenScaffold>
      <Text style={styles.subtitle}>{t('mfa.intro')}</Text>

      {error ?? loadErrorMessage ? (
        // Only the failed status read can be retried from here; an action's error clears on its next try (A8).
        <Banner
          tone="danger"
          title={error ?? loadErrorMessage ?? undefined}
          actionLabel={!error && loadError && !factorQuery.isFetching ? t('mfa.retry') : undefined}
          onAction={() => {
            factorQuery.refetch();
          }}
        />
      ) : null}

      {state === 'enrolled' ? (
        <>
          <View style={styles.on}>
            <ShieldCheck color={theme.colors.status.success.mark} size={theme.size.iconMd} strokeWidth={theme.size.iconStroke} />
            <Text style={styles.onText}>{t('mfa.on')}</Text>
          </View>
          <Button label={t('mfa.turnOff')} variant="dangerQuiet" onPress={() => setConfirmingOff(true)} />
        </>
      ) : null}

      {state === 'not-enrolled' ? (
        <Button label={t('mfa.setUp')} size="lg" loading={submitting} onPress={onStartEnroll} />
      ) : null}

      {state === 'enrolling' && enrollment ? (
        <>
          <Text style={styles.step}>{t('mfa.step1')}</Text>
          <Button label={t('mfa.openApp')} variant="secondary" onPress={openAuthenticator} />
          <Text style={styles.body}>{t('mfa.scanHint')}</Text>
          {/* A QR code needs a light quiet zone around it to scan, so it sits on chalk, which is the same in the dark theme
              (the dark `surface` would make it unreadable to the scanner). */}
          <View style={styles.qrContainer}>
            <SvgXml
              accessible
              accessibilityRole="image"
              accessibilityLabel={t('mfa.qrLabel')}
              xml={enrollment.qrCodeSvg}
              width={theme.size.qrCode}
              height={theme.size.qrCode}
            />
          </View>
          <Text style={styles.body}>{t('mfa.keyHint')}</Text>
          <Text selectable style={styles.secret}>
            {enrollment.secret}
          </Text>

          <Text style={styles.step}>{t('mfa.step2')}</Text>
          <CodeField label={t('mfa.codeLabel')} value={code} onChange={setCode} onComplete={onVerify} error={codeError ?? undefined} />
          <Button label={t('mfa.verify')} size="lg" loading={submitting} disabled={code.length !== 6} onPress={() => onVerify(code)} />
        </>
      ) : null}

      <ConfirmSheet
        visible={confirmingOff}
        onClose={() => setConfirmingOff(false)}
        title={t('mfa.confirmTitle')}
        message={t('mfa.confirmMessage')}
        confirmLabel={t('mfa.confirm')}
        keepLabel={t('mfa.keep')}
        destructive
        onConfirm={onDisable}
      />
    </ScreenScaffold>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, space, size, typography, radius }: Theme) {
  return StyleSheet.create({
    subtitle: { ...typography.body, color: colors.ink2 },
    body: { ...typography.body, color: colors.ink2 },
    step: { ...typography.title, color: colors.ink },
    loading: { gap: space[3] },
    skeletonLine: { height: size.iconLg },
    skeletonButton: { height: size.buttonLg },
    on: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
    onText: { ...typography.bodyStrong, color: colors.status.success.ink, flexShrink: 1 },
    qrContainer: {
      alignItems: 'center',
      padding: space[3],
      backgroundColor: colors.onBoard,
      borderRadius: radius.sm,
      alignSelf: 'flex-start',
    },
    // The setup key is typed by hand into an authenticator app: the mono face keeps 0/O and 1/l apart.
    secret: { ...typography.code, color: colors.ink },
  });
}
