import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChatView } from '../../../src/components/ChatView';
import { ConversationList } from '../../../src/components/ConversationList';
import { MessagesPane } from '../../../src/components/MessagesPane';
import { useIsDesktop } from '../../../src/lib/responsive';

const first = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value);

export default function ChatScreen() {
  const params = useLocalSearchParams<{ listingId: string; userId: string }>();
  const listingId = first(params.listingId);
  const userId = first(params.userId);
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const chat = <ChatView key={`${listingId}/${userId}`} listingId={listingId} userId={userId} />;

  if (!isDesktop) return <View style={styles.screen}>{chat}</View>;
  return (
    <MessagesPane
      list={
        <ConversationList
          activeKey={`${listingId}_${userId}`}
          onOpen={(c) => router.setParams({ listingId: c.listingId, userId: c.otherUserId })}
          onDeleted={(c) => {
            if (c.listingId === listingId && c.otherUserId === userId) router.replace('/(tabs)/messages');
          }}
        />
      }
    >
      {chat}
    </MessagesPane>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
