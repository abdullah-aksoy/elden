"use strict";

const { isAdmin } = require("./auth");
const { parseJson, rating } = require("./listings");

/** Herkese açık profil: e-posta ve telefon yalnızca hesabın sahibine döner. */
const publicUserOut = (user) => ({
  id: user.id,
  name: user.name,
  avatar: user.avatar,
  location: parseJson(user.location),
  rating: rating(user),
  createdAt: user.created_at,
});

const userOut = (user) => ({
  ...publicUserOut(user),
  email: user.email,
  phone: user.phone,
  isAdmin: isAdmin(user),
});

/** Puan ortalamasını kalan değerlendirmelerden yeniden hesaplar. */
async function refreshRating(tx, userId) {
  const stats = await tx.one(
    "SELECT ROUND(AVG(rating), 1) AS average, COUNT(*) AS count FROM ratings WHERE user_id = ?",
    [userId]
  );
  await tx.run("UPDATE users SET rating_average = ?, rating_count = ? WHERE id = ?", [
    Number(stats.average ?? 0),
    stats.count,
    userId,
  ]);
}

module.exports = { publicUserOut, userOut, refreshRating };
