// Checkout: a delivery charge line per seller (BR-09), totals and the place order button.
import { ShoppingCart } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  ListGroup,
  ListRow,
  PriceBreakdown,
  Price,
  ScreenScaffold,
  StatusBadge,
  StickyActionBar,
  TextField,
} from '../../components';
import { GATEWAY_METHODS, PaymentMethodOptions, useInitiatePayment, usePaymentMethodName, type PaymentMethod } from '../../payments';
import { digitsOnly, parseWhole } from '../../marketplace';
import { APP_TABS, ORDERS_ROUTES } from '../../constants/routes';
import { useCartListings, useCheckout } from '../hooks/orders';
import { useOrdersText } from '../i18n/translations';
import { currentPrice, groupBySeller, productsTotal, sellerLabel } from '../utils/cartGroups';
import type { Order } from '../types/orders';
import { useAuthStore } from '../../../state/authStore';
import { useCartStore } from '../../../state/cartStore';
import { navigateInTab } from '../../../navigation/navigateInTab';
import { openMarket } from '../../../navigation/openMarket';
import { useAppTabNavigation } from '../../../navigation/stacks/useAppTabNavigation';
import { useTheme, type Theme } from '../../../theme';
import type { MarketplaceScreenProps } from '../../../navigation/stacks/MarketplaceNavigator';
import { errorMessage } from '../../../utils/errorMessage';
import { formatAmount, formatRs } from '../../../utils/money';
import { useUnitLabel } from '../../reference-data';

/** One placed order, with the seller's name from the cart (which is cleared once the order exists) and the payment that
 * was started for it (null when it could not be started). */
interface PlacedOrder {
  order: Order;
  sellerName: string;
  method: PaymentMethod;
  paymentId: string | null;
}

/** Checkout: one section per seller, each with its own delivery charge, price breakdown and way to pay, and one total in the
 * action bar. Placing the order also starts each payment, so there is no separate "Pay now" step afterwards (MK-05). BR-09: the
 * delivery charge is its own line. BR-11: the buyer pays the seller directly; ZaraiLink holds nothing. */
export function CheckoutScreen({ navigation }: MarketplaceScreenProps<'Checkout'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useOrdersText();
  const unitLabel = useUnitLabel();
  const methodName = usePaymentMethodName();
  const userId = useAuthStore(state => state.user?.id);
  const tabs = useAppTabNavigation();
  const { items, clear } = useCartStore();
  const checkout = useCheckout();
  const initiatePayment = useInitiatePayment();
  const listings = useCartListings(items.map(item => item.listingId));
  const groups = useMemo(() => groupBySeller(items), [items]);

  // BR-09: delivery is a separate, explicit charge the buyer enters per seller (empty means none: the buyer collects).
  // The seller can still reject or cancel the order if they do not agree with it.
  const [deliveryText, setDeliveryText] = useState<Record<string, string>>({});
  const [methods, setMethods] = useState<Record<string, PaymentMethod>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [placed, setPlaced] = useState<PlacedOrder[] | null>(null);

  // The delivery charge typed for a seller, or 0.
  const deliveryOf = (sellerId: string) => parseWhole(deliveryText[sellerId] ?? '') ?? 0;
  const grandTotal = groups.reduce((sum, group) => sum + productsTotal(group.items, listings) + deliveryOf(group.sellerId), 0);

  // Places one order per seller, then starts each payment with the chosen method.
  const onPlace = async () => {
    if (!userId) return;
    setFailure(null);
    try {
      const deliveryChargeBySeller: Record<string, number> = {};
      for (const group of groups) deliveryChargeBySeller[group.sellerId] = deliveryOf(group.sellerId);
      const names = new Map(groups.map(group => [group.sellerId, sellerLabel(group, listings, t('shared.seller')).name]));
      const orders = await checkout.mutateAsync({ items, deliveryChargeBySeller });
      clear();
      // The payment is started for each order with the method chosen for that seller. If one fails the order still
      // exists; its row says so and the order screen offers "Choose how to pay".
      const results = await Promise.all(
        orders.map(async order => {
          const method = methods[order.seller_id] ?? 'cod';
          const payment = await initiatePayment.mutateAsync({ orderId: order.id, method }).catch(() => null);
          return { order, sellerName: names.get(order.seller_id) ?? t('shared.seller'), method, paymentId: payment?.id ?? null };
        }),
      );
      setPlaced(results);
      // A wallet or card order is paid now: the first one opens its payment, and the others are paid from the list below
      // or from their order. Cash on delivery waits for the seller, as before.
      const toPay = results.find(result => result.paymentId && GATEWAY_METHODS.includes(result.method));
      if (toPay?.paymentId) navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.PaymentGateway, { paymentId: toPay.paymentId });
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  if (placed) {
    const count = placed.length;
    return (
      <ScreenScaffold
        footer={
          <StickyActionBar>
            <Button
              label={t('checkout.continue')}
              size="lg"
              onPress={() => {
                // The checkout closes, and the market opens whether checkout started from Market or the buyer's Cart tab (D20).
                navigation.popToTop();
                openMarket(navigation);
              }}
            />
          </StickyActionBar>
        }
      >
        <Banner tone="success" title={t('checkout.placed', { count })}>
          {t('checkout.placedBody')}
        </Banner>
        <ListGroup>
          {placed.map(({ order, sellerName, method, paymentId }) => {
            const payNow = paymentId !== null && GATEWAY_METHODS.includes(method);
            return (
              <ListRow
                key={order.id}
                title={sellerName}
                meta={
                  paymentId === null
                    ? t('checkout.choosePayMeta', { total: formatRs(order.total) })
                    : payNow
                      ? t('checkout.payNowMeta', { total: formatRs(order.total), method: methodName(method) })
                      : `${formatRs(order.total)} · ${methodName(method)}`
                }
                status={<StatusBadge kind="order" status={order.status} />}
                onPress={() =>
                  payNow
                    ? navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.PaymentGateway, { paymentId })
                    : navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.OrderDetail, { orderId: order.id })
                }
              />
            );
          })}
        </ListGroup>
      </ScreenScaffold>
    );
  }

  if (items.length === 0) {
    return (
      <ScreenScaffold>
        <EmptyState
          icon={ShoppingCart}
          title={t('shared.emptyCart')}
          description={t('checkout.emptyDescription')}
          actionLabel={t('shared.browse')}
          onAction={() => openMarket(navigation)}
        />
      </ScreenScaffold>
    );
  }

  const busy = checkout.isPending || initiatePayment.isPending;
  return (
    <ScreenScaffold
      footer={
        <StickyActionBar leading={<Price amount={grandTotal} unit={t('checkout.totalWithDelivery')} size="md" />}>
          <Button
            label={t('checkout.place', { count: groups.length })}
            size="lg"
            loading={busy}
            onPress={onPlace}
          />
        </StickyActionBar>
      }
    >
      {failure ? (
        <Banner tone="danger" title={t('checkout.failed')}>
          {failure}
        </Banner>
      ) : null}
      {groups.map(group => {
        const seller = sellerLabel(group, listings, t('shared.seller'));
        const subtotal = productsTotal(group.items, listings);
        const method = methods[group.sellerId] ?? 'cod';
        return (
          <Card key={group.sellerId} style={styles.seller}>
            <Text style={styles.sellerName} accessibilityRole="header">
              {seller.city ? `${seller.name} · ${seller.city}` : seller.name}
            </Text>
            <View style={styles.lines}>
              {group.items.map(item => (
                <View key={item.listingId} style={styles.line} accessible accessibilityLabel={`${item.quantity} ${unitLabel(item.unit)} ${item.title}, ${formatRs(currentPrice(item, listings) * item.quantity)}`}>
                  <Text style={styles.lineLabel}>{`${formatAmount(item.quantity)} ${unitLabel(item.unit)} × ${item.title}`}</Text>
                  <Text style={styles.lineAmount}>{formatRs(currentPrice(item, listings) * item.quantity)}</Text>
                </View>
              ))}
            </View>
            <TextField
              label={t('checkout.deliveryCharge')}
              optional
              prefix="Rs"
              numeric
              keyboardType="number-pad"
              placeholder="0"
              helper={t('checkout.deliveryHelper', { name: seller.name })}
              value={deliveryText[group.sellerId] ?? ''}
              // Digits only, so a pasted "1,500" is 1500 and never 0 (MK-04).
              onChangeText={text => setDeliveryText(current => ({ ...current, [group.sellerId]: digitsOnly(text) }))}
            />
            <PriceBreakdown
              subtotal={subtotal}
              delivery={deliveryOf(group.sellerId)}
              payTo={t('checkout.payTo', { name: seller.name })}
            />
            <PaymentMethodOptions
              value={method}
              onChange={next => setMethods(current => ({ ...current, [group.sellerId]: next }))}
              sellerName={seller.name}
              label={t('checkout.howPay', { name: seller.name })}
            />
          </Card>
        );
      })}
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    seller: { gap: space[4] },
    sellerName: { ...typography.title, color: colors.ink },
    lines: { gap: space[2] },
    line: { flexDirection: 'row', justifyContent: 'space-between', gap: space[3] },
    lineLabel: { ...typography.body, flex: 1, color: colors.ink },
    lineAmount: { ...typography.figure, color: colors.ink },
  });
}
