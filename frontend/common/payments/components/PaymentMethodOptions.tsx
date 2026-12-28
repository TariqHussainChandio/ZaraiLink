// Radio list of payment methods (cash on delivery, JazzCash, Easypaisa, card).
import { Banknote, Check, CreditCard, Smartphone, type LucideIcon } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  useTheme,
  type Theme,
  useRoleAccent,
  type Accent,
} from '../../../theme';
import { usePaymentMethods } from '../hooks/payments';
import { usePaymentsText } from '../i18n/translations';
import { usePaymentMethodName } from '../methods';
import { GATEWAY_METHODS, type PaymentMethod } from '../types/payments';
import { Badge } from '../../components';

// A plain picture of each way to pay. The providers' own logos are trademarks and are not in the project (U4 gap).
const METHOD_ICONS: Record<PaymentMethod, LucideIcon> = {
  cod: Banknote,
  jazzcash: Smartphone,
  easypaisa: Smartphone,
  card: CreditCard,
};

// Props for PaymentMethodOptions.
export interface PaymentMethodOptionsProps {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
  /** Who the buyer pays, for the sentence under "Cash on delivery": "Chaudhry Seeds". */
  sellerName?: string;
  /** Names the group for a screen reader when several sellers each have one: "How will you pay Chaudhry Seeds?". */
  label?: string;
  /** Leaves out the gateway methods, for an order the seller has already accepted. */
  cashOnly?: boolean;
}

/** How the buyer pays, as a radio group: the chosen method carries a check and the radio state, so it is not marked by its
 * border alone. Used at checkout (one group per seller) and when paying for an order that has no payment yet. */
export function PaymentMethodOptions({
  value,
  onChange,
  sellerName,
  label: labelProp,
  cashOnly = false,
}: PaymentMethodOptionsProps) {
  const available = usePaymentMethods(); // cash on delivery always; the gateway methods when the server has them (BR-11: the buyer pays the seller directly either way)
  const offered = cashOnly ? available.filter(id => id === 'cod') : available;
  const t = usePaymentsText();
  const methodName = usePaymentMethodName();
  const label = labelProp ?? t('options.heading');
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme, accent), [theme, accent]);

  return (
    <View
      style={styles.group}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      <Text style={styles.heading}>{label}</Text>
      {offered.map(id => {
        const checked = value === id;
        const title = methodName(id);
        const detail =
          id === 'cod'
            ? sellerName
              ? t('options.codDetailNamed', { name: sellerName })
              : t('options.codDetail')
            : id === 'card'
              ? t('options.cardDetail')
              : t('options.walletDetail', { name: title });
        const Icon = METHOD_ICONS[id];
        // The gateway is a simulation, so no money moves: the option says so.
        const test = GATEWAY_METHODS.includes(id) ? t('options.testTag') : null;
        return (
          <Pressable
            key={id}
            style={[styles.option, checked && styles.checked]}
            onPress={() => onChange(id)}
            android_ripple={{ color: theme.colors.ripple }}
            accessibilityRole="radio"
            accessibilityLabel={t('options.optionLabel', { title, detail: test ? `${detail} ${test}` : detail })}
            accessibilityState={{ checked }}
          >
            <View style={[styles.radio, checked && styles.radioChecked]}>
              {checked ? (
                <Check
                  color={theme.colors.onAccent}
                  size={theme.size.iconSm}
                  strokeWidth={theme.size.iconStrokeBold}
                />
              ) : null}
            </View>
            <View style={styles.text}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.detail}>{detail}</Text>
              {test ? <Badge label={test} tone="warning" size="sm" /> : null}
            </View>
            <Icon color={theme.colors.ink2} size={theme.size.iconMd} />
          </Pressable>
        );
      })}
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles(
  { colors, space, size, radius, borders, typography }: Theme,
  accent: Accent,
) {
  return StyleSheet.create({
    group: { gap: space[2] },
    heading: { ...typography.label, color: colors.ink },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[3],
      minHeight: size.row,
      padding: space[3],
      borderRadius: radius.sm,
      borderWidth: borders.control,
      borderColor: colors.lineStrong,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    checked: {
      borderWidth: borders.selected,
      borderColor: accent.mark,
      backgroundColor: accent.soft,
    },
    radio: {
      width: size.iconMd,
      height: size.iconMd,
      borderRadius: radius.pill,
      borderWidth: borders.control,
      borderColor: colors.lineStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioChecked: { backgroundColor: accent.fill, borderColor: accent.fill },
    text: { flex: 1, minWidth: 0 },
    title: { ...typography.bodyStrong, color: colors.ink },
    detail: { ...typography.caption, color: colors.ink2 },
  });
}
