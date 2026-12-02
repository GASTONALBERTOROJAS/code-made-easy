import fs from "fs";
import path from "path";
import "dotenv/config";
import { db } from "../src/db";
import {
  dbTowerEngineeringMaster,
  dbTowerEngineeringSections,
  dbTowerEngineeringFlanges,
  dbTowerEngineeringShells,
  dbTowerModels,
  type TowerEngineeringExtraMetadata,
} from "../src/db/migrations/schema";
import { sql } from "drizzle-orm";

interface ExtractedSection {
  section_number: number;
  section_label: string;
  length_m?: number | null;
  weight_net_t?: number | null;
  weight_with_tol_t?: number | null;
  painting_weight_t?: number | null;
  internals_weight_t?: number | null;
  total_weight_t?: number | null;
  surface_m2?: number | null;
  max_outer_diameter_mm?: number | null;
  min_outer_diameter_mm?: number | null;
  max_thickness_mm?: number | null;
  plates_count?: number | null;
}

interface ExtractedFlange {
  flange_index: number;
  flange_name: string;
  bolt_count?: number | null;
  bolt_size?: string | null;
  bolt_circle_diameter_mm?: number | null;
  flange_height_mm?: number | null;
  flange_width_mm?: number | null;
  outer_diameter_mm?: number | null;
  middle_diameter_mm?: number | null;
  weight_gross_kg?: number | null;
  weight_net_kg?: number | null;
  steel_grade?: string | null;
  drawing_number?: string | null;
}

interface ExtractedShell {
  ring_order: number;
  section_number?: number | null;
  item_label: string;
  item_type: string;
  height_mm?: number | null;
  thickness_mm?: number | null;
  thickness_top_tol_mm?: number | null;
  thickness_bot_tol_mm?: number | null;
  middle_diameter_mm?: number | null;
  outer_diameter_mm?: number | null;
  elevation_top_mm?: number | null;
  steel_grade?: string | null;
  surface_m2?: number | null;
  welding_length_m?: number | null;
  weight_kg?: number | null;
  weight_net_kg?: number | null;
}

interface ExtractedTowerRecord {
  id: string;
  tower_code: string;
  folder_name: string;
  tower_family: string;
  design_norm: string;
  platform?: string | null;
  turbine_models?: string | null;
  drawing_number?: string | null;
  drawing_revision?: string | null;
  status_code: string;
  status_label: string;
  maturity_stage: string;
  source_type: string;
  source_file?: string | null;
  companion_file?: string | null;
  document_date?: string | null;
  sections_count?: number | null;
  hub_height_m?: number | null;
  tip_height_m?: number | null;
  tower_total_length_m?: number | null;
  max_outer_diameter_m?: number | null;
  top_outer_diameter_m?: number | null;
  bottom_outer_diameter_m?: number | null;
  max_section_length_m?: number | null;
  max_section_length_top_m?: number | null;
  max_section_length_mid_bot_m?: number | null;
  max_section_weight_t?: number | null;
  max_plate_thickness_mm?: number | null;
  min_plate_thickness_mm?: number | null;
  steel_weight_net_t?: number | null;
  steel_weight_with_tol_t?: number | null;
  flanges_weight_kg?: number | null;
  flanges_weight_gross_kg?: number | null;
  painting_weight_t?: number | null;
  internals_weight_t?: number | null;
  total_weight_with_int_tol_t?: number | null;
  total_surface_m2?: number | null;
  total_welding_length_m?: number | null;
  steel_grades?: string | null;
  notch_class?: string | null;
  eigenfrequency_elastic_hz?: number | null;
  eigenfrequency_rigid_hz?: number | null;
  damper_2_ef?: string | null;
  rna_mass_kg?: number | null;
  anchor_cage_drawing?: string | null;
  loads_note?: string | null;
  plates_count?: number | null;
  flanges_count?: number | null;
  extra_metadata?: TowerEngineeringExtraMetadata | null;
  sections: ExtractedSection[];
  flanges: ExtractedFlange[];
  shells: ExtractedShell[];
}

interface ExtractedPayload {
  generated_at: string;
  source_root: string;
  folders_scanned: number;
  records_count: number;
  records: ExtractedTowerRecord[];
}

async function ensureTables(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_tower_engineering_master" (
      "id" text PRIMARY KEY NOT NULL,
      "tower_code" text NOT NULL,
      "folder_name" text NOT NULL,
      "tower_family" text NOT NULL,
      "design_norm" text NOT NULL DEFAULT 'IEC',
      "platform" text,
      "turbine_models" text,
      "drawing_number" text,
      "drawing_revision" text,
      "status_code" text NOT NULL,
      "status_label" text NOT NULL,
      "maturity_stage" text NOT NULL,
      "source_type" text NOT NULL,
      "source_file" text,
      "companion_file" text,
      "document_date" text,
      "sections_count" integer,
      "hub_height_m" real,
      "tip_height_m" real,
      "tower_total_length_m" real,
      "max_outer_diameter_m" real,
      "top_outer_diameter_m" real,
      "bottom_outer_diameter_m" real,
      "max_section_length_m" real,
      "max_section_length_top_m" real,
      "max_section_length_mid_bot_m" real,
      "max_section_weight_t" real,
      "max_plate_thickness_mm" real,
      "min_plate_thickness_mm" real,
      "steel_weight_net_t" real,
      "steel_weight_with_tol_t" real,
      "flanges_weight_kg" real,
      "flanges_weight_gross_kg" real,
      "painting_weight_t" real,
      "internals_weight_t" real,
      "total_weight_with_int_tol_t" real,
      "total_surface_m2" real,
      "total_welding_length_m" real,
      "steel_grades" text,
      "notch_class" text,
      "eigenfrequency_elastic_hz" real,
      "eigenfrequency_rigid_hz" real,
      "damper_2_ef" text,
      "rna_mass_kg" real,
      "anchor_cage_drawing" text,
      "loads_note" text,
      "plates_count" integer DEFAULT 0,
      "flanges_count" integer DEFAULT 0,
      "extra_metadata" jsonb,
      "extracted_at" timestamp with time zone DEFAULT now()
    )
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_tower_engineering_sections" (
      "id" text PRIMARY KEY NOT NULL,
      "tower_master_id" text NOT NULL REFERENCES "03_entrega"."db_tower_engineering_master"("id") ON DELETE CASCADE,
      "section_number" integer NOT NULL,
      "section_label" text NOT NULL,
      "length_m" real,
      "weight_net_t" real,
      "weight_with_tol_t" real,
      "painting_weight_t" real,
      "internals_weight_t" real,
      "total_weight_t" real,
      "surface_m2" real,
      "max_outer_diameter_mm" real,
      "min_outer_diameter_mm" real,
      "max_thickness_mm" real,
      "plates_count" integer DEFAULT 0
    )
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_tower_engineering_flanges" (
      "id" text PRIMARY KEY NOT NULL,
      "tower_master_id" text NOT NULL REFERENCES "03_entrega"."db_tower_engineering_master"("id") ON DELETE CASCADE,
      "flange_index" integer NOT NULL,
      "flange_name" text NOT NULL,
      "bolt_count" integer,
      "bolt_size" text,
      "bolt_circle_diameter_mm" real,
      "flange_height_mm" real,
      "flange_width_mm" real,
      "outer_diameter_mm" real,
      "middle_diameter_mm" real,
      "weight_gross_kg" real,
      "weight_net_kg" real,
      "steel_grade" text,
      "drawing_number" text
    )
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_tower_engineering_shells" (
      "id" text PRIMARY KEY NOT NULL,
      "tower_master_id" text NOT NULL REFERENCES "03_entrega"."db_tower_engineering_master"("id") ON DELETE CASCADE,
      "ring_order" integer NOT NULL,
      "section_number" integer,
      "item_label" text NOT NULL,
      "item_type" text NOT NULL,
      "height_mm" real,
      "thickness_mm" real,
      "thickness_top_tol_mm" real,
      "thickness_bot_tol_mm" real,
      "middle_diameter_mm" real,
      "outer_diameter_mm" real,
      "elevation_top_mm" real,
      "steel_grade" text,
      "surface_m2" real,
      "welding_length_m" real,
      "weight_kg" real,
      "weight_net_kg" real
    )
  `);
}

async function main(): Promise<void> {
  const jsonPath =
    process.argv[2] ||
    path.resolve("mtf_towers_extracted.json");

  if (!fs.existsSync(jsonPath)) {
    throw new Error(`Extracted JSON file not found: ${jsonPath}`);
  }

  const payload = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as ExtractedPayload;
  console.log(`[MTF Loader] Ensuring tables in PostgreSQL (03_entrega)...`);
  await ensureTables();

  console.log(`[MTF Loader] Loading ${payload.records.length} tower engineering records...`);

  // Idempotent full refresh of the MTF engineering catalog
  await db.delete(dbTowerEngineeringShells);
  await db.delete(dbTowerEngineeringFlanges);
  await db.delete(dbTowerEngineeringSections);
  await db.delete(dbTowerEngineeringMaster);

  const nowIso = new Date().toISOString();

  // Deduplicate by id just in case folder aliases collided
  const uniqueMap = new Map<string, ExtractedTowerRecord>();
  for (const rec of payload.records) {
    const existing = uniqueMap.get(rec.id);
    if (!existing || (rec.shells.length > existing.shells.length)) {
      uniqueMap.set(rec.id, rec);
    }
  }
  const records = Array.from(uniqueMap.values());

  // Batch insert master rows
  const BATCH = 50;
  for (let i = 0; i < records.length; i += BATCH) {
    const chunk = records.slice(i, i + BATCH);
    await db.insert(dbTowerEngineeringMaster).values(
      chunk.map((r) => ({
        id: r.id,
        towerCode: r.tower_code,
        folderName: r.folder_name,
        towerFamily: r.tower_family,
        designNorm: r.design_norm,
        platform: r.platform ?? null,
        turbineModels: r.turbine_models ?? null,
        drawingNumber: r.drawing_number ?? null,
        drawingRevision: r.drawing_revision ?? null,
        statusCode: r.status_code,
        statusLabel: r.status_label,
        maturityStage: r.maturity_stage,
        sourceType: r.source_type,
        sourceFile: r.source_file ?? null,
        companionFile: r.companion_file ?? null,
        documentDate: r.document_date ?? null,
        sectionsCount: r.sections_count ?? null,
        hubHeightM: r.hub_height_m ?? null,
        tipHeightM: r.tip_height_m ?? null,
        towerTotalLengthM: r.tower_total_length_m ?? null,
        maxOuterDiameterM: r.max_outer_diameter_m ?? null,
        topOuterDiameterM: r.top_outer_diameter_m ?? null,
        bottomOuterDiameterM: r.bottom_outer_diameter_m ?? null,
        maxSectionLengthM: r.max_section_length_m ?? null,
        maxSectionLengthTopM: r.max_section_length_top_m ?? null,
        maxSectionLengthMidBotM: r.max_section_length_mid_bot_m ?? null,
        maxSectionWeightT: r.max_section_weight_t ?? null,
        maxPlateThicknessMm: r.max_plate_thickness_mm ?? null,
        minPlateThicknessMm: r.min_plate_thickness_mm ?? null,
        steelWeightNetT: r.steel_weight_net_t ?? null,
        steelWeightWithTolT: r.steel_weight_with_tol_t ?? null,
        flangesWeightKg: r.flanges_weight_kg ?? null,
        flangesWeightGrossKg: r.flanges_weight_gross_kg ?? null,
        paintingWeightT: r.painting_weight_t ?? null,
        internalsWeightT: r.internals_weight_t ?? null,
        totalWeightWithIntTolT: r.total_weight_with_int_tol_t ?? null,
        totalSurfaceM2: r.total_surface_m2 ?? null,
        totalWeldingLengthM: r.total_welding_length_m ?? null,
        steelGrades: r.steel_grades ?? null,
        notchClass: r.notch_class ?? null,
        eigenfrequencyElasticHz: r.eigenfrequency_elastic_hz ?? null,
        eigenfrequencyRigidHz: r.eigenfrequency_rigid_hz ?? null,
        damper2Ef: r.damper_2_ef ?? null,
        rnaMassKg: r.rna_mass_kg ?? null,
        anchorCageDrawing: r.anchor_cage_drawing ?? null,
        loadsNote: r.loads_note ?? null,
        platesCount: r.plates_count ?? 0,
        flangesCount: r.flanges_count ?? 0,
        extraMetadata: r.extra_metadata ?? null,
        extractedAt: nowIso,
      }))
    );
  }

  // Collect child rows
  const sectionRows: Array<typeof dbTowerEngineeringSections.$inferInsert> = [];
  const flangeRows: Array<typeof dbTowerEngineeringFlanges.$inferInsert> = [];
  const shellRows: Array<typeof dbTowerEngineeringShells.$inferInsert> = [];

  for (const r of records) {
    for (const s of r.sections) {
      sectionRows.push({
        id: `${r.id}::S${s.section_number}`,
        towerMasterId: r.id,
        sectionNumber: s.section_number,
        sectionLabel: s.section_label,
        lengthM: s.length_m ?? null,
        weightNetT: s.weight_net_t ?? null,
        weightWithTolT: s.weight_with_tol_t ?? null,
        paintingWeightT: s.painting_weight_t ?? null,
        internalsWeightT: s.internals_weight_t ?? null,
        totalWeightT: s.total_weight_t ?? null,
        surfaceM2: s.surface_m2 ?? null,
        maxOuterDiameterMm: s.max_outer_diameter_mm ?? null,
        minOuterDiameterMm: s.min_outer_diameter_mm ?? null,
        maxThicknessMm: s.max_thickness_mm ?? null,
        platesCount: s.plates_count ?? 0,
      });
    }
    for (const f of r.flanges) {
      flangeRows.push({
        id: `${r.id}::F${f.flange_index}`,
        towerMasterId: r.id,
        flangeIndex: f.flange_index,
        flangeName: f.flange_name,
        boltCount: f.bolt_count ?? null,
        boltSize: f.bolt_size ?? null,
        boltCircleDiameterMm: f.bolt_circle_diameter_mm ?? null,
        flangeHeightMm: f.flange_height_mm ?? null,
        flangeWidthMm: f.flange_width_mm ?? null,
        outerDiameterMm: f.outer_diameter_mm ?? null,
        middleDiameterMm: f.middle_diameter_mm ?? null,
        weightGrossKg: f.weight_gross_kg ?? null,
        weightNetKg: f.weight_net_kg ?? null,
        steelGrade: f.steel_grade ?? null,
        drawingNumber: f.drawing_number ?? null,
      });
    }
    for (const sh of r.shells) {
      shellRows.push({
        id: `${r.id}::P${sh.ring_order}`,
        towerMasterId: r.id,
        ringOrder: sh.ring_order,
        sectionNumber: sh.section_number ?? null,
        itemLabel: sh.item_label,
        itemType: sh.item_type,
        heightMm: sh.height_mm ?? null,
        thicknessMm: sh.thickness_mm ?? null,
        thicknessTopTolMm: sh.thickness_top_tol_mm ?? null,
        thicknessBotTolMm: sh.thickness_bot_tol_mm ?? null,
        middleDiameterMm: sh.middle_diameter_mm ?? null,
        outerDiameterMm: sh.outer_diameter_mm ?? null,
        elevationTopMm: sh.elevation_top_mm ?? null,
        steelGrade: sh.steel_grade ?? null,
        surfaceM2: sh.surface_m2 ?? null,
        weldingLengthM: sh.welding_length_m ?? null,
        weightKg: sh.weight_kg ?? null,
        weightNetKg: sh.weight_net_kg ?? null,
      });
    }
  }

  for (let i = 0; i < sectionRows.length; i += 200) {
    await db.insert(dbTowerEngineeringSections).values(sectionRows.slice(i, i + 200));
  }
  for (let i = 0; i < flangeRows.length; i += 200) {
    await db.insert(dbTowerEngineeringFlanges).values(flangeRows.slice(i, i + 200));
  }
  for (let i = 0; i < shellRows.length; i += 300) {
    await db.insert(dbTowerEngineeringShells).values(shellRows.slice(i, i + 300));
  }

  // Also sync missing tower models & section counts into db_tower_models (upsert)
  let syncedModels = 0;
  for (const r of records) {
    if (r.design_norm === "IEC" && r.sections_count && r.sections_count > 0) {
      await db
        .insert(dbTowerModels)
        .values({
          towerModel: r.tower_code,
          sectionsCount: r.sections_count,
          updatedAt: nowIso,
        })
        .onConflictDoNothing();
      syncedModels++;
    }
  }

  console.log(`[MTF Loader] SUCCESS!`);
  console.log(`  db_tower_engineering_master:   ${records.length} rows`);
  console.log(`  db_tower_engineering_sections: ${sectionRows.length} rows`);
  console.log(`  db_tower_engineering_flanges:  ${flangeRows.length} rows`);
  console.log(`  db_tower_engineering_shells:   ${shellRows.length} rows`);
  console.log(`  db_tower_models synced:        ${syncedModels} models checked`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[MTF Loader] Fatal error:", err);
  process.exit(1);
});
