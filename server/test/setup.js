"use strict";

/** Testler gerçek bir MySQL/MariaDB ister. Veritabanının içi her çalıştırmada silinir. */
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const dbName = process.env.TEST_DB_NAME ?? "elden_test";
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "elden-test-"));

async function startTestServer() {
  if (!dbName.endsWith("_test")) throw new Error("Test veritabanının adı _test ile bitmeli");
  const server = http.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  Object.assign(process.env, {
    SECRET_KEY: "yalnizca-testte-kullanilan-anahtar-0123456789",
    APP_PUBLIC_URL: base,
    UPLOAD_DIR: uploadDir,
    DB_HOST: process.env.TEST_DB_HOST ?? "127.0.0.1",
    DB_USER: process.env.TEST_DB_USER ?? "t",
    DB_PASSWORD: process.env.TEST_DB_PASSWORD ?? "devpass",
    DB_NAME: dbName,
    SMTP_HOST: "",
    ADMIN_EMAILS: "yonetici@example.com",
    PAYTR_MERCHANT_ID: "1",
    PAYTR_MERCHANT_KEY: "test-key",
    PAYTR_MERCHANT_SALT: "test-salt",
    PAYTR_TEST_MODE: "0",
  });
  const { db, migrate } = require("../db");
  await db.tx(async (tx) => {
    await tx.run("SET FOREIGN_KEY_CHECKS = 0");
    for (const row of await tx.all("SHOW TABLES")) {
      await tx.run("DROP TABLE ??", [Object.values(row)[0]]);
    }
    await tx.run("SET FOREIGN_KEY_CHECKS = 1");
  });
  await migrate();
  await migrate(); // Her açılışta çalışır, tekrar edilebilir olmalı.
  server.on("request", require("../app").createApp());

  let ip = 1;
  const call = async (method, url, { user, json, form, status = 200 } = {}) => {
    const headers = { "X-Forwarded-For": `10.0.0.${(ip = (ip % 250) + 1)}` };
    if (user) headers.Authorization = `Bearer ${user.token}`;
    if (json) headers["Content-Type"] = "application/json";
    const res = await fetch(`${base}/api${url}`, {
      method,
      headers,
      body: json ? JSON.stringify(json) : form ? new URLSearchParams(form) : undefined,
    });
    const text = await res.text();
    if (res.status !== status) {
      throw new Error(`${method} ${url}: beklenen ${status}, gelen ${res.status} ${text}`);
    }
    return /json/.test(res.headers.get("content-type")) ? JSON.parse(text) : text;
  };
  const signUp = async (name) => {
    const { token, user } = await call("POST", "/auth/register", {
      json: { email: `${name}@Example.com`, password: "secret1", name, phone: "555" },
    });
    return { ...user, token };
  };
  const stop = async () => {
    server.close();
    server.closeAllConnections();
    await db.close();
    fs.rmSync(uploadDir, { recursive: true, force: true });
  };
  return { base, call, signUp, stop, db, uploadDir };
}

module.exports = { startTestServer };
