"use strict";

const { Router } = require("express");
const { db } = require("../db");
const { requireAdmin, requireUser } = require("../lib/auth");
const { countDemo, removeDemo } = require("../lib/demo");
const { HttpError, body, checkId } = require("../lib/http");
const { closeListing, firstImage } = require("../lib/listings");

/** Şikâyetleri inceleme ve örnek ilanlar. Yalnızca ADMIN_EMAILS içindeki hesaplar girebilir. */
const router = Router();
router.use(requireUser, requireAdmin);

router.get("/reports", async (_req, res) => {
  const rows = await db.all(
    `SELECT r.id, r.listing_id, r.reason, r.description, r.created_at,
            l.title, l.images, l.status AS listing_status, l.seller_id,
            s.name AS seller_name, u.name AS reporter_name
     FROM reports r JOIN listings l ON l.id = r.listing_id
     JOIN users s ON s.id = l.seller_id JOIN users u ON u.id = r.reporter_id
     WHERE r.status = 'beklemede' ORDER BY r.created_at, r.id LIMIT 200`
  );
  res.json(
    rows.map((r) => ({
      id: r.id,
      listingId: r.listing_id,
      listingTitle: r.title,
      listingImage: firstImage(r.images),
      listingStatus: r.listing_status,
      sellerId: r.seller_id,
      sellerName: r.seller_name,
      reporterName: r.reporter_name,
      reason: r.reason,
      description: r.description,
      createdAt: r.created_at,
    }))
  );
});

/** Karar, aynı ilanın bekleyen bütün şikâyetlerini kapatır. */
router.post("/reports/:id/resolve", async (req, res) => {
  const id = checkId(req.params.id);
  const action = body(req).str("action", { required: true });
  if (!["remove", "dismiss"].includes(action)) throw new HttpError(400, "Geçersiz işlem");
  await db.tx(async (tx) => {
    const report = await tx.one("SELECT listing_id FROM reports WHERE id = ?", [id]);
    if (!report) throw new HttpError(404, "Şikâyet bulunamadı");
    if (action === "remove") await closeListing(tx, report.listing_id, "kaldırıldı");
    await tx.run("UPDATE reports SET status = ? WHERE listing_id = ? AND status = 'beklemede'", [
      action === "remove" ? "ilan kaldırıldı" : "reddedildi",
      report.listing_id,
    ]);
  });
  res.json({ ok: true });
});

router.get("/demo", async (_req, res) => {
  res.json({ listings: await countDemo() });
});

/** Örnek satıcıları ve bütün ilanlarını tek seferde siler; geri gelmezler. */
router.delete("/demo", async (_req, res) => {
  await removeDemo();
  res.json({ ok: true });
});

module.exports = router;
