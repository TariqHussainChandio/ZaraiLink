// Screen for the second step of paying through the payment gateway: the one-time code the gateway sent.
import React, { useMemo, useState } from 'react';
import { Keyboard, StyleSheet, Text } from 'react-native';
import {
  Banner,
  Button,
  Card,
  CodeField,
  ScreenScaffold,
  StickyActionBar,
} from '../../components';
import { ORDERS_ROUTES } from '../../constants/routes';
import { useConfirmGatewayPayment } from '../hooks/payments';
import { usePaymentsText } from '../i18n/translations';
import { useTheme, type Theme } from '../../../theme';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';
import { isApiError } from '../../../services/api/errors';
import { errorMessage } from '../../../utils/errorMessage';

const OTP_LENGTH = 6;

/** The code step. A wrong code changes nothing and says so under the boxes; the right one lets the gateway answer, and the
 * app goes to the receipt (paid or declined) or, when the gateway has not answered, to the waiting screen. */
export function PaymentOtpScreen({
  route,
  navigation,
}: OrdersScreenProps<'PaymentOtp'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = usePaymentsText();
  const { paymentId, sentTo, otpHint } = route.params;
  const confirm = useConfirmGatewayPayment();
  const [otp, setOtp] = useState('');
  const [wrong, setWrong] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  // Sends the code and moves on with the gateway's answer.
  const onConfirm = async (code: string) => {
    setWrong(false);
    setFailure(null);
    try {
      const payment = await confirm.mutateAsync({ paymentId, otp: code });
      // The next screen has no input, and Android otherwise leaves the number pad open over it.
      Keyboard.dismiss();
      navigation.replace(
        payment.status === 'processing'
          ? ORDERS_ROUTES.PaymentProcessing
          : ORDERS_ROUTES.PaymentResult,
        { paymentId },
      );
    } catch (error) {
      if (isApiError(error) && error.status === 422) setWrong(true);
      else if (isApiError(error) && error.code === 'code_expired') setExpired(true);
      else setFailure(errorMessage(error));
    }
  };

  return (
    <ScreenScaffold
      footer={
        <StickyActionBar>
          <Button
            label={t('otp.confirm')}
            size="lg"
            // A rejected code is not sent again until it is edited: each send uses one of the five tries.
            disabled={otp.length !== OTP_LENGTH || wrong}
            loading={confirm.isPending}
            onPress={() => onConfirm(otp)}
          />
        </StickyActionBar>
      }
    >
      {failure ? (
        <Banner tone="danger" title={t('otp.failed')}>
          {failure}
        </Banner>
      ) : null}
      {expired ? (
        <>
          <Banner tone="warning" title={t('otp.expired')} />
          {/* Back to the number or card: entering it again sends a fresh code. */}
          <Button label={t('otp.newCode')} variant="secondary" onPress={() => navigation.replace(ORDERS_ROUTES.PaymentGateway, { paymentId })} />
        </>
      ) : null}
      <Card style={styles.card}>
        <Text style={styles.body}>{t('otp.intro', { to: sentTo })}</Text>
        <CodeField
          value={otp}
          onChange={next => {
            setOtp(next);
            setWrong(false);
          }}
          length={OTP_LENGTH}
          label={t('otp.label')}
          error={wrong ? t('otp.wrong') : undefined}
          onComplete={onConfirm}
        />
        <Text style={styles.hint}>{t('otp.hint', { code: otpHint })}</Text>
        <Text style={styles.hint}>{t('otp.limit')}</Text>
      </Card>
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    card: { gap: space[3] },
    body: { ...typography.body, color: colors.ink },
    hint: { ...typography.caption, color: colors.ink2 },
  });
}
