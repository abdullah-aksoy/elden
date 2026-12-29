"use strict";

const crypto = require("node:crypto");

class HttpError extends Error {
  constructor(status, detail) {
    super(typeof detail === "string" ? detail : "Request error");
    this.status = status;
    this.detail = detail;
  }
}

/** Hata metinlerinde görünen alan adları. */
const LABELS = {
  title: "Başlık",
  description: "Açıklama",
  price: "Fiyat",
  category: "Kategori",
  condition: "Ürün durumu",
  name: "Ad",
  email: "E-posta",
  phone: "Telefon",
  password: "Şifre",
  currentPassword: "Mevcut şifre",
  newPassword: "Yeni şifre",
  text: "Metin",
  comment: "Yorum",
  reason: "Neden",
  rating: "Puan",
  images: "Fotoğraflar",
  image: "Fotoğraf",
  avatar: "Profil fotoğrafı",
  sizeBytes: "Dosya boyutu",
};
const label = (field) => LABELS[field] ?? field;

const invalid = (field, msg) =>
  new HttpError(422, [{ type: "value_error", loc: ["request", field], msg }]);

/** Girdi alanlarını okur; hatalı değerde kullanıcıya gösterilebilir metinle 422 döner. */
class Reader {
  constructor(source) {
    this.source = source && typeof source === "object" ? source : {};
  }

  str(name, { required = false, min = 0, max = Infinity, fallback = null } = {}) {
    const v = this.source[name];
    if (v === undefined || v === null) {
      if (required) throw invalid(name, `${label(name)} gerekli`);
      return fallback;
    }
    if (typeof v !== "string") throw invalid(name, `${label(name)} geçersiz`);
    const s = v.trim();
    if (s.length < min) throw invalid(name, `${label(name)} en az ${min} karakter olmalı`);
    if (s.length > max) throw invalid(name, `${label(name)} en fazla ${max} karakter olabilir`);
    return s;
  }

  num(name, { required = false, min = -Infinity, max = Infinity, fallback = null } = {}) {
    const v = this.source[name];
    if (v === undefined || v === null || v === "") {
      if (required) throw invalid(name, `${label(name)} gerekli`);
      return fallback;
    }
    const n = typeof v === "boolean" ? NaN : Number(v);
    if (!Number.isFinite(n)) throw invalid(name, `${label(name)} sayı olmalı`);
    if (n < min || n > max) throw invalid(name, `${label(name)} izin verilen aralıkta değil`);
    return n;
  }

  /** İl/ilçe/koordinat nesnesi; bilinmeyen alanlar da saklanır. */
  object(name) {
    const v = this.source[name];
    if (v === undefined || v === null) return null;
    if (typeof v !== "object" || Array.isArray(v) || JSON.stringify(v).length > 4000) {
      throw invalid(name, `${label(name)} geçersiz`);
    }
    return v;
  }

  password(name) {
    const v = this.source[name];
    if (typeof v !== "string") throw invalid(name, `${label(name)} gerekli`);
    if (v.length < 6 || v.length > 200) {
      throw invalid(name, `${label(name)} 6 ile 200 karakter arasında olmalı`);
    }
    return v;
  }

  email(name) {
    const v = this.str(name, { required: true, max: 254 });
    if (!/^[^\s@<>"',;:()[\]\\]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v)) {
      throw invalid(name, "Geçerli bir e-posta adresi girin");
    }
    return v.toLowerCase();
  }
}

const body = (req) => new Reader(req.body);
const query = (req) => new Reader(req.query);

/** MongoDB döneminden kalan 24 haneli kimlik biçimi; mobil uygulama bunu bekliyor. */
const newId = () => crypto.randomBytes(12).toString("hex");
function checkId(value, detail = "Geçersiz bağlantı") {
  if (typeof value !== "string" || !/^[0-9a-f]{24}$/i.test(value)) throw new HttpError(400, detail);
  return value.toLowerCase();
}

const clientIp = (req) =>
  req.headers["cf-connecting-ip"] ||
  (req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() ||
  req.socket.remoteAddress ||
  "unknown";

/** IP başına kayan pencere sınırı. */
function rateLimit(max, windowMs = 60_000) {
  const hits = new Map();
  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [ip, times] of hits) if (times.at(-1) < cutoff) hits.delete(ip);
  }, windowMs).unref();
  return (req, _res, next) => {
    const ip = clientIp(req);
    const now = Date.now();
    const recent = (hits.get(ip) ?? []).filter((t) => t > now - windowMs);
    if (recent.length >= max) throw new HttpError(429, "Çok fazla deneme yaptınız, bir dakika sonra tekrar deneyin");
    hits.set(ip, [...recent, now]);
    next();
  };
}

module.exports = { HttpError, invalid, body, query, newId, checkId, clientIp, rateLimit };
