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
  await t.call("GET", "/auth/me", { user: alici, status: 401 });
  const login = { email: "alici@example.com", password: "yenisifre" };
  alici.token = (await t.call("POST", "/auth/login", { json: login })).token;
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
  assert.equal((await t.call("GET", "/yok", { status: 404 })).detail, "Bulunamadı");
});

test("üye olmadan gezilir, kişisel uçlar kapalı kalır", async () => {
  const id = await ilan({ title: 'Masa "meşe" <b>' });
  const list = await t.call("GET", "/listings");
  assert.ok(list.some((l) => l.id === id));
  const one = await t.call("GET", `/listings/${id}`);
  assert.deepEqual(one.location, { city: "İzmir", district: "Bornova" });
  assert.equal((await t.call("GET", `/listings/${id}`, { user: satici })).location.lat, 38.46);
  await t.call("GET", `/listings/${id}/questions`);
  await t.call("GET", "/stories");
  for (const url of ["/listings/my/listings", "/listings/my/favorites", `/listings/${id}/my-purchase`, "/purchases/seller/pending", "/listings/nearby?lat=1&lng=1"]) {
    await t.call("GET", url, { status: 401 });
  }
  await t.call("POST", `/listings/${id}/favorite`, { status: 401 });
  await t.call("POST", "/questions", { json: { listingId: id, text: "soru" }, status: 401 });
  const html = await (await fetch(`${t.base}/listing/${id}`)).text();
  assert.match(html, /og:title" content="Masa &#34;meşe&#34; &#60;b&#62; - 1.500,5 ₺ \| Elden"/);
  assert.equal(html.match(/<title/g).length, 1);
});

test("satıcı süzgeci, sıralama ve görüntülenme", async () => {
  const seller = await t.signUp("magaza");
  const ids = [];
  for (const price of [30, 10, 20]) {
    const { id } = await t.call("POST", "/listings", {
      user: seller,
      json: { title: "Vazo", description: "x", price, category: "Diğer", condition: "yeni" },
    });
    ids.push(id);
  }
  const prices = async (sort) =>
    (await t.call("GET", `/listings?seller=${seller.id}&sort=${sort}`)).map((l) => l.price);
  assert.deepEqual(await prices("new"), [20, 10, 30]);
  assert.deepEqual(await prices("price_asc"), [10, 20, 30]);
  assert.deepEqual(await prices("price_desc"), [30, 20, 10]);
  await t.call("GET", "/listings?sort=x", { status: 422 });
  assert.equal((await t.call("GET", `/listings/${ids[0]}`, { user: seller })).views, 0);
  assert.equal((await t.call("GET", `/listings/${ids[0]}`)).views, 1);
  // Bekleyen talep, ilan silinince kapanır.
  await t.call("POST", `/listings/${ids[0]}/purchase-request`, { user: alici });
  await t.call("DELETE", `/listings/${ids[0]}`, { user: seller });
  assert.deepEqual(await t.call("GET", "/purchases/seller/pending", { user: seller }), []);
});

test("kategori paketi yalnızca kendi kategorisinde üste çıkar", async () => {
  const id = await ilan();
  await t.db.run("DELETE FROM promotions");
  await t.db.run("INSERT INTO promotions SET ?", [
    {
      id: "b".repeat(24), listing_id: id, seller_id: satici.id, package_id: "boost_1h_category",
      scope: "category", status: "active", merchant_oid: "promo2", amount_kurus: 9900,
      ends_at: new Date(Date.now() + 60_000),
    },
  ]);
  const newer = await ilan();
  const first = async (q) => (await t.call("GET", `/listings${q}`))[0].id;
  assert.equal(await first(""), newer);
  assert.equal(await first(`?category=${encodeURIComponent("Spor & Outdoor")}`), id);
});

test("engelleme ve sohbet kuralları", async () => {
  const id = await ilan();
  const [a, b] = [await t.signUp("engelci"), await t.signUp("merakli")];
  const send = (from, to, status) =>
    t.call("POST", "/messages", { user: from, json: { listingId: id, receiverId: to.id, text: "selam" }, status });
  await send(a, b, 400);
  await send(a, satici);
  const info = () => t.call("GET", `/messages/${id}/${satici.id}/info`, { user: a });
  assert.deepEqual([(await info()).listingTitle, (await info()).isBlocked], ["Kırmızı Bisiklet", false]);

  await t.call("POST", `/users/${satici.id}/block`, { user: a });
  await t.call("POST", `/users/${a.id}/block`, { user: a, status: 400 });
  await send(a, satici, 403);
  await send(satici, a, 403);
  await t.call("POST", `/listings/${id}/purchase-request`, { user: a, status: 403 });
  assert.equal((await info()).isBlocked, true);
  assert.equal((await t.call("GET", `/users/${satici.id}`, { user: a })).isBlocked, true);
  assert.deepEqual((await t.call("GET", "/users/blocked", { user: a })).map((u) => u.id), [satici.id]);
  assert.ok(!(await t.call("GET", "/listings", { user: a })).some((l) => l.sellerId === satici.id));
  await t.call("DELETE", `/users/${satici.id}/block`, { user: a });

  // İlan kaldırılsa da yazışanlar sohbeti okuyabilir, başkası göremez.
  const s = await live(satici);
  const sent = await send(a, satici);
  await t.call("DELETE", `/listings/${id}`, { user: satici });
  assert.equal((await info()).listingStatus, "kaldırıldı");
  await t.call("GET", `/messages/${id}/${satici.id}/info`, { user: b, status: 404 });
  await t.call("DELETE", `/messages/${sent.id}`, { user: a });
  assert.equal((await s.until("message_deleted")).messageId, sent.id);
});

test("şifre değişince eski oturum kapanır, hesap silinince verisi gider", async () => {
  const user = await t.signUp("gidici");
  const login = (password, status) =>
    t.call("POST", "/auth/login", { json: { email: "gidici@example.com", password }, status });
  await t.call("POST", "/auth/change-password", {
    user, json: { currentPassword: "yanlis", newPassword: "yenisifre" }, status: 400,
  });
  const { token } = await t.call("POST", "/auth/change-password", {
    user, json: { currentPassword: "secret1", newPassword: "yenisifre" },
  });
  await t.call("GET", "/auth/me", { user, status: 401 });
  user.token = token;
  await t.call("GET", "/auth/me", { user });
  await login("secret1", 401);
  const { avatar } = await t.call("PUT", "/users/profile", {
    user, json: { avatar: `data:image/png;base64,${PNG}` },
  });
  await t.db.run("INSERT INTO ratings SET ?", [
    { id: "c".repeat(24), user_id: alici.id, reviewer_id: user.id, rating: 1 },
  ]);
  await t.db.run("UPDATE users SET rating_average = 1, rating_count = 1 WHERE id = ?", [alici.id]);
  await t.call("POST", "/auth/delete-account", { user, json: { password: "x" }, status: 400 });
  await t.call("POST", "/auth/delete-account", { user, json: { password: "yenisifre" } });
  await login("yenisifre", 401);
  assert.equal((await fetch(avatar)).status, 404);
  assert.deepEqual((await t.call("GET", `/users/${alici.id}`)).rating, { average: 0, count: 0 });
});

test("alışveriş yapmadan puan verilemez, şikâyeti yönetici sonuçlandırır", async () => {
  await t.call("POST", "/ratings", { user: alici, json: { userId: satici.id, rating: 1 }, status: 400 });
  const id = await ilan();
  const json = { listingId: id, reason: "Dolandırıcılık" };
  await t.call("POST", "/reports", { user: alici, json });
  await t.call("POST", "/reports", { user: alici, json, status: 400 });
  await t.call("GET", "/admin/reports", { status: 401 });
  await t.call("GET", "/admin/reports", { user: alici, status: 403 });
  const admin = await t.signUp("yonetici");
  assert.equal(admin.isAdmin, true);
  assert.equal(alici.isAdmin, false);
  const report = (await t.call("GET", "/admin/reports", { user: admin })).find((r) => r.listingId === id);
  assert.equal(report.reason, "Dolandırıcılık");
  await t.call("POST", `/admin/reports/${report.id}/resolve`, { user: admin, json: { action: "remove" } });
  await t.call("GET", `/listings/${id}`, { status: 404 });
  assert.ok(!(await t.call("GET", "/admin/reports", { user: admin })).some((r) => r.listingId === id));
});

test("eski veritabanına sütun eklenir", async () => {
  await t.db.run("ALTER TABLE users DROP COLUMN token_version");
  await require("../db").migrate();
  await t.call("GET", "/auth/me", { user: satici });
});

test("örnek ilanlar bir kez eklenir, yazışmaya kapalıdır ve tek seferde silinir", async () => {
  const uye = await t.signUp("ornekuye");
  const { seedDemo } = require("../lib/demo");
  await seedDemo();
  await seedDemo();
  const { user: admin, token } = await t.call("POST", "/auth/login", {
    json: { email: "yonetici@example.com", password: "secret1" },
  });
  const yonetici = { ...admin, token };
  assert.equal((await t.call("GET", "/admin/demo", { user: yonetici })).listings, 48);
  const [demo] = await t.call("GET", `/listings?search=${encodeURIComponent("Mor ukulele")}`);
  assert.equal(demo.isDemo, true);
  assert.match(demo.sellerName, /\(örnek\)$/);
  assert.match(demo.description, /^Örnek ilandır/);
  assert.equal((await fetch(demo.images[0])).headers.get("content-type"), "image/jpeg");
  const mesaj = { listingId: demo.id, receiverId: demo.sellerId, text: "Merhaba" };
  await t.call("POST", "/messages", { user: uye, json: mesaj, status: 403 });
  await t.call("POST", `/listings/${demo.id}/purchase-request`, { user: uye, status: 403 });
  await t.call("POST", "/questions", { user: uye, json: { listingId: demo.id, text: "Kaç yıllık?" }, status: 403 });
  await t.call("POST", "/auth/login", { json: { email: "ornek1@elden.invalid", password: "!" }, status: 401 });
  await t.call("DELETE", "/admin/demo", { user: uye, status: 403 });
  const gercek = await ilan();
  assert.equal((await t.call("GET", `/listings/${gercek}`)).isDemo, false);
  await t.call("DELETE", "/admin/demo", { user: yonetici });
  await seedDemo();
  assert.equal((await t.call("GET", "/admin/demo", { user: yonetici })).listings, 0);
  await t.call("GET", `/listings/${gercek}`);
});
