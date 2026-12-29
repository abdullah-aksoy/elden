import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { listingAPI } from '../services/api';
import { PROVINCES } from '../services/turkiyeApi';
import { type ListingFilters, useListings } from '../lib/useListings';
import type { MapArea } from '../types';
import { colors } from '../theme';
import { ListingCard } from './ListingCard';
import { ListingMap } from './ListingMap';
import type { MapSelection } from './listingMapTypes';

/** Aramanın harita görünümü: üstte ilçe başına sayılar, altta seçilen yerin ilanları. */
export function SearchMap({ filters }: { filters: ListingFilters }) {
  const [areas, setAreas] = useState<MapArea[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selection, setSelection] = useState<MapSelection | null>(null);
  const key = JSON.stringify(filters);

  useEffect(() => {
    let current = true;
    setSelection(null);
    setFailed(false);
    const { sort: _sort, ...params } = JSON.parse(key) as ListingFilters;
    listingAPI.getMap(params).then(
      ({ data }) => current && setAreas(data),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [key, attempt]);

  const unplaced = useMemo(
    () => (areas ?? []).filter((a) => !a.city || !PROVINCES.includes(a.city)).reduce((sum, a) => sum + a.count, 0),
    [areas],
  );

  if (failed || !areas) {
    return (
      <View style={styles.center}>
        {failed ? (
          <TouchableOpacity onPress={() => setAttempt((n) => n + 1)} hitSlop={12}>
            <Text style={styles.retry}>Harita yüklenemedi. Tekrar dene</Text>
          </TouchableOpacity>
        ) : (
          <ActivityIndicator size="large" color={colors.brand} />
        )}
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <View style={styles.fill}>
        <ListingMap areas={areas} focus={typeof filters.city === 'string' ? filters.city : null} onSelect={setSelection} />
        {areas.length === 0 ? <Text style={styles.message}>Aramanıza uyan ilan yok</Text> : null}
        {unplaced > 0 ? <Text style={styles.message}>{unplaced} ilanın konumu haritada gösterilemiyor</Text> : null}
      </View>
      {selection ? <AreaListings filters={filters} selection={selection} onClose={() => setSelection(null)} /> : null}
    </View>
  );
}

function AreaListings({ filters, selection, onClose }: { filters: ListingFilters; selection: MapSelection; onClose: () => void }) {
  const router = useRouter();
  const { listings, loading, failed, loadMore, toggleFavorite } = useListings(
    { ...filters, city: selection.city, ...(selection.district ? { district: selection.district } : {}) },
    20,
  );
  return (
    <View style={styles.panel}>
      <View style={styles.panelTop}>
        <Text style={styles.panelTitle} numberOfLines={1}>
          {selection.district ? `${selection.district}, ${selection.city}` : selection.city}
        </Text>
        <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityLabel="Listeyi kapat">
          <Ionicons name="close" size={22} color={colors.ink} />
        </TouchableOpacity>
      </View>
      {loading || failed ? (
        <View style={styles.panelEmpty}>
          {failed ? <Text style={styles.note}>İlanlar yüklenemedi</Text> : <ActivityIndicator color={colors.brand} />}
        </View>
      ) : (
        <FlatList
          horizontal
          data={listings}
          keyExtractor={(item) => item.id}
          onEndReached={loadMore}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.panelList}
          renderItem={({ item }) => (
            <ListingCard
              listing={item}
              width={150}
              onPress={() => router.push(`/listing/${item.id}`)}
              onFavoritePress={() => void toggleFavorite(item)}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  retry: { fontSize: 15, fontWeight: '600', color: colors.brand },
  note: { fontSize: 14, color: colors.text },
  message: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    overflow: 'hidden',
    fontSize: 13,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  panel: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line },
  panelTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  panelTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.ink },
  panelList: { gap: 12, paddingHorizontal: 16 },
  panelEmpty: { height: 256, alignItems: 'center', justifyContent: 'center' },
});
