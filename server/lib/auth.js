"use strict";

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { settings } = require("../config");
const { db } = require("../db");
const { HttpError } = require("./http");

const hashPassword = (password) => bcrypt.hash(password, 12);
const verifyPassword = (password, hash) => bcrypt.compare(password, hash);

/** `v`: şifre değişince artan sürüm; eski oturumları geçersiz kılar. */
const createAccessToken = (user) =>
  jwt.sign({ user_id: user.id, v: user.token_version ?? 0 }, settings.secretKey, { algorithm: "HS256", expiresIn: "30d" });

async function requireUser(req, _res, next) {
  const token = /^bearer\s+(.+)$/i.exec(req.headers.authorization ?? "")?.[1];
  if (!token) throw new HttpError(401, "Giriş yapmalısınız");
  let payload;
  try {
    payload = jwt.verify(token, settings.secretKey, { algorithms: ["HS256"] });
  } catch (err) {
    throw new HttpError(401, err.name === "TokenExpiredError" ? "Oturumunuzun süresi doldu, yeniden giriş yapın" : "Oturum geçersiz, yeniden giriş yapın");
  }
  if (typeof payload.user_id !== "string") throw new HttpError(401, "Oturum geçersiz, yeniden giriş yapın");
  req.user = await db.one("SELECT * FROM users WHERE id = ?", [payload.user_id]);
  if (!req.user) throw new HttpError(401, "Kullanıcı bulunamadı");
  if (req.user.token_version !== (payload.v ?? 0)) {
    throw new HttpError(401, "Oturumunuzun süresi doldu, yeniden giriş yapın");
  }
  next();
}

/** Üye olmadan da açılabilen uçlar: giriş bilgisi yoksa req.user boş kalır. */
async function optionalUser(req, res, next) {
  if (req.headers.authorization) return requireUser(req, res, next);
  req.user = null;
  next();
}

/** Yönetici, ADMIN_EMAILS ayarındaki adreslerden biriyle açılmış hesaptır. */
const isAdmin = (user) => settings.adminEmails.includes(user.email);

function requireAdmin(req, _res, next) {
  if (!isAdmin(req.user)) throw new HttpError(403, "Bu işlem için yetkiniz yok");
  next();
}

module.exports = { hashPassword, verifyPassword, createAccessToken, requireUser, optionalUser, isAdmin, requireAdmin };
