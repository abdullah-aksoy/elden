"use strict";

const crypto = require("node:crypto");
const { Router } = require("express");
const { settings } = require("../config");
const { db } = require("../db");
const { requireUser } = require("../lib/auth");
const { HttpError, body, clientIp, newId } = require("../lib/http");
const { findOwnListing, isActive } = require("../lib/listings");

/** PayTR iframe ödemesi ile ilan öne çıkarma. */
const router = Router();
const { paytr } = settings;

const PACKAGES = {
  boost_1h_category: { hours: 1, scope: "category", amountKurus: 9900 },
  boost_6h_category: { hours: 6, scope: "category", amountKurus: 29900 },
  boost_24h_category: { hours: 24, scope: "category", amountKurus: 49900 },
  boost_24h_city: { hours: 24, scope: "city", amountKurus: 69900 },
  boost_72h_city: { hours: 72, scope: "city", amountKurus: 129900 },
  boost_7d_global: { hours: 24 * 7, scope: "global", amountKurus: 199900 },
};

const sign = (text) =>
  crypto.createHmac("sha256", paytr.merchantKey).update(text + paytr.merchantSalt).digest("base64");

function requireConfig() {
  if (!isConfigured()) {
    throw new HttpError(500, "Ödeme sistemi henüz açılmadı");
  }
}

const fail = (oid, reason) =>
  db.run("UPDATE promotions SET status = 'failed', payment_status = ?, updated_at = ? WHERE merchant_oid = ?", [
    String(reason).slice(0, 1000),
    new Date(),
    oid,
  ]);

async function activate(promo, paymentStatus) {
  const now = new Date();
  const { hours } = PACKAGES[promo.package_id];
  // Durum koşulu, tekrarlanan bildirimin süreyi uzatmasını önler.
  await db.run(
    `UPDATE promotions SET status = 'active', payment_status = ?, starts_at = ?, ends_at = ?, updated_at = ?
     WHERE id = ? AND status <> 'active' AND starts_at IS NULL`,
    [paymentStatus, now, new Date(now.getTime() + hours * 3_600_000), now, promo.id]
  );
}

const isConfigured = () => Boolean(paytr.merchantId && paytr.merchantKey && paytr.merchantSalt);

/** Arayüz paketleri ve fiyatları buradan gösterir; ödeme ayarlı değilse düğmeyi gizler. */
router.get("/packages", (_req, res) => {
  res.json({
    enabled: isConfigured(),
    packages: Object.entries(PACKAGES).map(([id, p]) => ({ id, ...p })),
  });
});

router.post("/token", requireUser, async (req, res) => {
  const input = body(req);
  const packageId = input.str("packageId", { required: true });
  if (!Object.hasOwn(PACKAGES, packageId)) throw new HttpError(400, "Geçersiz paket");
  const listing = await findOwnListing(input.source.listingId, req.user, "Geçersiz bağlantı");
  if (!isActive(listing)) throw new HttpError(409, "İlan artık satışta değil");
  requireConfig();

  const { amountKurus, scope } = PACKAGES[packageId];
  const oid = `promo${crypto.randomBytes(12).toString("hex")}`;
  const basket = Buffer.from(
    JSON.stringify([["Promotion", (amountKurus / 100).toFixed(2), 1]])
  ).toString("base64");
  const form = {
    merchant_id: paytr.merchantId,
    user_ip: clientIp(req),
    merchant_oid: oid,
    email: req.user.email,
    payment_amount: String(amountKurus),
    user_basket: basket,
    no_installment: "1",
    max_installment: "0",
    currency: "TL",
    test_mode: paytr.testMode,
  };
  // PayTR imzası alanların tam bu sırayla birleşimidir.
  form.paytr_token = sign(Object.values(form).join(""));

  await db.run("INSERT INTO promotions SET ?", [
    {
      id: newId(),
      listing_id: listing.id,
      seller_id: req.user.id,
      package_id: packageId,
      scope,
      status: "pending",
      merchant_oid: oid,
      amount_kurus: amountKurus,
    },
  ]);

  let data;
  try {
    const response = await fetch("https://www.paytr.com/odeme/api/get-token", {
      method: "POST",
      body: new URLSearchParams({
        ...form,
        user_name: req.user.name,
        user_address: "N/A",
        user_phone: req.user.phone || "0000000000",
        merchant_ok_url: paytr.okUrl,
        merchant_fail_url: paytr.failUrl,
        timeout_limit: "30",
        debug_on: "0",
      }),
      signal: AbortSignal.timeout(20_000),
    });
    data = await response.json();
  } catch (err) {
    console.warn("PayTR token isteği başarısız:", err.message);
    await fail(oid, "invalid response");
    throw new HttpError(502, "Ödeme sistemine ulaşılamadı, tekrar deneyin");
  }
  if (data?.status !== "success") {
    const reason = String(data?.reason ?? data?.err_msg ?? "").trim();
    console.warn(`PayTR token reddedildi oid=${oid} neden=${reason}`);
    await fail(oid, reason);
    throw new HttpError(400, (reason ? `PayTR: ${reason}` : "Ödeme başlatılamadı").slice(0, 280));
  }
  res.json({ iframeToken: data.token, merchantOid: oid, amountKurus });
});

router.post("/notify", async (req, res) => {
  requireConfig();
  const { merchant_oid: oid, status, total_amount: total, hash } = req.body ?? {};
  if (![oid, status, total, hash].every((v) => typeof v === "string" && v)) {
    throw new HttpError(400, "Invalid notify");
  }
  const expected = Buffer.from(
    crypto
      .createHmac("sha256", paytr.merchantKey)
      .update(oid + paytr.merchantSalt + status + total)
      .digest("base64")
  );
  const given = Buffer.from(hash);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    throw new HttpError(400, "Invalid hash");
  }
  const promo = await db.one("SELECT * FROM promotions WHERE merchant_oid = ?", [oid]);
  if (!promo) throw new HttpError(404, "Öne çıkarma kaydı bulunamadı");
  if (status === "success") await activate(promo, "success");
  else if (promo.status === "pending") await fail(oid, status);
  // PayTR düz metin "OK" görmezse bildirimi tekrarlar.
  res.type("text/plain").send("OK");
});

/** Yalnızca test modunda: bildirim gelmezse arayüz başarı sayfasından sonra bunu çağırır. */
router.post("/promo/confirm", requireUser, async (req, res) => {
  if (paytr.testMode === "0") {
    throw new HttpError(403, "Bu işlem yalnızca test modunda yapılabilir");
  }
  const oid = body(req).str("merchantOid", { required: true, min: 8, max: 120 });
  const promo = await db.one("SELECT * FROM promotions WHERE merchant_oid = ?", [oid]);
  if (!promo) throw new HttpError(404, "Öne çıkarma kaydı bulunamadı");
  if (promo.seller_id !== req.user.id) throw new HttpError(403, "Bu işlem için yetkiniz yok");
  if (promo.status === "active") return res.json({ ok: true, alreadyActive: true });
  if (promo.status !== "pending") throw new HttpError(400, "Ödeme başarısız oldu");
  await activate(promo, "success_test_client");
  res.json({ ok: true });
});

/** Ödeme sonrası sayfa: iframe içindeyse uygulamaya haber verir, değilse geri bağlantısı gösterir. */
const resultPage = (ok) => (_req, res) => {
  const text = ok ? "Ödeme tamamlandı." : "Ödeme başarısız.";
  res.type("html").send(`<!doctype html><html lang="tr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Elden</title>
<body style="font:16px system-ui;text-align:center;padding:48px 16px"><p>${text}</p>
<p><a href="/profile" target="_top">Elden'e dön</a></p>
<script>if (parent !== window) parent.postMessage({ type: "elden-payment", ok: ${ok} }, location.origin);</script>`);
};

module.exports = { router, resultPage };
