// Cart screen: items grouped by seller, today's prices and a checkout button.
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { ShoppingCart } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, EmptyState, ScreenScaffold, StickyActionBar, useSnackbar } from '../../components';
import { CartItemRow } from '../components/CartItemRow';
import { MARKETPLACE_ROUTES } from '../../constants/routes';
import { useCartListings } from '../hooks/orders';
import { useOrdersText } from '../i18n/translations';
import { currentPrice, groupBySeller, productsTotal, sellerLabel } from '../utils/cartGroups';
import { useAuthStore } from '../../../state/authStore';
import { useCartStore } from '../../../state/cartStore';
import { useCheckoutIntent } from '../../../state/checkoutIntentStore';
import { openMarket } from '../../../navigation/openMarket';
import { useSignInPrompt } from '../../../navigation/useSignInPrompt';
import { useTheme, type Theme } from '../../../theme';
import type { AppTabParamList } from '../../../navigation/stacks/AppNavigator';
import type { MarketplaceScreenProps } from '../../../navigation/stacks/MarketplaceNavigator';
import { formatRs } from '../../../utils/money';

/** The cart, one card per seller (checkout makes one order per seller). Prices are today's, line totals are shown, a
 * removed line can be brought back, and the sum is labelled "Products": delivery is agreed per seller at checkout. */
export function CartScreen({ navigation }: MarketplaceScreenProps<'Cart'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const snackbar = useSnackbar();
  const t = useOrdersText();
  const { items, updateQuantity, removeItem, addItem } = useCartStore();
  const listings = useCartListings(items.map(item => item.listingId));
  const groups = groupBySeller(items);
  const total = productsTotal(items, listings);
  const signedIn = useAuthStore(state => state.user !== null);
  const requestCheckout = useCheckoutIntent(state => state.request);
  const promptSignIn = useSignInPrompt();

  // A guest keeps the cart and signs in or creates an account first; the signed-in app then reopens this cart (D18).
  const goToCheckout = () => {
    if (signedIn) {
      navigation.navigate(MARKETPLACE_ROUTES.Checkout);
      return;
    }
    requestCheckout();
    promptSignIn(navigation.getParent<BottomTabNavigationProp<AppTabParamList>>(), t('cart.signInTitle'), t('cart.signInMessage'));
  };

  if (items.length === 0) {
    return (
      <ScreenScaffold>
        <EmptyState
          icon={ShoppingCart}
          title={t('shared.emptyCart')}
          description={t('cart.emptyDescription')}
          actionLabel={t('shared.browse')}
          onAction={() => openMarket(navigation)}
        />
      </ScreenScaffold>
    );
  }

  return (
    <ScreenScaffold
      footer={
        <StickyActionBar
          leading={
            <View accessible accessibilityLabel={t('cart.productsTotal', { total: formatRs(total) })}>
              <Text style={styles.totalLabel}>{t('cart.products')}</Text>
              <Text style={styles.total}>{formatRs(total)}</Text>
            </View>
          }
        >
          <Button label={signedIn ? t('cart.checkout') : t('cart.signInToCheckout')} size="lg" onPress={goToCheckout} />
        </StickyActionBar>
      }
    >
      {groups.map(group => {
        const seller = sellerLabel(group, listings, t('shared.seller'));
        return (
          <Card key={group.sellerId} style={styles.seller}>
            <Text style={styles.sellerName} accessibilityRole="header">
              {seller.city ? `${seller.name} · ${seller.city}` : seller.name}
            </Text>
            {group.items.map(item => (
              <CartItemRow
                key={item.listingId}
                item={item}
                price={currentPrice(item, listings)}
                onQuantityChange={quantity => updateQuantity(item.listingId, quantity)}
                onRemove={() => {
                  removeItem(item.listingId);
                  snackbar.show(t('cart.removed', { title: item.title }), { label: t('cart.undo'), onPress: () => addItem({ ...item }, item.quantity) });
                }}
              />
            ))}
          </Card>
        );
      })}
      <Text style={styles.note}>{t('cart.deliveryNote')}</Text>
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    seller: { gap: space[1] },
    sellerName: { ...typography.title, color: colors.ink },
    note: { ...typography.caption, color: colors.ink2 },
    totalLabel: { ...typography.caption, color: colors.ink2 },
    total: { ...typography.figureLg, color: colors.ink },
  });
}
