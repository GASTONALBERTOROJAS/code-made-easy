import { db } from "./src/db/index";
import { sql } from "drizzle-orm";
import fs from "fs";
import crypto from "crypto";

async function seed() {
  console.log("Seeding Internals Price Lists data...");

  // 1. Seed Market Indices
  console.log("Seeding Market Indices...");
  const indices = [
    { id: "copper_lme", name: "Copper LME Cash", rate: 1245.55, unit: "EUR/100kg", source: "LME" },
    { id: "eur_rmb", name: "Exchange Rate EUR/RMB", rate: 7.8364, unit: "EUR/RMB", source: "Oanda" },
    { id: "usd_eur", name: "Exchange Rate USD/EUR", rate: 0.85752, unit: "USD/EUR", source: "Oanda" },
  ];

  for (const idx of indices) {
    await db.execute(sql`
      INSERT INTO "03_entrega"."db_internals_market_indices" ("id", "name", "rate", "unit", "source", "updated_at")
      VALUES (${idx.id}, ${idx.name}, ${idx.rate}, ${idx.unit}, ${idx.source}, NOW())
      ON CONFLICT ("id") DO UPDATE SET "rate" = ${idx.rate}, "updated_at" = NOW();
    `);
  }

  // 2. Seed Tariffs
  console.log("Seeding Tariffs...");
  const tariffs = [
    { id: "tariff_cn_eu", origin: "CN", dest: "DEU/DNK", rate: 0.037, code: "8544.49", notes: "China to EU 3.7%" },
    { id: "tariff_cn_es", origin: "CN", dest: "ESP/PRT", rate: 0.037, code: "8544.49", notes: "China to EU 3.7%" },
    { id: "tariff_cn_tur", origin: "CN", dest: "TUR", rate: 0.247, code: "8544.49", notes: "China to Turkey 24.7%" },
    { id: "tariff_cn_apac", origin: "CN", dest: "APAC", rate: 0.0, code: "8544.49", notes: "China to APAC 0%" },
    { id: "tariff_cn_us", origin: "CN", dest: "US", rate: 0.25, code: "8544.49", notes: "China to US (Section 301) 25%" },
    { id: "tariff_pl_eu", origin: "PL", dest: "DEU/DNK", rate: 0.0, code: "8544.49", notes: "EU Intra 0%" },
    { id: "tariff_pl_es", origin: "PL", dest: "ESP/PRT", rate: 0.0, code: "8544.49", notes: "EU Intra 0%" },
    { id: "tariff_pl_tur", origin: "PL", dest: "TUR", rate: 0.06, code: "8544.49", notes: "Poland to Turkey 6%" },
    { id: "tariff_de_eu", origin: "DE", dest: "DEU/DNK", rate: 0.0, code: "8544.49", notes: "Germany Domestic 0%" },
    { id: "tariff_us_us", origin: "US", dest: "US", rate: 0.0, code: "8544.49", notes: "US Domestic 0%" },
  ];

  for (const t of tariffs) {
    await db.execute(sql`
      INSERT INTO "03_entrega"."db_internals_tariffs" ("id", "origin_country", "destination_region", "tariff_rate", "commodity_code", "notes")
      VALUES (${t.id}, ${t.origin}, ${t.dest}, ${t.rate}, ${t.code}, ${t.notes})
      ON CONFLICT ("id") DO UPDATE SET "tariff_rate" = ${t.rate};
    `);
  }

  // 3. Seed Pricelists & Items
  const jsonPath = "C:\\Users\\RojasG1\\.gemini\\antigravity-ide\\brain\\e7f53dbe-7787-4cea-a66f-afc6f67f25a0\\scratch\\extracted_pricelists.json";
  if (!fs.existsSync(jsonPath)) {
    console.error("JSON seed file not found:", jsonPath);
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
  console.log(`Loading ${data.length} pricelists...`);

  for (const pl of data) {
    const meta = pl.meta;
    const plId = `PL-2027-${meta.supplier_name.toUpperCase().replace(/\s+/g, "_")}`;

    await db.execute(sql`
      INSERT INTO "03_entrega"."db_internals_pricelists" 
        ("id", "supplier_name", "supplier_country", "category", "year", "round", "currency", "status", "is_awarded", "awarded_sow", "notes")
      VALUES 
        (${plId}, ${meta.supplier_name}, ${meta.supplier_country}, 'LV-Cables', 2027, ${meta.round}, ${meta.currency}, 'approved', ${meta.is_awarded}, ${meta.awarded_sow}, ${meta.notes})
      ON CONFLICT ("id") DO UPDATE SET 
        "round" = ${meta.round},
        "is_awarded" = ${meta.is_awarded},
        "awarded_sow" = ${meta.awarded_sow},
        "notes" = ${meta.notes};
    `);

    // Clean old items for idempotency
    await db.execute(sql`DELETE FROM "03_entrega"."db_internals_pricelist_items" WHERE "pricelist_id" = ${plId}`);

    for (const item of pl.items) {
      const itemId = crypto.randomUUID();
      await db.execute(sql`
        INSERT INTO "03_entrega"."db_internals_pricelist_items"
          ("id", "pricelist_id", "tower_model", "component_name", "sap_code", "nx_doc", "norm", "cu_content_kg", "hollow_price", "unit_price_exw")
        VALUES
          (${itemId}, ${plId}, ${item.tower_model}, ${item.component_name}, ${item.sap_code}, ${item.nx_doc}, ${item.norm}, ${item.cu_content_kg}, ${item.hollow_price}, ${item.unit_price_exw});
      `);
    }

    console.log(`Inserted ${pl.items.length} items for ${meta.supplier_name}`);
  }

  console.log("Seeding finished successfully!");
  process.exit(0);
}

seed().catch((e) => {
  console.error("Seeding failed:", e);
  process.exit(1);
});
