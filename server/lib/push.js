"use strict";

const { db } = require("../db");

/** Expo bildirimi arka planda gider; hata isteği bozmaz. */
async function push(userId, title, body, data) {
  try {
    const rows = await db.all(
      "SELECT expo_push_token FROM push_tokens WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20",
      [userId]
    );
    if (!rows.length) return;
    await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rows.map((r) => ({ to: r.expo_push_token, title, body, data }))),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    console.warn("Push gönderilemedi:", err.message);
  }
}

module.exports = { push };
