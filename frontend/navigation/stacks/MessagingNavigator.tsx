// The Messages stack: conversation list and chat.
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { MESSAGING_ROUTES } from '../../common/constants/routes';
import { useCommonText } from '../../config/commonText';
import { ChatScreen } from '../../common/messaging/screens/ChatScreen';
import { ConversationListScreen } from '../../common/messaging/screens/ConversationListScreen';
import { notificationsAction } from '../headerActions';
import { stackOptionsWithActions } from '../stackHeader';

export type MessagingStackParamList = {
  [MESSAGING_ROUTES.ConversationList]: undefined;
  [MESSAGING_ROUTES.Chat]: { conversationId: string; otherUserName: string };
};

export type MessagingScreenProps<RouteName extends keyof MessagingStackParamList> =
  NativeStackScreenProps<MessagingStackParamList, RouteName>;

const Stack = createNativeStackNavigator<MessagingStackParamList>();

const MESSAGING_STACK_OPTIONS = stackOptionsWithActions({ [MESSAGING_ROUTES.ConversationList]: notificationsAction });

// Renders the conversation list and chat screens.
export function MessagingNavigator() {
  const t = useCommonText();
  return (
    <Stack.Navigator screenOptions={MESSAGING_STACK_OPTIONS}>
      <Stack.Screen
        name={MESSAGING_ROUTES.ConversationList}
        component={ConversationListScreen}
        options={{ title: t('nav.messages') }}
      />
      <Stack.Screen
        name={MESSAGING_ROUTES.Chat}
        component={ChatScreen}
        options={({ route }) => ({ title: route.params.otherUserName || t('nav.conversation') })}
      />
    </Stack.Navigator>
  );
}
