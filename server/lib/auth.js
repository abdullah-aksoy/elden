"use strict";

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { settings } = require("../config");
const { db } = require("../db");
const { HttpError } = require("./http");

const hashPassword = (password) => bcrypt.hash(password, 12);
const verifyPassword = (password, hash) => bcrypt.compare(password, hash);

const createAccessToken = (userId) =>
  jwt.sign({ user_id: userId }, settings.secretKey, { algorithm: "HS256", expiresIn: "30d" });

async function requireUser(req, _res, next) {
  const token = /^bearer\s+(.+)$/i.exec(req.headers.authorization ?? "")?.[1];
  if (!token) throw new HttpError(401, "Not authenticated");
  let userId;
  try {
    userId = jwt.verify(token, settings.secretKey, { algorithms: ["HS256"] }).user_id;
  } catch (err) {
    throw new HttpError(401, err.name === "TokenExpiredError" ? "Token expired" : "Invalid token");
  }
  if (typeof userId !== "string") throw new HttpError(401, "Invalid token");
  req.user = await db.one("SELECT * FROM users WHERE id = ?", [userId]);
  if (!req.user) throw new HttpError(401, "User not found");
  next();
}

module.exports = { hashPassword, verifyPassword, createAccessToken, requireUser };
