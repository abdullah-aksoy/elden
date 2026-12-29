"use strict";

const { Router } = require("express");
const { db, isDuplicate } = require("../db");
const { requireUser } = require("../lib/auth");
const { HttpError, body, checkId, newId } = require("../lib/http");
const { storeImage } = require("../lib/storage");
const { publicUserOut, userOut } = require("../lib/users");

/** Profil, bildirim kaydı, değerlendirme ve şikâyet uçları. */
const router = Router();

router.put("/users/profile", requireUser, async (req, res) => {
  const input = body(req);
  const avatar = input.str("avatar", { max: 12_000_000 });
  const location = input.object("location");
  const changes = {
    name: input.str("name", { min: 2, max: 80 }),
    phone: input.str("phone", { max: 30 }),
    avatar: avatar && (await storeImage(avatar, req.user.id, "avatar")),
    location: location && JSON.stringify(location),
  };
  for (const key of Object.keys(changes)) if (changes[key] === null) delete changes[key];
  if (Object.keys(changes).length) {
    await db.run("UPDATE users SET ? WHERE id = ?", [changes, req.user.id]);
  }
  res.json(userOut(await db.one("SELECT * FROM users WHERE id = ?", [req.user.id])));
});

router.get("/users/:id", async (req, res) => {
  const user = await db.one("SELECT * FROM users WHERE id = ?", [
    checkId(req.params.id, "Invalid user ID"),
  ]);
  if (!user) throw new HttpError(404, "User not found");
  res.json(publicUserOut(user));
});

router.post("/push/register", requireUser, async (req, res) => {
  const input = body(req);
  const token = input.str("expoPushToken", { required: true, max: 255 });
  if (!/^ExponentPushToken\[.+\]$/.test(token)) throw new HttpError(400, "Invalid expoPushToken");
  await db.run("REPLACE INTO push_tokens SET ?", [
    {
      expo_push_token: token,
      user_id: req.user.id,
      platform: input.str("platform", { max: 30 }),
      updated_at: new Date(),
    },
  ]);
  res.json({ ok: true });
});

router.post("/push/unregister", requireUser, async (req, res) => {
  const token = body(req).str("expoPushToken", { required: true });
  await db.run("DELETE FROM push_tokens WHERE expo_push_token = ? AND user_id = ?", [
    token,
    req.user.id,
  ]);
  res.json({ ok: true });
});

router.post("/ratings", requireUser, async (req, res) => {
  const input = body(req);
  const userId = checkId(input.source.userId, "Invalid user ID");
  const listingId = input.source.listingId
    ? checkId(input.source.listingId, "Invalid listing ID")
    : null;
  const stars = input.num("rating", { required: true, min: 1, max: 5 });
  const comment = input.str("comment", { max: 2000 });
  if (userId === req.user.id) throw new HttpError(400, "Kendinizi değerlendiremezsiniz");

  await db.tx(async (tx) => {
    // Kullanıcı satırı kilitlenir: aynı anda gelen puanlar ortalamayı bozmaz.
    if (!(await tx.one("SELECT id FROM users WHERE id = ? FOR UPDATE", [userId]))) {
      throw new HttpError(404, "User not found");
    }
    if (listingId) {
      const purchase = await tx.one(
        `SELECT id FROM purchase_requests WHERE listing_id = ? AND buyer_id = ? AND seller_id = ?
         AND status = 'confirmed' AND rating_submitted = 0 LIMIT 1`,
        [listingId, req.user.id, userId]
      );
      if (!purchase) {
        throw new HttpError(400, "Bu ilan için onaylı satın alma yok veya zaten değerlendirildi");
      }
      await tx.run("UPDATE purchase_requests SET rating_submitted = 1, updated_at = ? WHERE id = ?", [
        new Date(),
        purchase.id,
      ]);
    } else if (
      // NULL ilanlı kayıtlar benzersizlik anahtarına takılmaz; elle bakılır.
      await tx.one(
        "SELECT id FROM ratings WHERE user_id = ? AND reviewer_id = ? AND listing_id IS NULL",
        [userId, req.user.id]
      )
    ) {
      throw new HttpError(400, "Already rated");
    }
    await tx
      .run("INSERT INTO ratings SET ?", [
        {
          id: newId(),
          user_id: userId,
          reviewer_id: req.user.id,
          listing_id: listingId,
          rating: Math.round(stars),
          comment,
        },
      ])
      .catch((err) => {
        throw isDuplicate(err) ? new HttpError(400, "Already rated") : err;
      });
    const stats = await tx.one(
      "SELECT ROUND(AVG(rating), 1) AS average, COUNT(*) AS count FROM ratings WHERE user_id = ?",
      [userId]
    );
    await tx.run("UPDATE users SET rating_average = ?, rating_count = ? WHERE id = ?", [
      Number(stats.average),
      stats.count,
      userId,
    ]);
  });
  res.json({ message: "Rating created successfully" });
});

router.get("/ratings/:userId", async (req, res) => {
  const rows = await db.all(
    `SELECT r.*, u.name AS reviewer_name FROM ratings r JOIN users u ON u.id = r.reviewer_id
     WHERE r.user_id = ? ORDER BY r.created_at DESC LIMIT 100`,
    [checkId(req.params.userId, "Invalid user ID")]
  );
  res.json(
    rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      reviewerId: r.reviewer_id,
      reviewerName: r.reviewer_name,
      rating: r.rating,
      comment: r.comment,
      listingId: r.listing_id,
      createdAt: r.created_at,
      replyText: r.reply_text,
      replyAt: r.reply_at,
      replyAuthorId: r.reply_text ? r.user_id : null,
    }))
  );
});

router.post("/ratings/:id/reply", requireUser, async (req, res) => {
  const id = checkId(req.params.id, "Invalid rating ID");
  const text = body(req).str("text", { required: true, max: 2000 });
  const row = await db.one("SELECT user_id, reply_text FROM ratings WHERE id = ?", [id]);
  if (!row) throw new HttpError(404, "Değerlendirme bulunamadı");
  if (row.user_id !== req.user.id) {
    throw new HttpError(403, "Yalnızca değerlendirilen kullanıcı cevap verebilir");
  }
  if (row.reply_text) throw new HttpError(400, "Bu değerlendirmeye zaten cevap verildi");
  if (!text) throw new HttpError(400, "Cevap boş olamaz");
  await db.run("UPDATE ratings SET reply_text = ?, reply_at = ? WHERE id = ?", [text, new Date(), id]);
  res.json({ message: "Cevabınız kaydedildi" });
});

router.post("/reports", requireUser, async (req, res) => {
  const input = body(req);
  const listingId = checkId(input.source.listingId, "Invalid listing ID");
  const reason = input.str("reason", { required: true, max: 200 });
  const description = input.str("description", { max: 2000 });
  if (!(await db.one("SELECT id FROM listings WHERE id = ?", [listingId]))) {
    throw new HttpError(404, "Listing not found");
  }
  await db.run("INSERT INTO reports SET ?", [
    { id: newId(), listing_id: listingId, reporter_id: req.user.id, reason, description },
  ]);
  res.json({ message: "Report submitted successfully" });
});

module.exports = router;
