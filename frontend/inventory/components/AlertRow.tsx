// Inventory: one low or finished product at one place, with the offer to move more there from another place (D30).
import { ArrowLeftRight } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, StatusBadge } from '../../common/components';
import { statusMeta } from '../../common/constants/status';
import { type Theme, useTheme } from '../../theme';
import { useSelectedLocation } from '../hooks/location';
import { useInventoryText } from '../i18n/translations';
import type { StockAlert } from '../types/inventory';
import { formatQuantity } from './format';
import { GoodsPicture } from './GoodsPicture';
import { SpokenRow } from './SpokenRow';

export interface AlertRowProps {
  alert: StockAlert;
  onOpen: () => void;
  onMove: (fromLocationId: string, toLocationId: string) => void;
  /** The alert centre also says the SKU and the level the product fell to; Home keeps to the picture and the count. */
  detailed?: boolean;
}

export function AlertRow({ alert, onOpen, onMove, detailed = false }: AlertRowProps) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { locations } = useSelectedLocation();
  // With one place its name says nothing on Home, and there is nowhere to move from.
  const manyPlaces = locations.length > 1;
  const place = manyPlaces || detailed ? alert.location_name : null;
  const left = t(detailed ? 'alerts.left' : 'home.left', { quantity: formatQuantity(alert.quantity, alert.unit) });
  const reorder = detailed ? t('alerts.reorderAt', { quantity: formatQuantity(alert.reorder_threshold) }) : null;
  const status = statusMeta('stock', alert.status).label;
  const from = alert.from_location_id;
  const to = alert.location_id;
  return (
    <View>
      <SpokenRow
        // "Out of stock" or "Low stock" follows the name, as the badge says it (A8).
        label={[alert.name, status, left, reorder, place].filter(Boolean).join(', ')}
        title={alert.name}
        meta={[detailed ? alert.sku : null, place, left, reorder].filter(Boolean).join(' · ')}
        leading={<GoodsPicture productId={alert.product_id} name={alert.name} />}
        trailing={<StatusBadge kind="stock" status={alert.status} size="sm" />}
        onPress={onOpen}
      />
      {manyPlaces && from && to ? (
        <View style={styles.move}>
          <Button
            label={t('alerts.moveFrom', {
              place: alert.from_location_name,
              quantity: formatQuantity(alert.from_quantity ?? 0, alert.unit),
            })}
            icon={ArrowLeftRight}
            variant="secondary"
            onPress={() => onMove(from, to)}
          />
        </View>
      ) : null}
    </View>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ space }: Theme) {
  return StyleSheet.create({ move: { paddingHorizontal: space[4], paddingBottom: space[3] } });
}
