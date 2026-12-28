// One row in the notifications list: icon, message and time.
import {
  AlertTriangle,
  Bell,
  CreditCard,
  MessageCircle,
  Package,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Stethoscope,
  type LucideIcon,
} from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme, type Theme, type ThemeColors } from '../../../theme';
import { formatAgo } from '../../../utils/dates';
import type { Notification } from '../types/notifications';
import { statusMeta, type StatusKind } from '../../constants/status';
import { NextIcon } from '../../components';
import { useNotificationsText, type NotificationsText } from '../i18n/translations';

// Each type's icon sits on its module's tint: the module mark on the matching soft (SRDS §44). Marketplace, orders,
// dealer and expert share their role's accent; messages have no module accent and share the orders blue, as most
// start from an order or a listing.
type Tint = { mark: string; soft: string };
// `label` is the key of the type's words in this module's i18n files (`row.types.<type>`).
type TypeMeta = { icon: LucideIcon; tint: (colors: ThemeColors) => Tint; label: string };

const TYPE_META: Record<string, TypeMeta> = {
  order_new: { icon: Package, tint: c => c.accent.buyer, label: 'row.types.order_new' },
  order_status_changed: { icon: Package, tint: c => c.accent.buyer, label: 'row.types.order_status_changed' },
  payment_status_changed: {
    icon: CreditCard,
    tint: c => ({ mark: c.module.payments, soft: c.status.success.soft }),
    label: 'row.types.payment_status_changed',
  },
  new_message: { icon: MessageCircle, tint: c => c.accent.buyer, label: 'row.types.new_message' },
  consultation_new: { icon: Stethoscope, tint: c => c.accent.expert, label: 'row.types.consultation_new' },
  consultation_status_changed: { icon: Stethoscope, tint: c => c.accent.expert, label: 'row.types.consultation_status_changed' },
  listing_status_changed: { icon: ShoppingBag, tint: c => c.accent.brand, label: 'row.types.listing_status_changed' },
  inventory_low_stock: { icon: AlertTriangle, tint: c => c.accent.dealer, label: 'row.types.inventory_low_stock' },
  expert_verification_changed: { icon: ShieldCheck, tint: c => c.accent.expert, label: 'row.types.expert_verification_changed' },
  account_suspension_changed: { icon: ShieldAlert, tint: c => c.accent.admin, label: 'row.types.account_suspension_changed' },
  account_status_changed: { icon: ShieldCheck, tint: c => c.accent.brand, label: 'row.types.account_status_changed' },
};

const DEFAULT_META: TypeMeta = {
  icon: Bell,
  tint: c => ({ mark: c.module.notifications, soft: c.module.notificationsSoft }),
  label: 'row.types.default',
};

/** A type this build does not know reads as a plain notification; own keys only, as in statusMeta. */
function metaFor(type: string): TypeMeta {
  const known = Object.prototype.hasOwnProperty.call(TYPE_META, type) ? TYPE_META[type] : undefined;
  return known ?? DEFAULT_META;
}

// The types that name a new status, the sentence each uses, and the vocabulary the status word comes from. The word
// itself is statusMeta's, the one StatusBadge shows, translated in the shared vocabulary, so a status reads the same in a
// notification as on the screen it opens; only the sentence around it is this module's.
const STATUS_SENTENCES: Record<string, { key: string; kind: StatusKind }> = {
  order_status_changed: { key: 'row.orderStatus', kind: 'order' },
  payment_status_changed: { key: 'row.paymentStatus', kind: 'payment' },
  listing_status_changed: { key: 'row.listingStatus', kind: 'listing' },
  consultation_status_changed: { key: 'row.consultationStatus', kind: 'consultation' },
  expert_verification_changed: { key: 'row.verificationStatus', kind: 'application' },
  account_status_changed: { key: 'row.applicationStatus', kind: 'application' },
};

// Steps of a return or refund, sent as an order notification; they are not order statuses.
const ORDER_EVENTS = new Set(['return_requested', 'return_approved', 'return_rejected', 'refund_sent', 'refund_confirmed']);

/** What the notification says, naming the change ("Low stock: 5 left", "Order status updated: Confirmed"). Each is one
 * sentence with placeholders in the i18n files, so the word order is the language's own (D21). */
function describe(notification: Notification, t: NotificationsText): string {
  const meta = metaFor(notification.type);
  const payload = notification.payload ?? {};
  if (notification.type === 'new_message' && payload.sender_name) {
    // The sender's name is theirs and shown as it is.
    return t('row.newMessageFrom', { name: payload.sender_name });
  }
  const sentence = Object.prototype.hasOwnProperty.call(STATUS_SENTENCES, notification.type) ? STATUS_SENTENCES[notification.type] : undefined;
  if (notification.type === 'order_status_changed' && ORDER_EVENTS.has(String(payload.status))) {
    return t(`row.orderEvent.${String(payload.status)}`);
  }
  if (sentence && payload.status) {
    return t(sentence.key, { status: statusMeta(sentence.kind, String(payload.status)).label });
  }
  if (notification.type === 'inventory_low_stock') {
    // The payload carries no product name yet (a database task); until it does, the quantity is what can be said.
    const left = payload.stock_quantity;
    const alertAt = payload.min_stock_threshold;
    if (left === undefined || left === null) return t(meta.label);
    return alertAt === undefined || alertAt === null ? t('row.lowStockLeft', { left }) : t('row.lowStockLeftAlert', { left, alertAt });
  }
  if (notification.type === 'account_suspension_changed') {
    return payload.is_suspended ? t('row.suspended') : t('row.reactivated');
  }
  return t(meta.label);
}

export interface NotificationRowProps {
  notification: Notification;
  onPress: () => void;
  /** It leads somewhere: a chevron says so. A row with nowhere to go still clears its dot when pressed. */
  opens?: boolean;
  /** "Now" for the relative time; the current time by default. */
  now?: Date;
}

/** One notification: an icon tile in its module's tint, what changed, when. Unread ones carry the amber notification dot
 * (the colour of the bell's count) and `bodyStrong`; read ones are `body` (FA-20). */
export function NotificationRow({ notification, onPress, opens = false, now }: NotificationRowProps) {
  const theme = useTheme();
  const t = useNotificationsText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const meta = metaFor(notification.type);
  const Icon = meta.icon;
  const tint = meta.tint(theme.colors);
  const unread = !notification.read;
  const what = describe(notification, t);
  const when = formatAgo(notification.created_at, { now });

  return (
    <Pressable
      onPress={onPress}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={t(unread ? 'row.spokenUnread' : 'row.spoken', { what, when })}
      android_ripple={{ color: theme.colors.ripple }}
    >
      <View style={[styles.iconWrap, { backgroundColor: tint.soft }]}>
        <Icon size={theme.size.iconMd} color={tint.mark} />
      </View>
      <View style={styles.textWrap}>
        <Text style={unread ? styles.labelUnread : styles.label}>{what}</Text>
        <Text style={styles.time}>{when}</Text>
      </View>
      {unread ? <View testID="unread-dot" style={styles.unreadDot} /> : null}
      {opens ? <NextIcon color={theme.colors.ink3} size={theme.size.iconButton} /> : null}
    </Pressable>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ colors, space, radius, typography, size, components }: Theme) {
  const { row } = components;
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: row.gap,
      minHeight: row.minHeight,
      paddingHorizontal: row.paddingX,
      paddingVertical: row.paddingY,
      backgroundColor: colors.surface,
    },
    iconWrap: {
      width: size.avatarMd,
      height: size.avatarMd,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textWrap: {
      flex: 1,
      minWidth: 0,
    },
    label: {
      ...typography.body,
      color: colors.ink,
    },
    labelUnread: {
      ...typography.bodyStrong,
      color: colors.ink,
    },
    time: {
      ...typography.caption,
      color: colors.ink2,
    },
    unreadDot: {
      width: size.dot,
      height: size.dot,
      borderRadius: radius.pill,
      backgroundColor: colors.module.notifications,
      marginRight: space[1],
    },
  });
}
