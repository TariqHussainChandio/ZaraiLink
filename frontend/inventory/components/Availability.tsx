// Inventory: what of a product is kept for orders, free to sell and on the way (D30 W4). The dealer's view only; a
// buyer is told no more than in stock, low or out.
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { ListGroup, ListRow } from '../../common/components';
import { useTheme } from '../../theme';
import { useReservations, useTransfers } from '../hooks/movement';
import { useInventoryText } from '../i18n/translations';
import type { ProductView } from '../types/inventory';
import { formatQuantity } from './format';
import { makeScreenStyles } from './screenStyles';
import { Section } from './Section';

// The statuses of an accepted order whose goods have not been sent.
const NOT_SENT = ['confirmed', 'processing', 'ready'];

/** Shown only when some of the product is kept or on the way; otherwise the total above already says everything. */
export function Availability({ product }: { product: ProductView }) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const reservations = useReservations();
  const transfers = useTransfers('sent');
  const orders = (reservations.data ?? []).filter(row => row.product_id === product.id);
  const kept = orders.reduce((sum, row) => sum + row.quantity, 0);
  const coming = (transfers.data ?? [])
    .flatMap(transfer => transfer.lines)
    .filter(line => line.product_id === product.id)
    .reduce((sum, line) => sum + line.quantity_sent, 0);
  if (kept === 0 && coming === 0) return null;

  const figure = (label: string, quantity: number) => (
    <ListRow title={label} trailing={<Text style={styles.figure}>{formatQuantity(quantity, product.unit)}</Text>} />
  );
  return (
    <Section title={t('availability.title')}>
      <ListGroup>
        {figure(t('availability.free'), Math.max(product.total_quantity - kept, 0))}
        {figure(t('availability.kept'), kept)}
        {figure(t('availability.onTheWay'), coming)}
      </ListGroup>
      {orders.length > 0 ? (
        <View>
          <ListGroup>
            {orders.map(row => (
              <ListRow
                key={row.order_id}
                title={t('availability.order', { number: row.order_number })}
                meta={t(NOT_SENT.includes(row.status) ? 'availability.notDispatched' : 'availability.waiting')}
                trailing={<Text style={styles.body}>{formatQuantity(row.quantity, product.unit)}</Text>}
              />
            ))}
          </ListGroup>
        </View>
      ) : null}
    </Section>
  );
}
