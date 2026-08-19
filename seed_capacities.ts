import { db } from "./src/db";
import { sql } from "drizzle-orm";
import openpyxl from "xlsx"; // not available, use raw DB

// =====================================================
// CONFIRMED MAPPING: Excel Name → DB towerManufacturer
// =====================================================
const CONFIRMED_MAPPING: Record<string, string> = {
  "SIAG":                                  "Siag",
  "KGW":                                   "KGW",
  "WELCON":                                "Welcon",
  "EMEK":                                  "Emek",
  "SMB Magdeburg":                         "SMB",
  "Eiffage":                               "Eiffage",
  "PUGLIESE":                              "Pugliese",
  "Haizea TecnoAranda":                    "Haizea Tec",
  "GP Baltic":                             "Baltic",
  "GRI Gesbey Bandirma":                   "Gesbey",
  "CIMTAS Gemlik":                         "Cimtas Ge",
  "CIMTAS Gölcük":                         "Cimtas Go",
  "ATES CELIK":                            "Ates Celik",
  "Marmen  \n(Trois-Rivières, Qc)":        "Marmen",
  "KENERTEC Indonesia":                    "Kenertec",
  "Dajin Offshore":                        "Dajin",
  "GRI Calviño Towers Argentina S.A.":    "GRI Calvino",
};

// Raw Excel data extracted from the CRÍTICOS sheet
// Format: [excelName, sectionsPerYear, maxTonnage, maxDiameterM, canWeldS355Plus,
//          thickness_h1500, thickness_h2000, thickness_h2500, thickness_h2700, thickness_h2970]
const EXCEL_DATA: Array<{
  excelName: string;
  sectionsPerYear: number | null;
  maxTonnageTon: number | null;
  maxDiameterM: number | null;
  canWeldS355Plus: boolean | null;
  maxThicknessH1500: number | null;
  maxThicknessH2000: number | null;
  maxThicknessH2500: number | null;
  maxThicknessH2700: number | null;
  maxThicknessH2970: number | null;
}> = [
  { excelName: "SIAG",                               sectionsPerYear: 250,  maxTonnageTon: 80,  maxDiameterM: 4.5,  canWeldS355Plus: null,  maxThicknessH1500: 80,  maxThicknessH2000: 80,  maxThicknessH2500: 80,  maxThicknessH2700: 80,  maxThicknessH2970: 80  },
  { excelName: "KGW",                                sectionsPerYear: 200,  maxTonnageTon: 80,  maxDiameterM: 4.3,  canWeldS355Plus: false, maxThicknessH1500: 60,  maxThicknessH2000: 58,  maxThicknessH2500: 56,  maxThicknessH2700: 55,  maxThicknessH2970: 50  },
  { excelName: "WELCON",                             sectionsPerYear: null, maxTonnageTon: 100, maxDiameterM: 6.5,  canWeldS355Plus: null,  maxThicknessH1500: 140, maxThicknessH2000: 140, maxThicknessH2500: 140, maxThicknessH2700: 140, maxThicknessH2970: 140 },
  { excelName: "EMEK",                               sectionsPerYear: 250,  maxTonnageTon: 90,  maxDiameterM: 5.0,  canWeldS355Plus: true,  maxThicknessH1500: 87,  maxThicknessH2000: 85,  maxThicknessH2500: 84,  maxThicknessH2700: 82,  maxThicknessH2970: 80  },
  { excelName: "SMB Magdeburg",                      sectionsPerYear: 400,  maxTonnageTon: 80,  maxDiameterM: 4.3,  canWeldS355Plus: null,  maxThicknessH1500: 120, maxThicknessH2000: 120, maxThicknessH2500: 120, maxThicknessH2700: 120, maxThicknessH2970: 120 },
  { excelName: "Eiffage",                            sectionsPerYear: null, maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: true,  maxThicknessH1500: 120, maxThicknessH2000: 110, maxThicknessH2500: null,maxThicknessH2700: null,maxThicknessH2970: null},
  { excelName: "PUGLIESE",                           sectionsPerYear: null, maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: null,  maxThicknessH1500: 108, maxThicknessH2000: 104, maxThicknessH2500: 100, maxThicknessH2700: 98,  maxThicknessH2970: 95  },
  { excelName: "Haizea TecnoAranda",                 sectionsPerYear: null, maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: null,  maxThicknessH1500: 91,  maxThicknessH2000: 90,  maxThicknessH2500: 88,  maxThicknessH2700: 86,  maxThicknessH2970: 83  },
  { excelName: "GP Baltic",                          sectionsPerYear: null, maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: null,  maxThicknessH1500: 138, maxThicknessH2000: 125, maxThicknessH2500: 120, maxThicknessH2700: 115, maxThicknessH2970: 110 },
  { excelName: "GRI Gesbey Bandirma",                sectionsPerYear: 1000, maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: null,  maxThicknessH1500: 87,  maxThicknessH2000: 76,  maxThicknessH2500: 74,  maxThicknessH2700: 72,  maxThicknessH2970: 70  },
  { excelName: "CIMTAS Gemlik",                      sectionsPerYear: 800,  maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: true,  maxThicknessH1500: 220, maxThicknessH2000: 185, maxThicknessH2500: 170, maxThicknessH2700: 160, maxThicknessH2970: 150 },
  { excelName: "CIMTAS Gölcük",                      sectionsPerYear: 600,  maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: true,  maxThicknessH1500: 125, maxThicknessH2000: 113, maxThicknessH2500: 110, maxThicknessH2700: 105, maxThicknessH2970: 100 },
  { excelName: "ATES CELIK",                         sectionsPerYear: null, maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: null,  maxThicknessH1500: 120, maxThicknessH2000: 113, maxThicknessH2500: 110, maxThicknessH2700: 108, maxThicknessH2970: 105 },
  { excelName: "Marmen  \n(Trois-Rivières, Qc)",     sectionsPerYear: 600,  maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: null,  maxThicknessH1500: 90,  maxThicknessH2000: 82,  maxThicknessH2500: 80,  maxThicknessH2700: 78,  maxThicknessH2970: 75  },
  { excelName: "KENERTEC Indonesia",                 sectionsPerYear: null, maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: null,  maxThicknessH1500: 99,  maxThicknessH2000: 91,  maxThicknessH2500: 85,  maxThicknessH2700: 82,  maxThicknessH2970: 78  },
  { excelName: "Dajin Offshore",                     sectionsPerYear: null, maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: null,  maxThicknessH1500: 80,  maxThicknessH2000: 76,  maxThicknessH2500: 73,  maxThicknessH2700: 70,  maxThicknessH2970: 67  },
  { excelName: "GRI Calviño Towers Argentina S.A.", sectionsPerYear: 600,  maxTonnageTon: null,maxDiameterM: null, canWeldS355Plus: null,  maxThicknessH1500: 64,  maxThicknessH2000: 64,  maxThicknessH2500: 64,  maxThicknessH2700: 64,  maxThicknessH2970: 64  },
];

async function run() {
  console.log("Step 1: Creating db_conversion_manufacturer_capacity table...");
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_manufacturer_capacity" (
      "id"                    TEXT PRIMARY KEY,
      "manufacturer_id"       TEXT NOT NULL,
      "sections_per_year"     INTEGER,
      "current_load"          INTEGER DEFAULT 0,
      "max_tonnage_ton"       INTEGER,
      "max_diameter_m"        REAL,
      "can_weld_s355_plus"    BOOLEAN,
      "max_thickness_h1500"   INTEGER,
      "max_thickness_h2000"   INTEGER,
      "max_thickness_h2500"   INTEGER,
      "max_thickness_h2700"   INTEGER,
      "max_thickness_h2970"   INTEGER,
      "notes"                 TEXT,
      "created_at"            TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      "updated_at"            TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    )
  `);
  console.log("Table created (or already exists).");

  console.log("\nStep 2: Seeding confirmed supplier capacities...");
  let inserted = 0;
  let skipped = 0;

  for (const row of EXCEL_DATA) {
    const dbName = CONFIRMED_MAPPING[row.excelName];
    if (!dbName) {
      skipped++;
      continue;
    }

    const id = crypto.randomUUID();
    await db.execute(sql`
      INSERT INTO "03_entrega"."db_conversion_manufacturer_capacity"
        ("id", "manufacturer_id", "sections_per_year", "current_load", 
         "max_tonnage_ton", "max_diameter_m", "can_weld_s355_plus",
         "max_thickness_h1500", "max_thickness_h2000", "max_thickness_h2500",
         "max_thickness_h2700", "max_thickness_h2970", "notes")
      VALUES (
        ${id}, ${dbName}, ${row.sectionsPerYear}, 0,
        ${row.maxTonnageTon}, ${row.maxDiameterM}, ${row.canWeldS355Plus},
        ${row.maxThicknessH1500}, ${row.maxThicknessH2000}, ${row.maxThicknessH2500},
        ${row.maxThicknessH2700}, ${row.maxThicknessH2970},
        ${'Imported from Supplier_Restrictions_Complete_45_Providers.xlsx'}
      )
      ON CONFLICT DO NOTHING
    `);
    console.log(`  ✓ ${dbName} (from: ${row.excelName.replace('\n',' ')})`);
    inserted++;
  }

  console.log(`\nDone. Inserted: ${inserted}, Skipped (no match): ${skipped}`);
  process.exit(0);
}

run().catch(e => { console.error("FATAL:", e); process.exit(1); });
