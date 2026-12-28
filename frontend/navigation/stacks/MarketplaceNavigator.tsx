// The Market tab stack: browse, listings, create/edit, cart, checkout, seller page.
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useRef, useState } from 'react';
import { MARKETPLACE_ROUTES } from '../../common/constants/routes';
import { useCommonText } from '../../config/commonText';
import { BrowseScreen } from '../../common/marketplace/screens/BrowseScreen';
import { CartScreen } from '../../common/orders/screens/CartScreen';
import { CheckoutScreen } from '../../common/orders/screens/CheckoutScreen';
import { CreateListingScreen } from '../../common/marketplace/screens/CreateListingScreen';
import { EditListingScreen } from '../../common/marketplace/screens/EditListingScreen';
import { ListingDetailScreen } from '../../common/marketplace/screens/ListingDetailScreen';
import { SellerProfileScreen } from '../../common/marketplace/screens/SellerProfileScreen';
import type { ListingWithRelations } from '../../common/marketplace';
import { useAuthStore } from '../../state/authStore';
import { useCheckoutIntent } from '../../state/checkoutIntentStore';
import { browseActions, cartAction, guestProfileAction } from '../headerActions';
import { stackOptionsWithActions } from '../stackHeader';

export type MarketplaceStackParamList = {
  [MARKETPLACE_ROUTES.Browse]: undefined;
  /** `manage` is set by My listings only: the one way in that offers the owner Edit listing. */
  [MARKETPLACE_ROUTES.ListingDetail]: { listingId: string; manage?: boolean };
  [MARKETPLACE_ROUTES.CreateListing]: undefined;
  [MARKETPLACE_ROUTES.EditListing]: { listingId: string };
  [MARKETPLACE_ROUTES.Cart]: undefined;
  [MARKETPLACE_ROUTES.Checkout]: undefined;
  // D20: what the listing already knows about its seller, so the page has a header before its reads arrive.
  [MARKETPLACE_ROUTES.SellerProfile]: { sellerId: string; name: string; avatarUrl: string | null; role: ListingWithRelations['seller_role']; city: string | null };
};

export type MarketplaceScreenProps<RouteName extends keyof MarketplaceStackParamList> =
  NativeStackScreenProps<MarketplaceStackParamList, RouteName>;

const Stack = createNativeStackNavigator<MarketplaceStackParamList>();
// D20: a guest's Market has the profile button top left (the way to Sign up or Log in) opposite the cart; a signed-in
// person's Market has only its name there, their photo being on their home screen.
const MARKET_STACK_OPTIONS = stackOptionsWithActions(
  {
    [MARKETPLACE_ROUTES.Browse]: browseActions,
    [MARKETPLACE_ROUTES.ListingDetail]: cartAction,
    [MARKETPLACE_ROUTES.SellerProfile]: cartAction,
  },
  'marketplace',
  { [MARKETPLACE_ROUTES.Browse]: guestProfileAction },
);

/**
 * After a guest pressed "Sign in to check out" and then signed in (D18), the signed-in shell opens on this tab and the
 * cart is pushed over Browse once Browse is shown, so Back still reaches the market. Decided once, as this stack mounts:
 * only the signed-in shell's stack takes the wish; the guest's own stack is still mounted for a moment after sign-in and
 * must not take it on its way out.
 */
function useResumeCheckout(): boolean {
  const [resume] = useState(
    () => useAuthStore.getState().status === 'authenticated' && useCheckoutIntent.getState().take(),
  );
  return resume;
}

// D20: a guest's market is the app's front door, so its bar carries the name, centred, rather than "Market".
const GUEST_BROWSE_OPTIONS = { title: 'ZaraiLink', headerTitleAlign: 'center' } as const;

// Renders the Market stack and reopens the cart when a guest's checkout was waiting.
export function MarketplaceNavigator() {
  const t = useCommonText();
  const resume = useResumeCheckout();
  const guest = useAuthStore(state => state.status !== 'authenticated');
  const resumed = useRef(false);
  return (
    <Stack.Navigator
      screenOptions={MARKET_STACK_OPTIONS}
      screenListeners={({ navigation, route }) => ({
        focus: () => {
          if (!resume || resumed.current || route.name !== MARKETPLACE_ROUTES.Browse) return;
          resumed.current = true;
          navigation.navigate(MARKETPLACE_ROUTES.Cart);
        },
      })}
    >
      <Stack.Screen
        name={MARKETPLACE_ROUTES.Browse}
        component={BrowseScreen}
        options={guest ? GUEST_BROWSE_OPTIONS : { title: t('nav.market') }}
      />
      <Stack.Screen
        name={MARKETPLACE_ROUTES.ListingDetail}
        component={ListingDetailScreen}
        options={{ animation: 'fade_from_bottom', title: t('nav.listing') }}
      />
      <Stack.Screen
        name={MARKETPLACE_ROUTES.CreateListing}
        component={CreateListingScreen}
        options={{ title: t('nav.newListing') }}
      />
      <Stack.Screen
        name={MARKETPLACE_ROUTES.EditListing}
        component={EditListingScreen}
        options={{ title: t('nav.editListing') }}
      />
      <Stack.Screen name={MARKETPLACE_ROUTES.SellerProfile} component={SellerProfileScreen} options={{ title: t('nav.seller') }} />
      <Stack.Screen name={MARKETPLACE_ROUTES.Cart} component={CartScreen} options={{ title: t('nav.cart') }} />
      <Stack.Screen
        name={MARKETPLACE_ROUTES.Checkout}
        component={CheckoutScreen}
        options={{ title: t('nav.checkout') }}
      />
    </Stack.Navigator>
  );
}
