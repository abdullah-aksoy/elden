"use strict";

const { db } = require("../db");
const { notify } = require("./events");
const { newId } = require("./http");
const { push } = require("./push");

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

/** Mesajı kaydeder ve iki tarafa da anında iletir. */
async function sendMessage(sender, receiverId, listingId, { text, image = null }) {
  const id = newId();
  await db.run("INSERT INTO messages SET ?", [
    { id, listing_id: listingId, sender_id: sender.id, receiver_id: receiverId, text, image },
  ]);
  const message = messageOut(await db.one("SELECT * FROM messages WHERE id = ?", [id]));
  notify([sender.id, receiverId], { type: "message_new", message });
  refresh(sender.id, receiverId);
  push(receiverId, sender.name, text.slice(0, 140) || "Fotoğraf", {
    type: "chat",
    listingId,
    otherUserId: sender.id,
  });
  return message;
}

module.exports = { messageOut, refresh, sendMessage };
