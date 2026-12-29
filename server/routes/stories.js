"use strict";

const { Router } = require("express");
const { db } = require("../db");
const { requireUser } = require("../lib/auth");
const { HttpError, body, newId, rateLimit } = require("../lib/http");
const { firstImage, findOwnListing, isActive } = require("../lib/listings");
const { removeByUrl } = require("../lib/storage");

const router = Router();

const DAY_MS = 86_400_000;
const isUrl = (value) => /^https?:\/\//i.test(value) && value.length <= 2048;

router.post("/", rateLimit(10), requireUser, async (req, res) => {
  const input = body(req);
  const videoUrl = input.str("videoUrl", { required: true });
  const thumbUrl = input.str("thumbUrl") || null;
  const listing = await findOwnListing(input.source.listingId, req.user, "Geçersiz bağlantı");
  if (!isActive(listing)) throw new HttpError(409, "İlan artık satışta değil");
  if (!isUrl(videoUrl) || (thumbUrl && !isUrl(thumbUrl))) throw new HttpError(400, "Geçersiz adres");
  const story = {
    id: newId(),
    listing_id: listing.id,
    seller_id: req.user.id,
    video_url: videoUrl,
    thumb_url: thumbUrl,
    expires_at: new Date(Date.now() + DAY_MS),
  };
  await db.run("INSERT INTO stories SET ?", [story]);
  res.json({ id: story.id, expiresAt: story.expires_at });
});

router.get("/", async (_req, res) => {
  const rows = await db.all(
    `SELECT s.*, l.title, l.images FROM stories s JOIN listings l ON l.id = s.listing_id
     WHERE s.expires_at > ? AND l.status = 'aktif' ORDER BY s.created_at DESC, s.id LIMIT 50`,
    [new Date()]
  );
  res.json(
    rows.map((s) => ({
      id: s.id,
      listingId: s.listing_id,
      sellerId: s.seller_id,
      videoUrl: s.video_url,
      thumbUrl: s.thumb_url ?? firstImage(s.images),
      listingTitle: s.title,
      expiresAt: s.expires_at,
    }))
  );
});

async function removeExpired() {
  const rows = await db.all("SELECT id, seller_id, video_url FROM stories WHERE expires_at <= ?", [
    new Date(),
  ]);
  for (const story of rows) {
    await db.run("DELETE FROM stories WHERE id = ?", [story.id]);
    // Yalnızca hikâye sahibinin kendi yüklediği video silinir.
    if (story.video_url.includes(`/media/stories/${story.seller_id}/`)) {
      await removeByUrl(story.video_url);
    }
  }
}

function startStoryCleanup() {
  const run = () => removeExpired().catch((err) => console.warn("Hikâye temizliği:", err.message));
  run();
  setInterval(run, 3_600_000).unref();
}

module.exports = { router, removeExpired, startStoryCleanup };
