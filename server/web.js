"use strict";

const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const { PROJECT_ROOT, settings } = require("./config");
const { db } = require("./db");
const { firstImage } = require("./lib/listings");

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

const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** WhatsApp gibi uygulamalar bağlantı önizlemesini sayfanın ilk halinden okur. */
async function listingPage(req, res, next) {
  const id = req.params.id.toLowerCase();
  const listing =
    /^[0-9a-f]{24}$/.test(id) &&
    (await db.one("SELECT title, description, price, images FROM listings WHERE id = ? AND status = 'aktif'", [id]));
  if (!listing) return next();
  const html = await fs.promises.readFile(path.join(WEB_DIR, "listing", "[id].html"), "utf8").catch(() => null);
  if (!html) return next();
  const title = escapeHtml(`${listing.title} - ${listing.price.toLocaleString("tr-TR")} ₺ | Elden`);
  const description = escapeHtml(listing.description.replace(/\s+/g, " ").slice(0, 200));
  const image = firstImage(listing.images);
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    `<meta property="og:type" content="product">`,
    `<meta property="og:site_name" content="Elden">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${settings.publicUrl}/listing/${id}">`,
    ...(image ? [`<meta property="og:image" content="${escapeHtml(image)}">`] : []),
    `<meta name="twitter:card" content="summary_large_image">`,
  ].join("");
  res.set("Cache-Control", "no-cache").type("html").send(
    html
      .replace(/<title[^>]*>[^<]*<\/title>/g, "")
      .replace(/<meta name="description"[^>]*>/, "")
      .replace("<head>", () => `<head>${tags}`)
  );
}

function webRouter() {
  const router = express.Router();
  const pages = dynamicPages();
  router.get("/listing/:id", listingPage);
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
