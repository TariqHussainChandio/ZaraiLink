// Farmer dashboard: Scan Disease card, pending tasks, quick actions, numbers and shortcuts.
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChartColumn, Camera, Clock, MessageCircle, Package, Receipt, Stethoscope, Tractor, Truck, Wheat } from 'lucide-react-native';
import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Banner, Button, Card, ListGroup, ListRow, ListRowIcon, ScreenScaffold, Skeleton } from '../../common/components';
import { QuickActions } from '../../common/components/dashboards/QuickActions';
import { StatTile } from '../../common/components/dashboards/StatTile';
import { useFarmerAnalytics } from '../../common/analytics';
import { HomeShelves } from '../../common/marketplace';
import { APP_TABS, CONSULTATIONS_ROUTES, HOME_ROUTES, MARKETPLACE_ROUTES, ORDERS_ROUTES } from '../../common/constants/routes';
import { navigateInTab } from '../../navigation/navigateInTab';
import type { HomeStackParamList } from '../../navigation/stacks/HomeNavigator';
import { useAppTabNavigation } from '../../navigation/stacks/useAppTabNavigation';
import { useAuthStore } from '../../state/authStore';
import { RoleScopeProvider, useRoleAccent, useTheme, type Accent, type Theme } from '../../theme';
import { errorMessage } from '../../utils/errorMessage';
import { formatRs } from '../../utils/money';
import { useNameTitle } from '../../hooks/useNameTitle';
import { useFarmerText } from '../i18n/translations';

/** The farmer's home (FA-23): the crop-health check first, then what is waiting for the farmer, one way to sell, the
 * numbers, and the places to go. A failed load says so and shows "—", never zeros (FA-14). */
export function FarmerDashboardScreen() {
  const theme = useTheme();
  const t = useFarmerText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const userId = useAuthStore(state => state.user?.id);
  const tabs = useAppTabNavigation();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const query = useFarmerAnalytics(!!userId);
  // D20: the app bar names whose account this is (no greeting), beside their photo.
  useNameTitle();
  const { data: stats, isPending, isError, error, refetch, isRefetching } = query;

  // The dashboard summarises what changed elsewhere, so it refreshes every time it comes back into view.
  useFocusEffect(
    useCallback(() => {
      if (userId) refetch();
    }, [userId, refetch]),
  );

  const reload = () => {
    refetch();
  };
  const takePhoto = () => navigateInTab(tabs, APP_TABS.Home, HOME_ROUTES.DiseaseAdvisory);
  const openOrders = () => navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.OrderHistory);
  const openConsultations = () => navigateInTab(tabs, APP_TABS.Consultations, CONSULTATIONS_ROUTES.ConsultationList);
  const sellProduce = () => navigateInTab(tabs, APP_TABS.Marketplace, MARKETPLACE_ROUTES.CreateListing);
  // Farmers reach their conversations full-screen over the tabs (AppNavigator), not through a tab of their own.
  const openMessages = () => tabs?.navigate(APP_TABS.Messages);

  // `stats` is undefined while loading or when the first load failed: figures are then unknown, never 0.
  // Alert rows for things waiting on the farmer; only those with a count above zero show.
  const needs = stats
    ? [
        { key: 'ready', count: stats.readyToDispatch, icon: Truck, title: t('dashboard.ready', { count: stats.readyToDispatch }), meta: t('dashboard.readyMeta'), onPress: openOrders },
        { key: 'pending', count: stats.pendingOrders, icon: Clock, title: t('dashboard.pending', { count: stats.pendingOrders }), meta: t('dashboard.pendingMeta'), onPress: openOrders },
        { key: 'open', count: stats.openConsultations, icon: Stethoscope, title: t('dashboard.consultations', { count: stats.openConsultations }), meta: t('dashboard.consultationsMeta'), onPress: openConsultations },
      ].filter(need => need.count > 0)
    : [];

  return (
    <ScreenScaffold onRefresh={reload} refreshing={isRefetching && !isPending} testID="farmer-dashboard">

      {isError ? (
        <Banner tone="danger" title={t('dashboard.loadFailed')} actionLabel={t('dashboard.tryAgain')} onAction={reload}>
          {errorMessage(error)}
        </Banner>
      ) : null}

      <RoleScopeProvider scope="ai">
        <ScanCard onTakePhoto={takePhoto} />
      </RoleScopeProvider>

      {/* D20: only what is waiting shows here, as alerts; a quiet day shows no "Nothing is waiting" line. */}
      {isPending ? (
        <Skeleton style={styles.skeleton} />
      ) : needs.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('dashboard.needsYou')}</Text>
          <ListGroup>
            {needs.map(need => (
              <ListRow key={need.key} title={need.title} meta={need.meta} leading={<ListRowIcon icon={need.icon} />} onPress={need.onPress} />
            ))}
          </ListGroup>
        </View>
      ) : null}

      {/* D20: the farmer's main tasks as picture tiles, a large icon over one or two plain words. */}
      <QuickActions
        actions={[
          { label: t('dashboard.sellCrop'), icon: Wheat, onPress: sellProduce },
          { label: t('dashboard.myOrders'), icon: Receipt, onPress: openOrders },
          { label: t('dashboard.askExpert'), icon: Stethoscope, onPress: openConsultations },
          { label: t('dashboard.messages'), icon: MessageCircle, onPress: openMessages },
        ]}
      />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('dashboard.yourNumbers')}</Text>
        <View style={styles.tiles}>
          <StatTile
            label={t('analytics.sales')}
            value={stats ? formatRs(stats.totalSales) : null}
            note={t('analytics.salesNote')}
            onPress={() => navigation.navigate(HOME_ROUTES.Analytics)}
          />
          <StatTile label={t('analytics.orders')} value={stats ? stats.totalOrders : null} note={t('analytics.ordersNote')} onPress={openOrders} />
        </View>
      </View>

      <ListGroup>
        <ListRow
          title={t('dashboard.farmsAndCrops')}
          meta={
            stats
              ? t('dashboard.farmsAndCropsMeta', {
                  farms: t('dashboard.farms', { count: stats.farmCount }),
                  crops: t('dashboard.crops', { count: stats.cropCount }),
                })
              : undefined
          }
          leading={<ListRowIcon icon={Tractor} />}
          onPress={() => navigation.navigate(HOME_ROUTES.FarmList)}
        />
        <ListRow
          title={t('dashboard.myListings')}
          meta={stats ? t('dashboard.activeListings', { count: stats.activeListings }) : undefined}
          leading={<ListRowIcon icon={Package} />}
          onPress={() => navigation.navigate(HOME_ROUTES.MyListings)}
        />
        <ListRow title={t('dashboard.analytics')} leading={<ListRowIcon icon={ChartColumn} />} onPress={() => navigation.navigate(HOME_ROUTES.Analytics)} />
      </ListGroup>

      {/* U3: the farmer also buys: the market's banners, categories and rows, after their own work. */}
      <HomeShelves />
    </ScreenScaffold>
  );
}

/** "Is a crop sick?": the scan is the farmer's most useful tool, so it is the first thing on the screen, in the AI accent
 * (its result is advice, never a verdict: BR-13). Rendered inside an `ai` role scope, so the tint and the button follow it. */
function ScanCard({ onTakePhoto }: { onTakePhoto: () => void }) {
  const theme = useTheme();
  const t = useFarmerText();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeScanStyles(theme, accent), [theme, accent]);
  return (
    <Card style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {t('dashboard.scanTitle')}
      </Text>
      <Text style={styles.body}>{t('dashboard.scanBody')}</Text>
      <Button label={t('dashboard.takePhoto')} icon={Camera} onPress={onTakePhoto} />
    </Card>
  );
}

// Builds the dashboard's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    section: { gap: space[2] },
    sectionTitle: { ...typography.title, color: colors.ink },
    skeleton: { width: '100%', height: space[12] },
    tiles: { flexDirection: 'row', gap: space[3] },
  });
}

// Builds the scan card's styles from the theme and the AI accent colour.
function makeScanStyles({ space, typography, colors, borders }: Theme, accent: Accent) {
  return StyleSheet.create({
    card: { gap: space[3], backgroundColor: accent.soft, borderColor: accent.mark, borderWidth: borders.hairline },
    title: { ...typography.titleLg, color: accent.ink },
    body: { ...typography.bodyLg, color: colors.ink },
  });
}
