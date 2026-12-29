import React from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Listing } from '../types';
import { colors } from '../theme';

interface ListingCardProps {
  listing: Listing;
  /** useListingGrid().cardWidth */
  width: number;
  onPress: () => void;
  onFavoritePress?: () => void;
  /** Örn. satıcı profilinde "Satıldı" rozeti */
  statusBadge?: string;
}

export const ListingCard: React.FC<ListingCardProps> = ({
  listing,
  width,
  onPress,
  onFavoritePress,
  statusBadge,
}) => {
  const badge = statusBadge ?? (listing.isDemo ? 'Örnek ilan' : undefined);
  const promoted = Boolean((listing as any).isPromoted);
  return (
    <TouchableOpacity style={[styles.card, { width }, promoted && styles.promotedCard]} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.imageContainer}>
        {listing.images && listing.images.length > 0 ? (
          <Image
            source={{ uri: listing.images[0] }}
            style={styles.image}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.image, styles.noImage]}>
            <Ionicons name="image-outline" size={40} color={colors.faint} />
          </View>
        )}
        {promoted ? (
          <View style={styles.promotedBadge}>
            <Ionicons name="sparkles" size={12} color="#3a2b00" />
            <Text style={styles.promotedBadgeText}>Öne çıkarıldı</Text>
          </View>
        ) : null}
        {badge ? (
          <View style={styles.statusBadge}>
            <Text style={styles.statusBadgeText} numberOfLines={1}>
              {badge}
            </Text>
          </View>
        ) : null}
        {onFavoritePress && (
          <TouchableOpacity
            style={styles.favoriteButton}
            onPress={onFavoritePress}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons
              name={listing.isFavorited ? 'heart' : 'heart-outline'}
              size={22}
              color={listing.isFavorited ? colors.brand : colors.ink}
            />
          </TouchableOpacity>
        )}
      </View>
      <View style={styles.content}>
        <Text style={styles.price}>{listing.price.toLocaleString('tr-TR')} ₺</Text>
        <Text style={styles.title} numberOfLines={1}>
          {listing.title}
        </Text>
        {listing.location?.city && (
          <View style={styles.locationRow}>
            <Ionicons name="location-outline" size={13} color={colors.muted} />
            <Text style={styles.location}>{listing.location.city}</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 16,
    overflow: 'hidden',
  },
  promotedCard: {
    borderColor: '#f6c343',
  },
  imageContainer: {
    position: 'relative',
  },
  image: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.field,
  },
  noImage: {
    backgroundColor: colors.field,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusBadge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    maxWidth: '85%',
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  promotedBadge: {
    position: 'absolute',
    left: 8,
    top: 8,
    maxWidth: '85%',
    backgroundColor: 'rgba(246, 195, 67, 0.95)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  promotedBadgeText: {
    color: '#3a2b00',
    fontSize: 11,
    fontWeight: '800',
  },
  statusBadgeText: {
    color: colors.surface,
    fontSize: 11,
    fontWeight: '700',
  },
  favoriteButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: 18,
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    padding: 12,
  },
  price: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.ink,
    marginBottom: 3,
  },
  title: {
    fontSize: 14,
    color: colors.text,
    marginBottom: 8,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  location: {
    fontSize: 12,
    color: colors.text,
    marginLeft: 4,
  },
});
