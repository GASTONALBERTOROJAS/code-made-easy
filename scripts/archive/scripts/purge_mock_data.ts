import { db } from "../src/db/index";
import { dbInternalsPricelists, dbInternalsPricelistItems, dbInternalsTowerBomItems } from "../src/db/migrations/schema";
import { sql } from "drizzle-orm";

async function main() {
  console.log("Purging all legacy seed and mock data from Internals...");

  // 1. Delete mock pricelist items
  const resItems = await db.execute(sql`
    DELETE FROM "03_entrega".db_internals_pricelist_items
    WHERE NOT (id LIKE 'ITEM-PL-%');
  `);
  console.log("Deleted mock pricelist items:", resItems.rowCount);

  // 2. Delete mock pricelists
  const resPl = await db.execute(sql`
    DELETE FROM "03_entrega".db_internals_pricelists
    WHERE id IN ('PL-2024-IDTECHNIK-01', 'PL-2026-LYNXEO', 'PL-2026-PRYSMIAN', 'PL-2026-FAR_EAST', 'PL-2027-LYNXEO-01', 'PL-2027-PRYSMIAN-01', 'PL-2026-ZERBST', 'PL-2027-ZERBST-01', 'PL-2027-ZERBST-4357');
  `);
  console.log("Deleted mock pricelists:", resPl.rowCount);

  // 3. Delete mock BOM items
  const resBom = await db.execute(sql`
    DELETE FROM "03_entrega".db_internals_tower_bom_items
    WHERE id LIKE 'BOM-LV-%' OR id LIKE 'BOM-MV-%' OR id LIKE 'BOM-BOLT-%' OR id LIKE 'BOM-CLAMP-%';
  `);
  console.log("Deleted mock BOM items:", resBom.rowCount);

  console.log("Purge complete! Only clean 2026/2027 Turmübersicht master data remains.");
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
