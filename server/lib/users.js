"use strict";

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

const userOut = (user) => ({ ...publicUserOut(user), email: user.email, phone: user.phone });

module.exports = { publicUserOut, userOut };
