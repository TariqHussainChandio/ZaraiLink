// The admin shell: one stack per admin area, moved between from a side drawer (U8; no bottom bar).
import { createDrawerNavigator, type DrawerContentComponentProps } from '@react-navigation/drawer';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { AdminDrawerContent, AdminMenuButton, useAdminText } from '../../admin';
import { AiActivityScreen } from '../../admin/screens/AiActivityScreen';
import { AdminAnalyticsScreen } from '../../admin/screens/AnalyticsScreen';
import { ApplicationDetailScreen } from '../../admin/screens/ApplicationDetailScreen';
import { ApprovalsScreen } from '../../admin/screens/ApprovalsScreen';
import { AdminOrderDetailScreen } from '../../admin/screens/AdminOrderDetailScreen';
import { AuditLogScreen } from '../../admin/screens/AuditLogScreen';
import { BannersScreen } from '../../admin/screens/BannersScreen';
import { CategoryManagementScreen } from '../../admin/screens/CategoryManagementScreen';
import { ConsultationModerationDetailScreen } from '../../admin/screens/ConsultationModerationDetailScreen';
import { ConsultationModerationScreen } from '../../admin/screens/ConsultationModerationScreen';
import { AdminDashboardScreen } from '../../admin/screens/DashboardScreen';
import { DiseaseKnowledgeEditScreen } from '../../admin/screens/DiseaseKnowledgeEditScreen';
import { DiseaseKnowledgeScreen } from '../../admin/screens/DiseaseKnowledgeScreen';
import { ListingModerationScreen } from '../../admin/screens/ListingModerationScreen';
import { ModerationScreen } from '../../admin/screens/ModerationScreen';
import { PlatformOrdersScreen } from '../../admin/screens/PlatformOrdersScreen';
import { ReferenceDataScreen } from '../../admin/screens/ReferenceDataScreen';
import { ReportsScreen } from '../../admin/screens/ReportsScreen';
import { RequiredDocumentsScreen } from '../../admin/screens/RequiredDocumentsScreen';
import { ReviewModerationScreen } from '../../admin/screens/ReviewModerationScreen';
import { UserManagementScreen } from '../../admin/screens/UserManagementScreen';
import { ADMIN_HOME_ROUTES, ADMIN_TABS } from '../../common/constants/routes';
import { NotificationListScreen } from '../../common/notifications/screens/NotificationListScreen';
import { RoleScopeProvider } from '../../theme';
import { notificationsAction, profileAction } from '../headerActions';
import { stackOptionsWithActions } from '../stackHeader';
import { NoTabBarContext } from '../../hooks/useComposerInsets';
import { ProfileNavigator, profileStackOptions, type ProfileStackParamList } from './ProfileNavigator';

/** Every admin screen; each admin tab's stack registers the ones it holds. */
type AdminStackParamList = {
  [ADMIN_HOME_ROUTES.Dashboard]: undefined;
  [ADMIN_HOME_ROUTES.Analytics]: undefined;
  [ADMIN_HOME_ROUTES.Notifications]: undefined;
  [ADMIN_HOME_ROUTES.Approvals]: undefined;
  [ADMIN_HOME_ROUTES.ApplicationDetail]: { role: 'dealer' | 'expert'; id: string };
  [ADMIN_HOME_ROUTES.RequiredDocuments]: undefined;
  [ADMIN_HOME_ROUTES.ModerationHub]: undefined;
  // A "Users by role" tile on the Overview opens the list already filtered to that role (D20).
  [ADMIN_HOME_ROUTES.UserManagement]: { role?: 'farmer' | 'buyer' | 'dealer' | 'expert' } | undefined;
  [ADMIN_HOME_ROUTES.ListingModeration]: undefined;
  // A queue tile opens the list filtered to disputed orders (SRDS §14).
  [ADMIN_HOME_ROUTES.Orders]: { status?: 'disputed' } | undefined;
  [ADMIN_HOME_ROUTES.OrderDetail]: { orderId: string };
  [ADMIN_HOME_ROUTES.Reports]: undefined;
  [ADMIN_HOME_ROUTES.Categories]: undefined;
  [ADMIN_HOME_ROUTES.Banners]: undefined;
  [ADMIN_HOME_ROUTES.ReferenceData]: undefined;
  [ADMIN_HOME_ROUTES.AuditLogs]: undefined;
  [ADMIN_HOME_ROUTES.AiActivity]: undefined;
  [ADMIN_HOME_ROUTES.DiseaseKnowledge]: undefined;
  [ADMIN_HOME_ROUTES.DiseaseKnowledgeEdit]: { classLabel: string };
  // `stale`: only consultations open for over seven days, the Overview's "Stale consultations" queue.
  [ADMIN_HOME_ROUTES.ConsultationModeration]: { stale?: boolean } | undefined;
  [ADMIN_HOME_ROUTES.ConsultationModerationDetail]: { consultationId: string };
  [ADMIN_HOME_ROUTES.ReviewModeration]: undefined;
};

export type AdminScreenProps<RouteName extends keyof AdminStackParamList> = NativeStackScreenProps<AdminStackParamList, RouteName>;

const Stack = createNativeStackNavigator<AdminStackParamList>();

// Each area's first screen has the Menu button, which opens the drawer; inner screens have Back. The Overview, the
// admin's home, also has their photo and name and the bell (D20).
const menuButton = () => <AdminMenuButton />;
const overviewActions = () => (
  <>
    {notificationsAction()}
    {profileAction()}
  </>
);
// Header options for an admin area's first screen.
function adminRootOptions(root: string, home = false) {
  return stackOptionsWithActions(home ? { [root]: overviewActions } : {}, 'marketplace', { [root]: menuButton });
}

// Overview: platform figures, analytics, notifications and the AI module (A6; SRDS §37).
const OVERVIEW_STACK_OPTIONS = adminRootOptions(ADMIN_HOME_ROUTES.Dashboard, true);
const APPROVALS_STACK_OPTIONS = adminRootOptions(ADMIN_HOME_ROUTES.Approvals);
const MODERATION_STACK_OPTIONS = adminRootOptions(ADMIN_HOME_ROUTES.ModerationHub);
const AUDIT_STACK_OPTIONS = adminRootOptions(ADMIN_HOME_ROUTES.AuditLogs);
// The Account has the person's photo and name in the bar (profileHeader), and no bell or Menu bar (D20); Back returns to
// the Overview.
const ACCOUNT_STACK_OPTIONS = profileStackOptions(true);

/** The admin's Account: the shared profile stack, with the admin's app bar and Menu bar on its first screen. */
function AdminProfileNavigator() {
  return <ProfileNavigator screenOptions={ACCOUNT_STACK_OPTIONS} />;
}

// Stack for the Overview tab: dashboard, analytics, notifications and AI screens.
function OverviewNavigator() {
  const t = useAdminText();
  return (
    <Stack.Navigator screenOptions={OVERVIEW_STACK_OPTIONS}>
      <Stack.Screen
        name={ADMIN_HOME_ROUTES.Dashboard}
        component={AdminDashboardScreen}
        options={{ title: t('titles.overview'), headerLargeTitle: false }}
      />
      <Stack.Screen name={ADMIN_HOME_ROUTES.Analytics} component={AdminAnalyticsScreen} options={{ title: t('titles.analytics') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.Notifications} component={NotificationListScreen} options={{ title: t('titles.notifications') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.AiActivity} component={AiActivityScreen} options={{ title: t('titles.aiActivity') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.DiseaseKnowledge} component={DiseaseKnowledgeScreen} options={{ title: t('titles.diseaseKnowledge') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.DiseaseKnowledgeEdit} component={DiseaseKnowledgeEditScreen} options={{ title: t('titles.editEntry') }} />
    </Stack.Navigator>
  );
}

// Approvals (A3b; SRDS §12): dealer and expert applications, each read with its documents before the decision.
function ApprovalsNavigator() {
  const t = useAdminText();
  return (
    <Stack.Navigator screenOptions={APPROVALS_STACK_OPTIONS}>
      <Stack.Screen name={ADMIN_HOME_ROUTES.Approvals} component={ApprovalsScreen} options={{ title: t('titles.approvals') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.ApplicationDetail} component={ApplicationDetailScreen} options={{ title: t('titles.application') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.RequiredDocuments} component={RequiredDocumentsScreen} options={{ title: t('titles.requiredDocuments') }} />
    </Stack.Navigator>
  );
}

// Moderation: users, listings, reports, orders, consultations, reviews and the admin-managed lists, from one hub (SRDS §14).
function ModerationNavigator() {
  const t = useAdminText();
  return (
    <Stack.Navigator screenOptions={MODERATION_STACK_OPTIONS}>
      <Stack.Screen name={ADMIN_HOME_ROUTES.ModerationHub} component={ModerationScreen} options={{ title: t('titles.moderation') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.UserManagement} component={UserManagementScreen} options={{ title: t('titles.users') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.ListingModeration} component={ListingModerationScreen} options={{ title: t('titles.listings') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.Reports} component={ReportsScreen} options={{ title: t('titles.reports') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.Orders} component={PlatformOrdersScreen} options={{ title: t('titles.orders') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.OrderDetail} component={AdminOrderDetailScreen} options={{ title: t('titles.order') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.ConsultationModeration} component={ConsultationModerationScreen} options={{ title: t('titles.consultations') }} />
      <Stack.Screen
        name={ADMIN_HOME_ROUTES.ConsultationModerationDetail}
        component={ConsultationModerationDetailScreen}
        options={{ title: t('titles.consultation') }}
      />
      <Stack.Screen name={ADMIN_HOME_ROUTES.ReviewModeration} component={ReviewModerationScreen} options={{ title: t('titles.reviews') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.Categories} component={CategoryManagementScreen} options={{ title: t('titles.categories') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.Banners} component={BannersScreen} options={{ title: t('titles.banners') }} />
      <Stack.Screen name={ADMIN_HOME_ROUTES.ReferenceData} component={ReferenceDataScreen} options={{ title: t('titles.referenceData') }} />
    </Stack.Navigator>
  );
}

// Audit: every admin action, logged (BR-15).
function AuditNavigator() {
  const t = useAdminText();
  return (
    <Stack.Navigator screenOptions={AUDIT_STACK_OPTIONS}>
      <Stack.Screen name={ADMIN_HOME_ROUTES.AuditLogs} component={AuditLogScreen} options={{ title: t('titles.audit') }} />
    </Stack.Navigator>
  );
}

export type AdminTabParamList = {
  [ADMIN_TABS.Home]: NavigatorScreenParams<AdminStackParamList> | undefined;
  [ADMIN_TABS.Approvals]: NavigatorScreenParams<AdminStackParamList> | undefined;
  [ADMIN_TABS.Moderation]: NavigatorScreenParams<AdminStackParamList> | undefined;
  [ADMIN_TABS.Audit]: NavigatorScreenParams<AdminStackParamList> | undefined;
  [ADMIN_TABS.Profile]: NavigatorScreenParams<ProfileStackParamList> | undefined;
};

const Drawer = createDrawerNavigator<AdminTabParamList>();
const drawerContent = (props: DrawerContentComponentProps) => <AdminDrawerContent {...props} />;

// The admin's shell: Overview · Approvals · Moderation · Audit · Account, in the admin slate. The drawer reaches every
// admin screen. Each area keeps its own stack and Back, and the menu's links (navigateInTab) work as before.
export function AdminNavigator() {
  const t = useAdminText();
  return (
    <RoleScopeProvider scope="admin">
      <NoTabBarContext.Provider value>
        <Drawer.Navigator drawerContent={drawerContent} screenOptions={{ headerShown: false, drawerType: 'front' }}>
          <Drawer.Screen name={ADMIN_TABS.Home} component={OverviewNavigator} options={{ title: t('titles.overview') }} />
          <Drawer.Screen name={ADMIN_TABS.Approvals} component={ApprovalsNavigator} options={{ title: t('titles.approvals') }} />
          <Drawer.Screen name={ADMIN_TABS.Moderation} component={ModerationNavigator} options={{ title: t('titles.moderation') }} />
          <Drawer.Screen name={ADMIN_TABS.Audit} component={AuditNavigator} options={{ title: t('titles.audit') }} />
          <Drawer.Screen name={ADMIN_TABS.Profile} component={AdminProfileNavigator} options={{ title: t('titles.account') }} />
        </Drawer.Navigator>
      </NoTabBarContext.Provider>
    </RoleScopeProvider>
  );
}
