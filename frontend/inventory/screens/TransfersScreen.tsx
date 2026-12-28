// Inventory: Goods on the way, the loads sent and not yet received (D30 W4).
import React, { useMemo } from 'react';
import { RefreshControl, ScrollView, Text } from 'react-native';
import { EmptyState, ListGroup, ScreenState } from '../../common/components';
import { useTheme } from '../../theme';
import { formatDateTime, formatQuantity } from '../components/format';
import { makeScreenStyles } from '../components/screenStyles';
import { SpokenRow } from '../components/SpokenRow';
import { useProducts } from '../hooks/inventory';
import { useSelectedLocation } from '../hooks/location';
import { useTransfers } from '../hooks/movement';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

export function TransfersScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.OnTheWay>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const { locations } = useSelectedLocation();
  const products = useProducts();
  const result = useTransfers('sent');
  const placeName = (id: string) => locations.find(place => place.id === id)?.name ?? '';

  if (!result.data) {
    return <ScreenState query={result} errorTitle={t('move.error')} />;
  }
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={result.isRefetching} onRefresh={() => result.refetch()} />}
    >
      {result.data.length === 0 ? (
        <EmptyState title={t('move.noneTitle')} description={t('move.noneBody')} />
      ) : (
        <>
          <Text style={styles.caption}>{t('move.tapToReceive')}</Text>
          <ListGroup>
            {result.data.map(transfer => {
              const route = t('move.route', {
                from: placeName(transfer.from_location_id),
                to: placeName(transfer.to_location_id),
              });
              const goods = transfer.lines
                .map(line => {
                  const product = products.data?.find(item => item.id === line.product_id);
                  return `${formatQuantity(line.quantity_sent, product?.unit)} ${product?.name ?? ''}`.trim();
                })
                .join(', ');
              const when = t('move.sentAt', { time: formatDateTime(transfer.sent_at) });
              return (
                <SpokenRow
                  key={transfer.id}
                  label={[route, goods, when, transfer.vehicle].filter(Boolean).join(', ')}
                  title={route}
                  meta={[goods, when, transfer.vehicle].filter(Boolean).join(' · ')}
                  onPress={() => navigation.navigate(INVENTORY_ROUTES.Receive, { transferId: transfer.id })}
                />
              );
            })}
          </ListGroup>
        </>
      )}
    </ScrollView>
  );
}
