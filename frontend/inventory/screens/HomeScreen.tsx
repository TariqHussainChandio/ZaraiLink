// Inventory: Home, the four things a dealer does, and what is running low (D30).
import { useFocusEffect } from '@react-navigation/native';
import { ArrowLeftRight, Banknote, ClipboardCheck, RefreshCw, Truck } from 'lucide-react-native';
import React, { useCallback, useMemo } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { Badge, Banner, Button, ListGroup, ScreenState, useToast } from '../../common/components';
import { useTheme } from '../../theme';
import { AlertRow } from '../components/AlertRow';
import { BigTile } from '../components/BigTile';
import { makeScreenStyles } from '../components/screenStyles';
import { Section } from '../components/Section';
import { SpokenRow } from '../components/SpokenRow';
import { inventoryErrorMessage } from '../hooks/errors';
import { useLots } from '../hooks/buying';
import { useTransfers } from '../hooks/movement';
import { useInventoryDashboard, useRetrySync } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { useInventoryText } from '../i18n/translations';
import type { StockOperation } from '../types/inventory';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

/** Every figure and list of SRDS §18 stays one tap away under More → Totals; Home is for doing. */
export function HomeScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Dashboard>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const { locations, scopeId } = useSelectedLocation();
  const result = useInventoryDashboard({ locationId: scopeId });
  const { data, refetch, isRefetching } = result;
  const retry = useRetrySync();
  const { data: onTheWay, refetch: refetchOnTheWay } = useTransfers('sent');
  const { data: lots, refetch: refetchLots } = useLots(30);
  const toast = useToast();
  const expired = lots?.filter(lot => lot.days_left < 0).length ?? 0;
  const expiring = (lots?.length ?? 0) - expired;

  // A marketplace dispatch can change stock while the dealer is elsewhere; coming back shows it.
  useFocusEffect(
    useCallback(() => {
      refetch();
      refetchOnTheWay();
      refetchLots();
    }, [refetch, refetchOnTheWay, refetchLots]),
  );

  const operate = (operation: StockOperation) => navigation.navigate(INVENTORY_ROUTES.Operation, { operation });

  // Retries failed marketplace sync events and shows the result.
  const onRetry = async () => {
    try {
      const { applied } = await retry.mutateAsync();
      toast.success(t('shared.dispatchesApplied', { count: applied }));
    } catch (err) {
      toast.error(inventoryErrorMessage(err));
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
    >
      {/* The four actions work from the first frame; only the list below waits for the server. */}
      <Text style={styles.question} accessibilityRole="header">
        {t('home.question')}
      </Text>
      <View style={styles.tiles}>
        <BigTile label={t('operations.out')} icon={Banknote} tone="primary" onPress={() => operate('out')} />
        <BigTile label={t('operations.in')} icon={Truck} tone="success" onPress={() => operate('in')} />
        {/* One place has nowhere to move goods to. */}
        {locations.length > 1 ? (
          <BigTile
            label={t('operations.transfer')}
            icon={ArrowLeftRight}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.Send)}
          />
        ) : null}
        <BigTile
          label={t('operations.adjust')}
          icon={ClipboardCheck}
          onPress={() => navigation.navigate(INVENTORY_ROUTES.Count)}
        />
      </View>

      {onTheWay && onTheWay.length > 0 ? (
        <View style={styles.actions}>
          <Banner tone="info" title={t('move.waiting', { count: onTheWay.length })} />
          <Button
            label={t('move.waitingAction')}
            variant="secondary"
            onPress={() => navigation.navigate(INVENTORY_ROUTES.OnTheWay)}
          />
        </View>
      ) : null}

      {expired > 0 || expiring > 0 ? (
        <View style={styles.actions}>
          <Banner
            tone={expired > 0 ? 'danger' : 'warning'}
            title={expired > 0 ? t('lots.homeExpired', { count: expired }) : t('lots.homeSoon', { count: expiring })}
          />
          <Button label={t('lots.see')} variant="secondary" onPress={() => navigation.navigate(INVENTORY_ROUTES.Expiring)} />
        </View>
      ) : null}

      {!data ? (
        <ScreenState query={result} errorTitle={t('dashboard.error')} />
      ) : (
        <>
          {data.sync_failures > 0 ? (
            <View style={styles.actions}>
              <Banner tone="warning" title={t('dashboard.syncFailed', { count: data.sync_failures })} />
              <Button
                label={t('dashboard.retryFailed')}
                icon={RefreshCw}
                variant="secondary"
                loading={retry.isPending}
                onPress={onRetry}
              />
            </View>
          ) : null}
          <Section
            title={t('home.runningLow')}
            actionLabel={data.alerts.length > 0 ? t('dashboard.seeAll') : undefined}
            onAction={() => navigation.navigate(INVENTORY_ROUTES.Alerts)}
          >
            {data.alerts.length === 0 ? (
              <Text style={styles.body}>{t('home.nothingLow')}</Text>
            ) : (
              <ListGroup>
                {data.alerts.slice(0, 5).map(alert => (
                  <AlertRow
                    key={`${alert.product_id}-${alert.location_id ?? 'all'}`}
                    alert={alert}
                    onOpen={() => navigation.navigate(INVENTORY_ROUTES.ProductDetail, { productId: alert.product_id })}
                    onMove={(fromLocationId, toLocationId) =>
                      navigation.navigate(INVENTORY_ROUTES.Send, {
                        productId: alert.product_id,
                        fromLocationId,
                        toLocationId,
                      })
                    }
                  />
                ))}
              </ListGroup>
            )}
          </Section>
          {/* Each place at a glance, when there is more than one to look at. */}
          {!scopeId && locations.length > 1 ? (
            <Section title={t('home.places')}>
              <ListGroup>
                {locations.map(place => {
                  const low = data.alerts.filter(alert => alert.location_id === place.id).length;
                  const state = low > 0 ? t('home.placeLow', { count: low }) : t('home.placeEnough');
                  return (
                    <SpokenRow
                      key={place.id}
                      label={[place.name, place.city, state].filter(Boolean).join(', ')}
                      title={place.name}
                      meta={place.city ?? t(`locationKind.${place.kind}`)}
                      trailing={<Badge label={state} tone={low > 0 ? 'warning' : 'success'} size="sm" />}
                      onPress={() => navigation.navigate(INVENTORY_ROUTES.LocationDetail, { locationId: place.id })}
                    />
                  );
                })}
              </ListGroup>
            </Section>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}
