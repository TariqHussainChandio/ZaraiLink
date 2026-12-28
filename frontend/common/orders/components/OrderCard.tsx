// List card for one order: the other party, status and total.
import React, { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { ListGroup, ListRow, StatusBadge } from '../../components';
import { useTheme, type Theme } from '../../../theme';
import { ItemThumb } from './ItemThumb';
import { useOrdersText, type OrdersText } from '../i18n/translations';
import type { OrderWithItems } from '../types/orders';
import { orderNumberLabel } from '../utils/orderNumber';
import { formatDay } from '../../../utils/dates';
import { formatAmount, formatRs } from '../../../utils/money';

// Props for OrderCard.
export interface OrderCardProps {
  order: OrderWithItems;
  counterpartyName: string;
  onPress: () => void;
}

/** What was bought, in a line: "3 × Urea, 2 × Wheat seed". "2 items" hid it. Past two lines it counts the rest. */
function itemsSummary(t: OrdersText, order: OrderWithItems): string {
  const parts = order.order_items.map(item => `${formatAmount(item.quantity)} × ${item.title ?? item.listing?.title ?? t('shared.listingRemoved')}`);
  const separator = t('card.separator');
  return parts.length > 2 ? t('card.more', { items: parts.slice(0, 2).join(separator), count: parts.length - 2 }) : parts.join(separator);
}

/** One order in a list: who it is with, what is in it, the day, the total (in the board face) and its status under the
 * meta. The whole row is one button and reads the total and status aloud. */
export function OrderCard({ order, counterpartyName, onPress }: OrderCardProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useOrdersText();

  return (
    <ListGroup>
      <ListRow
        leading={<ItemThumb uri={order.order_items[0]?.image_url} />}
        title={counterpartyName}
        meta={`${orderNumberLabel(order.order_number)} · ${itemsSummary(t, order)} · ${formatDay(order.created_at)}`}
        trailing={<Text style={styles.total}>{formatRs(order.total)}</Text>}
        status={<StatusBadge kind="order" status={order.status} />}
        onPress={onPress}
      />
    </ListGroup>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, typography }: Theme) {
  return StyleSheet.create({
    total: { ...typography.price, color: colors.ink },
  });
}
