"use strict";

const { createApp } = require("./server/app");
const { settings } = require("./server/config");
const { migrate } = require("./server/db");
const { startStoryCleanup } = require("./server/routes/stories");

async function main() {
  await migrate();
  startStoryCleanup();
  createApp().listen(settings.port, () => {
    console.log(`Elden hazır: http://localhost:${settings.port}`);
  });
}

main().catch((err) => {
  console.error("Sunucu başlatılamadı:", err);
  process.exit(1);
});
