import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ConversationList } from '../../src/components/ConversationList';
import { MessagesPane } from '../../src/components/MessagesPane';
import { useIsDesktop } from '../../src/lib/responsive';
import { colors } from '../../src/theme';

export default function MessagesScreen() {
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const list = <ConversationList onOpen={(c) => router.push(`/chat/${c.listingId}/${c.otherUserId}`)} />;

  if (!isDesktop) return list;
  return (
    <MessagesPane list={list}>
      <View style={styles.empty}>
        <Ionicons name="chatbubbles-outline" size={56} color={colors.faint} />
        <Text style={styles.emptyText}>Okumak için soldan bir sohbet seçin</Text>
      </View>
    </MessagesPane>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, backgroundColor: colors.page },
  emptyText: { fontSize: 15, color: colors.text },
});
