// One cart line: photo, title, price, quantity stepper and remove button.
import { Trash2 } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Button, IconButton, QuantityStepper, Photo } from '../../components';
import { useTheme, type Theme } from '../../../theme';
import type { CartItem } from '../../../state/cartStore';
import { useOrdersText } from '../i18n/translations';
import type { CartProblem } from '../types/cart';
import { formatRs } from '../../../utils/money';
import { useUnitLabel } from '../../reference-data';

// The most of one line the server takes (CartQuantityRequest).
const MAX_QUANTITY = 100_000;

// Props for CartItemRow.
export interface CartItemRowProps {
  item: CartItem;
  /** Today's price per unit. It can differ from `item.price`, which is the price when the item was added; the server
   * charges the current one, so the cart shows it. */
  price: number;
  onQuantityChange: (quantity: number) => void;
  onRemove: () => void;
  /** What stops this line being ordered, from the server's check. */
  problem?: CartProblem | null;
  onAcceptPrice?: () => void;
}

/** One cart line: photo, name, price per unit, a − / quantity / + control for any amount, and the line total. Removing
 * is a swipe or its own button (the screen offers Undo); "−" at 1 stops instead of deleting the line. */
export function CartItemRow({ item, price, onQuantityChange, onRemove, problem, onAcceptPrice }: CartItemRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const changed = price !== item.price;
  const t = useOrdersText();
  const unitLabel = useUnitLabel();

  // What shows behind the row as it is swiped away. TalkBack users have the remove button.
  const behind = () => (
    <View style={styles.behind} importantForAccessibility="no-hide-descendants">
      <Trash2 color={theme.colors.onAccent} size={theme.size.iconMd} />
    </View>
  );

  return (
    <ReanimatedSwipeable renderRightActions={behind} onSwipeableOpen={onRemove} overshootRight={false}>
      <View style={styles.row}>
        {item.image ? (
          // Decorative: the title beside it names the item, so TalkBack skips the picture.
          <Photo
            uri={item.image}
            style={styles.image}
            accessible={false}
            importantForAccessibility="no"
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View style={styles.image} />
        )}
        <View style={styles.body}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.price}>{t('cartItem.perUnit', { price: formatRs(price), unit: unitLabel(item.unit) })}</Text>
          {changed ? <Text style={styles.changed}>{t('cartItem.was', { price: formatRs(item.price) })}</Text> : null}
          {problem ? <Text style={styles.problem}>{t(`cartItem.problem.${problem}`)}</Text> : null}
          {problem === 'price_changed' && onAcceptPrice ? (
            <Button label={t('cartItem.acceptPrice')} variant="secondary" onPress={onAcceptPrice} />
          ) : null}
          <QuantityStepper
            value={item.quantity}
            onChange={onQuantityChange}
            unit={unitLabel(item.unit)}
            max={MAX_QUANTITY}
            overMaxMessage={t('cartItem.maxQuantity')}
          />
        </View>
        <View style={styles.end}>
          <IconButton icon={Trash2} label={t('cartItem.remove', { title: item.title })} onPress={onRemove} />
          <Text style={styles.lineTotal} accessibilityLabel={t('cartItem.lineTotal', { total: formatRs(price * item.quantity), quantity: item.quantity, unit: unitLabel(item.unit) })}>
            {formatRs(price * item.quantity)}
          </Text>
        </View>
      </View>
    </ReanimatedSwipeable>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, radius, size, typography }: Theme) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3], paddingVertical: space[3], backgroundColor: colors.surface },
    behind: {
      width: size.thumb,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.sm,
      backgroundColor: colors.status.danger.fill,
    },
    image: { width: size.thumb, height: size.thumb, borderRadius: radius.sm, backgroundColor: colors.surfaceSunken },
    body: { flex: 1, minWidth: 0, gap: space[1] },
    title: { ...typography.bodyStrong, color: colors.ink },
    price: { ...typography.body, color: colors.ink2 },
    changed: { ...typography.caption, color: colors.status.warning.ink },
    problem: { ...typography.caption, color: colors.status.danger.ink },
    end: { alignItems: 'flex-end', flexShrink: 0 },
    lineTotal: { ...typography.figure, color: colors.ink },
  });
}
