export interface User {
  id: string;
  email: string;
  name: string;
  phone?: string;
  avatar?: string;
  location?: {
    city?: string;
    district?: string;
    coordinates?: [number, number];
  };
  rating: {
    average: number;
    count: number;
  };
  createdAt: string;
  /** Yalnızca kendi hesabında gelir. */
  isAdmin?: boolean;
  /** Başkasının profilinde: bakan kişi bu kullanıcıyı engelledi mi. */
  isBlocked?: boolean;
}

export interface Listing {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerAvatar?: string;
  sellerRating: {
    average: number;
    count: number;
  };
  isPromoted?: boolean;
  /** Örnek satıcının ilanı: yazışma ve satın alma kapalı. */
  isDemo?: boolean;
  title: string;
  description: string;
  price: number;
  category: string;
  condition: string;
  images: string[];
  location?: {
    city?: string;
    district?: string;
    coordinates?: [number, number];
  };
  status: string;
  views: number;
  favoriteCount: number;
  isFavorited: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  listingId: string;
  senderId: string;
  receiverId: string;
  text: string;
  image?: string;
  isRead: boolean;
  createdAt: string;
}

export interface Conversation {
  listingId: string;
  listingTitle: string;
  listingImage?: string;
  otherUserId: string;
  otherUserName: string;
  otherUserAvatar?: string;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
}

export interface Rating {
  id: string;
  userId: string;
  reviewerId: string;
  reviewerName: string;
  rating: number;
  comment?: string;
  listingId?: string;
  createdAt: string;
  replyText?: string;
  replyAt?: string;
  replyAuthorId?: string;
}

export interface MessagePartner {
  userId: string;
  name: string;
  avatar?: string;
  lastMessageAt: string;
}

export type MyPurchaseStatus =
  | 'none'
  | 'pending'
  | 'pending_buyer_confirmation'
  | 'confirmed'
  | 'declined';

export interface MyPurchaseState {
  status: MyPurchaseStatus;
  requestId?: string;
  canRate: boolean;
}

export interface PendingPurchaseRequest {
  id: string;
  listingId: string;
  listingTitle: string;
  buyerId: string;
  buyerName: string;
  /** Pazarlıkta anlaşılan fiyat. */
  agreedPrice: number | null;
  status: string;
  createdAt: string;
}

/** Satıcı sizi alıcı olarak seçtiğinde profil bildirimlerinde gösterilir. */
export interface BuyerSaleNotification {
  id: string;
  listingId: string;
  listingTitle: string;
  listingImage?: string;
  sellerId: string;
  sellerName: string;
  agreedPrice: number | null;
  createdAt: string;
}

export interface BuyerPurchaseHistoryItem {
  id: string;
  listingId: string;
  listingTitle: string;
  listingImage?: string;
  sellerId: string;
  sellerName: string;
  agreedPrice: number | null;
  confirmedAt: string;
}

export interface ChatInfo {
  listingTitle: string;
  listingPrice: number;
  listingImage: string | null;
  listingStatus: string;
  sellerId: string;
  otherUserName: string;
  otherUserAvatar: string | null;
  isBlocked: boolean;
}

export interface BoostPackage {
  id: string;
  hours: number;
  scope: 'category' | 'city' | 'global';
  amountKurus: number;
}

export interface AdminReport {
  id: string;
  listingId: string;
  listingTitle: string;
  listingImage: string | null;
  listingStatus: string;
  sellerId: string;
  sellerName: string;
  reporterName: string;
  reason: string;
  description: string | null;
  createdAt: string;
}

/** Fiyat pazarlığında bir alıcıyla gelinen son nokta. */
export interface Offer {
  id: string;
  listingId: string;
  buyerId: string;
  buyerName: string;
  buyerAvatar: string | null;
  price: number;
  offeredBy: 'buyer' | 'seller';
  status: 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'countered' | 'cancelled';
  createdAt: string;
}

/** Bir ilçedeki ilan sayısı; kesin konum içermez. */
export interface MapArea {
  city: string | null;
  district: string | null;
  count: number;
}

export interface SavedSearch {
  id: string;
  label: string;
  filters: Record<string, string | number>;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  type: 'search_match' | 'price_drop';
  listingId: string;
  listingImage: string | null;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}
