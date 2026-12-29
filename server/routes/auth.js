"use strict";

const crypto = require("node:crypto");
const { Router } = require("express");
const { settings } = require("../config");
const { db, isDuplicate } = require("../db");
const auth = require("../lib/auth");
const { HttpError, body, newId, rateLimit } = require("../lib/http");
const { isConfigured, sendMail } = require("../lib/mailer");
const { userOut } = require("../lib/users");

const router = Router();
const RESET_MS = 45 * 60_000;
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

router.post("/register", rateLimit(20), async (req, res) => {
  const input = body(req);
  const user = {
    id: newId(),
    email: input.email("email"),
    password: await auth.hashPassword(input.password("password")),
    name: input.str("name", { required: true, min: 2, max: 80 }),
    phone: input.str("phone", { max: 30 }),
  };
  await db.run("INSERT INTO users SET ?", [user]).catch((err) => {
    throw isDuplicate(err) ? new HttpError(400, "Email already registered") : err;
  });
  const saved = await db.one("SELECT * FROM users WHERE id = ?", [user.id]);
  res.json({ token: auth.createAccessToken(user.id), user: userOut(saved) });
});

router.post("/login", rateLimit(10), async (req, res) => {
  const input = body(req);
  const user = await db.one("SELECT * FROM users WHERE email = ?", [input.email("email")]);
  const password = input.source.password;
  if (!user || typeof password !== "string" || !(await auth.verifyPassword(password, user.password))) {
    throw new HttpError(401, "Invalid email or password");
  }
  res.json({ token: auth.createAccessToken(user.id), user: userOut(user) });
});

router.get("/me", auth.requireUser, (req, res) => res.json(userOut(req.user)));

router.post("/forgot-password", rateLimit(5), async (req, res) => {
  const email = body(req).email("email");
  if (!isConfigured()) throw new HttpError(503, "Şifre sıfırlama e-postası henüz ayarlanmadı.");
  const user = await db.one("SELECT id, email FROM users WHERE email = ?", [email]);
  // Hesap var mı yok mu belli olmasın diye yanıt hep aynıdır.
  if (user) {
    const token = crypto.randomBytes(32).toString("base64url");
    await db.run("DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?", [user.id, new Date()]);
    await db.run("INSERT INTO password_resets (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)", [
      newId(),
      user.id,
      sha256(token),
      new Date(Date.now() + RESET_MS),
    ]);
    await sendMail(
      user.email,
      "Elden şifre sıfırlama",
      `Hesabın için şifre sıfırlama istendi.\n\nYeni şifre belirlemek için bu bağlantıyı aç:\n` +
        `${settings.publicUrl}/auth/reset?token=${token}\n\nBunu sen istemediysen bu e-postayı dikkate alma.\n`
    ).catch((err) => {
      console.error("Şifre sıfırlama e-postası gönderilemedi:", err.message);
    });
  }
  res.json({ ok: true });
});

router.post("/reset-password", async (req, res) => {
  const input = body(req);
  const token = input.str("token", { required: true });
  if (!token) throw new HttpError(400, "Invalid token");
  const hash = await auth.hashPassword(input.password("newPassword"));
  const now = new Date();
  await db.tx(async (tx) => {
    const reset = await tx.one(
      `SELECT id, user_id FROM password_resets
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? FOR UPDATE`,
      [sha256(token), now]
    );
    if (!reset) throw new HttpError(400, "Invalid or expired token");
    await tx.run("UPDATE users SET password = ? WHERE id = ?", [hash, reset.user_id]);
    await tx.run("UPDATE password_resets SET used_at = ? WHERE id = ?", [now, reset.id]);
  });
  res.json({ ok: true });
});

module.exports = router;
