"use strict";

const { Router } = require("express");
const { db } = require("../db");
const { requireUser } = require("../lib/auth");
const { assertCanContact } = require("../lib/blocks");
const { notify } = require("../lib/events");
const { HttpError, body, checkId, newId } = require("../lib/http");
const { closeOffers, firstImage, findListing, findOwnListing, isActive } = require("../lib/listings");
const { push } = require("../lib/push");

/** Satın alma talebi, satıcının alıcı seçmesi ve onay adımları. */
const router = Router();

const OPEN = ["pending", "pending_buyer_confirmation"];
/** Reddedilen talepten sonra fiyatta anlaşıldıysa alıcı yeniden talep gönderebilir. */
const REOPENED = `(r.status = 'declined' AND EXISTS (SELECT 1 FROM offers o
  WHERE o.listing_id = r.listing_id AND o.buyer_id = r.buyer_id
  AND o.status = 'accepted' AND o.updated_at > r.updated_at))`;

router.get("/listings/:id/my-purchase", requireUser, async (req, res) => {
  const row = await db.one(
    `SELECT r.id, r.status, r.rating_submitted, ${REOPENED} AS reopened FROM purchase_requests r
     WHERE r.listing_id = ? AND r.buyer_id = ? ORDER BY r.created_at DESC LIMIT 1`,
    [checkId(req.params.id, "Geçersiz bağlantı"), req.user.id]
  );
  res.json({
    status: !row || row.reopened ? "none" : row.status,
    requestId: row?.id ?? null,
    canRate: row?.status === "confirmed" && !row.rating_submitted,
  });
});

router.get("/listings/:id/message-partners", requireUser, async (req, res) => {
  const listing = await findListing(req.params.id);
  if (listing.seller_id !== req.user.id) throw new HttpError(403, "Yalnızca ilan sahibi görebilir");
  const rows = await db.all(
    `SELECT u.id, u.name, u.avatar, m.last_at FROM (
       SELECT IF(sender_id = ?, receiver_id, sender_id) AS other_id, MAX(created_at) AS last_at
       FROM messages WHERE listing_id = ? AND ? IN (sender_id, receiver_id) GROUP BY other_id) m
     JOIN users u ON u.id = m.other_id ORDER BY m.last_at DESC`,
    [req.user.id, listing.id, req.user.id]
  );
  res.json(
    rows.map((r) => ({ userId: r.id, name: r.name, avatar: r.avatar, lastMessageAt: r.last_at }))
  );
});

router.post("/listings/:id/initiate-sold-to", requireUser, async (req, res) => {
  const buyerId = checkId(body(req).source.buyerId, "Geçersiz ID");
  const listing = await findOwnListing(req.params.id, req.user, "Geçersiz ID");
  if (!isActive(listing)) throw new HttpError(400, "İlan aktif değil");
  if (buyerId === req.user.id) throw new HttpError(400, "Kendinizi seçemezsiniz");
  const chatted = await db.one(
    `SELECT id FROM messages WHERE listing_id = ?
     AND ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) LIMIT 1`,
    [listing.id, req.user.id, buyerId, buyerId, req.user.id]
  );
  if (!chatted) throw new HttpError(400, "Bu kullanıcı ile bu ilan için mesaj geçmişi yok");

  const id = newId();
  await db.tx(async (tx) => {
    const fresh = await tx.one("SELECT status FROM listings WHERE id = ? FOR UPDATE", [listing.id]);
    if (!isActive(fresh)) throw new HttpError(400, "Bu ilan için satış zaten tamamlanmış");
    await tx.run(
      `UPDATE purchase_requests SET status = 'declined', updated_at = ?
       WHERE listing_id = ? AND status IN (?)`,
      [new Date(), listing.id, OPEN]
    );
    await tx.run("INSERT INTO purchase_requests SET ?", [
      {
        id,
        listing_id: listing.id,
        buyer_id: buyerId,
        seller_id: req.user.id,
        status: "pending_buyer_confirmation",
        initiated_by: "seller",
      },
    ]);
  });
  notify(buyerId, { type: "refresh_buyer_sales" });
  push(buyerId, req.user.name, `Satış onayı: ${listing.title.slice(0, 80)}`, {
    type: "buyer_sale_confirmation",
    listingId: listing.id,
    requestId: id,
  });
  res.json({
    message: "Alıcıya satış onayı gönderildi",
    requestId: id,
    status: "pending_buyer_confirmation",
  });
});

const EXISTING_MESSAGES = {
  pending: "Talep zaten beklemede",
  pending_buyer_confirmation: "Satıcı sizi seçti; ilan sayfasından onaylayın",
  confirmed: "Zaten onaylandı",
};

router.post("/listings/:id/purchase-request", requireUser, async (req, res) => {
  const listing = await findListing(req.params.id);
  if (listing.seller_id === req.user.id) {
    throw new HttpError(400, "Kendi ilanınız için talep oluşturamazsınız");
  }
  await assertCanContact(req.user.id, listing.seller_id);
  const id = newId();
  const existing = await db.tx(async (tx) => {
    // İlan kilitlenir: çift tıklama iki talep oluşturmaz.
    const fresh = await tx.one("SELECT status FROM listings WHERE id = ? FOR UPDATE", [listing.id]);
    if (!isActive(fresh)) throw new HttpError(400, "Bu ilan artık satılık değil");
    const row = await tx.one(
      `SELECT r.id, r.status, ${REOPENED} AS reopened FROM purchase_requests r
       WHERE r.listing_id = ? AND r.buyer_id = ? ORDER BY r.created_at DESC LIMIT 1`,
      [listing.id, req.user.id]
    );
    if (row && !row.reopened) return row;
    await tx.run("INSERT INTO purchase_requests SET ?", [
      {
        id,
        listing_id: listing.id,
        buyer_id: req.user.id,
        seller_id: listing.seller_id,
        status: "pending",
        initiated_by: "buyer",
      },
    ]);
    return null;
  });
  if (existing) {
    const message = EXISTING_MESSAGES[existing.status];
    if (!message) throw new HttpError(400, "Bu ilan için talebiniz reddedildi veya kapandı");
    return res.json({ message, requestId: existing.id, status: existing.status });
  }
  notify(listing.seller_id, { type: "seller_offer_new", listingId: listing.id, requestId: id });
  push(
    listing.seller_id,
    "Satın alma isteği",
    `${req.user.name.slice(0, 40)}: ${listing.title.slice(0, 90)}`,
    { type: "seller_offer", listingId: listing.id, requestId: id, buyerId: req.user.id }
  );
  res.json({ message: "Satın alma talebi gönderildi", requestId: id, status: "pending" });
});

const REQUEST_SQL = `
  SELECT r.*, l.title, l.images, b.name AS buyer_name, s.name AS seller_name,
    (SELECT o.price FROM offers o WHERE o.listing_id = r.listing_id AND o.buyer_id = r.buyer_id
     AND o.status = 'accepted' ORDER BY o.seq DESC LIMIT 1) AS agreed_price
  FROM purchase_requests r JOIN listings l ON l.id = r.listing_id
  JOIN users b ON b.id = r.buyer_id JOIN users s ON s.id = r.seller_id`;

router.get("/purchases/seller/pending", requireUser, async (req, res) => {
  const rows = await db.all(
    `${REQUEST_SQL} WHERE r.seller_id = ? AND r.status = 'pending' ORDER BY r.created_at DESC LIMIT 100`,
    [req.user.id]
  );
  res.json(
    rows.map((r) => ({
      id: r.id,
      listingId: r.listing_id,
      listingTitle: r.title,
      buyerId: r.buyer_id,
      buyerName: r.buyer_name,
      agreedPrice: r.agreed_price,
      status: r.status,
      createdAt: r.created_at,
    }))
  );
});

const buyerItem = (r) => ({
  id: r.id,
  listingId: r.listing_id,
  listingTitle: r.title,
  listingImage: firstImage(r.images),
  sellerId: r.seller_id,
  sellerName: r.seller_name,
  agreedPrice: r.agreed_price,
});

router.get("/purchases/buyer/pending-confirmations", requireUser, async (req, res) => {
  const rows = await db.all(
    `${REQUEST_SQL} WHERE r.buyer_id = ? AND r.status = 'pending_buyer_confirmation'
     ORDER BY r.created_at DESC LIMIT 50`,
    [req.user.id]
  );
  res.json(rows.map((r) => ({ ...buyerItem(r), createdAt: r.created_at })));
});

router.get("/purchases/buyer/history", requireUser, async (req, res) => {
  const rows = await db.all(
    `${REQUEST_SQL} WHERE r.buyer_id = ? AND r.status = 'confirmed'
     ORDER BY r.updated_at DESC LIMIT 100`,
    [req.user.id]
  );
  res.json(rows.map((r) => ({ ...buyerItem(r), confirmedAt: r.updated_at })));
});

/** Talebi onaylar: diğer açık talepler kapanır, ilan satılır, öne çıkarma biter. */
async function finalizeSale(tx, request) {
  const now = new Date();
  await tx.run("UPDATE purchase_requests SET status = 'confirmed', updated_at = ? WHERE id = ?", [
    now,
    request.id,
  ]);
  await tx.run(
    `UPDATE purchase_requests SET status = 'declined', updated_at = ?
     WHERE listing_id = ? AND id <> ? AND status IN (?)`,
    [now, request.listing_id, request.id, OPEN]
  );
  await tx.run("UPDATE listings SET status = 'satıldı', updated_at = ? WHERE id = ?", [
    now,
    request.listing_id,
  ]);
  await tx.run(
    `UPDATE promotions SET status = 'ended', ends_at = ?, updated_at = ?
     WHERE listing_id = ? AND status = 'active' AND ends_at > ?`,
    [now, now, request.listing_id, now]
  );
  await closeOffers(tx, request.listing_id);
}

const decline = (tx, request) =>
  tx.run("UPDATE purchase_requests SET status = 'declined', updated_at = ? WHERE id = ?", [
    new Date(),
    request.id,
  ]);

for (const { path, owner, from, wrongState, apply, message, result } of [
  {
    path: "confirm",
    owner: "seller_id",
    from: "pending",
    wrongState: "Talep artık beklemede değil",
    apply: finalizeSale,
    message: "Satın alma onaylandı, ilan satıldı olarak işaretlendi",
    result: "Satıcı talebinizi onayladı",
  },
  {
    path: "decline",
    owner: "seller_id",
    from: "pending",
    wrongState: "Talep artık beklemede değil",
    apply: decline,
    message: "Talep reddedildi",
    result: "Satıcı talebinizi reddetti",
  },
  {
    path: "buyer-confirm-sold",
    owner: "buyer_id",
    from: "pending_buyer_confirmation",
    wrongState: "Onaylanacak satıcı talebi yok",
    apply: finalizeSale,
    message: "Satış onaylandı, ilan satıldı olarak işaretlendi",
    result: "Alıcı satışı onayladı",
  },
  {
    path: "buyer-reject-sold",
    owner: "buyer_id",
    from: "pending_buyer_confirmation",
    wrongState: "Bu talep reddedilemez",
    apply: decline,
    message: "Satış onayı reddedildi",
    result: "Alıcı satışı reddetti",
  },
]) {
  router.post(`/purchases/:id/${path}`, requireUser, async (req, res) => {
    const id = checkId(req.params.id, "Geçersiz bağlantı");
    const found = await db.one("SELECT * FROM purchase_requests WHERE id = ?", [id]);
    if (!found) throw new HttpError(404, "Talep bulunamadı");
    if (found[owner] !== req.user.id) throw new HttpError(403, "Bu işlem için yetkiniz yok");
    await db.tx(async (tx) => {
      await tx.one("SELECT id FROM listings WHERE id = ? FOR UPDATE", [found.listing_id]);
      const request = await tx.one("SELECT * FROM purchase_requests WHERE id = ? FOR UPDATE", [id]);
      if (request.status !== from) throw new HttpError(400, wrongState);
      await apply(tx, request);
    });
    notify(found.buyer_id, { type: "refresh_buyer_sales" });
    const { title } = await db.one("SELECT title FROM listings WHERE id = ?", [found.listing_id]);
    const other = owner === "seller_id" ? found.buyer_id : found.seller_id;
    const text = `${result}: ${title.slice(0, 90)}`;
    notify(other, { type: "purchase_update", listingId: found.listing_id, text });
    push(other, "Satış", text, { type: "purchase_update", listingId: found.listing_id });
    res.json({ message });
  });
}

module.exports = router;
