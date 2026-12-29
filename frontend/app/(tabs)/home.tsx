import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  ScrollView,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useTabContentBottomPadding } from '../../src/lib/tabBarInsets';
import { Ionicons } from '@expo/vector-icons';
import { listingAPI, storyAPI } from '../../src/services/api';
import { ListingCard } from '../../src/components/ListingCard';
import { Listing } from '../../src/types';
import {
  DESKTOP_LISTING_LIMIT,
  PAGE_MAX_WIDTH,
  PAGE_PADDING,
  useIsDesktop,
  useListingGrid,
} from '../../src/lib/responsive';
import { Logo } from '../../src/components/Logo';
import { colors } from '../../src/theme';

/** id: API filtre değeri; shortLabel: chip üzerinde gösterim */
const CATEGORIES = [
  { id: 'all', shortLabel: 'Tümü', icon: 'apps' as const },
  { id: 'Elektronik', shortLabel: 'Elektronik', icon: 'laptop' as const },
  { id: 'Ev & Yaşam', shortLabel: 'Ev & Yaşam', icon: 'home' as const },
  { id: 'Moda & Aksesuar', shortLabel: 'Moda', icon: 'shirt' as const },
  { id: 'Araç & Yedek Parça', shortLabel: 'Araç', icon: 'car' as const },
  { id: 'Hobi & Oyun', shortLabel: 'Hobi', icon: 'game-controller' as const },
];

export default function HomeScreen() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [stories, setStories] = useState<{ id: string; thumbUrl?: string | null; listingTitle?: string | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const router = useRouter();
  const tabBottomPad = useTabContentBottomPadding();
  const isDesktop = useIsDesktop();
  const { columns, gap, cardWidth } = useListingGrid();

  const fetchListings = useCallback(async (category?: string) => {
    try {
      const params = {
        ...(category && category !== 'all' ? { category } : {}),
        ...(isDesktop ? { limit: DESKTOP_LISTING_LIMIT } : {}),
      };
      const response = await listingAPI.getAll(params);
      setListings(response.data);
      const s = await storyAPI.getAll();
      setStories(Array.isArray(s.data) ? s.data : []);
    } catch (error) {
      console.error('Fetch listings error:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isDesktop]);

  useEffect(() => {
    void fetchListings(selectedCategory);
  }, [selectedCategory, fetchListings]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const params = {
            ...(selectedCategory !== 'all' ? { category: selectedCategory } : {}),
            ...(isDesktop ? { limit: DESKTOP_LISTING_LIMIT } : {}),
          };
          const response = await listingAPI.getAll(params);
          if (active) setListings(response.data);
          const s = await storyAPI.getAll();
          if (active) setStories(Array.isArray(s.data) ? s.data : []);
        } catch (error) {
          console.error('Fetch listings on focus error:', error);
        }
      })();
      return () => {
        active = false;
      };
    }, [selectedCategory, isDesktop])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void fetchListings(selectedCategory);
  }, [selectedCategory, fetchListings]);

  const handleFavorite = async (listingId: string, isFavorited: boolean) => {
    try {
      if (isFavorited) {
        await listingAPI.removeFavorite(listingId);
      } else {
        await listingAPI.addFavorite(listingId);
      }
      // Update local state
      setListings((prev) =>
        prev.map((item) =>
          item.id === listingId
            ? {
                ...item,
                isFavorited: !isFavorited,
                favoriteCount: item.favoriteCount + (isFavorited ? -1 : 1),
              }
            : item
        )
      );
    } catch (error) {
      console.error('Favorite error:', error);
    }
  };

  const renderListing = ({ item }: { item: Listing }) => (
    <ListingCard
      listing={item}
      width={cardWidth}
      onPress={() => router.push(`/listing/${item.id}`)}
      onFavoritePress={() => handleFavorite(item.id, item.isFavorited)}
    />
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.centerContainer} edges={['top', 'left', 'right']}>
        <ActivityIndicator size="large" color={colors.brand} />
      </SafeAreaView>
    );
  }

  const storiesRow = (
    <View style={styles.storiesWrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storiesRow}>
        {stories.map((s) => (
          <TouchableOpacity
            key={s.id}
            style={styles.storyBubble}
            onPress={() => router.push((`/stories/${s.id}` as unknown) as any)}
            activeOpacity={0.85}
          >
            <View style={styles.storyThumb}>
              {s.thumbUrl ? <Image source={{ uri: s.thumbUrl }} style={styles.storyImg} /> : null}
            </View>
            <Text style={styles.storyLabel} numberOfLines={1}>
              {s.listingTitle || 'Story'}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );

  const categoryRow = (
    <View style={styles.categoryWrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryList}
        style={styles.categoryContainer}
      >
        {CATEGORIES.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[
              styles.categoryItem,
              selectedCategory === item.id && styles.categoryItemActive,
            ]}
            onPress={() => setSelectedCategory(item.id)}
          >
            <Ionicons
              name={item.icon}
              size={18}
              color={selectedCategory === item.id ? colors.surface : colors.text}
            />
            <Text
              style={[
                styles.categoryText,
                selectedCategory === item.id && styles.categoryTextActive,
              ]}
              numberOfLines={2}
            >
              {item.shortLabel}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {isDesktop ? null : (
        <View style={styles.header}>
          <Logo size={32} />
          <TouchableOpacity
            onPress={() => router.push('/(tabs)/search')}
            style={styles.searchPill}
            accessibilityRole="search"
          >
            <Ionicons name="search" size={18} color={colors.muted} />
            <Text style={styles.searchPillText} numberOfLines={1}>
              Ne arıyorsunuz?
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        data={listings}
        renderItem={renderListing}
        keyExtractor={(item) => item.id}
        key={columns}
        numColumns={columns}
        contentContainerStyle={[
          styles.listContent,
          isDesktop && styles.listContentDesktop,
          { paddingBottom: tabBottomPad },
        ]}
        columnWrapperStyle={{ gap }}
        ListHeaderComponent={
          <View style={styles.listTop}>
            {stories.length > 0 ? storiesRow : null}
            {categoryRow}
            <Text style={[styles.heading, isDesktop && styles.headingDesktop]}>
              {selectedCategory === 'all' ? 'Yeni ilanlar' : selectedCategory}
            </Text>
          </View>
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="file-tray-outline" size={64} color={colors.faint} />
            <Text style={styles.emptyText}>İlan bulunamadı</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.page,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  searchPill: {
    flex: 1,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.field,
  },
  searchPillText: {
    flex: 1,
    fontSize: 15,
    color: colors.muted,
  },
  storiesWrap: {
    backgroundColor: 'transparent',
    zIndex: 1,
  },
  storiesRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  storyBubble: {
    width: 74,
    alignItems: 'center',
    marginRight: 10,
  },
  storyThumb: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.brand,
  },
  storyImg: {
    width: 62,
    height: 62,
  },
  storyLabel: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
  },
  categoryWrapper: {
    backgroundColor: 'transparent',
    zIndex: 1,
  },
  categoryContainer: {
    paddingBottom: 4,
  },
  categoryList: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  categoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 21,
    backgroundColor: colors.surface,
    marginRight: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  categoryItemActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  categoryText: {
    fontSize: 14,
    color: colors.ink,
    fontWeight: '600',
  },
  categoryTextActive: {
    color: colors.surface,
  },
  listContent: {
    padding: 16,
  },
  listContentDesktop: {
    width: '100%',
    maxWidth: PAGE_MAX_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: PAGE_PADDING,
  },
  /** Satırların kendi yan boşluğu olduğu için kart hizasına geri çekilir. */
  listTop: {
    marginHorizontal: -16,
  },
  headingDesktop: {
    fontSize: 22,
    marginTop: 12,
    marginBottom: 16,
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 12,
  },
  emptyContainer: {
    alignItems: 'center',
    marginTop: 80,
  },
  emptyText: {
    fontSize: 16,
    color: colors.muted,
    marginTop: 16,
  },
});
