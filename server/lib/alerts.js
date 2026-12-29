"use strict";

const { db } = require("../db");
const { notify } = require("./events");
const { filterSql } = require("./filters");
const { newId } = require("./http");
const { formatPrice } = require("./listings");
const { push } = require("./push");

const DROP = "price_drop";
const MATCH = "search_match";

/** Kayıtlı aramanın okunur adı: "bisiklet · Spor & Outdoor · İzmir · en çok 5.000 ₺" */
function describeSearch(s) {
  const min = s.min_price !== null && formatPrice(s.min_price);
  const max = s.max_price !== null && formatPrice(s.max_price);
  const price = min && max ? `${min} - ${max}` : min ? `en az ${min}` : max ? `en çok ${max}` : null;
  const place = s.district ? `${s.district}, ${s.city ?? ""}`.replace(/, $/, "") : s.city;
  return [s.search, s.category, s.item_condition, place, price].filter(Boolean).join(" · ");
}

/** Aynı ilan için bir kez bildirilir; fiyat yeniden düşerse eski bildirim yenilenir. */
async function deliver(userId, listingId, type, title, body) {
  const row = { id: newId(), user_id: userId, listing_id: listingId, type, title, body: body.slice(0, 400), created_at: new Date() };
  const { affectedRows } = await db.run(
    type === DROP
      ? `INSERT INTO notifications SET ? ON DUPLICATE KEY UPDATE
         body = VALUES(body), created_at = VALUES(created_at), is_read = 0`
      : "INSERT IGNORE INTO notifications SET ?",
    [row]
  );
  if (!affectedRows) return;
  notify(userId, { type: "notification_new", listingId, title, body: row.body });
  push(userId, title, row.body.slice(0, 140), { type: "listing_alert", listingId });
}

const NOT_BLOCKED = `NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = x.user_id AND b.blocked_id = ?)
  OR (b.blocker_id = ? AND b.blocked_id = x.user_id))`;

/** `oldPrice`: fiyat düştüyse yalnızca eski fiyatın aşırı kaldığı aramalara bakılır. */
async function matchSearches(listingId, oldPrice) {
  const l = await db.one("SELECT * FROM listings WHERE id = ? AND status = 'aktif'", [listingId]);
  if (!l) return;
  const searches = await db.all(
    `SELECT x.* FROM saved_searches x WHERE x.user_id <> ? AND ${NOT_BLOCKED}
     AND (x.category IS NULL OR x.category = ?) AND (x.item_condition IS NULL OR x.item_condition = ?)
     AND (x.city IS NULL OR x.city = ?) AND (x.district IS NULL OR x.district = ?)
     AND (x.min_price IS NULL OR x.min_price <= ?) AND (x.max_price IS NULL OR x.max_price >= ?)
     ${oldPrice === null ? "" : "AND x.max_price < ?"} ORDER BY x.created_at`,
    [
      l.seller_id, l.seller_id, l.seller_id, l.category, l.item_condition, l.city, l.district, l.price, l.price,
      ...(oldPrice === null ? [] : [oldPrice]),
    ]
  );
  const told = new Set();
  for (const s of searches) {
    if (told.has(s.user_id)) continue;
    if (s.search) {
      const { where, params } = filterSql({ search: s.search });
      const hit = await db.one(`SELECT 1 AS ok FROM listings l WHERE ${["l.id = ?", ...where].join(" AND ")}`, [l.id, ...params]);
      if (!hit) continue;
    }
    told.add(s.user_id);
    await deliver(s.user_id, l.id, MATCH, "Aradığınız ürün geldi", `${l.title}, ${formatPrice(l.price)}\nAramanız: ${describeSearch(s)}`);
  }
}

async function tellFavorites(listingId, oldPrice) {
  const l = await db.one("SELECT * FROM listings WHERE id = ? AND status = 'aktif'", [listingId]);
  if (!l || l.price >= oldPrice) return;
  const users = await db.all(
    `SELECT x.user_id FROM favorites x WHERE x.listing_id = ? AND x.user_id <> ? AND ${NOT_BLOCKED}`,
    [l.id, l.seller_id, l.seller_id, l.seller_id]
  );
  for (const { user_id: userId } of users) {
    await deliver(userId, l.id, DROP, "Favoriniz ucuzladı", `${l.title}: ${formatPrice(oldPrice)} yerine ${formatPrice(l.price)}`);
  }
}

/** Bildirimler arka planda gider; hata ilan kaydını bozmaz. */
const background = (work) => work.catch((err) => console.error("Bildirim oluşturulamadı:", err));
const alertSavedSearches = (listingId) => background(matchSearches(listingId, null));
const alertPriceDrop = (listingId, oldPrice) =>
  background(tellFavorites(listingId, oldPrice).then(() => matchSearches(listingId, oldPrice)));

module.exports = { alertPriceDrop, alertSavedSearches, describeSearch };
