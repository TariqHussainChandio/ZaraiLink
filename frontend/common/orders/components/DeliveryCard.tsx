// Delivery details of one order: its number, where it goes and whom to call.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../components';
import { useTheme, type Theme } from '../../../theme';
import { useOrdersText } from '../i18n/translations';
import type { Order } from '../types/orders';
import { orderNumberLabel } from '../utils/orderNumber';

/** What both sides, and an admin, need to hand the goods over. Row-level security decides who gets the order at all, so
 * the address reaches only them. */
export function DeliveryCard({ order }: { order: Order }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useOrdersText();
  const address = [order.delivery_address, order.delivery_city].filter(Boolean).join(', ');

  const line = (label: string, value: string) => (
    <View accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value} selectable>
        {value}
      </Text>
    </View>
  );

  return (
    <Card style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {t('delivery.title')}
      </Text>
      <Text style={styles.value}>{t('delivery.orderNumber', { number: orderNumberLabel(order.order_number) })}</Text>
      {order.fulfilment === 'pickup' ? (
        <Text style={styles.value}>{t('delivery.pickup')}</Text>
      ) : address ? (
        line(t('delivery.address'), address)
      ) : (
        <Text style={styles.value}>{t('delivery.none')}</Text>
      )}
      {/* Isolated as left-to-right: in an Urdu line the "+" of a number would otherwise jump to its far end. */}
      {order.contact_phone ? line(t('delivery.phone'), `\u2066${order.contact_phone}\u2069`) : null}
      {order.buyer_note ? line(t('delivery.note'), order.buyer_note) : null}
    </Card>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    card: { gap: space[3] },
    title: { ...typography.title, color: colors.ink },
    label: { ...typography.caption, color: colors.ink3 },
    value: { ...typography.body, color: colors.ink },
  });
}
