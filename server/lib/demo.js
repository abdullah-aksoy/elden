"use strict";

const { settings } = require("../config");
const { db } = require("../db");
const { newId } = require("./http");
const data = require("../demo/listings.json");

/**
 * Site boş görünmesin diye bir kez eklenen örnek satıcı ve ilanlar.
 * Hepsi `users.is_demo` ile işaretlidir: arayüzde "Örnek ilan" yazar, mesaj ve satın alma kapalıdır.
 * Bayrak kalıcıdır; yönetici silerse sonraki açılışta geri gelmezler.
 */
const FLAG = "demo_seeded";
const HOUR = 3_600_000;

async function seedDemo() {
  if (!settings.demoListings) return;
  await db.tx(async (tx) => {
    const { affectedRows } = await tx.run("INSERT IGNORE INTO app_flags (name) VALUES (?)", [FLAG]);
    if (!affectedRows) return;
    const sellers = data.users.map((user) => ({ ...user, id: newId() }));
    for (const [i, { id, name, city, district }] of sellers.entries()) {
      await tx.run("INSERT INTO users SET ?", [
        {
          id,
          email: `ornek${i + 1}@elden.invalid`,
          password: "!", // Geçerli bir özet değil: bu hesaplara giriş yapılamaz.
          name,
          location: JSON.stringify({ city, district }),
          is_demo: 1,
        },
      ]);
    }
    for (const [i, item] of data.listings.entries()) {
      const { id, city, district, lat, lng } = sellers[item.seller];
      const at = new Date(Date.now() - i * 3 * HOUR);
      await tx.run("INSERT INTO listings SET ?", [
        {
          id: newId(),
          seller_id: id,
          title: item.title,
          description:
            `Örnek ilandır, gerçek bir satış değildir.\n\n${item.text}\n\n` +
            `Fotoğraf: ${item.credit}, CC BY 2.0 (kırpıldı)\n${item.source}`,
          price: item.price,
          category: item.category,
          item_condition: item.condition,
          images: JSON.stringify([`${settings.publicUrl}/demo/${item.photo}`]),
          location: JSON.stringify({ city, district }),
          city,
          district,
          lat,
          lng,
          created_at: at,
          updated_at: at,
        },
      ]);
    }
  });
}

async function countDemo() {
  const row = await db.one(
    "SELECT COUNT(*) AS total FROM listings l JOIN users u ON u.id = l.seller_id WHERE u.is_demo = 1"
  );
  return row.total;
}

/** İlanlar, favoriler ve şikâyetler satıcıyla birlikte silinir. */
const removeDemo = () => db.run("DELETE FROM users WHERE is_demo = 1");

module.exports = { seedDemo, countDemo, removeDemo };
