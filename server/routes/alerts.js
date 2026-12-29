"use strict";

const { Router } = require("express");
const { db } = require("../db");
const { describeSearch } = require("../lib/alerts");
const { requireUser } = require("../lib/auth");
const { readFilters } = require("../lib/filters");
const { HttpError, body, checkId, newId, rateLimit } = require("../lib/http");
const { firstImage } = require("../lib/listings");

/** Kayıtlı aramalar ve onlardan ya da favorilerden doğan bildirimler. */
const router = Router();
const MAX_SEARCHES = 20;

const searchOut = (s) => ({
  id: s.id,
  label: describeSearch(s),
  filters: Object.fromEntries(
    Object.entries({
      search: s.search,
      category: s.category,
      condition: s.item_condition,
      city: s.city,
      district: s.district,
      minPrice: s.min_price,
      maxPrice: s.max_price,
    }).filter(([, v]) => v !== null)
  ),
  createdAt: s.created_at,
});

router.get("/saved-searches", requireUser, async (req, res) => {
  const rows = await db.all("SELECT * FROM saved_searches WHERE user_id = ? ORDER BY created_at DESC, id", [
    req.user.id,
  ]);
  res.json(rows.map(searchOut));
});

router.post("/saved-searches", rateLimit(20), requireUser, async (req, res) => {
  const f = readFilters(body(req));
  const row = {
    search: f.search || null,
    category: f.category || null,
    item_condition: f.condition || null,
    city: f.city || null,
    district: f.district || null,
    min_price: f.minPrice,
    max_price: f.maxPrice,
  };
  if (Object.values(row).every((v) => v === null)) {
    throw new HttpError(400, "Kaydetmek için bir kelime yazın ya da filtre seçin");
  }
  const saved = await db.tx(async (tx) => {
    // Kullanıcı satırı kilitlenir: çift tıklama iki kayıt oluşturmaz, sınır aşılmaz.
    await tx.one("SELECT id FROM users WHERE id = ? FOR UPDATE", [req.user.id]);
    const mine = await tx.all("SELECT * FROM saved_searches WHERE user_id = ?", [req.user.id]);
    const same = mine.find((s) => Object.keys(row).every((k) => s[k] === row[k]));
    if (same) return same;
    if (mine.length >= MAX_SEARCHES) throw new HttpError(400, `En fazla ${MAX_SEARCHES} arama kaydedebilirsiniz`);
    const added = { id: newId(), user_id: req.user.id, ...row, created_at: new Date() };
    await tx.run("INSERT INTO saved_searches SET ?", [added]);
    return added;
  });
  res.json(searchOut(saved));
});

router.delete("/saved-searches/:id", requireUser, async (req, res) => {
  await db.run("DELETE FROM saved_searches WHERE id = ? AND user_id = ?", [checkId(req.params.id), req.user.id]);
  res.json({ ok: true });
});

// Satıştan kalkan ilanın bildirimi gösterilmez: bağlantısı açılmaz.
const VISIBLE = "FROM notifications n JOIN listings l ON l.id = n.listing_id AND l.status = 'aktif' WHERE n.user_id = ?";

router.get("/notifications", requireUser, async (req, res) => {
  const rows = await db.all(`SELECT n.*, l.images ${VISIBLE} ORDER BY n.created_at DESC, n.id LIMIT 100`, [
    req.user.id,
  ]);
  res.json(
    rows.map((n) => ({
      id: n.id,
      type: n.type,
      listingId: n.listing_id,
      listingImage: firstImage(n.images),
      title: n.title,
      body: n.body,
      isRead: Boolean(n.is_read),
      createdAt: n.created_at,
    }))
  );
});

router.get("/notifications/unread-count", requireUser, async (req, res) => {
  res.json(await db.one(`SELECT COUNT(*) AS total ${VISIBLE} AND n.is_read = 0`, [req.user.id]));
});

router.post("/notifications/read", requireUser, async (req, res) => {
  await db.run("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0", [req.user.id]);
  res.json({ ok: true });
});

module.exports = router;
