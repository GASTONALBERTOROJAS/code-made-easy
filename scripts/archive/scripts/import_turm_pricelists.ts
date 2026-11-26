import { db } from "../src/db/index";
import {
  dbInternalsPricelists,
  dbInternalsPricelistItems,
  dbInternalsSuppliers,
  dbMasterSchedule03Entrega,
  dbInternalsTowerBomItems,
} from "../src/db/migrations/schema";
import { sql, eq } from "drizzle-orm";
import * as fs from "fs";
import { randomUUID } from "crypto";

interface ColumnDef {
  col_idx: number;
  col_letter: string;
  raw_commodity: string;
  category: string;
  supplier_name: string;
  raw_supplier: string;
  site: string;
  incoterm: string;
  platform: string;
  year: number;
  comments: string;
}

interface TowerDef {
  row_idx: number;
  name: string;
  tower_model: string;
  height: string;
  nacelle: string;
  trafo: string;
  platform: string;
  frequency: string;
  climate: string;
  sections: string;
  prices: Record<string, number>;
}

interface ParsedPayload {
  columns: ColumnDef[];
  towers: TowerDef[];
}

function normalizeMsName(s: string): string {
  return s
    .toLowerCase()
    .replace(/\biec\s*s\b/g, "iecs")
    .replace(/\biecs\b/g, "iecs")
    .replace(/\b50hz\b/g, "50hz")
    .replace(/\b60hz\b/g, "60hz")
    .replace(/\s+n\s+/g, " ")
    .replace(/[\s\-_/()]+/g, "")
    .trim();
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function main() {
  console.log("Starting Tower Internals Pricelist Migration to VEGA ERP...");

  const raw = fs.readFileSync("scratch/turm_parsed_payload.json", "utf-8");
  const payload: ParsedPayload = JSON.parse(raw);
  console.log(`Loaded payload with ${payload.columns.length} columns and ${payload.towers.length} towers.`);

  // 1. Fetch Master Schedule towers
  const msRows = await db
    .select({
      fullTower: dbMasterSchedule03Entrega.fullTower,
    })
    .from(dbMasterSchedule03Entrega)
    .where(sql`${dbMasterSchedule03Entrega.fullTower} IS NOT NULL`);

  const msLookup = new Map<string, string>(); // normalized -> original MS fullTower
  for (const r of msRows) {
    if (r.fullTower && r.fullTower.trim()) {
      const orig = r.fullTower.trim();
      const norm = normalizeMsName(orig);
      if (!msLookup.has(norm)) {
        msLookup.set(norm, orig);
      }
    }
  }
  console.log(`Master Schedule lookup populated with ${msLookup.size} distinct tower names.`);

  // 2. Fetch existing suppliers in ERP
  const existingSuppliers = await db.select().from(dbInternalsSuppliers);
  const supplierMap = new Map<string, string>(); // name lower -> supplier id
  for (const s of existingSuppliers) {
    if (s.name) {
      supplierMap.set(s.name.trim().toLowerCase(), s.id);
    }
  }

  // 3. Process Columns and create / update Pricelist Headers
  const columnPricelistMap = new Map<string, string>(); // col_letter -> pricelist_id
  let headersCreated = 0;
  let suppliersCreated = 0;

  for (const col of payload.columns) {
    // Check or auto-create supplier
    let supId = supplierMap.get(col.supplier_name.toLowerCase());
    if (!supId) {
      supId = `SUP-${slugify(col.supplier_name)}`;
      try {
        await db.insert(dbInternalsSuppliers).values({
          id: supId,
          name: col.supplier_name,
          country: col.site || "EU",
          status: "active",
          tier: "Tier 1",
          categories: JSON.stringify([col.category]),
        }).onConflictDoNothing();
        supplierMap.set(col.supplier_name.toLowerCase(), supId);
        suppliersCreated++;
      } catch (e) {
        // ignore conflict
      }
    }

    // Determine deterministic header ID
    const headerId = `PL-${col.year}-${slugify(col.supplier_name)}-${slugify(col.category)}-${col.incoterm}-${slugify(col.site || "site")}-${col.col_letter}`;
    columnPricelistMap.set(col.col_letter, headerId);

    // Upsert Header
    try {
      await db.insert(dbInternalsPricelists).values({
        id: headerId,
        supplierId: supId,
        supplierName: col.supplier_name,
        supplierCountry: col.site || "EU",
        category: col.category,
        year: col.year,
        round: "Final / Awarded",
        currency: "EUR",
        status: "active",
        isAwarded: false,
        notes: col.comments || col.raw_supplier,
        manufacturingSite: col.site,
        incoterm: col.incoterm,
        platform: col.platform,
      }).onConflictDoUpdate({
        target: dbInternalsPricelists.id,
        set: {
          category: col.category,
          manufacturingSite: col.site,
          incoterm: col.incoterm,
          platform: col.platform,
          notes: col.comments || col.raw_supplier,
          updatedAt: new Date(),
        },
      });
      headersCreated++;
    } catch (err) {
      console.error(`Error upserting pricelist ${headerId}:`, err);
    }
  }

  console.log(`Processed ${headersCreated} pricelist headers (${suppliersCreated} new suppliers created).`);

  // 4. Resolve Master Schedule canonical tower names & insert price items
  let totalItemsInserted = 0;
  let towersLinkedToMs = 0;
  let towersInReserve = 0;

  // Track towers for BOM master auto-registration
  const bomTowersRegistered = new Set<string>();

  // Batch insert items in chunks of 200 for maximum performance
  const itemValuesToInsert: Array<{
    id: string;
    pricelistId: string;
    towerModel: string;
    fullTowerName: string;
    componentName: string;
    norm: string;
    hollowPrice: number;
    fcaPrice?: number | null;
    salesPriceDapGermany?: number | null;
    salesPriceDapSpain?: number | null;
    salesPriceDapTurkey?: number | null;
    salesPriceDapChina?: number | null;
    manufacturingSite?: string | null;
    incoterm?: string | null;
    platform?: string | null;
    comments?: string | null;
    quantity: number;
  }> = [];

  for (const tower of payload.towers) {
    // Resolve Canonical Full Name with Master Schedule
    const normName = normalizeMsName(tower.name);
    let canonicalFullName = tower.name;

    if (msLookup.has(normName)) {
      canonicalFullName = msLookup.get(normName)!;
      towersLinkedToMs++;
    } else {
      // Also try without (N20), (N21), AT
      const stripped = normName.replace(/(n20|n21|n23|at)/g, "");
      let foundFuzzy: string | null = null;
      for (const [msNorm, msOrig] of msLookup.entries()) {
        if (msNorm.replace(/(n20|n21|n23|at)/g, "") === stripped) {
          foundFuzzy = msOrig;
          break;
        }
      }
      if (foundFuzzy) {
        canonicalFullName = foundFuzzy;
        towersLinkedToMs++;
      } else {
        towersInReserve++;
      }
    }

    // Auto-register in BOM master if not present
    if (!bomTowersRegistered.has(tower.tower_model)) {
      bomTowersRegistered.add(tower.tower_model);
      try {
        const heightNum = parseFloat(tower.height) || 0;
        const secNum = parseInt(tower.sections, 10) || 4;
        await db.insert(dbInternalsTowerBomItems).values({
          id: `BOM-${slugify(tower.tower_model)}-MASTER`,
          towerModel: tower.tower_model,
          towerModelNormalized: tower.tower_model.replace(/\s*\([^)]*\)/g, "").trim(),
          fullTowerName: canonicalFullName,
          category: "Tower Master Definition",
          componentName: `Tower Structure ${tower.tower_model}`,
          norm: tower.name.includes("IEC") ? "IEC" : "Universal",
          quantity: secNum,
          lengthM: heightNum,
          platform: tower.platform || "Delta 4000",
          comments: `Imported from Turmübersicht Master (Nacelle: ${tower.nacelle}, Trafo: ${tower.trafo}, Climate: ${tower.climate})`,
        }).onConflictDoNothing();
      } catch (e) {
        // ignore conflict
      }
    }

    // Iterate prices for this tower
    for (const [colLetter, price] of Object.entries(tower.prices)) {
      const plId = columnPricelistMap.get(colLetter);
      if (!plId) continue;

      const colDef = payload.columns.find(c => c.col_letter === colLetter);
      if (!colDef) continue;

      const itemId = `ITEM-${plId}-${slugify(tower.tower_model)}-R${tower.row_idx}`;
      
      itemValuesToInsert.push({
        id: itemId,
        pricelistId: plId,
        towerModel: tower.tower_model,
        fullTowerName: canonicalFullName,
        componentName: colDef.category,
        norm: tower.name.includes("IEC") ? "IEC" : "Universal",
        hollowPrice: price,
        fcaPrice: colDef.incoterm === "FCA" ? price : null,
        salesPriceDapGermany: colDef.incoterm === "DAP" && (colDef.site.includes("DE") || colDef.site.includes("Germany")) ? price : (colDef.incoterm === "DAP" ? price : null),
        salesPriceDapSpain: colDef.incoterm === "DAP" && colDef.site.includes("ES") ? price : null,
        salesPriceDapTurkey: colDef.incoterm === "DAP" && colDef.site.includes("TR") ? price : null,
        salesPriceDapChina: colDef.incoterm === "DAP" && colDef.site.includes("CN") ? price : null,
        manufacturingSite: colDef.site,
        incoterm: colDef.incoterm,
        platform: colDef.platform,
        comments: colDef.comments,
        quantity: 1,
      });
    }
  }

  console.log(`Prepared ${itemValuesToInsert.length} price line items across ${payload.towers.length} towers.`);
  console.log(` - Linked directly to Master Schedule active projects: ${towersLinkedToMs}`);
  console.log(` - Prepared in catalog reserve for future projects: ${towersInReserve}`);

  // Insert items in chunks
  const CHUNK_SIZE = 250;
  for (let i = 0; i < itemValuesToInsert.length; i += CHUNK_SIZE) {
    const chunk = itemValuesToInsert.slice(i, i + CHUNK_SIZE);
    await db.insert(dbInternalsPricelistItems).values(chunk).onConflictDoNothing();
    totalItemsInserted += chunk.length;
    if (i % 2500 === 0 && i > 0) {
      console.log(`Inserted ${i} / ${itemValuesToInsert.length} items...`);
    }
  }

  console.log(`\n======================================================`);
  console.log(`MIGRATION COMPLETED SUCCESSFULLY!`);
  console.log(`======================================================`);
  console.log(`Pricelist Headers: ${headersCreated}`);
  console.log(`Total Price Items: ${totalItemsInserted}`);
  console.log(`Active Tower Models registered in BOM: ${bomTowersRegistered.size}`);
  
  process.exit(0);
}

main().catch(err => {
  console.error("Migration failed:", err);
  process.exit(1);
});

