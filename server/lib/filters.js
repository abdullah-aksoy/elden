"use strict";

const { checkId } = require("./http");

const escapeLike = (value) => value.replace(/[\\%_]/g, "\\$&");
const COLUMNS = {
  category: "l.category",
  condition: "l.item_condition",
  city: "l.city",
  district: "l.district",
};

/** İlan listesi, harita ve kayıtlı arama aynı süzgeçleri kullanır. */
function readFilters(input) {
  const filters = {
    search: input.str("search", { max: 200 }),
    minPrice: input.num("minPrice"),
    maxPrice: input.num("maxPrice"),
  };
  for (const name of Object.keys(COLUMNS)) filters[name] = input.str(name, { max: 120 });
  return filters;
}

/** Her aranan kelime başlıkta ya da açıklamada geçmeli. */
function filterSql(filters) {
  const where = [];
  const params = [];
  const add = (sql, ...values) => {
    where.push(sql);
    params.push(...values);
  };
  for (const [name, column] of Object.entries(COLUMNS)) {
    if (filters[name]) add(`${column} = ?`, filters[name]);
  }
  if (filters.minPrice != null) add("l.price >= ?", filters.minPrice);
  if (filters.maxPrice != null) add("l.price <= ?", filters.maxPrice);
  const words = (filters.search ?? "").split(/\s+/).filter(Boolean).slice(0, 8);
  const like = words.map((w) => `%${escapeLike(w)}%`);
  for (const w of like) {
    add(
      "(l.title COLLATE utf8mb4_unicode_ci LIKE ? OR l.description COLLATE utf8mb4_unicode_ci LIKE ?)",
      w,
      w
    );
  }
  return { where, params, add, like };
}

/** Herkese açık listelerin koşulu: satıştaki ilanlar, bakan kişinin engellediği satıcılar hariç. */
function visibleSql(filters, user, seller) {
  const sql = filterSql(filters);
  sql.add("l.status = 'aktif'");
  if (seller) sql.add("l.seller_id = ?", checkId(seller));
  else if (user) {
    sql.add("NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = ? AND b.blocked_id = l.seller_id)", user.id);
  }
  return sql;
}

/** Başlıkta geçen aranan kelime sayısı; parametreleri `like` listesidir. */
const titleHits = (like) => like.map(() => "(l.title COLLATE utf8mb4_unicode_ci LIKE ?)").join(" + ");

module.exports = { escapeLike, filterSql, readFilters, titleHits, visibleSql };
