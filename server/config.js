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

function decode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Hostinger veritabanını bağlayınca DATABASE_URL ekler; tek tek verilen DB_* değerleri önceliklidir. */
function databaseConfig() {
  // Şifre kodlanmadan yazılmış olabilir (#, / gibi), bu yüzden URL sınıfı yerine desenle ayrıştırılır.
  const match = /^(?:mysql|mariadb):\/\/([^:@/]+)(?::(.*))?@([^:/@]+)(?::(\d+))?\/([^/?]+)/.exec(str("DATABASE_URL"));
  const url = match
    ? {
        user: decode(match[1]),
        password: decode(match[2] ?? ""),
        host: match[3],
        port: Number(match[4]) || 3306,
        database: decode(match[5]),
      }
    : {};
  return {
    host: str("DB_HOST") || url.host || "localhost",
    port: int("DB_PORT", url.port || 3306),
    user: str("DB_USER") || url.user || "",
    password: env.DB_PASSWORD || url.password || "",
    database: str("DB_NAME") || url.database || "",
    poolSize: int("DB_POOL_SIZE", 10),
  };
}

const settings = {
  port: int("PORT", 8001),
  secretKey: str("SECRET_KEY") || loadOrCreateSecret("elden"),
  publicUrl,
  db: databaseConfig(),
  // Yeni sürüm yüklenince uygulama klasörü değiştiği için fotoğraflar onun dışında durur.
  uploadDir: path.resolve(str("UPLOAD_DIR") || path.join(os.homedir(), "elden-uploads")),
  corsOrigins: str("CORS_ORIGINS")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  adminEmails: str("ADMIN_EMAILS")
    .toLowerCase()
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean),
  demoListings: str("DEMO_LISTINGS", "1") !== "0",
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
  throw new Error("DATABASE_URL ya da DB_USER ve DB_NAME tanımlı olmalı");
}
if (!/^https?:\/\//.test(publicUrl)) {
  throw new Error("APP_PUBLIC_URL tam adres olmalı (örn. https://elden.aaksoy.com)");
}

module.exports = { settings, PROJECT_ROOT };
