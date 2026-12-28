// Chat screen: the messages of one conversation and the message box.
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { PhotoViewer, QueryState, ScreenScaffold } from '../../components';
import { ChatInput } from '../components/ChatInput';
import { ConversationContextCard } from '../components/ConversationContextCard';
import { DaySeparator } from '../components/DaySeparator';
import { MessageBubble } from '../components/MessageBubble';
import { useAnnounceIncomingMessages } from '../hooks/announceIncoming';
import { useAttachmentUrls, useConversationMessages, useConversations } from '../hooks/messaging';
import { useChatOutbox } from '../hooks/outbox';
import { buildChatRows, type ChatRow } from '../hooks/chatRows';
import { useMessagingText } from '../i18n/translations';
import { useComposerInsets } from '../../../hooks/useComposerInsets';
import { useAuthStore } from '../../../state/authStore';
import { useTheme, type Theme } from '../../../theme';
import type { MessagingScreenProps } from '../../../navigation/stacks/MessagingNavigator';

interface OpenPhotos {
  photos: { uri: string; label: string }[];
  index: number;
}

// Shows the conversation, keeps it live, and sends new messages through the outbox.
export function ChatScreen({ route }: MessagingScreenProps<'Chat'>) {
  const theme = useTheme();
  const t = useMessagingText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { conversationId, otherUserName } = route.params;
  const userId = useAuthStore(state => state.user?.id);
  const messagesQuery = useConversationMessages(conversationId, userId);
  const messages = useMemo(() => messagesQuery.data ?? [], [messagesQuery.data]);
  const { outgoing, send, retry } = useChatOutbox(conversationId, userId);
  const rows = useMemo(() => buildChatRows(messages, outgoing, userId, t), [messages, outgoing, userId, t]);
  const attachmentPaths = useMemo(() => messages.flatMap(m => m.attachments), [messages]);
  const { data: signedUrls = {} } = useAttachmentUrls(attachmentPaths);
  // A photo still waiting to be sent is drawn from the file on the phone.
  const attachmentUrls = useMemo(() => {
    const local: Record<string, string> = {};
    for (const item of outgoing) for (const image of item.images) if (image.uri) local[image.uri] = image.uri;
    return { ...signedUrls, ...local };
  }, [signedUrls, outgoing]);
  const composer = useComposerInsets();
  const [viewer, setViewer] = useState<OpenPhotos | null>(null);

  const speaker = otherUserName || t('chatScreen.otherPerson');
  // What the conversation was started about (SRDS §30): shown at the top, and it decides the ready-made lines.
  const conversation = useConversations(!!userId).data?.find(candidate => candidate.id === conversationId);
  const quickReplies =
    conversation?.context_type === 'order'
      ? [t('chatScreen.quick.order.arrive'), t('chatScreen.quick.order.onWay'), t('chatScreen.quick.order.received'), t('chatScreen.quick.order.thanks')]
      : conversation?.context_type === 'listing'
        ? [t('chatScreen.quick.listing.available'), t('chatScreen.quick.listing.charge'), t('chatScreen.quick.listing.yes'), t('chatScreen.quick.listing.thanks')]
        : undefined;
  // The list has no live region, so a message from the other person is announced as it arrives (A8, F6).
  useAnnounceIncomingMessages(messagesQuery.data, userId, speaker);
  // Opens the photo viewer for a message's photos.
  const openPhotos = (paths: string[], index: number, own: boolean) => {
    const photos = paths.flatMap((path, i) => {
      const uri = attachmentUrls[path];
      const label = own
        ? t('chatScreen.photoFromYou', { index: i + 1, total: paths.length })
        : t('chatScreen.photoFrom', { index: i + 1, total: paths.length, name: speaker });
      return uri ? [{ uri, label }] : [];
    });
    if (photos.length > 0) setViewer({ photos, index: Math.min(index, photos.length - 1) });
  };

  // Draws one chat row: a day label or a message bubble.
  const renderItem = ({ item }: { item: ChatRow }) => {
    if (item.kind === 'day') return <DaySeparator label={item.label} />;
    const isOwn = item.message.sender_id === userId;
    return (
      <MessageBubble
        message={item.message}
        isOwn={isOwn}
        senderName={otherUserName}
        attachmentUrls={attachmentUrls}
        delivery={item.delivery}
        onRetry={item.localId ? () => retry(item.localId as string) : undefined}
        onOpenPhotos={index => openPhotos(item.message.attachments, index, isOwn)}
      />
    );
  };

  return (
    <ScreenScaffold
      scroll={false}
      footer={
        // The footer clears the gesture area itself; inside a tab the tab bar already does.
        <View style={[styles.footer, { paddingBottom: composer.bottom }]}>
          <ChatInput onSend={send} quickReplies={quickReplies} />
        </View>
      }
    >
      {conversation?.context_id && conversation.context_type ? (
        <ConversationContextCard type={conversation.context_type} id={conversation.context_id} />
      ) : null}
      <QueryState
        query={messagesQuery}
        isEmpty={rows.length === 0}
        empty={{ title: t('chatScreen.emptyTitle'), description: t('chatScreen.emptyDescription', { name: speaker }) }}
        failureTitle={t('chatScreen.failure')}
      >
        <View style={styles.fill}>
        <FlashList
          data={rows}
          // FlashList v2 has no `inverted`: the newest message is at the bottom and the list starts and follows there.
          maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.2 }}
          keyExtractor={item => item.key}
          getItemType={item => item.kind}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          renderItem={renderItem}
        />
        </View>
      </QueryState>
      <PhotoViewer visible={viewer !== null} onClose={() => setViewer(null)} photos={viewer?.photos ?? []} initialIndex={viewer?.index ?? 0} />
    </ScreenScaffold>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, space }: Theme) {
  return StyleSheet.create({
    fill: { flex: 1 },
    footer: { backgroundColor: colors.surface },
    list: { paddingVertical: space[3] },
  });
}
