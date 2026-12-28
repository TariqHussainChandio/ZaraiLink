// Dealer: home dashboard with the shop's sales figures, best sellers and quick links.
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChartColumn, Plus, Store, Tag, TrendingUp } from 'lucide-react-native';
import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useDealerAnalytics } from '../../common/analytics';
import { useDealerApplication } from '../../common/auth';
import { Banner, Button, ListGroup, ListRow, ListRowIcon, ScreenScaffold } from '../../common/components';
import { BarChart } from '../../common/components/dashboards/BarChart';
import { StatTile } from '../../common/components/dashboards/StatTile';
import { APP_TABS, HOME_ROUTES, MARKETPLACE_ROUTES, ORDERS_ROUTES } from '../../common/constants/routes';
import { OrderCard, useOrders } from '../../common/orders';
import { navigateInTab } from '../../navigation/navigateInTab';
import type { HomeStackParamList } from '../../navigation/stacks/HomeNavigator';
import { useAppTabNavigation } from '../../navigation/stacks/useAppTabNavigation';
import { useTheme, type Theme } from '../../theme';
import { errorMessage } from '../../utils/errorMessage';
import { formatMonth } from '../../utils/dates';
import { formatRs } from '../../utils/money';
import { useNameTitle } from '../../hooks/useNameTitle';
import { useDealerText } from '../i18n/translations';

// A count as the dealer reads it, Western digits with separators ("1,250"), in English and in Urdu (D21).
const count = (n: number) => n.toLocaleString('en-PK');

// The sales that are waiting for the seller to do something.
const WAITING_FOR_SELLER = new Set(['pending', 'confirmed', 'processing', 'ready', 'delivery_failed', 'disputed']);
const SHOWN_ORDERS = 3;

/**
 * The dealer's home is their marketplace shop (D20), and only that: the orders waiting on them first (U6), then the
 * shop's figures, sales trend and best sellers, and the way to sell. Alerts, from the shop and from the inventory system, are read in Notifications (the bell counts both); the
 * inventory system, where every stock operation happens, opens from the app bar (SRDS §15–§17). A figure that could not
 * be loaded shows "—" with a Banner, never 0 (AD-11).
 */
export function DealerDashboardScreen() {
  // D20: the app bar names whose account this is.
  useNameTitle();
  const t = useDealerText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const tabs = useAppTabNavigation();
  const sales = useOrders('seller');
  const stats = useDealerAnalytics(true);
  // A dealer approved before A3b sent no business details; they add them here (their own row stays editable once
  // approved, 20261012080000_applications.sql).
  const { data: business, isSuccess: applicationLoaded } = useDealerApplication();

  // The dashboard summarises what changed elsewhere, so it refreshes every time it comes back into view.
  const { refetch: refetchSales } = sales;
  const { refetch: refetchStats } = stats;
  useFocusEffect(
    useCallback(() => {
      refetchSales();
      refetchStats();
    }, [refetchSales, refetchStats]),
  );
  // Reloads the sales and analytics figures (pull to refresh).
  const refresh = () => {
    refetchSales();
    refetchStats();
  };

  const orders = sales.data;
  const figures = stats.data;
  const waiting = [sales, stats].some(q => q.isPending && q.fetchStatus === 'paused');

  // Completed orders this calendar month: their count and total.
  const monthSales = useMemo(() => {
    if (!orders) return undefined;
    const now = new Date();
    const thisMonth = orders.filter(o => {
      const done = new Date(o.updated_at);
      return o.status === 'completed' && done.getFullYear() === now.getFullYear() && done.getMonth() === now.getMonth();
    });
    return { count: thisMonth.length, total: thisMonth.reduce((sum, o) => sum + o.total, 0) };
  }, [orders]);

  // Open the full order history, or the analytics screen.
  const allOrders = () => navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.OrderHistory);
  const analytics = () => navigation.navigate(HOME_ROUTES.Analytics);
  const bestSellers = figures?.bestSellers.slice(0, 3) ?? [];
  const toDo = orders?.filter(order => WAITING_FOR_SELLER.has(order.status)) ?? [];
  const trend = (figures?.salesByMonth ?? []).map(point => ({ label: formatMonth(point.month), value: point.value }));

  return (
    <ScreenScaffold onRefresh={refresh} refreshing={sales.isRefetching || stats.isRefetching}>
      {waiting ? (
        <Banner tone="offline" title={t('dashboard.waitingTitle')}>
          {t('dashboard.waitingBody')}
        </Banner>
      ) : null}
      {sales.isError ? (
        <Banner tone="danger" title={t('dashboard.ordersError')} actionLabel={t('dashboard.tryAgain')} onAction={() => refetchSales()}>
          {errorMessage(sales.error)}
        </Banner>
      ) : null}
      {stats.isError ? (
        <Banner tone="danger" title={t('dashboard.statsError')} actionLabel={t('dashboard.tryAgain')} onAction={() => refetchStats()}>
          {errorMessage(stats.error)}
        </Banner>
      ) : null}
      {applicationLoaded && !business ? (
        <Banner
          tone="info"
          title={t('dashboard.addDetailsTitle')}
          actionLabel={t('dashboard.addDetails')}
          onAction={() => navigation.navigate(HOME_ROUTES.BusinessDetails)}
        >
          {t('dashboard.addDetailsBody')}
        </Banner>
      ) : null}

      {toDo.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            {t('dashboard.needsYou')}
          </Text>
          {toDo.slice(0, SHOWN_ORDERS).map(order => (
            <OrderCard
              key={order.id}
              order={order}
              counterpartyName={order.buyer?.full_name || t('dashboard.aBuyer')}
              onPress={() => navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.OrderDetail, { orderId: order.id })}
            />
          ))}
          {toDo.length > SHOWN_ORDERS ? <Button label={t('dashboard.seeAllOrders')} variant="quiet" onPress={allOrders} /> : null}
        </View>
      ) : null}

      {/* The shop at a glance: every figure opens what it counts. */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {t('dashboard.yourShop')}
        </Text>
        <View style={styles.tiles}>
          <StatTile
            label={t('dashboard.totalSales')}
            value={figures ? formatRs(figures.totalSales) : null}
            note={t('dashboard.completedOrdersNote')}
            onPress={analytics}
          />
          <StatTile label={t('dashboard.orders')} value={figures ? figures.totalOrders : null} note={t('dashboard.ordersNote')} onPress={allOrders} />
        </View>
        <View style={styles.tiles}>
          <StatTile label={t('dashboard.toConfirm')} value={figures ? figures.pendingOrders : null} note={t('dashboard.newOrdersNote')} onPress={allOrders} />
          <StatTile label={t('dashboard.toDispatch')} value={figures ? figures.readyToDispatch : null} note={t('dashboard.readyNote')} onPress={allOrders} />
        </View>
        <View style={styles.tiles}>
          <StatTile
            label={t('dashboard.listings')}
            value={figures ? figures.activeListings : null}
            note={t('dashboard.listingsNote')}
            onPress={() => navigation.navigate(HOME_ROUTES.MyListings)}
          />
          <StatTile
            label={t('dashboard.thisMonth')}
            value={monthSales ? formatRs(monthSales.total) : null}
            note={monthSales ? t('dashboard.completedOrders', { count: monthSales.count, n: count(monthSales.count) }) : undefined}
            onPress={analytics}
          />
        </View>
      </View>

      {trend.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            {t('dashboard.salesTrend')}
          </Text>
          <BarChart
            data={trend}
            formatValue={formatRs}
            accessibilityLabel={`${t('dashboard.salesTrend')}: ${trend.map(point => `${point.label} ${formatRs(point.value)}`).join(', ')}`}
          />
        </View>
      ) : null}

      {bestSellers.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            {t('dashboard.bestSellers')}
          </Text>
          <ListGroup>
            {bestSellers.map(item => (
              <ListRow
                key={item.listingId}
                title={item.title}
                meta={t('dashboard.unitsSold', { count: item.unitsSold, n: count(item.unitsSold), revenue: formatRs(item.revenue) })}
                leading={<ListRowIcon icon={TrendingUp} />}
                onPress={analytics}
              />
            ))}
          </ListGroup>
        </View>
      ) : null}

      <Button
        label={t('dashboard.newListing')}
        icon={Plus}
        size="lg"
        onPress={() => navigateInTab(tabs, APP_TABS.Marketplace, MARKETPLACE_ROUTES.CreateListing)}
      />
      <ListGroup>
        <ListRow title={t('dashboard.myListings')} leading={<ListRowIcon icon={Tag} />} onPress={() => navigation.navigate(HOME_ROUTES.MyListings)} />
        <ListRow title={t('dashboard.shopAnalytics')} leading={<ListRowIcon icon={ChartColumn} />} onPress={analytics} />
        <ListRow
          title={t('dashboard.businessDetails')}
          leading={<ListRowIcon icon={Store} />}
          onPress={() => navigation.navigate(HOME_ROUTES.BusinessDetails)}
        />
      </ListGroup>
    </ScreenScaffold>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    section: { gap: space[3] },
    sectionTitle: { ...typography.title, color: colors.ink },
    tiles: { flexDirection: 'row', gap: space[3] },
  });
}
