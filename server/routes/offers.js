"use strict";

const { Router } = require("express");
const { db } = require("../db");
const { requireUser } = require("../lib/auth");
const { assertCanContact } = require("../lib/blocks");
const { notify } = require("../lib/events");
const { HttpError, body, checkId, newId, rateLimit } = require("../lib/http");
const { findListing, formatPrice, isActive } = require("../lib/listings");
const { sendMessage } = require("../lib/messages");

/**
 * Fiyat pazarlığı. Her adım ayrı satırdır; bir ilan ve alıcı için geçerli olan son satırdır.
 * Anlaşma ilanı satmaz: alıcı "Satın al" der, satıcı onaylar.
 */
const router = Router();

const offerOut = (o) => ({
  id: o.id,
  listingId: o.listing_id,
  buyerId: o.buyer_id,
  buyerName: o.buyer_name,
  buyerAvatar: o.buyer_avatar,
  price: o.price,
  offeredBy: o.offered_by,
  status: o.status,
  createdAt: o.created_at,
});

const OFFER_SQL = `SELECT o.*, u.name AS buyer_name, u.avatar AS buyer_avatar
  FROM offers o JOIN users u ON u.id = o.buyer_id`;

const lastOffer = (tx, listingId, buyerId) =>
  tx.one("SELECT * FROM offers WHERE listing_id = ? AND buyer_id = ? ORDER BY seq DESC LIMIT 1", [
    listingId,
    buyerId,
  ]);

const setStatus = (tx, id, status) =>
  tx.run("UPDATE offers SET status = ?, updated_at = ? WHERE id = ?", [status, new Date(), id]);

/** Karşı tarafa sohbet mesajı yazar, iki tarafın açık ekranını yeniler. */
async function announce(user, offer, text) {
  const other = user.id === offer.buyer_id ? offer.seller_id : offer.buyer_id;
  await sendMessage(user, other, offer.listing_id, { text: `${text}: ${formatPrice(offer.price)}` });
  notify([user.id, other], { type: "offer_update", listingId: offer.listing_id, buyerId: offer.buyer_id });
}

/** Satıcı her alıcıyla geldiği son noktayı, alıcı yalnızca kendi teklifini görür. */
router.get("/listings/:id/offers", requireUser, async (req, res) => {
  const listing = await findListing(req.params.id);
  const mine = listing.seller_id === req.user.id;
  const rows = await db.all(
    `${OFFER_SQL} WHERE o.seq IN (SELECT MAX(seq) FROM offers WHERE listing_id = ? GROUP BY buyer_id)
     ${mine ? "" : "AND o.buyer_id = ?"} ORDER BY o.status = 'pending' DESC, o.seq DESC LIMIT 200`,
    [listing.id, ...(mine ? [] : [req.user.id])]
  );
  res.json(rows.map(offerOut));
});

/** Alıcının teklifi ya da bekleyen teklife iki taraftan birinin karşı teklifi. */
router.post("/listings/:id/offers", rateLimit(20), requireUser, async (req, res) => {
  const input = body(req);
  const price = Math.round(input.num("price", { required: true, min: 1, max: 1_000_000_000 }) * 100) / 100;
  const { id: listingId, seller_id: sellerId } = await findListing(req.params.id);
  const isSeller = sellerId === req.user.id;
  const buyerId = isSeller ? checkId(input.source.buyerId) : req.user.id;
  await assertCanContact(req.user.id, isSeller ? buyerId : sellerId);

  const side = isSeller ? "seller" : "buyer";
  const offer = {
    id: newId(),
    listing_id: listingId,
    buyer_id: buyerId,
    seller_id: sellerId,
    price,
    offered_by: side,
  };
  const isCounter = await db.tx(async (tx) => {
    // İlan kilitlenir: iki taraf aynı anda işlem yaparsa ikinci, birincinin sonucunu görür.
    const listing = await tx.one("SELECT price, status FROM listings WHERE id = ? FOR UPDATE", [listingId]);
    if (!isActive(listing)) throw new HttpError(400, "Bu ilan artık satılık değil");
    const last = await lastOffer(tx, listingId, buyerId);
    const open = last?.status === "pending" ? last : null;
    const answering = Boolean(open && open.offered_by !== side);
    if (last?.status === "accepted") throw new HttpError(409, `${formatPrice(last.price)} fiyatta zaten anlaştınız`);
    if (isSeller) {
      if (!answering) throw new HttpError(409, "Yanıtlanacak bir teklif yok");
      if (price <= open.price) throw new HttpError(400, `Karşı teklif ${formatPrice(open.price)} üstünde olmalı`);
      if (price > listing.price) throw new HttpError(400, "Karşı teklif ilan fiyatını geçemez");
    } else {
      const limit = answering ? open.price : listing.price;
      if (price >= limit) throw new HttpError(400, `Teklifiniz ${formatPrice(limit)} altında olmalı`);
    }
    if (open) await setStatus(tx, open.id, answering ? "countered" : "withdrawn");
    await tx.run("INSERT INTO offers SET ?", [offer]);
    return answering;
  });
  await announce(req.user, offer, isCounter ? "Karşı teklifim" : "Teklifim");
  res.json(offerOut(await db.one(`${OFFER_SQL} WHERE o.id = ?`, [offer.id])));
});

/** own: teklifi veren taraf mı işlem yapabilir, yoksa karşısındaki mi. */
for (const { path, own, status, text } of [
  { path: "accept", own: false, status: "accepted", text: "Teklifi kabul ettim" },
  { path: "decline", own: false, status: "declined", text: "Teklifi reddettim" },
  { path: "withdraw", own: true, status: "withdrawn", text: "Teklifimi geri çektim" },
]) {
  router.post(`/offers/:id/${path}`, rateLimit(30), requireUser, async (req, res) => {
    const id = checkId(req.params.id);
    const found = await db.one("SELECT * FROM offers WHERE id = ?", [id]);
    if (!found || ![found.buyer_id, found.seller_id].includes(req.user.id)) {
      throw new HttpError(404, "Teklif bulunamadı");
    }
    const side = found.seller_id === req.user.id ? "seller" : "buyer";
    if ((found.offered_by === side) !== own) throw new HttpError(403, "Bu işlem için yetkiniz yok");
    if (status === "accepted") {
      await assertCanContact(req.user.id, side === "seller" ? found.buyer_id : found.seller_id);
    }
    await db.tx(async (tx) => {
      const listing = await tx.one("SELECT status FROM listings WHERE id = ? FOR UPDATE", [found.listing_id]);
      const offer = await tx.one("SELECT status FROM offers WHERE id = ? FOR UPDATE", [id]);
      if (offer.status !== "pending" || !isActive(listing)) throw new HttpError(409, "Bu teklif artık geçerli değil");
      await setStatus(tx, id, status);
    });
    await announce(req.user, found, text);
    res.json(offerOut(await db.one(`${OFFER_SQL} WHERE o.id = ?`, [id])));
  });
}

module.exports = router;
