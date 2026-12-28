// Inventory: "Send from", the place an order's goods leave from, offered when the dealer marks it dispatched (D30 W4).
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, ListGroup } from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { useDispatchSources } from '../hooks/movement';
import { useInventoryText } from '../i18n/translations';
import { formatQuantity } from './format';
import { SpokenRow } from './SpokenRow';

export interface DispatchFromProps {
  orderId: string;
  /** The chosen place; undefined until one is. */
  value: string | undefined;
  onChange: (locationId: string) => void;
}

/**
 * Nothing is drawn for a dealer with one place, for an order with no goods from the inventory, or when the inventory
 * cannot be reached: the order then goes out from the default place (D7, the marketplace never waits for the inventory).
 */
export function DispatchFrom({ orderId, value, onChange }: DispatchFromProps) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { data } = useDispatchSources(orderId);
  const offered = data && data.length > 1 ? data : null;
  // The default place when it has enough, otherwise the first that does.
  const suggested = offered
    ? (offered.find(source => source.is_default && source.enough) ?? offered.find(source => source.enough))?.location_id
    : undefined;

  useEffect(() => {
    if (!value && suggested) onChange(suggested);
  }, [value, suggested, onChange]);

  if (!offered) return null;
  return (
    <View style={styles.block}>
      <Text style={styles.label}>{t('availability.sendFrom')}</Text>
      <ListGroup>
        {offered.map(source => {
          const goods = source.lines
            .map(
              line =>
                `${line.name}: ${t('availability.here', {
                  quantity: formatQuantity(line.available, line.unit),
                  needed: formatQuantity(line.needed, line.unit),
                })}`,
            )
            .join(' · ');
          const short = source.enough ? null : t('availability.notEnough');
          return (
            <SpokenRow
              key={source.location_id}
              label={[source.name, source.city, goods, short].filter(Boolean).join(', ')}
              selected={source.location_id === value}
              title={[source.name, source.city].filter(Boolean).join(' · ')}
              meta={goods}
              trailing={
                short ? (
                  <Badge label={short} tone="warning" size="sm" />
                ) : source.location_id === value ? (
                  <Badge label="✓" tone="success" size="sm" />
                ) : undefined
              }
              onPress={() => onChange(source.location_id)}
            />
          );
        })}
      </ListGroup>
    </View>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({ block: { gap: space[2] }, label: { ...typography.label, color: colors.ink2 } });
}
