// The expert's shell: Requests, Cases, Messages and Account tabs.
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { Inbox, MessageCircle, Stethoscope, User } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { CONSULTATIONS_ROUTES, EXPERT_HOME_ROUTES, EXPERT_TABS } from '../../common/constants/routes';
import { useCommonText } from '../../config/commonText';
import { ConsultationDetailScreen } from '../../common/consultations/screens/ConsultationDetailScreen';
import { ConsultationListScreen, type ConsultationListShow } from '../../common/consultations/screens/ConsultationListScreen';
import { NotificationListScreen } from '../../common/notifications/screens/NotificationListScreen';
import { ExpertAnalyticsScreen } from '../../expert/screens/AnalyticsScreen';
import { ExpertDashboardScreen } from '../../expert/screens/DashboardScreen';
import { ExpertApplicationScreen } from '../../expert/screens/ExpertApplicationScreen';
import { RoleScopeProvider } from '../../theme';
import { notificationsAction, profileAction } from '../headerActions';
import { stackOptionsWithActions, stackScreenOptions } from '../stackHeader';
import { renderTabBar, tabOptions } from '../tabOptions';
import { MessagingNavigator, type MessagingStackParamList } from './MessagingNavigator';
import { ProfileNavigator, type ProfileStackParamList } from './ProfileNavigator';

type ExpertHomeStackParamList = {
  [EXPERT_HOME_ROUTES.Dashboard]: undefined;
  [EXPERT_HOME_ROUTES.ExpertApplication]: undefined;
  [EXPERT_HOME_ROUTES.Analytics]: undefined;
  [EXPERT_HOME_ROUTES.Notifications]: undefined;
};

const ExpertHomeStack = createNativeStackNavigator<ExpertHomeStackParamList>();
// D20: the expert's home has their photo top left, beside their name, and the bell.
const REQUESTS_STACK_OPTIONS = stackOptionsWithActions({ [EXPERT_HOME_ROUTES.Dashboard]: notificationsAction }, 'marketplace', {
  [EXPERT_HOME_ROUTES.Dashboard]: profileAction,
});

// Requests: the expert's dashboard of new consultation requests, with the notification bell in its app bar.
function ExpertHomeNavigator() {
  const t = useCommonText();
  return (
    <ExpertHomeStack.Navigator screenOptions={REQUESTS_STACK_OPTIONS}>
      <ExpertHomeStack.Screen
        name={EXPERT_HOME_ROUTES.Dashboard}
        component={ExpertDashboardScreen}
        options={{ title: t('nav.requests'), headerLargeTitle: false }}
      />
      <ExpertHomeStack.Screen name={EXPERT_HOME_ROUTES.Notifications} component={NotificationListScreen} options={{ title: t('nav.notifications') }} />
      <ExpertHomeStack.Screen
        name={EXPERT_HOME_ROUTES.ExpertApplication}
        component={ExpertApplicationScreen}
        options={{ title: t('nav.expertApplication') }}
      />
      <ExpertHomeStack.Screen name={EXPERT_HOME_ROUTES.Analytics} component={ExpertAnalyticsScreen} options={{ title: t('nav.analytics') }} />
    </ExpertHomeStack.Navigator>
  );
}

type ExpertConsultationsStackParamList = {
  [CONSULTATIONS_ROUTES.ConsultationList]: { show?: ConsultationListShow } | undefined;
  [CONSULTATIONS_ROUTES.ConsultationDetail]: { consultationId: string; aiSuggestion?: { label: string; confidence: number } };
};

const ExpertConsultationsStack = createNativeStackNavigator<ExpertConsultationsStackParamList>();

// Cases: the expert's consultations. Browsing and requesting experts (the requester's ConsultationsNavigator) does not
// apply to an expert.
function ExpertConsultationsNavigator() {
  const t = useCommonText();
  return (
    <ExpertConsultationsStack.Navigator screenOptions={stackScreenOptions}>
      <ExpertConsultationsStack.Screen
        name={CONSULTATIONS_ROUTES.ConsultationList}
        component={ConsultationListScreen}
        options={{ title: t('nav.cases') }}
      />
      <ExpertConsultationsStack.Screen
        name={CONSULTATIONS_ROUTES.ConsultationDetail}
        component={ConsultationDetailScreen}
        // The case is named by its AI suggestion when it came from a plant scan; otherwise it is simply a case.
        options={({ route }) => ({ title: route.params.aiSuggestion?.label ?? t('nav.case') })}
      />
    </ExpertConsultationsStack.Navigator>
  );
}

type ExpertTabParamList = {
  [EXPERT_TABS.Home]: NavigatorScreenParams<ExpertHomeStackParamList> | undefined;
  [EXPERT_TABS.Consultations]: NavigatorScreenParams<ExpertConsultationsStackParamList> | undefined;
  [EXPERT_TABS.Messages]: NavigatorScreenParams<MessagingStackParamList> | undefined;
  [EXPERT_TABS.Profile]: NavigatorScreenParams<ProfileStackParamList> | undefined;
};

const Tab = createBottomTabNavigator<ExpertTabParamList>();

// The tabs' titles and icons, in the language shown (D21); built once per language, not on every render.
function useExpertTabOptions() {
  const t = useCommonText();
  return useMemo(
    () => ({
      REQUESTS_TAB: tabOptions(t('nav.requests'), Inbox),
      CASES_TAB: tabOptions(t('nav.cases'), Stethoscope),
      MESSAGES_TAB: tabOptions(t('nav.messages'), MessageCircle),
      ACCOUNT_TAB: tabOptions(t('nav.account'), User),
    }),
    [t],
  );
}

// The expert's shell (the approved design system's "Role shells"): Requests · Cases · Messages · Account, in the brand
// olive since D20. No Market or Orders: experts advise, they do not buy or sell.
export function ExpertNavigator() {
  const tabs = useExpertTabOptions();
  return (
    // D20: drawn in the brand olive (prices in earth brown), like every marketplace shell.
    <RoleScopeProvider scope="brand">
      <Tab.Navigator tabBar={renderTabBar} screenOptions={{ headerShown: false }}>
        <Tab.Screen
          name={EXPERT_TABS.Home}
          component={ExpertHomeNavigator}
          options={tabs.REQUESTS_TAB}
        />
        <Tab.Screen
          name={EXPERT_TABS.Consultations}
          component={ExpertConsultationsNavigator}
          options={tabs.CASES_TAB}
        />
        <Tab.Screen
          name={EXPERT_TABS.Messages}
          component={MessagingNavigator}
          options={tabs.MESSAGES_TAB}
        />
        <Tab.Screen
          name={EXPERT_TABS.Profile}
          component={ProfileNavigator}
          options={tabs.ACCOUNT_TAB}
        />
      </Tab.Navigator>
    </RoleScopeProvider>
  );
}
