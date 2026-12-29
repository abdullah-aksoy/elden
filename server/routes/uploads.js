"use strict";

const express = require("express");
const { requireUser } = require("../lib/auth");
const { HttpError, body, rateLimit } = require("../lib/http");
const storage = require("../lib/storage");

const router = express.Router();
const IMAGE_MAX = 10_000_000;
const VIDEO_MAX = 15 * 1024 * 1024;

/** Dosya boyutu burada yalnızca tahmindir; asıl sınır yükleme sırasında uygulanır. */
const presign = (folder, types, max) => (req, res) => {
  const input = body(req);
  const type = input.str("contentType", { required: true, max: 100 }).toLowerCase();
  input.num("sizeBytes", { required: true, min: 1, max });
  if (!types.includes(type)) throw new HttpError(400, "Bu dosya türü desteklenmiyor");
  res.json(storage.createUpload(folder, req.user.id, type, max));
};

router.post("/presign", rateLimit(30), requireUser, presign("uploads", storage.IMAGE_TYPES, IMAGE_MAX));
router.post("/presign-video", rateLimit(15), requireUser, presign("stories", ["video/mp4"], VIDEO_MAX));

router.put(
  "/file/:token",
  (req, _res, next) => {
    req.upload = storage.readUploadToken(req.params.token);
    next();
  },
  (req, res, next) => express.raw({ type: () => true, limit: req.upload.maxBytes })(req, res, next),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, "Dosya boş");
    await storage.save(req.upload.key, req.upload.type, req.body);
    res.json({ ok: true });
  }
);

module.exports = router;
