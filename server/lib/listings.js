"use strict";

const { db } = require("../db");
const { HttpError, checkId } = require("./http");

const rating = (row, prefix = "") => ({
  average: row[`${prefix}rating_average`],
  count: row[`${prefix}rating_count`],
});
const parseJson = (value) => (typeof value === "string" ? JSON.parse(value) : (value ?? null));
const isActive = (listing) => listing.status === "aktif";

/** İlan + satıcı + favori ve öne çıkarma bilgisi. İlk iki parametre: şimdi, bakan kullanıcı. */
const LISTING_SQL = `
  SELECT l.*, u.name AS seller_name, u.avatar AS seller_avatar, u.is_demo AS seller_is_demo,
    u.rating_average AS seller_rating_average, u.rating_count AS seller_rating_count,
    (SELECT COUNT(*) FROM favorites f WHERE f.listing_id = l.id) AS favorite_count,
    (l.status = 'aktif' AND EXISTS (SELECT 1 FROM promotions p
      WHERE p.listing_id = l.id AND p.status = 'active' AND p.ends_at > ?)) AS is_promoted,
    EXISTS (SELECT 1 FROM favorites f WHERE f.listing_id = l.id AND f.user_id = ?) AS is_favorited
  FROM listings l JOIN users u ON u.id = l.seller_id`;

const listingOut = (row) => ({
  id: row.id,
  sellerId: row.seller_id,
  sellerName: row.seller_name,
  sellerAvatar: row.seller_avatar,
  sellerRating: rating(row, "seller_"),
  title: row.title,
  description: row.description,
  price: row.price,
  category: row.category,
  condition: row.item_condition,
  images: parseJson(row.images),
  location: parseJson(row.location),
  status: row.status,
  views: row.views,
  favoriteCount: row.favorite_count,
  isFavorited: Boolean(row.is_favorited),
  isPromoted: Boolean(row.is_promoted),
  isDemo: Boolean(row.seller_is_demo),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const firstImage = (images) => parseJson(images)?.[0] ?? null;

async function findListing(rawId, detail = "Geçersiz bağlantı") {
  const id = checkId(rawId, detail);
  const listing = await db.one("SELECT * FROM listings WHERE id = ?", [id]);
  if (!listing) throw new HttpError(404, "İlan bulunamadı");
  return listing;
}

async function findOwnListing(rawId, user, detail) {
  const listing = await findListing(rawId, detail);
  if (listing.seller_id !== user.id) throw new HttpError(403, "Bu işlem için yetkiniz yok");
  return listing;
}

const formatPrice = (price) => `${price.toLocaleString("tr-TR")} ₺`;

/** Bekleyen teklifleri kapatır. `from` verilirse yalnızca o fiyat ve üstündekiler, anlaşılmış olanlar dahil. */
const closeOffers = (tx, listingId, from = null) =>
  tx.run(
    `UPDATE offers SET status = 'cancelled', updated_at = ?
     WHERE listing_id = ? AND ${from === null ? "status = 'pending'" : "status IN ('pending', 'accepted') AND price >= ?"}`,
    [new Date(), listingId, ...(from === null ? [] : [from])]
  );

/** İlanı satıştan çeker: bekleyen satın alma talepleri de kapanır. */
async function closeListing(tx, listingId, status) {
  const now = new Date();
  await tx.run("UPDATE listings SET status = ?, updated_at = ? WHERE id = ?", [status, now, listingId]);
  await tx.run(
    `UPDATE purchase_requests SET status = 'declined', updated_at = ?
     WHERE listing_id = ? AND status IN ('pending', 'pending_buyer_confirmation')`,
    [now, listingId]
  );
  await closeOffers(tx, listingId);
}

module.exports = {
  closeListing,
  closeOffers,
  formatPrice,
  LISTING_SQL,
  listingOut,
  firstImage,
  findListing,
  findOwnListing,
  isActive,
  parseJson,
  rating,
};
