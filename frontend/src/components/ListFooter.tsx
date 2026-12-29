import React from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { colors } from '../theme';

/** Listenin devamı yüklenirken en altta görünür. */
export function ListFooter({ loading }: { loading: boolean }) {
  return loading ? <ActivityIndicator color={colors.brand} style={styles.spinner} /> : null;
}

const styles = StyleSheet.create({ spinner: { marginVertical: 20 } });
