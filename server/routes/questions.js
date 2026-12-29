"use strict";

const { Router } = require("express");
const { db } = require("../db");
const { requireUser } = require("../lib/auth");
const { assertCanContact } = require("../lib/blocks");
const { notify } = require("../lib/events");
const { HttpError, body, checkId, newId, rateLimit } = require("../lib/http");
const { findListing, isActive } = require("../lib/listings");
const { push } = require("../lib/push");

const router = Router();

/** Türkçe harfler ve temel noktalama kalır; kontrol ve özel karakterler boşluk olur. */
const clean = (text) =>
  text
    .replace(/[^\x20-\x7eÇçĞğİıÖöŞşÜü]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

router.get("/listings/:id/questions", async (req, res) => {
  const rows = await db.all(
    `SELECT q.*, u.name, u.avatar FROM questions q JOIN users u ON u.id = q.asker_id
     WHERE q.listing_id = ? ORDER BY q.created_at DESC, q.id LIMIT 100`,
    [checkId(req.params.id, "Geçersiz bağlantı")]
  );
  res.json(
    rows.map((q) => ({
      id: q.id,
      listingId: q.listing_id,
      askerId: q.asker_id,
      askerName: q.name,
      askerAvatar: q.avatar,
      sellerId: q.seller_id,
      text: q.text,
      answerText: q.answer_text,
      createdAt: q.created_at,
      answeredAt: q.answered_at,
    }))
  );
});

router.post("/questions", rateLimit(20), requireUser, async (req, res) => {
  const input = body(req);
  const text = clean(input.str("text", { required: true, min: 2, max: 400 }));
  const listing = await findListing(input.source.listingId);
  if (!isActive(listing)) throw new HttpError(400, "İlan satışta olmadığı için soru-cevap kapalı");
  if (listing.seller_id === req.user.id) throw new HttpError(400, "Kendi ilanınıza soru soramazsınız");
  await assertCanContact(req.user.id, listing.seller_id);
  if (text.length < 2) throw new HttpError(400, "Metin geçersiz");
  const id = newId();
  await db.run("INSERT INTO questions SET ?", [
    { id, listing_id: listing.id, asker_id: req.user.id, seller_id: listing.seller_id, text },
  ]);
  notify(listing.seller_id, { type: "question_new", listingId: listing.id, questionId: id });
  push(listing.seller_id, "Yeni soru", text.slice(0, 140), { type: "question", listingId: listing.id });
  res.json({ id, ok: true });
});

async function ownQuestion(req) {
  const id = checkId(req.params.id);
  const question = await db.one(
    `SELECT q.*, l.status FROM questions q JOIN listings l ON l.id = q.listing_id WHERE q.id = ?`,
    [id]
  );
  if (!question) throw new HttpError(404, "Soru bulunamadı");
  if (question.seller_id !== req.user.id) throw new HttpError(403, "Bu işlem için yetkiniz yok");
  return question;
}

const announce = (q) =>
  notify([q.asker_id, q.seller_id], {
    type: "question_update",
    listingId: q.listing_id,
    questionId: q.id,
  });

router.post("/questions/:id/answer", requireUser, async (req, res) => {
  const question = await ownQuestion(req);
  if (!isActive(question)) throw new HttpError(400, "İlan satışta olmadığı için soru-cevap kapalı");
  if (!question.answer_text) {
    const text = clean(body(req).str("text", { required: true, min: 1, max: 800 }));
    if (!text) throw new HttpError(400, "Metin geçersiz");
    await db.run("UPDATE questions SET answer_text = ?, answered_at = ? WHERE id = ?", [
      text,
      new Date(),
      question.id,
    ]);
    announce(question);
    push(question.asker_id, "Sorunuz cevaplandı", text.slice(0, 140), {
      type: "question",
      listingId: question.listing_id,
    });
  }
  res.json({ ok: true });
});

router.delete("/questions/:id", requireUser, async (req, res) => {
  const question = await ownQuestion(req);
  await db.run("DELETE FROM questions WHERE id = ?", [question.id]);
  announce(question);
  res.json({ ok: true });
});

module.exports = router;
