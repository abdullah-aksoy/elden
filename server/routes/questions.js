"use strict";

const { Router } = require("express");
const { db } = require("../db");
const { requireUser } = require("../lib/auth");
const { notify } = require("../lib/events");
const { HttpError, body, checkId, newId } = require("../lib/http");
const { findListing, isActive } = require("../lib/listings");

const router = Router();
router.use(["/listings", "/questions"], requireUser);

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
    [checkId(req.params.id, "Invalid listing ID")]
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

router.post("/questions", async (req, res) => {
  const input = body(req);
  const text = clean(input.str("text", { required: true, min: 2, max: 400 }));
  const listing = await findListing(input.source.listingId);
  if (!isActive(listing)) throw new HttpError(400, "Q&A is closed");
  if (listing.seller_id === req.user.id) throw new HttpError(400, "Cannot ask your own listing");
  if (text.length < 2) throw new HttpError(400, "Invalid text");
  const id = newId();
  await db.run("INSERT INTO questions SET ?", [
    { id, listing_id: listing.id, asker_id: req.user.id, seller_id: listing.seller_id, text },
  ]);
  notify(listing.seller_id, { type: "question_new", listingId: listing.id, questionId: id });
  res.json({ id, ok: true });
});

async function ownQuestion(req) {
  const id = checkId(req.params.id);
  const question = await db.one(
    `SELECT q.*, l.status FROM questions q JOIN listings l ON l.id = q.listing_id WHERE q.id = ?`,
    [id]
  );
  if (!question) throw new HttpError(404, "Question not found");
  if (question.seller_id !== req.user.id) throw new HttpError(403, "Not authorized");
  return question;
}

const announce = (q) =>
  notify([q.asker_id, q.seller_id], {
    type: "question_update",
    listingId: q.listing_id,
    questionId: q.id,
  });

router.post("/questions/:id/answer", async (req, res) => {
  const question = await ownQuestion(req);
  if (!isActive(question)) throw new HttpError(400, "Q&A is closed");
  if (!question.answer_text) {
    const text = clean(body(req).str("text", { required: true, min: 1, max: 800 }));
    if (!text) throw new HttpError(400, "Invalid text");
    await db.run("UPDATE questions SET answer_text = ?, answered_at = ? WHERE id = ?", [
      text,
      new Date(),
      question.id,
    ]);
    announce(question);
  }
  res.json({ ok: true });
});

router.delete("/questions/:id", async (req, res) => {
  const question = await ownQuestion(req);
  await db.run("DELETE FROM questions WHERE id = ?", [question.id]);
  announce(question);
  res.json({ ok: true });
});

module.exports = router;
