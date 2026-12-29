import React from 'react';
import { StyleSheet, View } from 'react-native';
import { PAGE_BACKGROUND, PAGE_MAX_WIDTH, PAGE_PADDING } from '../lib/responsive';

/** Masaüstü mesaj düzeni: solda sohbet listesi, sağda açık sohbet. */
export function MessagesPane({ list, children }: React.PropsWithChildren<{ list: React.ReactNode }>) {
  return (
    <View style={styles.page}>
      <View style={styles.frame}>
        <View style={styles.list}>{list}</View>
        <View style={styles.chat}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: PAGE_PADDING, backgroundColor: PAGE_BACKGROUND },
  frame: {
    flex: 1,
    flexDirection: 'row',
    width: '100%',
    maxWidth: PAGE_MAX_WIDTH - PAGE_PADDING * 2,
    alignSelf: 'center',
    marginVertical: 24,
    borderWidth: 1,
    borderColor: '#e8e8e8',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#fff',
  },
  list: { width: 360, borderRightWidth: 1, borderRightColor: '#e8e8e8' },
  chat: { flex: 1, minWidth: 0 },
});
