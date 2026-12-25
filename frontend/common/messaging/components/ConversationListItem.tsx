// One row in the inbox: the other person, last message, time and unread dot.
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '../../components';
import { useTheme, type Theme } from '../../../theme';
import { formatDay, formatTime } from '../../../utils/dates';
import { useMessagingText, type MessagingText } from '../i18n/translations';
import type { ConversationContextType, ConversationWithPreview } from '../types/messaging';

// What the conversation is about (SRDS §30, A5); conversations from before A5 carry no context and show none.
const CONTEXT_KEYS: Record<ConversationContextType, string> = {
  listing: 'conversationItem.context.listing',
  order: 'conversationItem.context.order',
  consultation: 'conversationItem.context.consultation',
};

export interface ConversationListItemProps {
  conversation: ConversationWithPreview;
  /** The signed-in user, to tell "You: ..." from the other person's words. */
  userId: string | undefined;
  /** Their last message is unread: the notification dot and a bold name (FA-18). */
  unread: boolean;
  onPress: () => void;
}

/** What the row says the last message was: its words, or "Photo" / "3 photos" when it had none. */
export function previewOf(conversation: ConversationWithPreview, userId: string | undefined, t: MessagingText): string {
  const last = conversation.lastMessage;
  if (!last) return t('conversationItem.noMessages');
  // The words are what the person typed, shown as they are (never translated).
  const what = last.body.trim() || t('conversationItem.photos', { count: last.attachments.length });
  return last.sender_id === userId ? t('conversationItem.youSaid', { what }) : what;
}

/** Today shows the time, any other day the date. */
function whenOf(iso: string): string {
  return formatDay(iso) === formatDay(new Date()) ? formatTime(iso) : formatDay(iso);
}

/** One conversation. Unread ones have a bold name and the amber notification dot (the colour of the bell's count), and
 * say "unread" aloud. A row of its own, not a ListRow, because ListRow's title is always bold and so cannot mark what is
 * new. */
export function ConversationListItem({ conversation, userId, unread, onPress }: ConversationListItemProps) {
  const theme = useTheme();
  const t = useMessagingText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  // An empty name reads like a missing one, never as a blank row.
  const name = conversation.otherParticipant?.full_name || t('conversationItem.unknownName');
  const preview = previewOf(conversation, userId, t);
  const when = conversation.lastMessage ? whenOf(conversation.lastMessage.created_at) : null;
  const context = conversation.context_type ? t(CONTEXT_KEYS[conversation.context_type]) : null;
  // "Green Farms, unread, Order, 9:31 am: Is it still available?": the parts that apply, with the language's own comma.
  const details = [name, unread ? t('conversationItem.unread') : null, context, when].filter(Boolean).join(t('separator'));

  return (
    <Pressable
      style={styles.row}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('conversationItem.rowLabel', { details, preview })}
      accessibilityHint={t('conversationItem.opensChat')}
      android_ripple={{ color: theme.colors.ripple }}
    >
      <Avatar name={name} uri={conversation.otherParticipant?.avatar_url} size={theme.size.avatarMd} />
      <View style={styles.main}>
        <Text style={unread ? styles.nameUnread : styles.name} numberOfLines={1}>
          {name}
        </Text>
        {context ? (
          <Text style={styles.context} numberOfLines={1}>
            {context}
          </Text>
        ) : null}
        <Text style={unread ? styles.previewUnread : styles.preview} numberOfLines={1}>
          {preview}
        </Text>
      </View>
      <View style={styles.end}>
        {when ? <Text style={styles.time}>{when}</Text> : null}
        {unread ? <View testID="unread-dot" style={styles.dot} /> : null}
      </View>
    </Pressable>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ colors, space, typography, components, size, radius }: Theme) {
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
    main: { flex: 1, minWidth: 0 },
    name: { ...typography.body, color: colors.ink },
    nameUnread: { ...typography.bodyStrong, color: colors.ink },
    // The words of the last message are content, so `body`, not the metadata `caption`.
    preview: { ...typography.body, color: colors.ink2 },
    previewUnread: { ...typography.body, color: colors.ink },
    context: { ...typography.caption, color: colors.ink2 },
    end: { alignItems: 'flex-end', gap: space[1], flexShrink: 0 },
    time: { ...typography.caption, color: colors.ink2 },
    dot: { width: size.dot, height: size.dot, borderRadius: radius.pill, backgroundColor: colors.module.notifications },
  });
}
