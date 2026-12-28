// Inventory: one warehouse: who keeps it, what it holds and the minimum of each product there (D30 W3).
import { ArrowLeftRight, History, Pencil } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { Badge, Button, Card, ListGroup, ScreenState, StatusBadge } from '../../common/components';
import { StatTile } from '../../common/components/dashboards/StatTile';
import { statusMeta } from '../../common/constants/status';
import { type Theme, useTheme } from '../../theme';
import { formatMoney, formatQuantity, levelAt, minimumAt, minimumRule, stockStatus } from '../components/format';
import { GoodsPicture } from '../components/GoodsPicture';
import { MinimumSheet, type MinimumSheetProps } from '../components/MinimumSheet';
import { makeScreenStyles } from '../components/screenStyles';
import { Section } from '../components/Section';
import { SpokenRow } from '../components/SpokenRow';
import { useLocations, useProducts } from '../hooks/inventory';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

export function LocationDetailScreen({ route, navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.LocationDetail>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { locationId } = route.params;
  const locations = useLocations();
  const products = useProducts();
  const [setting, setSetting] = useState<MinimumSheetProps['target']>(null);
  const location = locations.data?.find(item => item.id === locationId);

  if (!location || !products.data) {
    return (
      <View style={styles.screen}>
        <ScreenState
          query={location ? products : { ...locations, data: location }}
          errorTitle={t('locationForm.error')}
          empty={{ title: t('locationForm.notFoundTitle'), description: t('locationForm.notFoundDescription') }}
        />
      </View>
    );
  }

  // What is kept here, and what a minimum says should be.
  const goods = products.data
    .map(product => ({ product, quantity: levelAt(product, locationId), rule: minimumRule(product, locationId) }))
    .filter(row => row.product.is_active && (row.quantity > 0 || row.rule !== null || location.is_default))
    .sort((a, b) => a.product.name.localeCompare(b.product.name));
  const held = goods.filter(row => row.quantity > 0);
  const value = held.reduce((sum, row) => sum + row.quantity * (row.product.cost_price ?? 0), 0);
  const keeper = [location.keeper_name, location.keeper_phone].filter(Boolean).join(' · ');

  return (
    <ScrollView
      style={styles.screen}
      // Also governs the minimum sheet: without it the first tap on its button only closes the keyboard.
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={products.isRefetching}
          onRefresh={() => {
            products.refetch();
            locations.refetch();
          }}
        />
      }
    >
      <Card style={styles.actions}>
        <View style={styles.row}>
          <Text style={[styles.body, theme.typography.titleLg, styles.grow]}>{location.name}</Text>
          {location.is_default ? <Badge label={t('shared.default')} tone="info" size="sm" /> : null}
          {location.is_active ? null : <Badge label={t('shared.inactive')} size="sm" />}
        </View>
        <Text style={styles.caption}>{[t(`locationKind.${location.kind}`), location.city].filter(Boolean).join(' · ')}</Text>
        {location.address ? <Text style={styles.body}>{location.address}</Text> : null}
        {keeper ? <Text style={styles.body}>{t('warehouse.keeper', { keeper })}</Text> : null}
        {location.capacity ? (
          <Text style={styles.caption}>{t('warehouse.capacity', { quantity: formatQuantity(location.capacity) })}</Text>
        ) : null}
        <Button
          label={t('warehouse.edit')}
          variant="secondary"
          icon={Pencil}
          onPress={() => navigation.navigate(INVENTORY_ROUTES.LocationForm, { locationId })}
        />
      </Card>

      <View style={styles.tiles}>
        <StatTile label={t('dashboard.products')} value={formatQuantity(held.length)} />
        <StatTile label={t('dashboard.valueAtCost')} value={formatMoney(value)} />
      </View>

      <Button
        label={t('warehouse.moveFrom')}
        icon={ArrowLeftRight}
        disabled={held.length === 0}
        onPress={() => navigation.navigate(INVENTORY_ROUTES.Send, { fromLocationId: locationId })}
      />
      <Button
        label={t('warehouse.history')}
        icon={History}
        variant="secondary"
        onPress={() => navigation.navigate(INVENTORY_ROUTES.Movements, { locationId })}
      />

      <Section title={t('warehouse.goods')}>
        {goods.length === 0 ? (
          <Text style={styles.caption}>{t('warehouse.empty')}</Text>
        ) : (
          <>
            <Text style={styles.caption}>{t('warehouse.tapToSet')}</Text>
            <ListGroup>
              {goods.map(({ product, quantity, rule }) => {
                // A place that never holds a product and sets nothing for it is not "out" there.
                const status = stockStatus(quantity, minimumAt(product, locationId));
                const minimum =
                  rule === null
                    ? t('warehouse.noMinimum')
                    : t('warehouse.minimum', { quantity: formatQuantity(rule, product.unit) });
                return (
                  <SpokenRow
                    key={product.id}
                    label={[product.name, statusMeta('stock', status).label, formatQuantity(quantity, product.unit), minimum].join(', ')}
                    title={product.name}
                    meta={minimum}
                    leading={<GoodsPicture productId={product.id} name={product.name} />}
                    trailing={
                      <View style={styles.end}>
                        <Text style={[styles.figure, theme.typography.figureLg]}>{formatQuantity(quantity)}</Text>
                        <StatusBadge kind="stock" status={status} size="sm" />
                      </View>
                    }
                    onPress={() => setSetting({ product, locationId, placeName: location.name })}
                  />
                );
              })}
            </ListGroup>
          </>
        )}
      </Section>
      <MinimumSheet target={setting} onClose={() => setSetting(null)} />
    </ScrollView>
  );
}

// Builds this screen's styles from the theme.
function makeStyles(theme: Theme) {
  return { ...makeScreenStyles(theme), end: { alignItems: 'flex-end' as const, gap: theme.space[1] } };
}
