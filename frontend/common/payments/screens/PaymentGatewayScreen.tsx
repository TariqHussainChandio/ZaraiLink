// Screen for the first step of paying through the payment gateway: the wallet number (JazzCash, Easypaisa) or the card.
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import {
  Banner,
  Button,
  Card,
  PhoneInput,
  isValidE164,
  PriceBreakdown,
  QueryState,
  ScreenScaffold,
  StickyActionBar,
  TextField,
} from '../../components';
import { ORDERS_ROUTES } from '../../constants/routes';
import { useOrderPaymentContext } from '../../orders';
import { usePayment, useStartGatewayPayment } from '../hooks/payments';
import { usePaymentsText } from '../i18n/translations';
import { usePaymentMethodName } from '../methods';
import { useTheme, type Theme } from '../../../theme';
import type { OrdersScreenProps } from '../../../navigation/stacks/OrdersNavigator';
import { errorMessage } from '../../../utils/errorMessage';
import type { GatewayStartBody } from '../types/payments';
import {
  cardFormValid,
  cardNumberError,
  cvcError,
  expiryError,
  type CardFieldError,
} from '../cardValidation';

// "4242424242424242" as "4242 4242 4242 4242": the card number the way it is printed.
const formatCardNumber = (text: string) =>
  text
    .replace(/\D/g, '')
    .slice(0, 19)
    .replace(/(.{4})/g, '$1 ')
    .trim();
// "1230" as "12/30": the expiry with its slash, as the person types the digits.
const formatExpiry = (text: string) => {
  const digits = text.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2
    ? `${digits.slice(0, 2)}/${digits.slice(2)}`
    : digits;
};

/** Where a buyer pays through the gateway: a mobile wallet asks for the account's number, a card for its number, expiry and
 * security code. Nothing typed here is stored (BR-14); the next screen takes the one-time code the gateway sends. */
export function PaymentGatewayScreen({
  route,
  navigation,
}: OrdersScreenProps<'PaymentGateway'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = usePaymentsText();
  const methodName = usePaymentMethodName();
  const { paymentId } = route.params;
  const query = usePayment(paymentId);
  const payment = query.data;
  const order = useOrderPaymentContext(payment?.order_id ?? '');
  const start = useStartGatewayPayment();
  const [mobile, setMobile] = useState<string | null>(null);
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  // A field counts as finished once it has lost focus; until then only definite mistakes (a wrong month, a bad checksum on a full number) are flagged.
  const [left, setLeft] = useState({
    number: false,
    expiry: false,
    cvc: false,
  });
  const leave = (field: keyof typeof left) =>
    setLeft(current => ({ ...current, [field]: true }));
  const isCard = payment?.method === 'card';

  // A payment that is already settled has nothing to enter: show its result.
  useEffect(() => {
    if (
      payment &&
      payment.status !== 'pending' &&
      payment.status !== 'processing'
    ) {
      navigation.replace(ORDERS_ROUTES.PaymentResult, { paymentId });
    }
  }, [payment, paymentId, navigation]);

  const ready = isCard
    ? cardFormValid(cardNumber, expiry, cvc)
    : isValidE164(mobile ?? '');
  const messages: Record<Exclude<CardFieldError, null>, string> = {
    incomplete: '',
    luhn: t('gateway.cardLuhn'),
    month: t('gateway.expiryMonth'),
    past: t('gateway.expiryPast'),
  };
  const fieldMessage = (error: CardFieldError, incomplete: string) =>
    error === null
      ? undefined
      : error === 'incomplete'
        ? incomplete
        : messages[error];
  const numberMessage = fieldMessage(
    cardNumberError(cardNumber, left.number),
    t('gateway.cardIncomplete'),
  );
  const expiryMessage = fieldMessage(
    expiryError(expiry, left.expiry),
    t('gateway.expiryIncomplete'),
  );
  const cvcMessage = fieldMessage(
    cvcError(cvc, left.cvc),
    t('gateway.cvcIncomplete'),
  );

  // Sends the entry to the gateway, which answers with the code screen.
  const onSubmit = async () => {
    setFailure(null);
    const body: GatewayStartBody = isCard
      ? { card_number: cardNumber, expiry, cvc }
      : { mobile: mobile ?? '' };
    try {
      const challenge = await start.mutateAsync({ paymentId, body });
      navigation.navigate(ORDERS_ROUTES.PaymentOtp, {
        paymentId,
        sentTo: challenge.sent_to,
        otpHint: challenge.otp_hint,
      });
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  const name = payment ? methodName(payment.method) : '';
  return (
    <ScreenScaffold
      footer={
        payment ? (
          <StickyActionBar>
            <Button
              label={t('gateway.sendCode')}
              size="lg"
              disabled={!ready}
              loading={start.isPending}
              onPress={onSubmit}
            />
          </StickyActionBar>
        ) : undefined
      }
    >
      <QueryState query={query} failureTitle={t('processing.loadFailed')}>
        {payment ? (
          <>
            {failure ? (
              <Banner tone="danger" title={t('gateway.startFailed')}>
                {failure}
              </Banner>
            ) : null}
            <Card style={styles.card}>
              <Text style={styles.heading} accessibilityRole="header">
                {name}
              </Text>
              {order.data ? (
                <PriceBreakdown
                  subtotal={order.data.productSubtotal}
                  delivery={order.data.deliveryCharge}
                  total={payment.amount}
                  payTo={
                    order.data.sellerName
                      ? t('shared.payTo', { name: order.data.sellerName })
                      : undefined
                  }
                />
              ) : null}
            </Card>
            <Card style={styles.card}>
              <Text style={styles.help}>
                {isCard
                  ? t('gateway.cardHelp')
                  : t('gateway.walletHelp', { method: name })}
              </Text>
              {isCard ? (
                <>
                  <TextField
                    label={t('gateway.cardNumber')}
                    keyboardType="number-pad"
                    autoComplete="off"
                    importantForAutofill="no"
                    numeric
                    value={cardNumber}
                    onChangeText={text => setCardNumber(formatCardNumber(text))}
                    onBlur={() => leave('number')}
                    error={numberMessage}
                  />
                  <TextField
                    label={t('gateway.expiry')}
                    keyboardType="number-pad"
                    autoComplete="off"
                    importantForAutofill="no"
                    numeric
                    placeholder="MM/YY"
                    value={expiry}
                    onChangeText={text => setExpiry(formatExpiry(text))}
                    onBlur={() => leave('expiry')}
                    error={expiryMessage}
                  />
                  <TextField
                    label={t('gateway.cvc')}
                    keyboardType="number-pad"
                    autoComplete="off"
                    importantForAutofill="no"
                    numeric
                    secureTextEntry
                    value={cvc}
                    onChangeText={text =>
                      setCvc(text.replace(/\D/g, '').slice(0, 4))
                    }
                    onBlur={() => leave('cvc')}
                    error={cvcMessage}
                  />
                </>
              ) : (
                <PhoneInput
                  label={t('gateway.mobileLabel')}
                  value={mobile}
                  onChange={setMobile}
                />
              )}
            </Card>
          </>
        ) : null}
      </QueryState>
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    card: { gap: space[3] },
    heading: { ...typography.title, color: colors.ink },
    help: { ...typography.body, color: colors.ink },
  });
}
