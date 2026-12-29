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
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useTabContentBottomPadding } from '../../src/lib/tabBarInsets';
import { Ionicons } from '@expo/vector-icons';
import { PROVINCES, districtsOf } from '../../src/services/turkiyeApi';
import { CATEGORIES, CONDITIONS, SORTS, type SortId, capitalize } from '../../src/lib/catalog';
import { type ListingFilters, useListings } from '../../src/lib/useListings';
import { parsePrice } from '../../src/lib/price';
import { SaveSearchButton } from '../../src/components/SaveSearchButton';
import { SearchMap } from '../../src/components/SearchMap';
import { ListFooter } from '../../src/components/ListFooter';
import { ListingCard } from '../../src/components/ListingCard';
import { ProvinceDistrictPicker } from '../../src/components/ProvinceDistrictPicker';
import { Listing } from '../../src/types';
import {
  DESKTOP_LISTING_LIMIT,
  MOBILE_LISTING_LIMIT,
  PAGE_BACKGROUND,
  PAGE_MAX_WIDTH,
  SCROLLBAR,
  PAGE_PADDING,
  useIsDesktop,
  useListingGrid,
} from '../../src/lib/responsive';
import { colors } from '../../src/theme';

/** Masaüstünde filtre sütunu ve ilanlarla arasındaki boşluk. */
const SIDEBAR_WIDTH = 300;
const SIDEBAR_GAP = 24;

type Filters = {
  search: string;
  category: string;
  condition: string;
  minPrice: string;
  maxPrice: string;
  city: string;
  district: string;
  sort: SortId;
};

const EMPTY_FILTERS: Filters = {
  search: '',
  category: '',
  condition: '',
  minPrice: '',
  maxPrice: '',
  city: '',
  district: '',
  sort: 'new',
};

function parseSavedFilters(raw?: string): Partial<Filters> | null {
  if (!raw) return null;
  try {
    // Fiyatlar sayı olarak saklanır; kutulara Türkçe yazımla döner.
    return Object.fromEntries(
      Object.entries(JSON.parse(raw) as ListingFilters)
        .filter(([name]) => name in EMPTY_FILTERS)
        .map(([name, value]) => [name, typeof value === 'number' ? value.toLocaleString('tr-TR') : value]),
    );
  } catch {
    return null;
  }
}

export default function SearchScreen() {
  const [searchText, setSearchText] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [sort, setSort] = useState<SortId>('new');
  const [selectedCondition, setSelectedCondition] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [locationLoading, setLocationLoading] = useState(false);
  const router = useRouter();
  const tabBottomPad = useTabContentBottomPadding();
  const isDesktop = useIsDesktop();
  // Masaüstünde sonuç listesi kendi içinde kayar; çubuğu son sütunu kesmesin.
  const { columns, gap, cardWidth } = useListingGrid(SIDEBAR_WIDTH + SIDEBAR_GAP + SCROLLBAR);
  const { q, f, t } = useLocalSearchParams<{ q?: string; f?: string; t?: string }>();
  const [mapOpen, setMapOpen] = useState(false);

  // Yazılan süzgeçler "Ara" ile uygulanır; uygulanan hali burada durur.
  const [applied, setApplied] = useState<ListingFilters>({});
  const { listings, loading, loadingMore, failed, refresh, refreshOnFocus, loadMore, toggleFavorite } = useListings(
    applied,
    isDesktop ? DESKTOP_LISTING_LIMIT : MOBILE_LISTING_LIMIT,
  );
  useFocusEffect(refreshOnFocus);

  const handleSearch = (changes: Partial<Filters> = {}) => {
    const f: Filters = {
      search: searchText,
      category: selectedCategory,
      condition: selectedCondition,
      minPrice,
      maxPrice,
      city,
      district,
      sort,
      ...changes,
    };
    const next: ListingFilters = {};
    for (const [name, raw] of Object.entries(f)) {
      const value = raw.trim();
      if (!value || (name === 'sort' && value === 'new')) continue;
      if (name !== 'minPrice' && name !== 'maxPrice') next[name] = value;
      else {
        const price = parsePrice(value);
        if (price !== null) next[name] = price;
      }
    }
    setApplied(next);
  };

  const clearFilters = () => {
    setSelectedCategory('');
    setSelectedCondition('');
    setMinPrice('');
    setMaxPrice('');
    setCity('');
    setDistrict('');
    setSort('new');
    setApplied(searchText.trim() ? { search: searchText.trim() } : {});
  };
  const hasFilters = Object.keys(applied).some((name) => name !== 'search');

  // Masaüstünde arama kutusu üst menüdedir ve metni adresteki `q` ile gönderir.
  // Kayıtlı arama açılınca bütün süzgeçler `f` ile gelir.
  useEffect(() => {
    const saved = parseSavedFilters(f);
    if (saved) {
      const filters: Filters = { ...EMPTY_FILTERS, ...saved };
      setSearchText(filters.search);
      setSelectedCategory(filters.category);
      setSelectedCondition(filters.condition);
      setMinPrice(filters.minPrice);
      setMaxPrice(filters.maxPrice);
      setCity(filters.city);
      setDistrict(filters.district);
      setSort('new');
      setFiltersOpen(false);
      handleSearch(filters);
      return;
    }
    if (!isDesktop) return;
    setSearchText(q ?? '');
    handleSearch({ search: q ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- süzgeçler yalnızca "Ara" ile uygulanır
  }, [isDesktop, q, f, t]);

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
      const nextCity = (PROVINCES.includes(a.region ?? '') ? a.region! : a.city || a.region || '').trim();
      // Telefonun verdiği ilçe adı listede yoksa bütün il aranır.
      const nextDistrict = [a.subregion, a.district, a.city].find((d) => d && districtsOf(nextCity).includes(d)) ?? '';
      if (!nextCity) {
        Alert.alert('Hata', 'İl bilgisi çıkarılamadı. Listeden seçim yapın.');
        return;
      }
      setCity(nextCity);
      setDistrict(nextDistrict);
      handleSearch({ city: nextCity, district: nextDistrict });
    } catch (e) {
      console.error('Location search error:', e);
      Alert.alert('Hata', 'Konum alınamadı. İnternet ve GPS’i kontrol edin.');
    } finally {
      setLocationLoading(false);
    }
  };

  const renderListing = ({ item }: { item: Listing }) => (
    <ListingCard
      listing={item}
      width={cardWidth}
      onPress={() => router.push(`/listing/${item.id}`)}
      onFavoritePress={() => void toggleFavorite(item)}
    />
  );

  const chips = <T extends string>(options: { id: T; name: string }[], selected: T, onSelect: (id: T) => void) => (
    <View style={styles.conditionGrid}>
      {options.map(({ id, name }) => (
        <TouchableOpacity
          key={id}
          style={[styles.conditionChip, selected === id && styles.conditionChipActive]}
          onPress={() => onSelect(id)}
          activeOpacity={0.7}
          accessibilityRole="radio"
          accessibilityState={{ checked: selected === id }}
        >
          <Text style={[styles.conditionText, selected === id && styles.conditionTextActive]} numberOfLines={2}>
            {name}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const filters = (
    <>
      <Text style={[styles.filterLabel, { marginTop: 12 }]}>Kategori</Text>
      {chips(
        [{ id: '', name: 'Tümü' }, ...CATEGORIES.map((c) => ({ id: c.value, name: c.label }))],
        selectedCategory,
        setSelectedCategory,
      )}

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
      {chips([{ id: '', name: 'Tümü' }, ...CONDITIONS.map((c) => ({ id: c, name: capitalize(c) }))], selectedCondition, setSelectedCondition)}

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
          handleSearch();
        }}
      >
        <Ionicons name="search" size={20} color={colors.surface} />
        <Text style={styles.searchButtonText}>Ara</Text>
      </TouchableOpacity>
      {hasFilters ? (
        <TouchableOpacity style={styles.clearButton} onPress={clearFilters}>
          <Text style={styles.clearText}>Filtreleri temizle</Text>
        </TouchableOpacity>
      ) : null}
    </>
  );

  const sortRow = (
    <View style={styles.sortRow} accessibilityRole="radiogroup" accessibilityLabel="Sıralama">
      {SORTS.map(({ id, name }) => (
        <TouchableOpacity
          key={id}
          style={[styles.sortChip, sort === id && styles.sortChipActive]}
          onPress={() => {
            setSort(id);
            handleSearch({ sort: id });
          }}
          accessibilityRole="radio"
          accessibilityState={{ checked: sort === id }}
        >
          <Text style={[styles.sortText, sort === id && styles.sortTextActive]}>{name}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const toolRow = (
    <View style={styles.sortRow}>
      <TouchableOpacity
        style={[styles.sortChip, styles.mapChip]}
        onPress={() => setMapOpen((v) => !v)}
        accessibilityRole="button"
      >
        <Ionicons name={mapOpen ? 'grid-outline' : 'map-outline'} size={16} color={colors.ink} />
        <Text style={[styles.sortText, { color: colors.ink }]}>{mapOpen ? 'Listede göster' : 'Haritada göster'}</Text>
      </TouchableOpacity>
      <SaveSearchButton filters={applied} />
    </View>
  );

  const results = mapOpen ? (
    <View style={[styles.map, isDesktop && styles.mapDesktop]}>
      <SearchMap filters={applied} />
    </View>
  ) : loading ? (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color={colors.brand} />
    </View>
  ) : (
    <FlatList
      data={listings}
      onEndReached={loadMore}
      onEndReachedThreshold={0.6}
      ListFooterComponent={<ListFooter loading={loadingMore} />}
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
            {failed ? 'İlanlar yüklenemedi' : 'Aramanıza uyan ilan yok'}
          </Text>
          {failed ? (
            <TouchableOpacity style={styles.clearButton} onPress={() => void refresh()}>
              <Text style={styles.clearText}>Tekrar dene</Text>
            </TouchableOpacity>
          ) : null}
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
          <View style={styles.desktopTop}>
            <Text style={styles.desktopHeading} numberOfLines={1}>
              {q ? `“${q}” için sonuçlar` : 'Tüm ilanlar'}
            </Text>
            {mapOpen ? null : sortRow}
          </View>
          <View style={styles.desktopTools}>{toolRow}</View>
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

      <ScrollView
        style={filtersOpen ? styles.filtersOpen : styles.filtersClosed}
        contentContainerStyle={styles.searchSection}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color={colors.muted} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Ne arıyorsunuz?"
            placeholderTextColor={colors.muted}
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={() => handleSearch()}
            returnKeyType="search"
          />
          {searchText.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearchText('');
                handleSearch({ search: '' });
              }}
            >
              <Ionicons name="close-circle" size={20} color={colors.muted} />
            </TouchableOpacity>
          )}
        </View>

        {filtersOpen ? (
          filters
        ) : (
          <View style={{ gap: 8 }}>
            {mapOpen ? null : sortRow}
            {toolRow}
          </View>
        )}
      </ScrollView>

      {filtersOpen ? null : results}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  filtersOpen: { flex: 1 },
  filtersClosed: { flexGrow: 0, flexShrink: 0 },
  sortRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sortChip: {
    minHeight: 38,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  mapChip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  map: { flex: 1, minHeight: 0 },
  mapDesktop: { marginBottom: 24, borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  desktopTools: { marginBottom: 16 },
  sortChipActive: { borderColor: colors.ink, backgroundColor: colors.ink },
  sortText: { fontSize: 13, fontWeight: '600', color: colors.text },
  sortTextActive: { color: colors.surface },
  clearButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  clearText: { fontSize: 15, fontWeight: '600', color: colors.brand },
  desktopTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginTop: 24, marginBottom: 16 },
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
    marginBottom: 12,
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
    // Sabit yüzde yerine esneyen genişlik: kaydırma çubuğu paneli daraltınca da iki sütun kalır.
    flexBasis: '40%',
    flexGrow: 1,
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
    flexShrink: 1,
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
