import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { listingAPI } from '../services/api';
import type { Listing } from '../types';
import { colors } from '../theme';
import { ListingCard } from './ListingCard';

/** İlanın altında aynı kategoriden öneriler; öneri yoksa hiç görünmez. */
export function SimilarListings({ listingId, cardWidth }: { listingId: string; cardWidth: number }) {
  const [items, setItems] = useState<Listing[]>([]);
  const router = useRouter();

  useEffect(() => {
    let current = true;
    setItems([]);
    listingAPI.getSimilar(listingId).then(
      ({ data }) => current && setItems(data),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [listingId]);

  if (!items.length) return null;
  return (
    <View style={styles.section}>
      <Text style={styles.title}>Benzer ilanlar</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {items.map((item) => (
          <ListingCard key={item.id} listing={item} width={cardWidth} onPress={() => router.push(`/listing/${item.id}`)} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 16 },
  title: { marginHorizontal: 16, marginBottom: 12, fontSize: 18, fontWeight: '600', color: colors.ink },
  row: { gap: 12, paddingHorizontal: 16 },
});
