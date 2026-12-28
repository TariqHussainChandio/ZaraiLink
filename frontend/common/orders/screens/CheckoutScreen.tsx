// Checkout: how to receive the goods, each seller's delivery charge on its own line (BR-09), totals and place order.
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheck, Clock, ShoppingCart } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  ListGroup,
  ListRow,
  PriceBreakdown,
  Price,
  ConfirmSheet,
  ScreenScaffold,
  StateArt,
  StatusBadge,
  StepIndicator,
  StickyActionBar,
  useSnackbar,
} from '../../components';
import { useAddresses, useDeleteAddress, useMakeDefaultAddress, useSaveAddress, type SavedAddress } from '../../profile';
import { DeliveryStep, makeDeliverySchema, NEW_ADDRESS, type DeliveryValues } from '../components/DeliveryStep';
import { GATEWAY_METHODS, PaymentMethodOptions, useInitiatePayment, usePayment, usePaymentMethodName, type PaymentMethod } from '../../payments';
import { APP_TABS, ORDERS_ROUTES } from '../../constants/routes';
import { useCartListings, useCheckout } from '../hooks/orders';
import { useOrdersText } from '../i18n/translations';
import { currentPrice, groupBySeller, productsTotal, sellerDeliveryCharge, sellerLabel, type SellerGroup } from '../utils/cartGroups';
import type { Order } from '../types/orders';
import { useAuthStore } from '../../../state/authStore';
import { useCartStore } from '../../../state/cartStore';
import { navigateInTab } from '../../../navigation/navigateInTab';
import { openMarket } from '../../../navigation/openMarket';
import { useAppTabNavigation } from '../../../navigation/stacks/useAppTabNavigation';
import { useTheme, type Theme } from '../../../theme';
import type { MarketplaceScreenProps } from '../../../navigation/stacks/MarketplaceNavigator';
import { errorMessage } from '../../../utils/errorMessage';
import { ApiError } from '../../../services/api/errors';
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

/** Checkout in three steps (U4): delivery details once; a way to pay for each seller; then a review with each seller's
 * lines, delivery charge and price breakdown, where the order is placed. The total stays in the action bar. Placing the order also starts each payment, so there is no separate "Pay now" step afterwards (MK-05). BR-09: the
 * delivery charge is its own line. BR-11: the buyer pays the seller directly; ZaraiLink holds nothing. */
export function CheckoutScreen({ navigation }: MarketplaceScreenProps<'Checkout'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useOrdersText();
  const unitLabel = useUnitLabel();
  const userId = useAuthStore(state => state.user?.id);
  const tabs = useAppTabNavigation();
  const { items, clear } = useCartStore();
  const checkout = useCheckout();
  const initiatePayment = useInitiatePayment();
  const { listings, loading, retry } = useCartListings(items.map(item => item.listingId));
  const profile = useAuthStore(state => state.profile);
  const groups = useMemo(() => groupBySeller(items), [items]);

  const [methods, setMethods] = useState<Record<string, PaymentMethod>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [placed, setPlaced] = useState<PlacedOrder[] | null>(null);
  const schema = useMemo(() => makeDeliverySchema(t), [t]);
  const { control, handleSubmit, watch, setFocus, setValue, getValues, formState } = useForm<DeliveryValues>({
    resolver: zodResolver(schema),
    // Filled from the profile; what is typed here applies to this order only.
    defaultValues: {
      fulfilment: 'delivery',
      address: [profile?.street, profile?.village].filter(Boolean).join(', '),
      city: profile?.city ?? '',
      phone: profile?.phone ?? null,
      note: '',
      save: false,
      label: '',
    },
  });
  const fulfilment = watch('fulfilment');
  const saving = watch('save');
  const paymentMethodName = usePaymentMethodName();
  const snackbar = useSnackbar();
  const saveAddress = useSaveAddress();
  const makeDefault = useMakeDefaultAddress();
  const deleteAddress = useDeleteAddress();
  const [removing, setRemoving] = useState<SavedAddress | null>(null);
  const saved = useAddresses(Boolean(userId)).data;
  const [chosen, setChosen] = useState<string>(NEW_ADDRESS);
  const [step, setStep] = useState(0);

  // Puts a saved address into the fields; "new" leaves what is there for the buyer to change.
  const fill = useCallback(
    (entry: SavedAddress) => {
      setChosen(entry.id);
      setValue('address', entry.address);
      setValue('city', entry.city);
      setValue('phone', entry.phone);
      setValue('save', false);
    },
    [setValue],
  );
  const choose = (id: string) => {
    const entry = saved?.find(candidate => candidate.id === id);
    if (entry) fill(entry);
    else setChosen(NEW_ADDRESS);
  };

  // The default saved address wins over the profile's, once, and not over what the buyer already typed.
  const preferred = saved?.find(entry => entry.is_default) ?? saved?.[0];
  const prefilled = useRef(false);
  const { isDirty } = formState;
  useEffect(() => {
    if (!preferred || prefilled.current) return;
    prefilled.current = true;
    if (!isDirty) fill(preferred);
  }, [preferred, isDirty, fill]);

  // The phone's Back button goes to the step before, not out of checkout.
  useEffect(() => {
    if (step === 0 || placed) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (navigation.isFocused?.() === false) return false;
      setStep(current => current - 1);
      return true;
    });
    return () => subscription.remove();
  }, [step, placed, navigation]);

  // BR-09: the delivery charge is the seller's own, never typed by the buyer; collecting costs nothing. Null while the
  // seller's listing is not loaded.
  const deliveryOf = (group: SellerGroup) => (fulfilment === 'pickup' ? 0 : sellerDeliveryCharge(group, listings));
  const totalOf = (group: SellerGroup) => productsTotal(group.items, listings) + (deliveryOf(group) ?? 0);
  const grandTotal = groups.reduce((sum, group) => sum + totalOf(group), 0);
  // An order is placed only at a total the buyer has seen, so every seller's listing must have loaded.
  const unknown = !loading && groups.some(group => group.items.some(item => !listings.has(item.listingId)));

  // Places one order per seller, then starts each payment with the chosen method.
  const onPlace = async (values: DeliveryValues) => {
    if (!userId) return;
    setFailure(null);
    try {
      const names = new Map(groups.map(group => [group.sellerId, sellerLabel(group, listings, t('shared.seller')).name]));
      const delivering = values.fulfilment === 'delivery';
      const orders = await checkout.mutateAsync({
        cart_items: items.map(item => ({ listing_id: item.listingId, quantity: item.quantity })),
        fulfilment: values.fulfilment,
        delivery_address: delivering ? values.address : null,
        delivery_city: delivering ? values.city : null,
        contact_phone: values.phone ?? '',
        buyer_note: values.note || null,
        payment_methods: Object.fromEntries(groups.map(group => [group.sellerId, methods[group.sellerId] ?? 'cod'])),
        expected_totals: Object.fromEntries(groups.map(group => [group.sellerId, totalOf(group)])),
      });
      clear();
      // Saving the address is separate from the order: if it fails the order still stands, and the buyer is told.
      if (values.save && delivering && chosen === NEW_ADDRESS) {
        saveAddress
          .mutateAsync({
            label: values.label || values.city.slice(0, 40),
            address: values.address,
            city: values.city,
            phone: values.phone ?? '',
          })
          .catch(() => snackbar.show(t('checkout.addressNotSaved')));
      }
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
      // A wallet or card order is paid now. With one order its payment opens; with several (D27) the list below shows
      // which are paid and which are still to pay. Cash on delivery waits for the seller.
      const toPay = results.length === 1 ? results.find(result => result.paymentId && GATEWAY_METHODS.includes(result.method)) : undefined;
      if (toPay?.paymentId) navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.PaymentGateway, { paymentId: toPay.paymentId });
    } catch (error) {
      setFailure(
        error instanceof ApiError && error.code === 'checkout_changed' ? t('checkout.changed') : errorMessage(error),
      );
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
        <View style={styles.art}>
          {placed.some(entry => GATEWAY_METHODS.includes(entry.method)) ? (
            <StateArt icon={Clock} />
          ) : (
            <StateArt icon={CircleCheck} tone="success" />
          )}
        </View>
        {placed.some(entry => GATEWAY_METHODS.includes(entry.method)) ? (
          <Banner tone="info" title={t('checkout.toPayTitle')}>
            {t('checkout.toPayBody')}
          </Banner>
        ) : (
          <Banner tone="success" title={t('checkout.placed', { count })}>
            {t('checkout.placedBody')}
          </Banner>
        )}
        <ListGroup>
          {placed.map(entry => (
            <PlacedOrderRow key={entry.order.id} {...entry} />
          ))}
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
  const steps = [t('checkout.steps.delivery'), t('checkout.steps.payment'), t('checkout.steps.review')];
  const last = steps.length - 1;
  // Each step is checked before the next: the delivery form is the only one that can be wrong.
  const next = step === 0 ? handleSubmit(() => setStep(1)) : () => setStep(current => current + 1);
  const review = step === last ? getValues() : null;
  const sellerHeading = (group: SellerGroup) => {
    const seller = sellerLabel(group, listings, t('shared.seller'));
    return (
      <Text style={styles.sellerName} accessibilityRole="header">
        {seller.city ? `${seller.name} · ${seller.city}` : seller.name}
      </Text>
    );
  };

  return (
    <ScreenScaffold
      // A new step starts at its top; the form keeps its values.
      key={step}
      footer={
        <StickyActionBar leading={<Price amount={grandTotal} unit={t('checkout.totalWithDelivery')} size="md" />}>
          {step === last ? (
            <Button
              label={t('checkout.place', { count: groups.length })}
              size="lg"
              loading={busy}
              disabled={loading || unknown}
              onPress={handleSubmit(onPlace, () => setStep(0))}
            />
          ) : (
            <Button label={t('checkout.next')} size="lg" onPress={next} />
          )}
        </StickyActionBar>
      }
    >
      <StepIndicator steps={steps} current={step} />
      <ConfirmSheet
        visible={removing !== null}
        title={t('checkout.removeTitle', { label: removing?.label ?? '' })}
        message={t('checkout.removeMessage')}
        confirmLabel={t('checkout.removeAddress')}
        destructive
        onConfirm={async () => {
          if (!removing) return;
          await deleteAddress.mutateAsync(removing.id);
          // The fields keep what was in them; they are now an unsaved address.
          setChosen(NEW_ADDRESS);
        }}
        onClose={() => setRemoving(null)}
      />
      {failure ? (
        <Banner tone="danger" title={t('checkout.failed')}>
          {failure}
        </Banner>
      ) : null}
      {unknown ? (
        <Banner tone="warning" title={t('checkout.unknownTitle')}>
          {t('checkout.unknownBody')}
        </Banner>
      ) : null}
      {unknown ? <Button label={t('checkout.retry')} variant="secondary" onPress={retry} /> : null}

      {step === 0 ? (
        <DeliveryStep
          control={control}
          setFocus={setFocus}
          fulfilment={fulfilment}
          saved={saved ?? []}
          chosen={chosen}
          onChoose={choose}
          saving={saving}
          onMakeDefault={entry => makeDefault.mutate(entry, { onError: error => snackbar.show(errorMessage(error)) })}
          onRemove={setRemoving}
        />
      ) : null}

      {step === 1
        ? groups.map(group => {
            const seller = sellerLabel(group, listings, t('shared.seller'));
            return (
              <Card key={group.sellerId} style={styles.seller}>
                {sellerHeading(group)}
                <Price amount={totalOf(group)} unit={t('checkout.totalWithDelivery')} size="md" />
                <PaymentMethodOptions
                  value={methods[group.sellerId] ?? 'cod'}
                  onChange={method => setMethods(current => ({ ...current, [group.sellerId]: method }))}
                  sellerName={seller.name}
                  label={t('checkout.howPay', { name: seller.name })}
                />
              </Card>
            );
          })
        : null}

      {review ? (
        <>
          <Card style={styles.delivery}>
            <Text style={styles.sellerName} accessibilityRole="header">
              {t(review.fulfilment === 'delivery' ? 'checkout.delivery' : 'checkout.pickup')}
            </Text>
            {review.fulfilment === 'delivery' ? <Text style={styles.lineText}>{`${review.address}, ${review.city}`}</Text> : null}
            <Text style={styles.lineText}>{review.phone}</Text>
            {review.note ? <Text style={styles.hint}>{review.note}</Text> : null}
            <Button label={t('checkout.changeDelivery')} variant="quiet" onPress={() => setStep(0)} />
          </Card>
          {groups.map(group => {
            const delivery = deliveryOf(group);
            const seller = sellerLabel(group, listings, t('shared.seller'));
            return (
              <Card key={group.sellerId} style={styles.seller}>
                {sellerHeading(group)}
                <View style={styles.lines}>
                  {group.items.map(item => (
                    <View key={item.listingId} style={styles.line} accessible accessibilityLabel={`${item.quantity} ${unitLabel(item.unit)} ${item.title}, ${formatRs(currentPrice(item, listings) * item.quantity)}`}>
                      <Text style={styles.lineLabel}>{`${formatAmount(item.quantity)} ${unitLabel(item.unit)} × ${item.title}`}</Text>
                      <Text style={styles.lineAmount}>{formatRs(currentPrice(item, listings) * item.quantity)}</Text>
                    </View>
                  ))}
                </View>
                <PriceBreakdown
                  subtotal={productsTotal(group.items, listings)}
                  delivery={delivery ?? 0}
                  payTo={t('checkout.payTo', { name: seller.name })}
                />
                {fulfilment === 'delivery' && delivery !== null ? (
                  <Text style={styles.hint}>
                    {delivery === 0 ? t('checkout.freeDelivery') : t('checkout.sellerCharges', { name: seller.name, amount: formatRs(delivery) })}
                  </Text>
                ) : null}
                <Text style={styles.lineText}>
                  {t('checkout.payWith', { method: paymentMethodName(methods[group.sellerId] ?? 'cod') })}
                </Text>
                <Button label={t('checkout.changePayment')} variant="quiet" onPress={() => setStep(1)} />
              </Card>
            );
          })}
        </>
      ) : null}

      {step > 0 ? <Button label={t('checkout.back')} variant="quiet" onPress={() => setStep(current => current - 1)} /> : null}
    </ScreenScaffold>
  );
}

// One placed order: who it is with, and whether it is paid. An online payment is read live, because the buyer comes back
// to this list from paying it.
function PlacedOrderRow({ order, sellerName, method, paymentId }: PlacedOrder) {
  const t = useOrdersText();
  const methodName = usePaymentMethodName();
  const tabs = useAppTabNavigation();
  const online = paymentId !== null && GATEWAY_METHODS.includes(method);
  const payment = usePayment(online ? paymentId : '').data;
  const total = formatRs(order.total);
  const paid = payment?.status === 'successful';
  const meta =
    paymentId === null
      ? t('checkout.choosePayMeta', { total })
      : !online
        ? `${total} · ${methodName(method)}`
        : t(paid ? 'checkout.paidMeta' : 'checkout.payNowMeta', { total, method: methodName(method) });
  return (
    <ListRow
      title={sellerName}
      meta={meta}
      status={
        online && payment ? <StatusBadge kind="payment" status={payment.status} /> : <StatusBadge kind="order" status={order.status} />
      }
      onPress={() =>
        online && payment?.status === 'pending'
          ? navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.PaymentGateway, { paymentId })
          : navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.OrderDetail, { orderId: order.id })
      }
    />
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    seller: { gap: space[4] },
    delivery: { gap: space[2] },
    art: { alignItems: 'center' },
    lineText: { ...typography.body, color: colors.ink },
    sellerName: { ...typography.title, color: colors.ink },
    hint: { ...typography.caption, color: colors.ink3 },
    lines: { gap: space[2] },
    line: { flexDirection: 'row', justifyContent: 'space-between', gap: space[3] },
    lineLabel: { ...typography.body, flex: 1, color: colors.ink },
    lineAmount: { ...typography.figure, color: colors.ink },
  });
}
