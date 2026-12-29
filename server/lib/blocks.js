"use strict";

const { db } = require("../db");
const { HttpError } = require("./http");

/** İki kişiden biri diğerini engellediyse yazışma ve teklif kapanır. */
async function assertNotBlocked(userId, otherId) {
  const block = await db.one(
    `SELECT blocker_id FROM blocks
     WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)
     ORDER BY blocker_id = ? DESC LIMIT 1`,
    [userId, otherId, otherId, userId, userId]
  );
  if (!block) return;
  throw new HttpError(
    403,
    block.blocker_id === userId
      ? "Bu kullanıcıyı engellediniz. Devam etmek için engeli kaldırın."
      : "Bu kullanıcıyla iletişim kuramazsınız."
  );
}

async function hasBlocked(userId, otherId) {
  return Boolean(
    await db.one("SELECT 1 AS ok FROM blocks WHERE blocker_id = ? AND blocked_id = ?", [userId, otherId])
  );
}

module.exports = { assertNotBlocked, hasBlocked };
