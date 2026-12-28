// The Home tab stack for farmers, buyers and dealers: dashboard and the screens it opens.
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { HOME_ROUTES, MARKETPLACE_ROUTES } from '../../common/constants/routes';
import { useCommonText } from '../../config/commonText';
import { useAuthStore } from '../../state/authStore';
import { EmptyState } from '../../common/components';
import { HomeDashboardScreen } from '../HomeDashboardScreen';
import { AddCropScreen } from '../../farmer/screens/AddCropScreen';
import { FarmerAnalyticsScreen } from '../../farmer/screens/AnalyticsScreen';
import { CreateFarmScreen } from '../../farmer/screens/CreateFarmScreen';
import { CropListScreen } from '../../farmer/screens/CropListScreen';
import { FarmDetailScreen } from '../../farmer/screens/FarmDetailScreen';
import { FarmListScreen } from '../../farmer/screens/FarmListScreen';
import { DealerAnalyticsScreen } from '../../dealer/screens/AnalyticsScreen';
import { InventoryAlertsSection } from '../../dealer';
import { BusinessDetailsScreen } from '../../dealer/screens/BusinessDetailsScreen';
import { NotificationListScreen } from '../../common/notifications/screens/NotificationListScreen';
import { DiseaseProcessingScreen } from '../../ai/screens/DiseaseProcessingScreen';
import { DiseaseResultScreen } from '../../ai/screens/DiseaseResultScreen';
import { DiseaseUploadScreen } from '../../ai/screens/DiseaseUploadScreen';
import { EditListingScreen } from '../../common/marketplace/screens/EditListingScreen';
import { ListingDetailScreen } from '../../common/marketplace/screens/ListingDetailScreen';
import { MyListingsScreen } from '../../common/marketplace/screens/MyListingsScreen';
import { SellerProfileScreen } from '../../common/marketplace/screens/SellerProfileScreen';
import type { ListingWithRelations } from '../../common/marketplace';
import { WishlistScreen } from '../../buyer/screens/WishlistScreen';
import { homeActions, profileAction } from '../headerActions';
import { stackOptionsWithActions } from '../stackHeader';

export type HomeStackParamList = {
  [HOME_ROUTES.Dashboard]: undefined;
  [HOME_ROUTES.Notifications]: undefined;
  [HOME_ROUTES.MyListings]: undefined;
  [HOME_ROUTES.FarmList]: undefined;
  [HOME_ROUTES.FarmDetail]: { farmId: string };
  [HOME_ROUTES.CreateFarm]: undefined;
  [HOME_ROUTES.CropList]: { farmId: string };
  [HOME_ROUTES.AddCrop]: { farmId: string; cropId?: string };
  [HOME_ROUTES.DiseaseAdvisory]: undefined;
  [HOME_ROUTES.DiseaseProcessing]: {
    imageUri: string;
    imageFileName: string | null;
    imageType: string | null;
    cropId: string | null;
    cropKey: string | null;
    cropName: string | null;
  };
  [HOME_ROUTES.DiseaseResult]: { diseaseCaseId: string; cropMatches?: boolean | null; chosenCropName?: string | null };
  // A listing opened from My listings stays in Home's stack, so Back returns to the list (audit MK-01).
  /** `manage` is set by My listings only: the one way in that offers the owner Edit listing. */
  [MARKETPLACE_ROUTES.ListingDetail]: { listingId: string; manage?: boolean };
  [MARKETPLACE_ROUTES.EditListing]: { listingId: string };
  [MARKETPLACE_ROUTES.SellerProfile]: { sellerId: string; name: string; avatarUrl: string | null; role: ListingWithRelations['seller_role']; city: string | null };
  [HOME_ROUTES.Wishlist]: undefined;
  [HOME_ROUTES.BusinessDetails]: undefined;
  [HOME_ROUTES.Analytics]: undefined;
};

export type HomeScreenProps<RouteName extends keyof HomeStackParamList> = NativeStackScreenProps<
  HomeStackParamList,
  RouteName
>;

const Stack = createNativeStackNavigator<HomeStackParamList>();

/** Farmer and dealer share this stack, so the Analytics route branches by role at render time.
 * No in-app path reaches this for buyer/expert/admin today (each has its own dashboard/nav
 * tree), but the branch is exhaustive rather than defaulting silently to Farmer, so a future
 * caller can't land here and see the wrong role's analytics without at least a visible signal. */
function RoleAwareAnalyticsScreen() {
  const t = useCommonText();
  const role = useAuthStore(state => state.role);
  if (role === 'dealer') return <DealerAnalyticsScreen />;
  if (role === 'farmer') return <FarmerAnalyticsScreen />;
  return <EmptyState title={t('nav.analyticsUnavailable')} description={t('nav.analyticsUnavailableDescription')} />;
}

/** D20: a dealer reads the inventory system's stock alerts in the same list as the shop's notifications, above them. */
function RoleAwareNotificationsScreen() {
  const role = useAuthStore(state => state.role);
  return <NotificationListScreen header={role === 'dealer' ? <InventoryAlertsSection /> : undefined} />;
}

// D20: the profile button top left, Messages (farmers and buyers) and the bell top right.
const HOME_STACK_OPTIONS = stackOptionsWithActions({ [HOME_ROUTES.Dashboard]: homeActions }, 'marketplace', {
  [HOME_ROUTES.Dashboard]: profileAction,
});

// Renders the Home tab's screens with their app-bar actions.
export function HomeNavigator() {
  const t = useCommonText();
  return (
    <Stack.Navigator screenOptions={HOME_STACK_OPTIONS}>
      <Stack.Screen
        name={HOME_ROUTES.Dashboard}
        component={HomeDashboardScreen}
        // D20: the photo and the person's name side by side in the bar (useNameTitle sets the name).
        options={{ title: t('nav.home'), headerLargeTitle: false }}
      />
      <Stack.Screen
        name={HOME_ROUTES.Notifications}
        component={RoleAwareNotificationsScreen}
        options={{ title: t('nav.notifications') }}
      />
      <Stack.Screen
        name={HOME_ROUTES.MyListings}
        component={MyListingsScreen}
        options={{ title: t('nav.myListings') }}
      />
      <Stack.Screen
        name={HOME_ROUTES.FarmList}
        component={FarmListScreen}
        options={{ title: t('nav.farms') }}
      />
      <Stack.Screen
        name={HOME_ROUTES.FarmDetail}
        component={FarmDetailScreen}
        options={{ title: t('nav.farm') }}
      />
      <Stack.Screen
        name={HOME_ROUTES.CreateFarm}
        component={CreateFarmScreen}
        options={{ title: t('nav.newFarm') }}
      />
      <Stack.Screen
        name={HOME_ROUTES.CropList}
        component={CropListScreen}
        options={{ title: t('nav.crops') }}
      />
      <Stack.Screen
        name={HOME_ROUTES.AddCrop}
        component={AddCropScreen}
        options={({ route }) => ({ title: route.params.cropId ? t('nav.editCrop') : t('nav.addCrop') })}
      />
      <Stack.Screen
        name={HOME_ROUTES.DiseaseAdvisory}
        component={DiseaseUploadScreen}
        options={{ title: t('nav.checkASickPlant') }}
      />
      <Stack.Screen
        name={HOME_ROUTES.DiseaseProcessing}
        component={DiseaseProcessingScreen}
        options={{ title: t('nav.checkingThePhoto'), headerBackVisible: false }}
      />
      <Stack.Screen
        name={HOME_ROUTES.DiseaseResult}
        component={DiseaseResultScreen}
        options={{ title: t('nav.scanResult') }}
      />
      <Stack.Screen name={MARKETPLACE_ROUTES.ListingDetail} component={ListingDetailScreen} options={{ title: t('nav.listing'), animation: 'fade_from_bottom' }} />
      <Stack.Screen name={MARKETPLACE_ROUTES.EditListing} component={EditListingScreen} options={{ title: t('nav.editListing') }} />
      <Stack.Screen name={MARKETPLACE_ROUTES.SellerProfile} component={SellerProfileScreen} options={{ title: t('nav.seller') }} />
      <Stack.Screen name={HOME_ROUTES.Wishlist} component={WishlistScreen} options={{ title: t('nav.wishlist') }} />
      <Stack.Screen name={HOME_ROUTES.BusinessDetails} component={BusinessDetailsScreen} options={{ title: t('nav.businessDetails') }} />
      <Stack.Screen
        name={HOME_ROUTES.Analytics}
        component={RoleAwareAnalyticsScreen}
        options={{ title: t('nav.analytics') }}
      />
    </Stack.Navigator>
  );
}
