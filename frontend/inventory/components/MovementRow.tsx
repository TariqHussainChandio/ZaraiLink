// Inventory: one row of the stock ledger, as a sentence with the goods' picture (D30).
import { Undo2 } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import type { Movement } from '../types/inventory';
import { formatDateTime, formatQuantity, formatSigned } from './format';
import { GoodsPicture } from './GoodsPicture';
import { SpokenRow } from './SpokenRow';
import { ledgerKey } from './undo';
import { useInventoryText } from '../i18n/translations';

export interface MovementRowProps {
  movement: Movement;
  /** The product's name; the ledger row carries only its id. */
  productName?: string;
  locationName?: string;
  /** Shows an Undo button under the row; passed only for an entry that may still be undone. */
  onUndo?: () => void;
}

/** One ledger line: what happened to which goods, where, the signed quantity and the stock after it (SRDS §22). */
export function MovementRow({ movement, productName, locationName, onUndo }: MovementRowProps) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const name = productName ?? t('shared.product');
  const title = t(`ledger.${ledgerKey(movement)}`, { name });
  // "Undo" is the stored reason of a reversal; the title already says it.
  const reason = movement.reversal_of ? null : movement.reason;
  const meta = [locationName, formatDateTime(movement.created_at), reason].filter(Boolean).join(' · ');
  // One stop for TalkBack (A8): "Sold: Urea 50kg, out 4, now 26, Main shop, 10 Oct, 3:00 pm".
  const label = [
    title,
    t(movement.direction === 'in' ? 'movementRow.in' : 'movementRow.out', { quantity: formatQuantity(movement.quantity) }),
    t('movementRow.nowSpoken', { quantity: formatQuantity(movement.quantity_after) }),
    locationName,
    formatDateTime(movement.created_at),
    reason,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <View>
      <SpokenRow
        label={label}
        title={title}
        meta={meta}
        leading={<GoodsPicture productId={movement.product_id} name={name} />}
        trailing={
          <View style={styles.figures}>
            <Text style={movement.direction === 'in' ? styles.in : styles.out}>
              {formatSigned(movement.quantity, movement.direction)}
            </Text>
            <Text style={styles.after}>{t('movementRow.now', { quantity: formatQuantity(movement.quantity_after) })}</Text>
          </View>
        }
      />
      {onUndo ? (
        <View style={styles.undo}>
          <Button label={t('undo.button')} icon={Undo2} variant="secondary" onPress={onUndo} />
        </View>
      ) : null}
    </View>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    figures: { alignItems: 'flex-end' },
    in: { ...typography.price, color: colors.status.success.ink },
    out: { ...typography.price, color: colors.ink },
    after: { ...typography.caption, color: colors.ink2 },
    undo: { paddingHorizontal: space[4], paddingBottom: space[3], backgroundColor: colors.surface },
  });
}
