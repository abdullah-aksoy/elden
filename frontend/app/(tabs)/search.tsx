import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Platform,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useTabContentBottomPadding } from '../../src/lib/tabBarInsets';
import { Ionicons } from '@expo/vector-icons';
import { listingAPI } from '../../src/services/api';
import { ListingCard } from '../../src/components/ListingCard';
import { ProvinceDistrictPicker } from '../../src/components/ProvinceDistrictPicker';
import { Listing } from '../../src/types';
import {
  DESKTOP_LISTING_LIMIT,
  PAGE_BACKGROUND,
  PAGE_MAX_WIDTH,
  PAGE_PADDING,
  useIsDesktop,
  useListingGrid,
} from '../../src/lib/responsive';
import { colors } from '../../src/theme';

/** Masaüstünde filtre sütunu ve ilanlarla arasındaki boşluk. */
const SIDEBAR_WIDTH = 300;
const SIDEBAR_GAP = 24;

const CONDITIONS = [
  { id: 'all', name: 'Tümü' },
  { id: 'yeni', name: 'Yeni' },
  { id: 'az kullanılmış', name: 'Az Kullanılmış' },
  { id: 'kullanılmış', name: 'Kullanılmış' },
  { id: 'tamir edilmiş', name: 'Tamir Edilmiş' },
];

export default function SearchScreen() {
  const [searchText, setSearchText] = useState('');
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedCondition, setSelectedCondition] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [locationLoading, setLocationLoading] = useState(false);
  const router = useRouter();
  const tabBottomPad = useTabContentBottomPadding();
  const isDesktop = useIsDesktop();
  const { columns, gap, cardWidth } = useListingGrid(SIDEBAR_WIDTH + SIDEBAR_GAP);
  const { q } = useLocalSearchParams<{ q?: string }>();

  const handleSearch = async (text = searchText) => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = {};
      if (isDesktop) params.limit = DESKTOP_LISTING_LIMIT;
      if (text) params.search = text;
      if (selectedCondition !== 'all') params.condition = selectedCondition;
      if (minPrice) params.minPrice = parseFloat(minPrice);
      if (maxPrice) params.maxPrice = parseFloat(maxPrice);
      if (city.trim()) params.city = city.trim();
      if (district.trim()) params.district = district.trim();

      const response = await listingAPI.getAll(params);
      setListings(response.data);
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setLoading(false);
    }
  };

  // Masaüstünde arama kutusu üst menüdedir ve metni adresteki `q` ile gönderir.
  useEffect(() => {
    // Mobilde de sayfa boş açılmasın: ilk girişte bütün ilanlar gelir.
    if (isDesktop) setSearchText(q ?? '');
    void handleSearch(isDesktop ? (q ?? '') : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filtreler yalnızca "Ara" ile uygulanır
  }, [isDesktop, q]);

  const loadCurrentLocationForSearch = async () => {
    if (Platform.OS === 'web') {
      Alert.alert(
        'Mobil gerekli',
        'GPS ile konum seçimi şu an yalnızca telefon uygulamasında çalışır. Web’de il ve ilçeyi listeden seçebilirsiniz.',
      );
      return;
    }
    setLocationLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('İzin gerekli', 'Yakınınızdaki ilanları görmek için konum izni verin.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const geocode = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      if (!geocode?.length) {
        Alert.alert('Hata', 'Adres bilgisi alınamadı. İl / ilçeyi elle seçin.');
        return;
      }
      const a = geocode[0];
      const nextCity = (a.city || a.region || '').trim();
      const nextDistrict = (a.district || a.subregion || '').trim();
      if (!nextCity) {
        Alert.alert('Hata', 'İl bilgisi çıkarılamadı. Listeden seçim yapın.');
        return;
      }
      setCity(nextCity);
      setDistrict(nextDistrict);
      setLoading(true);
      try {
        const params: Record<string, string | number> = {};
        if (searchText) params.search = searchText;
        if (selectedCondition !== 'all') params.condition = selectedCondition;
        if (minPrice) params.minPrice = parseFloat(minPrice);
        if (maxPrice) params.maxPrice = parseFloat(maxPrice);
        params.city = nextCity;
        if (nextDistrict) params.district = nextDistrict;
        const response = await listingAPI.getAll(params);
        setListings(response.data);
      } catch (e) {
        console.error('Search error:', e);
      } finally {
        setLoading(false);
      }
    } catch (e) {
      console.error('Location search error:', e);
      Alert.alert('Hata', 'Konum alınamadı. İnternet ve GPS’i kontrol edin.');
    } finally {
      setLocationLoading(false);
    }
  };

  const handleFavorite = async (listingId: string, isFavorited: boolean) => {
    try {
      if (isFavorited) {
        await listingAPI.removeFavorite(listingId);
      } else {
        await listingAPI.addFavorite(listingId);
      }
      setListings((prev) =>
        prev.map((item) =>
          item.id === listingId
            ? { ...item, isFavorited: !isFavorited, favoriteCount: item.favoriteCount + (isFavorited ? -1 : 1) }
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

  const filters = (
    <>
      <View style={styles.filterRow}>
        <Text style={styles.filterLabel}>Fiyat aralığı (₺)</Text>
        <View style={styles.priceInputs}>
          <TextInput
            style={styles.priceInput}
            placeholder="Min"
            placeholderTextColor={colors.muted}
            value={minPrice}
            onChangeText={setMinPrice}
            keyboardType="numeric"
          />
          <Text style={styles.priceSeparator}>—</Text>
          <TextInput
            style={styles.priceInput}
            placeholder="Max"
            placeholderTextColor={colors.muted}
            value={maxPrice}
            onChangeText={setMaxPrice}
            keyboardType="numeric"
          />
        </View>
      </View>

      <Text style={styles.filterLabel}>Ürün durumu</Text>
      <View style={styles.conditionGrid}>
        {CONDITIONS.map((condition) => (
          <TouchableOpacity
            key={condition.id}
            style={[
              styles.conditionChip,
              selectedCondition === condition.id && styles.conditionChipActive,
            ]}
            onPress={() => setSelectedCondition(condition.id)}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.conditionText,
                selectedCondition === condition.id && styles.conditionTextActive,
              ]}
              numberOfLines={2}
            >
              {condition.name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={[styles.filterLabel, { marginTop: 8 }]}>Konum</Text>
      {Platform.OS === 'web' ? null : (
        <>
          <TouchableOpacity
            style={[styles.locationGpsButton, locationLoading && styles.locationGpsButtonDisabled]}
            onPress={() => void loadCurrentLocationForSearch()}
            disabled={locationLoading}
            activeOpacity={0.8}
          >
            {locationLoading ? (
              <ActivityIndicator size="small" color={colors.brand} />
            ) : (
              <>
                <Ionicons name="navigate" size={20} color={colors.brand} />
                <Text style={styles.locationGpsButtonText}>Mevcut konuma göre ara</Text>
              </>
            )}
          </TouchableOpacity>
          <Text style={styles.locationHint}>
            GPS ile il / ilçeniz doldurulur ve hemen arama yapılır. İsterseniz aşağıdan elle seçin.
          </Text>
        </>
      )}
      <ProvinceDistrictPicker
        compact
        city={city}
        district={district}
        onCityChange={setCity}
        onDistrictChange={setDistrict}
      />

      <TouchableOpacity
        style={styles.searchButton}
        onPress={() => {
          setFiltersOpen(false);
          void handleSearch();
        }}
      >
        <Ionicons name="search" size={20} color={colors.surface} />
        <Text style={styles.searchButtonText}>Ara</Text>
      </TouchableOpacity>
    </>
  );

  const results = loading ? (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color={colors.brand} />
    </View>
  ) : (
    <FlatList
      data={listings}
      renderItem={renderListing}
      keyExtractor={(item) => item.id}
      key={columns}
      numColumns={columns}
      contentContainerStyle={[styles.listContent, isDesktop && styles.listContentDesktop, { paddingBottom: tabBottomPad }]}
      columnWrapperStyle={{ gap }}
      ListEmptyComponent={
        <View style={styles.emptyContainer}>
          <Ionicons name="search-outline" size={64} color={colors.faint} />
          <Text style={styles.emptyText}>
            {searchText ||
            minPrice ||
            maxPrice ||
            selectedCondition !== 'all' ||
            city ||
            district
              ? 'İlan bulunamadı'
              : 'Arama yapmak için yukarıdaki filtreleri kullanın'}
          </Text>
        </View>
      }
    />
  );

  if (isDesktop) {
    return (
      <View style={styles.desktopBackground}>
      <View style={styles.desktopPage}>
        <ScrollView style={styles.sidebar} contentContainerStyle={styles.sidebarContent}>
          <Text style={styles.sidebarTitle}>Filtreler</Text>
          {filters}
        </ScrollView>
        <View style={styles.desktopResults}>
          <Text style={styles.desktopHeading}>{q ? `“${q}” için sonuçlar` : 'Tüm ilanlar'}</Text>
          {results}
        </View>
      </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Ara</Text>
        <TouchableOpacity
          style={styles.headerToggle}
          onPress={() => setFiltersOpen((v) => !v)}
          activeOpacity={0.8}
          hitSlop={10}
        >
          <Ionicons name={filtersOpen ? 'chevron-up' : 'options-outline'} size={22} color={colors.ink} />
          <Text style={styles.headerToggleText}>{filtersOpen ? 'Kapat' : 'Filtrele'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color={colors.muted} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Ne arıyorsunuz?"
            placeholderTextColor={colors.muted}
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={() => void handleSearch()}
            returnKeyType="search"
          />
          {searchText.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearchText('');
                void handleSearch('');
              }}
            >
              <Ionicons name="close-circle" size={20} color={colors.muted} />
            </TouchableOpacity>
          )}
        </View>

        {filtersOpen ? (
          filters
        ) : null}
      </View>

      {results}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.ink,
  },
  headerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.line,
  },
  headerToggleText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.ink,
  },
  searchSection: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.field,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 48,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: colors.ink,
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 8,
    marginTop: 4,
  },
  filterRow: {
    marginTop: 12,
  },
  priceInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  priceInput: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.field,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 48,
    fontSize: 16,
    color: colors.ink,
  },
  priceSeparator: {
    fontSize: 16,
    color: colors.muted,
    fontWeight: '500',
  },
  conditionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    columnGap: 10,
    marginTop: 4,
  },
  conditionChip: {
    width: '48%',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: colors.field,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.line,
  },
  conditionChipActive: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  conditionText: {
    fontSize: 13,
    color: colors.text,
    textAlign: 'center',
    fontWeight: '500',
  },
  conditionTextActive: {
    color: colors.surface,
    fontWeight: '600',
  },
  locationGpsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.brand,
    height: 48,
    paddingHorizontal: 14,
  },
  locationGpsButtonDisabled: {
    opacity: 0.65,
  },
  locationGpsButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.brand,
  },
  locationHint: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 8,
    marginBottom: 4,
    lineHeight: 17,
  },
  searchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand,
    borderRadius: 12,
    height: 48,
    marginTop: 12,
  },
  searchButtonText: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    padding: 16,
  },
  listContentDesktop: {
    paddingHorizontal: 0,
    paddingTop: 0,
  },
  desktopBackground: {
    flex: 1,
    backgroundColor: PAGE_BACKGROUND,
  },
  desktopPage: {
    flex: 1,
    flexDirection: 'row',
    gap: SIDEBAR_GAP,
    width: '100%',
    maxWidth: PAGE_MAX_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: PAGE_PADDING,
  },
  sidebar: {
    flexGrow: 0,
    flexShrink: 0,
    width: SIDEBAR_WIDTH,
    marginTop: 24,
  },
  sidebarContent: {
    padding: 18,
    marginBottom: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  sidebarTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  desktopResults: {
    flex: 1,
    minWidth: 0,
  },
  desktopHeading: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
    marginTop: 24,
    marginBottom: 16,
  },
  emptyContainer: {
    alignItems: 'center',
    marginTop: 80,
  },
  emptyText: {
    fontSize: 16,
    color: colors.muted,
    marginTop: 16,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
});
