// App-bar buttons (bell, profile, cart, messages, inventory) that stacks place in their headers.
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation, type ParamListBase } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { CircleUserRound, MessageCircle, Plus, ScanLine, Search, ShoppingCart, Warehouse } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Avatar, IconButton } from '../common/components';
import { useCommonText } from '../config/commonText';
import { APP_TABS, AUTH_ROUTES, GUEST_SIGN_IN_TAB, CONSULTATIONS_ROUTES, HOME_ROUTES, MARKETPLACE_ROUTES } from '../common/constants/routes';
import { NotificationBellButton } from '../common/notifications';
import { useUnreadConversationCount } from './useUnreadConversationCount';
import { useStockAlerts } from '../inventory';
import { selectAccount, useAuthStore } from '../state/authStore';
import { cartItemCount, useCartStore } from '../state/cartStore';
import { type Theme, useTheme } from '../theme';
import { navigateInTab } from './navigateInTab';
import { useAppTabNavigation } from './stacks/useAppTabNavigation';
import { useOpenInventorySystem } from './stacks/useOpenInventorySystem';

// The actions stacks put in their app bars (stackOptionsWithActions in stackHeader.tsx). Each is a module-level
// component that finds its navigator with useNavigation (a header renders inside its screen's navigation context),
// and each render function is defined once here, not inside a navigator: a component created during render remounts
// on every render (react/no-unstable-nested-components).

type StackNavigation = NativeStackNavigationProp<ParamListBase>;

/** The bell. Every shell's Home tab holds the list screen as `Notifications`, so the bell opens it there from any tab's
 * app bar (a buyer has it on every tab, D20), with Home's first screen kept underneath for Back. */
function NotificationsAction() {
  const tabs = useAppTabNavigation();
  // D20: an approved dealer's bell counts the inventory system's stock alerts too; they are read in the same list.
  const stockAlertsAllowed = useAuthStore(state => state.role === 'dealer' && selectAccount(state)?.account_status === 'approved');
  const { data: stockAlerts = [] } = useStockAlerts(stockAlertsAllowed);
  return (
    <NotificationBellButton
      extra={stockAlertsAllowed ? stockAlerts.length : 0}
      onPress={() => navigateInTab(tabs, APP_TABS.Home, HOME_ROUTES.Notifications)}
    />
  );
}

/** The dealer's way into the inventory system (D20), in their home's app bar: the home itself is the marketplace shop,
 * and stock is handled in the inventory system (SRDS §15–§17). Only an approved dealer has it (BR-03/04). */
function InventorySystemAction() {
  const allowed = useAuthStore(state => state.role === 'dealer' && selectAccount(state)?.account_status === 'approved');
  const openInventorySystem = useOpenInventorySystem();
  const t = useCommonText();
  return allowed ? <IconButton icon={Warehouse} label={t('actions.openInventory')} onPress={openInventorySystem} /> : null;
}

/** The profile button in the app bar's leading corner (D20). A guest's opens the welcome page with Sign up and Log in;
 * a signed-in person's shows their own photo (their initials until they add one) and opens their Account tab. Every
 * signed-in shell names that tab `Profile`. */
function ProfileAction() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const guest = useAuthStore(state => state.status !== 'authenticated');
  const profile = useAuthStore(state => state.profile);
  const tabs = useAppTabNavigation();
  const t = useCommonText();
  // Opens the Account tab, or for a guest the welcome page with Sign up and Log in.
  const open = () => {
    if (!guest) {
      tabs?.navigate(APP_TABS.Profile);
      return;
    }
    // The guest's sign-in tab holds the sign-in stack; naming Welcome brings it back to its first page even after the
    // guest went on to Log in earlier.
    (tabs as unknown as { navigate: (name: string, options: object) => void } | undefined)?.navigate(GUEST_SIGN_IN_TAB, {
      screen: AUTH_ROUTES.Welcome,
    });
  };
  if (guest || !profile) return <IconButton icon={CircleUserRound} label={guest ? t('actions.signUpOrLogIn') : t('actions.yourProfile')} onPress={open} />;
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={t('actions.yourProfile')}
      android_ripple={{ color: theme.colors.ripple, borderless: true, radius: theme.size.touchMin / 2 }}
      style={styles.profileButton}
    >
      <Avatar uri={profile.avatar_url} name={profile.full_name} role={profile.role} size={theme.size.avatarSm} />
    </Pressable>
  );
}

/** Home: Messages for farmers and buyers (they have no Messages tab; chat opens full-screen), then the bell. */
function HomeActions() {
  const role = useAuthStore(state => state.role);
  const navigation = useNavigation<StackNavigation>();
  // A dealer has a Messages tab of its own; the count is only asked for where the button is shown.
  const unread = useUnreadConversationCount(role !== 'dealer');
  const t = useCommonText();
  return (
    <>
      {role === 'dealer' ? <InventorySystemAction /> : (
        <IconButton
          icon={MessageCircle}
          label={t('actions.messages')}
          count={unread}
          onPress={() => navigation.getParent<BottomTabNavigationProp<ParamListBase>>()?.navigate(APP_TABS.Messages)}
        />
      )}
      <NotificationsAction />
    </>
  );
}

/** A farmer's Advisory and a buyer's Experts tab: find a verified expert; for farmers also the disease scan (SRDS rule
 * 22), which opens from here as well as from Home. */
function ConsultationsActions() {
  const role = useAuthStore(state => state.role);
  const navigation = useNavigation<StackNavigation>();
  const tabs = useAppTabNavigation();
  const t = useCommonText();
  return (
    <>
      {role === 'farmer' ? (
        // Into Home's own stack with Home's first screen kept underneath, so Back from the scan returns to Home.
        <IconButton icon={ScanLine} label={t('actions.checkSickPlant')} onPress={() => navigateInTab(tabs, APP_TABS.Home, HOME_ROUTES.DiseaseAdvisory)} />
      ) : null}
      <IconButton icon={Search} label={t('actions.findExpert')} onPress={() => navigation.navigate(CONSULTATIONS_ROUTES.ExpertList)} />
      <NotificationsAction />
    </>
  );
}

/** The cart, with the number of items in it. It goes through the Marketplace tab, so it works from a listing opened in
 * Home's stack as well as from Market's own. */
function CartAction() {
  const tabs = useAppTabNavigation();
  const count = useCartStore(state => cartItemCount(state.items));
  // A buyer's cart is a tab of its own (D20), so their app bars do not repeat it.
  const isBuyer = useAuthStore(state => state.role === 'buyer');
  const t = useCommonText();
  if (isBuyer) return null;
  return (
    <IconButton
      icon={ShoppingCart}
      label={t('actions.cart')}
      count={count}
      countLabel={n => t('actions.cartItems', { count: n })}
      onPress={() => navigateInTab(tabs, APP_TABS.Marketplace, MARKETPLACE_ROUTES.Cart)}
    />
  );
}

/** Browse: a seller (farmer or dealer) starts a listing from the app bar beside the cart; a guest sees the cart; a buyer
 * has Messages and the bell, as on every tab of theirs (D20). The bell is last wherever it shows (D29). */
function BrowseActions() {
  const role = useAuthStore(state => state.role);
  const navigation = useNavigation<StackNavigation>();
  const t = useCommonText();
  if (role === 'buyer') return <HomeActions />;
  return (
    <>
      {role === 'farmer' || role === 'dealer' ? (
        <IconButton icon={Plus} label={t('actions.newListing')} onPress={() => navigation.navigate(MARKETPLACE_ROUTES.CreateListing)} />
      ) : null}
      <CartAction />
      {role === 'farmer' || role === 'dealer' ? <NotificationsAction /> : null}
    </>
  );
}

// Render functions for the actions above, passed to stackOptionsWithActions.
export const notificationsAction = () => <NotificationsAction />;
export const profileAction = () => <ProfileAction />;

/** The guest's market is their home, so it carries the profile button (Sign up, Log in); a signed-in person's photo is
 * on their own home screen only (D20), so for them the market's leading corner stays empty. */
function GuestProfileAction() {
  const guest = useAuthStore(state => state.status !== 'authenticated');
  return guest ? <ProfileAction /> : null;
}
// More render functions: guest profile, home, consultations, cart and browse actions.
export const guestProfileAction = () => <GuestProfileAction />;
export const homeActions = () => <HomeActions />;
export const consultationsActions = () => <ConsultationsActions />;
export const cartAction = () => <CartAction />;
export const browseActions = () => <BrowseActions />;

// Theme-based styles for the header actions.
function makeStyles({ size }: Theme) {
  return StyleSheet.create({
    // The photo is drawn small (avatarSm) inside the 48 dp target every app-bar button has.
    profileButton: { width: size.touchMin, height: size.touchMin, alignItems: 'center', justifyContent: 'center' },
  });
}
