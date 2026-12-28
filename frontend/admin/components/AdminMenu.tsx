// Admin: the side drawer of admin screens (U8), grouped, with waiting-queue counts, and the button that opens it.
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { DrawerContentComponentProps } from '@react-navigation/drawer';
import { DrawerActions, getFocusedRouteNameFromRoute, useNavigation } from '@react-navigation/native';
import {
  Images,
  BadgeCheck,
  BarChart3,
  Bell,
  ClipboardList,
  FileText,
  Flag,
  KeyRound,
  LayoutDashboard,
  Leaf,
  List,
  LogOut,
  type LucideIcon,
  Menu,
  Receipt,
  Scale,
  ScrollText,
  Sparkles,
  Star,
  Stethoscope,
  Store,
  Tags,
  Users,
} from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { IconButton } from '../../common/components';
import { ADMIN_HOME_ROUTES, ADMIN_TABS, PROFILE_ROUTES } from '../../common/constants/routes';
import { useInsets } from '../../hooks/useInsets';
import { navigateInTab } from '../../navigation/navigateInTab';
import type { AdminTabParamList } from '../../navigation/stacks/AdminNavigator';
import { useAuthStore } from '../../state/authStore';
import { type Theme, useRoleAccent, useTheme, type Accent } from '../../theme';
import { useAdminQueues } from '../hooks/admin';
import { useAdminText } from '../i18n/translations';

type Tabs = BottomTabNavigationProp<AdminTabParamList>;
type Queues = NonNullable<ReturnType<typeof useAdminQueues>['data']>;

interface MenuItem {
  /** The item's text key under `menu.items` (also its React key). */
  label: string;
  icon: LucideIcon;
  /** The screen this item opens, to mark the one the admin is on. */
  route: string;
  go: (tabs: Tabs) => void;
  /** What is waiting there, from the dashboard's queue counts. */
  count?: (queues: Queues) => number;
}

interface MenuGroup {
  /** The group's text key under `menu.groups`. */
  title: string;
  items: MenuItem[];
}

// Every admin screen, grouped by what the admin is doing (D19). Each opens in its own tab's stack with the tab's first
// screen underneath (navigateInTab), so Back behaves as it does from the bottom tabs.
const GROUPS: MenuGroup[] = [
  {
    title: 'overview',
    items: [
      { label: 'overview', icon: LayoutDashboard, route: ADMIN_HOME_ROUTES.Dashboard, go: t => navigateInTab(t, ADMIN_TABS.Home, ADMIN_HOME_ROUTES.Dashboard) },
      { label: 'analytics', icon: BarChart3, route: ADMIN_HOME_ROUTES.Analytics, go: t => navigateInTab(t, ADMIN_TABS.Home, ADMIN_HOME_ROUTES.Analytics) },
      { label: 'notifications', icon: Bell, route: ADMIN_HOME_ROUTES.Notifications, go: t => navigateInTab(t, ADMIN_TABS.Home, ADMIN_HOME_ROUTES.Notifications) },
    ],
  },
  {
    title: 'approvals',
    items: [
      {
        label: 'applications',
        icon: BadgeCheck,
        route: ADMIN_HOME_ROUTES.Approvals,
        go: t => navigateInTab(t, ADMIN_TABS.Approvals, ADMIN_HOME_ROUTES.Approvals),
        count: q => q.pending_dealer_applications + q.pending_expert_applications,
      },
      {
        label: 'requiredDocuments',
        icon: FileText,
        route: ADMIN_HOME_ROUTES.RequiredDocuments,
        go: t => navigateInTab(t, ADMIN_TABS.Approvals, ADMIN_HOME_ROUTES.RequiredDocuments),
      },
    ],
  },
  {
    title: 'people',
    items: [
      { label: 'users', icon: Users, route: ADMIN_HOME_ROUTES.UserManagement, go: t => navigateInTab(t, ADMIN_TABS.Moderation, ADMIN_HOME_ROUTES.UserManagement) },
      { label: 'listings', icon: Store, route: ADMIN_HOME_ROUTES.ListingModeration, go: t => navigateInTab(t, ADMIN_TABS.Moderation, ADMIN_HOME_ROUTES.ListingModeration) },
      { label: 'orders', icon: Receipt, route: ADMIN_HOME_ROUTES.Orders, go: t => navigateInTab(t, ADMIN_TABS.Moderation, ADMIN_HOME_ROUTES.Orders) },
      {
        label: 'disputedOrders',
        icon: Scale,
        route: `${ADMIN_HOME_ROUTES.Orders}:disputed`,
        go: t => navigateInTab(t, ADMIN_TABS.Moderation, ADMIN_HOME_ROUTES.Orders, { status: 'disputed' }),
        count: q => q.disputed_orders,
      },
      {
        label: 'reports',
        icon: Flag,
        route: ADMIN_HOME_ROUTES.Reports,
        go: t => navigateInTab(t, ADMIN_TABS.Moderation, ADMIN_HOME_ROUTES.Reports),
        count: q => q.open_reports,
      },
      { label: 'reviews', icon: Star, route: ADMIN_HOME_ROUTES.ReviewModeration, go: t => navigateInTab(t, ADMIN_TABS.Moderation, ADMIN_HOME_ROUTES.ReviewModeration) },
      {
        label: 'consultations',
        icon: Stethoscope,
        route: ADMIN_HOME_ROUTES.ConsultationModeration,
        go: t => navigateInTab(t, ADMIN_TABS.Moderation, ADMIN_HOME_ROUTES.ConsultationModeration),
        count: q => q.stale_consultations,
      },
    ],
  },
  {
    title: 'setup',
    items: [
      { label: 'categories', icon: Tags, route: ADMIN_HOME_ROUTES.Categories, go: t => navigateInTab(t, ADMIN_TABS.Moderation, ADMIN_HOME_ROUTES.Categories) },
      { label: 'banners', icon: Images, route: ADMIN_HOME_ROUTES.Banners, go: t => navigateInTab(t, ADMIN_TABS.Moderation, ADMIN_HOME_ROUTES.Banners) },
      { label: 'referenceData', icon: List, route: ADMIN_HOME_ROUTES.ReferenceData, go: t => navigateInTab(t, ADMIN_TABS.Moderation, ADMIN_HOME_ROUTES.ReferenceData) },
      { label: 'diseaseKnowledge', icon: Leaf, route: ADMIN_HOME_ROUTES.DiseaseKnowledge, go: t => navigateInTab(t, ADMIN_TABS.Home, ADMIN_HOME_ROUTES.DiseaseKnowledge) },
      { label: 'aiActivity', icon: Sparkles, route: ADMIN_HOME_ROUTES.AiActivity, go: t => navigateInTab(t, ADMIN_TABS.Home, ADMIN_HOME_ROUTES.AiActivity) },
    ],
  },
  {
    title: 'audit',
    items: [
      { label: 'auditLog', icon: ScrollText, route: ADMIN_HOME_ROUTES.AuditLogs, go: t => navigateInTab(t, ADMIN_TABS.Audit, ADMIN_HOME_ROUTES.AuditLogs) },
    ],
  },
  {
    title: 'account',
    items: [
      { label: 'account', icon: ClipboardList, route: PROFILE_ROUTES.ViewProfile, go: t => navigateInTab(t, ADMIN_TABS.Profile, PROFILE_ROUTES.ViewProfile) },
      { label: 'changePassword', icon: KeyRound, route: PROFILE_ROUTES.ChangePassword, go: t => navigateInTab(t, ADMIN_TABS.Profile, PROFILE_ROUTES.ChangePassword) },
    ],
  },
];

/** The screen each area starts on, for an area the admin has not moved inside yet. */
const AREA_ROOT: Record<string, string> = {
  [ADMIN_TABS.Home]: ADMIN_HOME_ROUTES.Dashboard,
  [ADMIN_TABS.Approvals]: ADMIN_HOME_ROUTES.Approvals,
  [ADMIN_TABS.Moderation]: ADMIN_HOME_ROUTES.ModerationHub,
  [ADMIN_TABS.Audit]: ADMIN_HOME_ROUTES.AuditLogs,
  [ADMIN_TABS.Profile]: PROFILE_ROUTES.ViewProfile,
};

/**
 * The admin's menu (D19; a side drawer since U8): every admin screen in one place, grouped, with what is waiting beside
 * the queues. It slides in from the Menu button or the screen's edge; a tap outside or Back closes it. There is no bottom
 * bar: this is how the admin moves between areas.
 */
export function AdminDrawerContent({ state, navigation }: DrawerContentComponentProps) {
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme, accent), [theme, accent]);
  const t = useAdminText();
  const insets = useInsets();
  const signOut = useAuthStore(store => store.signOut);
  const queues = useAdminQueues();
  const area = state.routes[state.index]!;
  const currentRoute = getFocusedRouteNameFromRoute(area) ?? AREA_ROOT[area.name];

  // Closes the drawer and goes to the chosen screen.
  const choose = (item: MenuItem) => {
    navigation.closeDrawer();
    item.go(navigation as unknown as Tabs);
  };

  return (
    <ScrollView
      contentContainerStyle={[styles.body, { paddingTop: insets.top + theme.space[3], paddingBottom: insets.bottom + theme.space[3] }]}
      accessibilityLabel={t('menu.label')}
    >
      {GROUPS.map(group => (
        <View key={group.title} style={styles.group}>
          <Text style={styles.groupTitle} accessibilityRole="header">
            {t(`menu.groups.${group.title}`)}
          </Text>
          {group.items.map(item => {
            const current = item.route === currentRoute;
            const count = queues.data && item.count ? item.count(queues.data) : 0;
            const Icon = item.icon;
            const label = t(`menu.items.${item.label}`);
            return (
              <Pressable
                key={item.label}
                style={[styles.item, current && styles.itemCurrent]}
                onPress={() => choose(item)}
                android_ripple={{ color: theme.colors.ripple }}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: current }}
                accessibilityLabel={count > 0 ? t('menu.waiting', { name: label, count }) : label}
              >
                <Icon color={current ? accent.ink : theme.colors.ink2} size={theme.size.iconMd} strokeWidth={theme.size.iconStroke} />
                <Text style={current ? styles.itemLabelCurrent : styles.itemLabel}>{label}</Text>
                {count > 0 ? <Count value={count} styles={styles} /> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
      <Pressable
        style={styles.item}
        onPress={() => {
          navigation.closeDrawer();
          signOut();
        }}
        android_ripple={{ color: theme.colors.ripple }}
        accessibilityRole="menuitem"
        accessibilityLabel={t('menu.signOut')}
      >
        <LogOut color={theme.colors.ink2} size={theme.size.iconMd} strokeWidth={theme.size.iconStroke} />
        <Text style={styles.itemLabel}>{t('menu.signOut')}</Text>
      </Pressable>
    </ScrollView>
  );
}

// Small badge showing how many items wait in a queue (99+ when large).
function Count({ value, styles }: { value: number; styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.count}>
      <Text style={styles.countText}>{value > 99 ? '99+' : value}</Text>
    </View>
  );
}

/** The Menu button in the left corner of each admin area's first screen: opens the drawer, and counts what is waiting. */
export function AdminMenuButton() {
  const t = useAdminText();
  const navigation = useNavigation();
  const q = useAdminQueues().data;
  const waiting = q ? q.pending_dealer_applications + q.pending_expert_applications + q.open_reports + q.disputed_orders : 0;
  return (
    <IconButton
      icon={Menu}
      label={t('menu.button')}
      count={waiting}
      countLabel={count => t('menu.waitingCount', { count })}
      onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
    />
  );
}

// Builds the menu's styles from the theme and the admin accent colour.
function makeStyles({ colors, space, size, radius, typography, components }: Theme, accent: Accent) {
  const { menu } = components;
  return StyleSheet.create({
    body: { gap: space[3], paddingHorizontal: space[2] },
    group: { gap: menu.groupGap },
    groupTitle: { ...typography.caption, color: colors.ink2, paddingHorizontal: menu.padding },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[3],
      minHeight: size.touchMin,
      paddingHorizontal: menu.padding,
      borderRadius: radius.sm,
      // A background from the start, so the highlight keeps its corners on Android (Learned the hard way).
      backgroundColor: colors.surface,
    },
    itemCurrent: { backgroundColor: accent.soft },
    itemLabel: { ...typography.body, flex: 1, color: colors.ink },
    itemLabelCurrent: { ...typography.bodyStrong, flex: 1, color: accent.ink },
    count: {
      minWidth: size.countBadge,
      minHeight: size.countBadge,
      paddingHorizontal: space[1],
      borderRadius: radius.pill,
      backgroundColor: colors.module.notifications,
      alignItems: 'center',
      justifyContent: 'center',
    },
    countText: { ...typography.code, color: colors.module.onNotifications },
  });
}
