"use strict";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { startTestServer } = require("./setup");

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
let t, satici, alici;
before(async () => {
  t = await startTestServer();
  satici = await t.signUp("satici");
  alici = await t.signUp("alici");
});
after(() => t.stop());

const ilan = async (extra = {}) =>
  (
    await t.call("POST", "/listings", {
      user: satici,
      json: {
        title: "Kırmızı Bisiklet",
        description: "Az kullanılmış",
        price: 1500.5,
        category: "Spor & Outdoor",
        condition: "iyi",
        images: ["https://cdn.example/a.jpg"],
        location: { city: "İzmir", district: "Bornova", lat: 38.46, lng: 27.22 },
        ...extra,
      },
    })
  ).id;

/** Canlı akışı arka planda okur. */
async function live(user) {
  const { conn } = await t.call("POST", "/events/connect", { user });
  const seen = [];
  (async () => {
    const res = await fetch(`${t.base}/api/events/stream?conn=${conn}`);
    let buffer = "";
    for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
      buffer += chunk;
      const parts = buffer.split("\n\n");
      buffer = parts.pop();
      for (const p of parts) if (p.startsWith("id:")) seen.push(JSON.parse(p.split("data: ")[1]));
    }
  })().catch(() => {});
  const until = async (type) => {
    for (let i = 0; i < 200; i++) {
      const found = seen.find((m) => m.type === type);
      if (found) return found;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`${type} gelmedi: ${JSON.stringify(seen)}`);
  };
  await until("hello");
  return { seen, until };
}

test("hesap, profil ve gizlilik", async () => {
  assert.match(satici.id, /^[0-9a-f]{24}$/);
  await t.call("POST", "/auth/register", {
    json: { email: "SATICI@example.com", password: "secret1", name: "x y" },
    status: 400,
  });
  await t.call("POST", "/auth/login", { json: { email: "satici@example.com", password: "secret1" } });
  await t.call("POST", "/auth/login", {
    json: { email: "satici@example.com", password: "yanlis" },
    status: 401,
  });
  await t.call("GET", "/auth/me", { status: 401 });
  const me = await t.call("PUT", "/users/profile", {
    user: satici,
    json: { name: "Satıcı", avatar: `data:image/jpeg;base64,${PNG}`, location: { city: "İzmir" } },
  });
  assert.match(me.avatar, /\/media\/uploads\/.+\.png$/);
  assert.equal((await fetch(me.avatar)).headers.get("content-type"), "image/png");
  assert.equal(me.phone, "555");
  const seen = await t.call("GET", `/users/${satici.id}`);
  assert.equal(seen.name, "Satıcı");
  assert.ok(!("email" in seen) && !("phone" in seen));
  await t.call("GET", "/users/abc", { status: 400 });
});

test("şifre sıfırlama tek kullanımlık", async () => {
  const forgot = (email, status = 200) =>
    t.call("POST", "/auth/forgot-password", { json: { email }, status });
  // E-posta ayarı yokken kayıtlı ve kayıtsız adres aynı hatayı görür.
  await forgot("yok@example.com", 503);
  await forgot("alici@example.com", 503);
  const { smtp } = require("../config").settings;
  Object.assign(smtp, { host: "127.0.0.1", port: 1, from: "test@example.com" });
  await forgot("yok@example.com");
  await forgot("alici@example.com");
  Object.assign(smtp, { host: "", from: "" });
  const hash = crypto.createHash("sha256").update("jeton").digest("hex");
  await t.db.run("UPDATE password_resets SET token_hash = ?", [hash]);
  const json = { token: "jeton", newPassword: "yenisifre" };
  await t.call("POST", "/auth/reset-password", { json });
  await t.call("POST", "/auth/reset-password", { json, status: 400 });
  await t.call("POST", "/auth/login", { json: { email: "alici@example.com", password: "yenisifre" } });
});

test("dosya yükleme", async () => {
  const presign = (json, status) => t.call("POST", "/uploads/presign", { user: satici, json, status });
  await presign({ contentType: "image/svg+xml", sizeBytes: 10 }, 400);
  const up = await presign({ contentType: "image/png", sizeBytes: 10 });
  const put = (url, body) => fetch(url, { method: "PUT", headers: { "Content-Type": "image/png" }, body });
  assert.equal((await put(up.uploadUrl, "<script>")).status, 400);
  assert.equal((await put(up.uploadUrl, Buffer.from(PNG, "base64"))).status, 200);
  assert.equal((await put(up.uploadUrl, Buffer.from(PNG, "base64"))).status, 409);
  assert.equal((await put(`${t.base}/api/uploads/file/${satici.token}`, "x")).status, 403);
  assert.equal((await put(up.uploadUrl, Buffer.alloc(10_000_001))).status, 413);
  assert.equal((await fetch(up.publicUrl)).status, 200);
  assert.equal((await fetch(`${t.base}/media/..%2f..%2fetc/passwd`)).status, 404);
});

test("ilan, arama, konum ve favori", async () => {
  const id = await ilan();
  const far = await ilan({ title: "Kitaplık", location: { city: "Ankara", lat: 39.9, lng: 32.8 } });
  const list = async (q) => (await t.call("GET", `/listings?${q}`, { user: alici })).map((l) => l.id);
  assert.deepEqual(await list(""), [far, id]);
  assert.deepEqual(await list("search=BISIKLET"), [id]);
  assert.deepEqual(await list(`search=${encodeURIComponent("bisiklet az")}`), [id]);
  assert.deepEqual(await list(`city=${encodeURIComponent("İzmir")}&minPrice=1500&maxPrice=1501`), [id]);
  assert.deepEqual(await list("search=%25"), []);
  assert.deepEqual(await list("limit=1&skip=1"), [id]);

  const near = await t.call("GET", "/listings/nearby?lat=38.46&lng=27.23&radiusKm=5", { user: alici });
  assert.deepEqual(near.map((l) => l.id), [id]);
  assert.ok(near[0].distanceMeters > 800 && near[0].distanceMeters < 950);
  const pins = await t.call("GET", "/listings/map?lat=38.46&lng=27.22", { user: alici });
  assert.equal(pins[0].image, "https://cdn.example/a.jpg");

  await t.call("POST", `/listings/${id}/favorite`, { user: alici });
  await t.call("POST", `/listings/${id}/favorite`, { user: alici, status: 400 });
  const one = await t.call("GET", `/listings/${id}`, { user: alici });
  assert.deepEqual([one.isFavorited, one.favoriteCount, one.views, one.price], [true, 1, 1, 1500.5]);
  assert.match(one.createdAt, /Z$/);
  assert.equal((await t.call("GET", "/listings/my/favorites", { user: alici })).length, 1);
  await t.call("DELETE", `/listings/${id}/favorite`, { user: alici });

  await t.call("PUT", `/listings/${id}`, { user: alici, json: { price: 1 }, status: 403 });
  await t.call("PUT", `/listings/${id}`, { user: satici, json: { price: 900 } });
  await t.call("DELETE", `/listings/${far}`, { user: satici });
  await t.call("GET", `/listings/${far}`, { user: alici, status: 404 });
  assert.deepEqual(
    (await t.call("GET", "/listings/my/listings", { user: satici })).map((l) => l.price),
    [900]
  );
  await t.call("POST", "/listings", { user: satici, json: { title: "123" }, status: 422 });
});

test("mesaj anında ulaşır", async () => {
  const id = await ilan();
  const s = await live(satici);
  const sentAt = performance.now();
  await t.call("POST", "/messages", {
    user: alici,
    json: { listingId: id, receiverId: satici.id, text: "Merhaba 👋" },
  });
  const event = await s.until("message_new");
  assert.ok(performance.now() - sentAt < 300);
  assert.equal(event.message.text, "Merhaba 👋");
  await s.until("refresh_unread");

  assert.equal((await t.call("GET", "/messages/unread-count", { user: satici })).total, 1);
  const [chat] = await t.call("GET", "/messages/conversations", { user: satici });
  assert.deepEqual([chat.unreadCount, chat.otherUserId, chat.lastMessage], [1, alici.id, "Merhaba 👋"]);
  const a = await live(alici);
  const messages = await t.call("GET", `/messages/${id}/${alici.id}`, { user: satici });
  assert.equal(messages.length, 1);
  await a.until("message_read");
  assert.equal((await t.call("GET", "/messages/unread-count", { user: satici })).total, 0);

  await t.call("DELETE", `/messages/${messages[0].id}`, { user: satici, status: 403 });
  await t.call("DELETE", `/messages/${messages[0].id}`, { user: alici });
  await t.call("POST", "/messages", { user: alici, json: { listingId: id, receiverId: satici.id }, status: 400 });
  await t.call("DELETE", `/messages/conversations/${id}/${alici.id}`, { user: satici });
  assert.deepEqual(await t.call("GET", "/messages/conversations", { user: satici }), []);
});

test("satış ve değerlendirme akışı", async () => {
  const id = await ilan();
  const third = await t.signUp("ucuncu");
  const s = await live(satici);
  const ask = (user) => t.call("POST", `/listings/${id}/purchase-request`, { user });
  const both = await Promise.all([ask(alici), ask(alici)]);
  assert.equal(both[0].requestId, both[1].requestId);
  await s.until("seller_offer_new");
  await ask(third);
  assert.equal((await t.call("GET", "/purchases/seller/pending", { user: satici })).length, 2);
  await t.call("POST", `/purchases/${both[0].requestId}/confirm`, { user: alici, status: 403 });

  await t.call("POST", `/listings/${id}/initiate-sold-to`, {
    user: satici,
    json: { buyerId: alici.id },
    status: 400,
  });
  await t.call("POST", "/messages", { user: alici, json: { listingId: id, receiverId: satici.id, text: "ok" } });
  assert.equal((await t.call("GET", `/listings/${id}/message-partners`, { user: satici }))[0].userId, alici.id);
  const offer = await t.call("POST", `/listings/${id}/initiate-sold-to`, {
    user: satici,
    json: { buyerId: alici.id },
  });
  const [pending] = await t.call("GET", "/purchases/buyer/pending-confirmations", { user: alici });
  assert.equal(pending.id, offer.requestId);
  await t.call("POST", `/purchases/${offer.requestId}/buyer-confirm-sold`, { user: alici });
  await t.call("POST", `/purchases/${offer.requestId}/buyer-confirm-sold`, { user: alici, status: 400 });
  assert.equal((await t.call("GET", "/purchases/buyer/history", { user: alici })).length, 1);
  assert.equal((await t.call("GET", `/listings/${id}`, { user: alici })).status, "satıldı");
  await t.call("GET", `/listings/${id}`, { user: third, status: 404 });

  const rate = (json, status) => t.call("POST", "/ratings", { user: alici, json, status });
  assert.equal((await t.call("GET", `/listings/${id}/my-purchase`, { user: alici })).canRate, true);
  await rate({ userId: satici.id, listingId: id, rating: 9 }, 422);
  await rate({ userId: satici.id, listingId: id, rating: 4, comment: "iyi" });
  await rate({ userId: satici.id, listingId: id, rating: 5 }, 400);
  assert.deepEqual((await t.call("GET", `/users/${satici.id}`)).rating, { average: 4, count: 1 });
  const [rating] = await t.call("GET", `/ratings/${satici.id}`);
  await t.call("POST", `/ratings/${rating.id}/reply`, { user: satici, json: { text: "sağ ol" } });
  assert.equal((await t.call("GET", `/ratings/${satici.id}`))[0].replyText, "sağ ol");
});

test("soru, hikâye ve şikâyet", async () => {
  const id = await ilan();
  const s = await live(satici);
  const { id: qid } = await t.call("POST", "/questions", {
    user: alici,
    json: { listingId: id, text: "Pazarlık olur mu?\u0007" },
  });
  await s.until("question_new");
  await t.call("POST", `/questions/${qid}/answer`, { user: alici, json: { text: "x" }, status: 403 });
  await t.call("POST", `/questions/${qid}/answer`, { user: satici, json: { text: "Olur, çok az" } });
  const [q] = await t.call("GET", `/listings/${id}/questions`, { user: alici });
  assert.deepEqual([q.text, q.answerText, q.askerName], ["Pazarlık olur mu?", "Olur, çok az", "alici"]);
  await t.call("DELETE", `/questions/${qid}`, { user: satici });

  await t.call("POST", "/stories", { user: satici, json: { listingId: id, videoUrl: "https://x/v.mp4" } });
  assert.equal((await t.call("GET", "/stories", { user: alici }))[0].thumbUrl, "https://cdn.example/a.jpg");
  await t.db.run("UPDATE stories SET expires_at = '2020-01-01'");
  await require("../routes/stories").removeExpired();
  assert.equal((await t.db.one("SELECT COUNT(*) AS n FROM stories")).n, 0);
  await t.call("POST", "/reports", { user: alici, json: { listingId: id, reason: "Yanıltıcı bilgi" } });
  assert.equal((await t.call("GET", "/categories")).length, 9);
});

test("PayTR bildirimi imzayla doğrulanır ve bir kez işlenir", async () => {
  const id = await ilan();
  await t.db.run("INSERT INTO promotions SET ?", [
    {
      id: "a".repeat(24),
      listing_id: id,
      seller_id: satici.id,
      package_id: "boost_1h_category",
      scope: "category",
      status: "pending",
      merchant_oid: "promo1",
      amount_kurus: 9900,
    },
  ]);
  const hash = crypto.createHmac("sha256", "test-key").update("promo1test-saltsuccess9900").digest("base64");
  const form = { merchant_oid: "promo1", status: "success", total_amount: "9900", hash };
  await t.call("POST", "/payments/paytr/notify", { form: { ...form, hash: "sahte" }, status: 400 });
  assert.equal(await t.call("POST", "/payments/paytr/notify", { form }), "OK");
  const first = await t.db.one("SELECT ends_at FROM promotions");
  assert.equal(await t.call("POST", "/payments/paytr/notify", { form }), "OK");
  assert.deepEqual(await t.db.one("SELECT ends_at FROM promotions"), first);
  const [top] = await t.call("GET", "/listings", { user: alici });
  assert.deepEqual([top.id, top.isPromoted], [id, true]);
  await t.call("POST", "/payments/paytr/promo/confirm", {
    user: satici,
    json: { merchantOid: "promo1xx" },
    status: 403,
  });
  await t.call("POST", "/payments/paytr/token", {
    user: alici,
    json: { listingId: id, packageId: "boost_1h_category" },
    status: 403,
  });
});

test("web sayfaları", async () => {
  const get = (path) => fetch(`${t.base}${path}`);
  assert.match(await (await get("/")).text(), /<html/);
  assert.equal((await get("/auth/login")).status, 200);
  assert.equal((await get(`/listing/${"a".repeat(24)}`)).status, 200);
  assert.equal((await get("/chat/a/b")).status, 200);
  assert.equal((await get("/olmayan-sayfa")).status, 404);
  assert.match(await (await get("/payment/success")).text(), /elden-payment/);
  assert.deepEqual(await (await get("/.well-known/assetlinks.json")).json(), []);
  assert.equal((await t.call("GET", "/yok", { status: 404 })).detail, "Not Found");
});
