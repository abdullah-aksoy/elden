"use strict";

const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const { PROJECT_ROOT } = require("./config");

/** Expo'nun ürettiği web arayüzü (npm run build:web). */
const WEB_DIR = path.join(PROJECT_ROOT, "web");

/** "/chat/[a]/[b].html" gibi dinamik sayfaları düzenli ifadeye çevirir. */
function dynamicPages() {
  if (!fs.existsSync(WEB_DIR)) return [];
  return fs
    .readdirSync(WEB_DIR, { recursive: true })
    .map((f) => f.split(path.sep).join("/"))
    .filter((f) => f.endsWith(".html") && f.includes("["))
    .map((file) => ({
      file: path.join(WEB_DIR, file),
      pattern: new RegExp(`^/${file.slice(0, -5).replace(/\[[^\]]+\]/g, "[^/]+")}/?$`),
    }));
}

function webRouter() {
  const router = express.Router();
  const pages = dynamicPages();
  router.use(
    express.static(WEB_DIR, {
      extensions: ["html"],
      setHeaders: (res, file) => {
        const hashed = file.includes(`${path.sep}_expo${path.sep}static${path.sep}`);
        res.set("Cache-Control", hashed ? "public, max-age=31536000, immutable" : "no-cache");
      },
    })
  );
  router.get("/*any", (req, res) => {
    const page = pages.find((p) => p.pattern.test(req.path));
    res.set("Cache-Control", "no-cache");
    if (page) return res.sendFile(page.file);
    res.status(404).sendFile(path.join(WEB_DIR, "+not-found.html"), (err) => {
      if (err && !res.headersSent) res.type("text/plain").send("Not Found");
    });
  });
  return router;
}

module.exports = { webRouter };
