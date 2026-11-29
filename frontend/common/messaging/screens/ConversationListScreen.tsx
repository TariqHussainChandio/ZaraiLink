// Inbox screen: the list of the user's conversations.
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MessageCircle } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ListGroup, QueryState, ScreenScaffold } from '../../components';
import { ConversationListItem } from '../components/ConversationListItem';
import { APP_TABS, MESSAGING_ROUTES } from '../../constants/routes';
import { isUnread, useConversations } from '../hooks/messaging';
import { useMessagingText } from '../i18n/translations';
import { useAuthStore } from '../../../state/authStore';
import type { Role } from '../../constants/roles';
import type { MessagingScreenProps } from '../../../navigation/stacks/MessagingNavigator';

interface EmptyCopy {
  /** The text under `conversationList.empty.<copy>` in this module's i18n files. */
  copy: 'trader' | 'buyer' | 'expert';
  tab: string;
}

/** Where an empty inbox sends each role: the conversations they can start come from there. An expert's replies about a
 * case are in the case itself, so theirs points to Cases (FA-18). */
const EMPTY_BY_ROLE: Partial<Record<Role, EmptyCopy>> = {
  farmer: { copy: 'trader', tab: APP_TABS.Orders },
  buyer: { copy: 'buyer', tab: APP_TABS.Marketplace },
  dealer: { copy: 'trader', tab: APP_TABS.Orders },
  expert: { copy: 'expert', tab: APP_TABS.Consultations },
};
const EMPTY_DEFAULT: EmptyCopy = { copy: 'buyer', tab: APP_TABS.Marketplace };

// Lists conversations, refreshes on return, and opens a chat on tap.
export function ConversationListScreen({ navigation }: MessagingScreenProps<'ConversationList'>) {
  const t = useMessagingText();
  const userId = useAuthStore(state => state.user?.id);
  const role = useAuthStore(state => state.role);
  // Untyped: the tab to open belongs to whichever shell the role has, and navigate hands the action to the one that has it.
  const anyNavigation = useNavigation<any>();
  const query = useConversations(!!userId);
  const { data: conversations = [], refetch } = query;
  // Only a pull shows the spinner; the refetch on every return to the inbox is quiet.
  const [pulling, setPulling] = useState(false);
  // Reloads the inbox on pull-to-refresh.
  const pull = async () => {
    setPulling(true);
    try {
      await refetch();
    } finally {
      setPulling(false);
    }
  };

  // Coming back to the inbox shows messages that arrived while a chat was open.
  useFocusEffect(
    useCallback(() => {
      if (userId) refetch();
    }, [userId, refetch]),
  );

  const emptyCopy = (role && EMPTY_BY_ROLE[role]) || EMPTY_DEFAULT;

  return (
    <ScreenScaffold onRefresh={pull} refreshing={pulling}>
      <QueryState
        query={query}
        isEmpty={conversations.length === 0}
        empty={{
          icon: MessageCircle,
          title: t('conversationList.emptyTitle'),
          description: t(`conversationList.empty.${emptyCopy.copy}.description`),
          actionLabel: t(`conversationList.empty.${emptyCopy.copy}.action`),
          onAction: () => anyNavigation.navigate(emptyCopy.tab),
        }}
        failureTitle={t('conversationList.failure')}
      >
        <ListGroup>
          {conversations.map(item => (
            <ConversationListItem
              key={item.id}
              conversation={item}
              userId={userId}
              unread={isUnread(item, userId)}
              onPress={() =>
                navigation.navigate(MESSAGING_ROUTES.Chat, {
                  conversationId: item.id,
                  otherUserName: item.otherParticipant?.full_name || '',
                })
              }
            />
          ))}
        </ListGroup>
      </QueryState>
    </ScreenScaffold>
  );
}
