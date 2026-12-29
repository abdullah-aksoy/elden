"use strict";

const os = require("node:os");
const path = require("node:path");

const { loadOrCreateSecret } = require("./lib/secret");

const PROJECT_ROOT = path.resolve(__dirname, "..");
require("dotenv").config({ path: path.join(PROJECT_ROOT, ".env"), quiet: true });

const env = process.env;
const str = (key, fallback = "") => (env[key] ?? fallback).trim();
const int = (key, fallback) => {
  const n = Number.parseInt(env[key] ?? "", 10);
  return Number.isFinite(n) ? n : fallback;
};

const publicUrl = str("APP_PUBLIC_URL").replace(/\/+$/, "");

const settings = {
  port: int("PORT", 8001),
  secretKey: str("SECRET_KEY") || loadOrCreateSecret("elden"),
  publicUrl,
  db: {
    host: str("DB_HOST", "localhost"),
    port: int("DB_PORT", 3306),
    user: str("DB_USER"),
    password: env.DB_PASSWORD ?? "",
    database: str("DB_NAME"),
    poolSize: int("DB_POOL_SIZE", 10),
  },
  // Yeni sürüm yüklenince uygulama klasörü değiştiği için fotoğraflar onun dışında durur.
  uploadDir: path.resolve(str("UPLOAD_DIR") || path.join(os.homedir(), "elden-uploads")),
  corsOrigins: str("CORS_ORIGINS")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  smtp: {
    host: str("SMTP_HOST"),
    port: int("SMTP_PORT", 587),
    user: str("SMTP_USER"),
    password: env.SMTP_PASS ?? "",
    from: str("SMTP_FROM"),
  },
  paytr: {
    merchantId: str("PAYTR_MERCHANT_ID"),
    merchantKey: str("PAYTR_MERCHANT_KEY"),
    merchantSalt: str("PAYTR_MERCHANT_SALT"),
    okUrl: str("PAYTR_OK_URL") || `${publicUrl}/payment/success`,
    failUrl: str("PAYTR_FAIL_URL") || `${publicUrl}/payment/fail`,
    testMode: str("PAYTR_TEST_MODE", "1") === "0" ? "0" : "1",
  },
  androidAppLink: {
    sha256: str("ANDROID_APP_LINK_SHA256"),
    package: str("ANDROID_APP_LINK_PACKAGE") || "com.aaksoyyyy.ikinciel",
  },
};

if (settings.secretKey.startsWith("replace-me")) {
  throw new Error("SECRET_KEY güçlü, rastgele bir değer olmalı");
}
if (!settings.db.user || !settings.db.database) {
  throw new Error("DB_USER ve DB_NAME tanımlı olmalı");
}
if (!/^https?:\/\//.test(publicUrl)) {
  throw new Error("APP_PUBLIC_URL tam adres olmalı (örn. https://elden.aaksoy.com)");
}

module.exports = { settings, PROJECT_ROOT };
