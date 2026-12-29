"use strict";

const { Hub } = require("./realtime");

/** Kullanıcı başına açık canlı bağlantılar (birden çok sekme ya da cihaz olabilir). */
const byUser = new Map();

const hub = new Hub({
  onDrop(conn) {
    const conns = byUser.get(conn.meta.userId);
    conns?.delete(conn);
    if (!conns?.size) byUser.delete(conn.meta.userId);
  },
});

function connect(userId) {
  const conn = hub.connect({ userId });
  if (!byUser.has(userId)) byUser.set(userId, new Set());
  byUser.get(userId).add(conn);
  conn.send({ type: "hello" });
  return conn;
}

function notify(userIds, ...messages) {
  for (const id of new Set([userIds].flat())) {
    for (const conn of byUser.get(id) ?? []) for (const m of messages) conn.send(m);
  }
}

module.exports = { hub, connect, notify };
