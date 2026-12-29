import React, { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { alertAPI } from '../services/api';
import { errorMessage } from '../lib/errors';
import { useRequireLogin } from '../lib/useRequireLogin';
import type { ListingFilters } from '../lib/useListings';
import type { SavedSearch } from '../types';
import { colors } from '../theme';

const keyOf = (filters: ListingFilters) => JSON.stringify(Object.entries(filters).sort(([a], [b]) => a.localeCompare(b)));

/** Uygulanan aramayı kaydeder; uygun ilan gelince bildirim oluşur. */
export function SaveSearchButton({ filters }: { filters: ListingFilters }) {
  const userId = useAuth().user?.id;
  const requireLogin = useRequireLogin();
  const [saved, setSaved] = useState<SavedSearch[]>([]);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return setSaved([]);
      alertAPI.getSearches().then(
        ({ data }) => setSaved(data),
        () => undefined,
      );
    }, [userId]),
  );

  const { sort: _sort, ...search } = filters;
  if (!Object.keys(search).length) return null;
  const current = saved.find((s) => keyOf(s.filters) === keyOf(search));

  const toggle = async () => {
    if (!requireLogin()) return;
    setBusy(true);
    try {
      if (current) {
        await alertAPI.deleteSearch(current.id);
        setSaved((prev) => prev.filter((s) => s.id !== current.id));
      } else {
        const { data } = await alertAPI.saveSearch(search);
        setSaved((prev) => [data, ...prev]);
        Alert.alert('Arama kaydedildi', `${data.label}\n\nUygun bir ilan gelince Bildirimler sayfasında görürsünüz.`);
      }
    } catch (e) {
      Alert.alert('Hata', errorMessage(e, 'Arama kaydedilemedi.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TouchableOpacity
      style={[styles.chip, current && styles.active]}
      onPress={() => void toggle()}
      disabled={busy}
      accessibilityLabel={current ? 'Kayıtlı aramayı sil' : 'Aramayı kaydet'}
    >
      <Ionicons name={current ? 'bookmark' : 'bookmark-outline'} size={16} color={colors.brand} />
      <Text style={styles.text}>{current ? 'Kaydedildi' : 'Aramayı kaydet'}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.brand,
    backgroundColor: colors.surface,
  },
  active: { backgroundColor: colors.brandSoft },
  text: { fontSize: 13, fontWeight: '600', color: colors.brand },
});
