"use strict";

const { Router } = require("express");
const { db } = require("../db");
const { requireUser } = require("../lib/auth");
const { assertCanContact, hasBlocked } = require("../lib/blocks");
const { notify } = require("../lib/events");
const { HttpError, body, checkId, newId, rateLimit } = require("../lib/http");
const { firstImage } = require("../lib/listings");
const { push } = require("../lib/push");
const { storeImage } = require("../lib/storage");

const router = Router();
router.use(requireUser);

const messageOut = (m) => ({
  id: m.id,
  listingId: m.listing_id,
  senderId: m.sender_id,
  receiverId: m.receiver_id,
  text: m.text,
  image: m.image,
  isRead: Boolean(m.is_read),
  createdAt: m.created_at,
});
const refresh = (...userIds) =>
  notify(userIds, { type: "refresh_unread" }, { type: "refresh_conversations" });

router.post("/", rateLimit(60), async (req, res) => {
  const input = body(req);
  const text = input.str("text", { max: 500, fallback: "" });
  const image = input.str("image", { max: 12_000_000 });
  if (!text && !image) throw new HttpError(400, "Mesaj metni veya fotoğraf gerekli");
  const listingId = checkId(input.source.listingId);
  const receiverId = checkId(input.source.receiverId);
  const target = await db.one(
    `SELECT (SELECT seller_id FROM listings WHERE id = ?) AS seller,
            (SELECT COUNT(*) FROM users WHERE id = ?) AS receiver`,
    [listingId, receiverId]
  );
  if (!target.seller) throw new HttpError(404, "İlan bulunamadı");
  if (!target.receiver) throw new HttpError(404, "Kullanıcı bulunamadı");
  // Sohbet her zaman ilanın satıcısı ile bir alıcı arasındadır.
  if (receiverId === req.user.id || ![receiverId, req.user.id].includes(target.seller)) {
    throw new HttpError(400, "Bu ilan için yalnızca satıcıyla mesajlaşabilirsiniz");
  }
  await assertCanContact(req.user.id, receiverId);

  const id = newId();
  await db.run("INSERT INTO messages SET ?", [
    {
      id,
      listing_id: listingId,
      sender_id: req.user.id,
      receiver_id: receiverId,
      text,
      image: image ? await storeImage(image, req.user.id, "image") : null,
    },
  ]);
  const message = messageOut(await db.one("SELECT * FROM messages WHERE id = ?", [id]));
  notify([req.user.id, receiverId], { type: "message_new", message });
  refresh(req.user.id, receiverId);
  push(receiverId, req.user.name, text.slice(0, 140) || "Fotoğraf", {
    type: "chat",
    listingId,
    otherUserId: req.user.id,
  });
  res.json(message);
});

router.get("/conversations", async (req, res) => {
  const me = req.user.id;
  // Her ilan + kişi çiftinin son mesajı ve okunmamış sayısı.
  const rows = await db.all(
    `SELECT c.listing_id, c.other_id, c.unread, m.text, m.image, m.created_at,
            l.title, l.images, u.name, u.avatar
     FROM (SELECT listing_id, IF(sender_id = ?, receiver_id, sender_id) AS other_id,
                  MAX(seq) AS last_seq, SUM(receiver_id = ? AND is_read = 0) AS unread
           FROM messages WHERE sender_id = ? OR receiver_id = ?
           GROUP BY listing_id, other_id) c
     JOIN messages m ON m.seq = c.last_seq
     JOIN listings l ON l.id = c.listing_id
     JOIN users u ON u.id = c.other_id
     ORDER BY c.last_seq DESC LIMIT 200`,
    [me, me, me, me]
  );
  res.json(
    rows.map((r) => ({
      listingId: r.listing_id,
      listingTitle: r.title,
      listingImage: firstImage(r.images),
      otherUserId: r.other_id,
      otherUserName: r.name,
      otherUserAvatar: r.avatar,
      lastMessage: r.text || (r.image ? "📷 Fotoğraf" : ""),
      lastMessageTime: r.created_at,
      unreadCount: Number(r.unread),
    }))
  );
});

const between = "((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))";

router.delete("/conversations/:listingId/:otherId", async (req, res) => {
  const me = req.user.id;
  const other = checkId(req.params.otherId);
  await db.run(`DELETE FROM messages WHERE listing_id = ? AND ${between}`, [
    checkId(req.params.listingId),
    me,
    other,
    other,
    me,
  ]);
  refresh(me, other);
  res.json({ ok: true });
});

router.get("/unread-count", async (req, res) => {
  res.json(
    await db.one("SELECT COUNT(*) AS total FROM messages WHERE receiver_id = ? AND is_read = 0", [
      req.user.id,
    ])
  );
});

/** Karşı taraftan gelenleri okundu yapar; değişiklik olduysa iki tarafa da bildirir. */
async function markRead(me, listingId, other) {
  const { affectedRows } = await db.run(
    `UPDATE messages SET is_read = 1
     WHERE listing_id = ? AND sender_id = ? AND receiver_id = ? AND is_read = 0`,
    [listingId, other, me]
  );
  if (!affectedRows) return;
  notify([me, other], { type: "message_read", listingId, readerId: me, otherUserId: other });
  refresh(me, other);
}

router.post("/read", async (req, res) => {
  const { listingId, otherUserId } = body(req).source;
  await markRead(req.user.id, checkId(listingId), checkId(otherUserId));
  res.json({ ok: true });
});

/** Sohbet başlığı. İlan satılmış ya da kaldırılmış olsa da eski yazışma okunabilsin diye ayrı uçtur. */
router.get("/:listingId/:otherId/info", async (req, res) => {
  const me = req.user.id;
  const listingId = checkId(req.params.listingId);
  const other = checkId(req.params.otherId);
  const row = await db.one(
    `SELECT l.title, l.price, l.images, l.seller_id, l.status, u.name, u.avatar,
            EXISTS (SELECT 1 FROM messages WHERE listing_id = l.id AND ${between}) AS talked
     FROM listings l JOIN users u ON u.id = ? WHERE l.id = ?`,
    [me, other, other, me, other, listingId]
  );
  if (!row || (row.status !== "aktif" && !row.talked)) throw new HttpError(404, "Sohbet bulunamadı");
  res.json({
    listingTitle: row.title,
    listingPrice: row.price,
    listingImage: firstImage(row.images),
    listingStatus: row.status,
    sellerId: row.seller_id,
    otherUserName: row.name,
    otherUserAvatar: row.avatar,
    isBlocked: await hasBlocked(me, other),
  });
});

router.get("/:listingId/:otherId", async (req, res) => {
  const me = req.user.id;
  const listingId = checkId(req.params.listingId);
  const other = checkId(req.params.otherId);
  const rows = await db.all(
    `SELECT * FROM messages WHERE listing_id = ? AND ${between} ORDER BY seq DESC LIMIT 1000`,
    [listingId, me, other, other, me]
  );
  await markRead(me, listingId, other);
  res.json(rows.reverse().map(messageOut));
});

router.delete("/:id", async (req, res) => {
  const id = checkId(req.params.id, "Geçersiz bağlantı");
  const message = await db.one("SELECT listing_id, sender_id, receiver_id FROM messages WHERE id = ?", [id]);
  if (!message) throw new HttpError(404, "Mesaj bulunamadı");
  if (message.sender_id !== req.user.id) {
    throw new HttpError(403, "Yalnızca kendi mesajınızı silebilirsiniz");
  }
  await db.run("DELETE FROM messages WHERE id = ?", [id]);
  notify([message.sender_id, message.receiver_id], {
    type: "message_deleted",
    messageId: id,
    listingId: message.listing_id,
  });
  refresh(message.sender_id, message.receiver_id);
  res.json({ message: "Mesaj silindi" });
});

module.exports = router;
