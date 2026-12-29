"use strict";

const { createApp } = require("./server/app");
const { settings } = require("./server/config");
const { migrate } = require("./server/db");
const { seedDemo } = require("./server/lib/demo");
const { startStoryCleanup } = require("./server/routes/stories");

async function main() {
  await migrate();
  // Örnek ilanlar eklenemezse site yine de açılsın.
  await seedDemo().catch((err) => console.error("Örnek ilanlar eklenemedi:", err));
  startStoryCleanup();
  createApp().listen(settings.port, () => {
    console.log(`Elden hazır: http://localhost:${settings.port}`);
  });
}

main().catch((err) => {
  console.error("Sunucu başlatılamadı:", err);
  process.exit(1);
});
