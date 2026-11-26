import { drizzle } from "drizzle-orm/node-postgres";
import pkg from 'pg';
const { Pool } = pkg;
import { dbInternalsTowers, dbInternalsTowerComponents } from "./src/db/migrations/schema.js";
import * as dotenv from "dotenv";
import * as XLSX from "xlsx";
import * as fs from "fs";
import crypto from "crypto";

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const db = drizzle(pool);

const catMap: Record<string, string> = {
  'COOLER': 'Cooling/Heating',
  'LADDER': 'Access & Safety',
  'LIFT': 'Lifting',
  'CABINET': 'Electrical',
  'TRANSFORMER': 'Electrical',
  'LIGHTING': 'Electrical',
  'CABLE': 'Electrical',
  'PLATFORM': 'General'
};

function getCategory(name: string) {
  for (let k in catMap) {
    if (name.toUpperCase().includes(k)) return catMap[k];
  }
  return 'General';
}

async function run() {
  try {
    const file = fs.readFileSync("C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step17.xlsx");
    const wb = XLSX.read(file, { type: "buffer" });
    const ws = wb.Sheets["Matches"] || wb.Sheets["matches"];
    if (!ws) {
      console.log("Could not find Matches sheet");
      process.exit(1);
    }
    
    const rows = XLSX.utils.sheet_to_json(ws) as any[];
    
    // Extract unique towers
    const towerMap = new Map<string, any>();
    const towerIdMap = new Map<string, string>();
    
    const components = [];
    const seenComponents = new Set<string>(); // to deduplicate tower + component
    
    for (const row of rows) {
      const towerName = row['TOWER NAME'];
      if (!towerName) continue;
      
      const compName = row['COMPONENT'];
      
      if (!towerMap.has(towerName)) {
        const tId = crypto.randomUUID();
        towerMap.set(towerName, {
          id: tId,
          model: towerName,
          platform: row['TOWER PLATFORM'] || 'Unknown',
          height: 'Unknown'
        });
        towerIdMap.set(towerName, tId);
      }
      
      if (compName) {
        const uniqueKey = `${towerName}|${compName}`;
        if (!seenComponents.has(uniqueKey)) {
          seenComponents.add(uniqueKey);
          components.push({
            id: crypto.randomUUID(),
            towerId: towerIdMap.get(towerName),
            name: compName,
            category: getCategory(compName),
            qty: 1, 
            unit: 'Set' 
          });
        }
      }
    }
    
    const towersToInsert = Array.from(towerMap.values());
    
    console.log(`Deleting all existing components and towers...`);
    await db.delete(dbInternalsTowerComponents);
    await db.delete(dbInternalsTowers);
    
    console.log(`Inserting ${towersToInsert.length} towers...`);
    for (let i = 0; i < towersToInsert.length; i += 50) {
      await db.insert(dbInternalsTowers).values(towersToInsert.slice(i, i + 50));
    }
    
    console.log(`Inserting ${components.length} unique components...`);
    for (let i = 0; i < components.length; i += 200) {
      await db.insert(dbInternalsTowerComponents).values(components.slice(i, i + 200));
    }
    
    console.log("Database restored perfectly without duplicates!");
  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}

run();
