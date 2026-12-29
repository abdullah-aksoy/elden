"use strict";

const path = require("node:path");
const compression = require("compression");
const cors = require("cors");
const express = require("express");
const { settings } = require("./config");
const { requireUser } = require("./lib/auth");
const events = require("./lib/events");
const { HttpError } = require("./lib/http");
const { webRouter } = require("./web");

const CATEGORIES = [
  "Elektronik",
  "Ev & Yaşam",
  "Moda & Aksesuar",
  "Araç & Yedek Parça",
  "Hobi & Oyun",
  "Spor & Outdoor",
  "Kitap & Müzik",
  "Bebek & Çocuk",
  "Diğer",
];
const DEV_ORIGINS = [8081, 19006, 3000].flatMap((p) => [
  `http://localhost:${p}`,
  `http://127.0.0.1:${p}`,
]);

function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors({ origin: [settings.publicUrl, ...DEV_ORIGINS, ...settings.corsOrigins], credentials: true }));
  app.use(
    compression({
      // Olay akışı sıkıştırılırsa tamponda bekler; anlık gitmesi için dışarıda kalır.
      filter: (req, res) =>
        !String(res.getHeader("Content-Type")).startsWith("text/event-stream") &&
        compression.filter(req, res),
    })
  );

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  // Dosya yükleme ham gövde okur; JSON ayrıştırıcıdan önce gelmeli.
  api.use("/uploads/file", (req, _res, next) => {
    req.rawUpload = true;
    next();
  });
  const json = express.json({ limit: "13mb" });
  const form = express.urlencoded({ extended: false, limit: "100kb" });
  api.use((req, res, next) => (req.rawUpload ? next() : json(req, res, next)));
  api.use((req, res, next) => (req.rawUpload ? next() : form(req, res, next)));

  api.get("/health", (_req, res) => res.json({ status: "ok" }));
  api.get("/categories", (_req, res) => res.json(CATEGORIES));
  api.post("/events/connect", requireUser, (req, res) => {
    res.json({ conn: events.connect(req.user.id).id });
  });
  api.get("/events/stream", (req, res) => events.hub.handleStream(req, res));
  api.post("/events/leave", (req, res) => {
    events.hub.get(req.body?.conn)?.drop();
    res.status(204).end();
  });
  const payments = require("./routes/payments");
  api.use("/auth", require("./routes/auth"));
  api.use("/uploads", require("./routes/uploads"));
  api.use("/messages", require("./routes/messages"));
  api.use("/stories", require("./routes/stories").router);
  api.use("/payments/paytr", payments.router);
  api.use(require("./routes/users"));
  api.use(require("./routes/questions"));
  api.use(require("./routes/purchases"));
  api.use(require("./routes/offers"));
  api.use(require("./routes/alerts"));
  api.use("/admin", require("./routes/admin"));
  api.use("/listings", require("./routes/listings"));
  api.use(() => {
    throw new HttpError(404, "Bulunamadı");
  });
  app.use("/api", api);

  app.use(
    "/media",
    express.static(settings.uploadDir, {
      index: false,
      immutable: true,
      maxAge: "30d",
      setHeaders: (res) => res.set("X-Content-Type-Options", "nosniff"),
    }),
    (_req, _res) => {
      throw new HttpError(404, "Bulunamadı");
    }
  );
  app.use(
    "/demo",
    express.static(path.join(__dirname, "demo", "photos"), { index: false, immutable: true, maxAge: "30d" }),
    (_req, _res) => {
      throw new HttpError(404, "Bulunamadı");
    }
  );
  // PayTR sonuç sayfasını POST ile de açabilir.
  app.all("/payment/success", payments.resultPage(true));
  app.all("/payment/fail", payments.resultPage(false));
  app.get("/.well-known/assetlinks.json", (_req, res) => {
    const prints = settings.androidAppLink.sha256.split(",").map((s) => s.trim()).filter(Boolean);
    res.json(
      prints.length
        ? [
            {
              relation: ["delegate_permission/common.handle_all_urls"],
              target: {
                namespace: "android_app",
                package_name: settings.androidAppLink.package,
                sha256_cert_fingerprints: prints,
              },
            },
          ]
        : []
    );
  });
  app.use(webRouter());

  app.use((err, _req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status === 500 && !err.detail) console.error(err);
    res.status(status).json({
      detail: err.detail ?? (status === 500 ? "Bir hata oluştu, tekrar deneyin" : err.message),
    });
  });
  return app;
}

module.exports = { createApp };
