"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const jwt = require("jsonwebtoken");
const { settings } = require("../config");
const { HttpError, invalid } = require("./http");

/** Yüklenen fotoğraf ve videolar diskte UPLOAD_DIR altında durur, /media altından sunulur. */
const TYPES = {
  "image/jpeg": { ext: "jpg", test: (b) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) },
  "image/png": { ext: "png", test: (b) => b.toString("latin1", 1, 4) === "PNG" },
  "image/webp": {
    ext: "webp",
    test: (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
  },
  "video/mp4": { ext: "mp4", test: (b) => b.toString("latin1", 4, 8) === "ftyp" },
};
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MEDIA_PREFIX = `${settings.publicUrl}/media/`;

function newKey(folder, userId, type) {
  const [year, month] = new Date().toISOString().split("-");
  return `${folder}/${userId}/${year}/${month}/${crypto.randomBytes(16).toString("hex")}.${TYPES[type].ext}`;
}

async function save(key, type, buffer) {
  if (!TYPES[type].test(buffer)) throw new HttpError(400, "Dosya içeriği türüyle uyuşmuyor");
  const file = path.join(settings.uploadDir, key);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, buffer, { flag: "wx" }).catch((err) => {
    if (err.code === "EEXIST") throw new HttpError(409, "Dosya zaten yüklendi");
    throw err;
  });
}

/** Tek dosyalık, 10 dakika geçerli yükleme adresi. */
function createUpload(folder, userId, type, maxBytes) {
  const key = newKey(folder, userId, type);
  const token = jwt.sign({ key, type, maxBytes }, settings.secretKey, {
    algorithm: "HS256",
    audience: "upload",
    expiresIn: "10m",
  });
  return {
    key,
    uploadUrl: `${settings.publicUrl}/api/uploads/file/${token}`,
    publicUrl: MEDIA_PREFIX + key,
    contentType: type,
  };
}

function readUploadToken(token) {
  try {
    return jwt.verify(token, settings.secretKey, { algorithms: ["HS256"], audience: "upload" });
  } catch {
    throw new HttpError(403, "Yükleme bağlantısının süresi doldu, yeniden deneyin");
  }
}

/** Fotoğraf adresini doğrular; base64 gelirse dosyaya yazıp adresini döner. */
async function storeImage(value, userId, field) {
  if (/^https?:\/\//i.test(value) && value.length <= 2048) return value;
  const match = /^data:(image\/[a-z]+);base64,/i.exec(value);
  if (!match) throw invalid(field, "Fotoğraf biçimi desteklenmiyor");
  const buffer = Buffer.from(value.slice(match[0].length), "base64");
  const type = IMAGE_TYPES.find((t) => TYPES[t].test(buffer));
  if (!type) throw invalid(field, "Fotoğraf biçimi desteklenmiyor");
  const key = newKey("uploads", userId, type);
  await save(key, type, buffer);
  return MEDIA_PREFIX + key;
}

async function removeByUrl(url) {
  if (!url?.startsWith(MEDIA_PREFIX)) return;
  const file = path.resolve(settings.uploadDir, url.slice(MEDIA_PREFIX.length));
  if (file.startsWith(settings.uploadDir + path.sep)) await fs.rm(file, { force: true });
}

/** Silinen hesabın yüklediği bütün dosyaları kaldırır. */
async function removeUserFiles(userId) {
  for (const folder of ["uploads", "stories"]) {
    await fs.rm(path.join(settings.uploadDir, folder, userId), { recursive: true, force: true });
  }
}

module.exports = {
  removeUserFiles, IMAGE_TYPES, save, createUpload, readUploadToken, storeImage, removeByUrl };
