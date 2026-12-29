"use strict";

const { Router } = require("express");
const { db } = require("../db");
const { optionalUser, requireUser } = require("../lib/auth");
const { HttpError, invalid, body, query, checkId, newId } = require("../lib/http");
const { alertPriceDrop, alertSavedSearches } = require("../lib/alerts");
const { escapeLike, readFilters, titleHits, visibleSql } = require("../lib/filters");
const { LISTING_SQL, closeListing, closeOffers, listingOut, findListing, findOwnListing, isActive } =
  require("../lib/listings");
const { storeImage } = require("../lib/storage");

const router = Router();
// İlan listesi ve ilan sayfası üye olmadan da açılır; kalan her şey giriş ister.
const isPublic = (req) => req.method === "GET" && /^\/(map|[0-9a-f]{24}(\/similar)?)?\/?$/i.test(req.path);
router.use((req, res, next) => (isPublic(req) ? optionalUser : requireUser)(req, res, next));

const MAX_IMAGES = 10;
const MAX_PRICE = 1_000_000_000;

async function readImages(input, userId) {
  const images = input.source.images;
  if (images === undefined || images === null) return null;
  if (!Array.isArray(images) || !images.every((i) => typeof i === "string")) {
    throw invalid("images", "Fotoğraf geçersiz");
  }
  if (images.length > MAX_IMAGES) throw new HttpError(400, "En fazla 10 fotoğraf eklenebilir");
  return JSON.stringify(await Promise.all(images.map((i) => storeImage(i.trim(), userId, "images"))));
}

function readTitle(input, required) {
  const title = input.str("title", { required, min: 3, max: 120 });
  if (title !== null && !/\p{L}/u.test(title)) throw invalid("title", "Başlıkta en az bir harf olmalı");
  return title;
}

/** Konum olduğu gibi saklanır; arama ve harita için gereken alanlar ayrıca yazılır. */
function locationColumns(location) {
  const { city, district, lat, lng } = location;
  const text = (v) => (typeof v === "string" ? v.trim().slice(0, 120) || null : null);
  const hasPoint =
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return {
    location: JSON.stringify(location),
    city: text(city),
    district: text(district),
    lat: hasPoint ? lat : null,
    lng: hasPoint ? lng : null,
  };
}

router.post("/", async (req, res) => {
  const input = body(req);
  const listing = {
    id: newId(),
    seller_id: req.user.id,
    title: readTitle(input, true),
    description: input.str("description", { required: true, max: 5000 }),
    price: input.num("price", { required: true, min: 0, max: MAX_PRICE }),
    category: input.str("category", { required: true, min: 1, max: 60 }),
    item_condition: input.str("condition", { required: true, min: 1, max: 60 }),
    ...locationColumns(input.object("location") ?? {}),
    images: (await readImages(input, req.user.id)) ?? "[]",
  };
  await db.run("INSERT INTO listings SET ?", [listing]);
  alertSavedSearches(listing.id);
  res.json({ id: listing.id, message: "İlan yayınlandı" });
});

/** Boş değer: öne çıkarılanlar, sonra başlık eşleşmesi, sonra en yeni. */
const SORTS = { new: "", price_asc: "l.price ASC,", price_desc: "l.price DESC," };

/** Tam koordinat yalnızca ilan sahibine döner; herkes il ve ilçeyi görür. */
function forViewer(row, user) {
  const out = listingOut(row);
  if (out.location && row.seller_id !== user?.id) {
    const { city, district } = out.location;
    out.location = { city, district };
  }
  return out;
}

const page = (q) => {
  const limit = Math.trunc(q.num("limit", { fallback: 20 }));
  return {
    skip: Math.max(0, Math.trunc(q.num("skip", { fallback: 0 }))),
    limit: Math.min(limit > 0 ? limit : 20, 50),
  };
};

router.get("/", async (req, res) => {
  const q = query(req);
  const { skip, limit } = page(q);
  const filters = readFilters(q);
  const { where, params, like } = visibleSql(filters, req.user, q.str("seller", { max: 24 }));
  const sortName = q.str("sort", { max: 20 }) || "new";
  if (!Object.hasOwn(SORTS, sortName)) throw invalid("sort", "Geçersiz sıralama");
  const sort = SORTS[sortName];
  // Başlıkta geçenler önde gelir.
  const hits = titleHits(like);
  // Öne çıkarma, satın alınan kapsamda geçerlidir: kategori ve şehir paketleri o süzgeçte üste çıkar.
  const scopes = ["global", ...(filters.category ? ["category"] : []), ...(filters.city ? ["city"] : [])];
  const now = new Date();
  const promoted = `EXISTS (SELECT 1 FROM promotions p WHERE p.listing_id = l.id
    AND p.status = 'active' AND p.ends_at > ? AND p.scope IN (?)) DESC,`;
  const rows = await db.all(
    `${LISTING_SQL} WHERE ${where.join(" AND ")}
     ORDER BY ${sort || `${promoted} ${hits ? `${hits} DESC,` : ""}`} l.created_at DESC, l.id
     LIMIT ? OFFSET ?`,
    [now, req.user?.id ?? "", ...params, ...(sort ? [] : [now, scopes, ...like]), limit, skip]
  );
  res.json(rows.map((r) => forViewer(r, req.user)));
});

/** Harita: ilçe başına ilan sayısı. Koordinat hiç gönderilmez, ilçenin yerini harita kendi bilir. */
router.get("/map", async (req, res) => {
  const { where, params } = visibleSql(readFilters(query(req)), req.user);
  const rows = await db.all(
    `SELECT l.city, l.district, COUNT(*) AS total FROM listings l
     WHERE ${where.join(" AND ")} GROUP BY l.city, l.district`,
    params
  );
  res.json(rows.map((r) => ({ city: r.city, district: r.district, count: r.total })));
});

router.get("/my/listings", async (req, res) => {
  const rows = await db.all(
    `${LISTING_SQL} WHERE l.seller_id = ? AND l.status <> 'kaldırıldı'
     ORDER BY l.created_at DESC, l.id LIMIT 100`,
    [new Date(), req.user.id, req.user.id]
  );
  res.json(rows.map(listingOut));
});

router.get("/my/favorites", async (req, res) => {
  const rows = await db.all(
    `${LISTING_SQL} JOIN favorites mine ON mine.listing_id = l.id AND mine.user_id = ?
     WHERE l.status = 'aktif' ORDER BY l.created_at DESC, l.id LIMIT 100`,
    [new Date(), req.user.id, req.user.id]
  );
  res.json(rows.map((r) => forViewer(r, req.user)));
});

router.get("/:id", async (req, res) => {
  const listing = await findListing(req.params.id);
  const me = req.user?.id ?? "";
  if (!isActive(listing) && listing.seller_id !== me) {
    // Satılmış ilanı yalnızca satıcısı ve onaylı alıcısı görebilir.
    const bought =
      listing.status !== "kaldırıldı" &&
      (await db.one(
        `SELECT id FROM purchase_requests
         WHERE listing_id = ? AND buyer_id = ? AND status = 'confirmed' LIMIT 1`,
        [listing.id, me]
      ));
    if (!bought) throw new HttpError(404, "İlan bulunamadı");
  }
  // Satıcının kendi ilanına bakması görüntülenme sayılmaz.
  if (listing.seller_id !== me) {
    await db.run("UPDATE listings SET views = views + 1 WHERE id = ?", [listing.id]);
  }
  const row = await db.one(`${LISTING_SQL} WHERE l.id = ?`, [new Date(), me, listing.id]);
  res.json(forViewer(row, req.user));
});

/** Aynı kategoriden, başlığı en çok benzeyen, sonra aynı ildeki ve fiyatı yakın ilanlar. */
router.get("/:id/similar", async (req, res) => {
  const listing = await findListing(req.params.id);
  const { where, params } = visibleSql({ category: listing.category }, req.user);
  const like = [...new Set(listing.title.match(/[\p{L}\p{N}]{3,}/gu) ?? [])]
    .slice(0, 6)
    .map((w) => `%${escapeLike(w)}%`);
  const rows = await db.all(
    `${LISTING_SQL} WHERE ${where.join(" AND ")} AND l.id <> ?
     ORDER BY ${like.length ? `${titleHits(like)} DESC,` : ""} l.city <=> ? DESC, ABS(l.price - ?), l.id LIMIT 8`,
    [new Date(), req.user?.id ?? "", ...params, listing.id, ...like, listing.city, listing.price]
  );
  res.json(rows.map((r) => forViewer(r, req.user)));
});

router.put("/:id", async (req, res) => {
  const listing = await findOwnListing(req.params.id, req.user);
  if (!isActive(listing)) throw new HttpError(409, "İlan artık satışta değil");
  const input = body(req);
  const status = input.str("status", { max: 30 });
  if (status !== null && !["aktif", "satıldı", "kaldırıldı"].includes(status)) {
    throw invalid("status", "Geçersiz durum");
  }
  const changes = {
    title: readTitle(input, false),
    description: input.str("description", { max: 5000 }),
    price: input.num("price", { min: 0, max: MAX_PRICE }),
    category: input.str("category", { min: 1, max: 60 }),
    item_condition: input.str("condition", { min: 1, max: 60 }),
    images: await readImages(input, req.user.id),
    status,
  };
  for (const key of Object.keys(changes)) if (changes[key] === null) delete changes[key];
  const location = input.object("location");
  if (location) Object.assign(changes, locationColumns(location));
  if (Object.keys(changes).length) {
    await db.run("UPDATE listings SET ? WHERE id = ?", [
      { ...changes, updated_at: new Date() },
      listing.id,
    ]);
  }
  if (status !== null && status !== "aktif") {
    await db.tx((tx) => closeListing(tx, listing.id, status));
  } else if (changes.price < listing.price) {
    // Yeni fiyatın altında kalmayan teklifin anlamı kalmaz.
    await closeOffers(db, listing.id, changes.price);
    alertPriceDrop(listing.id, listing.price);
  }
  res.json({ message: "İlan güncellendi" });
});

router.delete("/:id", async (req, res) => {
  const listing = await findOwnListing(req.params.id, req.user);
  await db.tx((tx) => closeListing(tx, listing.id, "kaldırıldı"));
  res.json({ message: "İlan silindi" });
});

router.post("/:id/favorite", async (req, res) => {
  const listing = await findListing(req.params.id);
  const { affectedRows } = await db.run(
    "INSERT IGNORE INTO favorites (listing_id, user_id) VALUES (?, ?)",
    [listing.id, req.user.id]
  );
  if (!affectedRows) throw new HttpError(400, "İlan zaten favorilerinizde");
  res.json({ message: "Favorilere eklendi" });
});

router.delete("/:id/favorite", async (req, res) => {
  const listing = await findListing(req.params.id);
  await db.run("DELETE FROM favorites WHERE listing_id = ? AND user_id = ?", [
    listing.id,
    req.user.id,
  ]);
  res.json({ message: "Favorilerden çıkarıldı" });
});

module.exports = router;
