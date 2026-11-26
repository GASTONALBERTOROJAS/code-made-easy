import xlsx from 'xlsx';
import { drizzle } from 'drizzle-orm/node-postgres';
import pkg from 'pg';
const { Client } = pkg;
import { dbInternalsTowers, dbInternalsTowerComponents } from './src/db/migrations/schema';
import { eq } from 'drizzle-orm';
import 'dotenv/config';
import crypto from 'crypto';

function inferCategory(componentName: string): string {
  const name = componentName.toUpperCase();
  if (name.includes('CABLE') || name.includes('WIRE') || name.includes('ELECTRIC')) return 'Electrical';
  if (name.includes('BOLT') || name.includes('SCREW') || name.includes('NUT')) return 'Bolting';
  if (name.includes('LIFT') || name.includes('HOIST')) return 'Lifting';
  if (name.includes('LADDER') || name.includes('SAFETY') || name.includes('FALL')) return 'Access & Safety';
  if (name.includes('LIGHT') || name.includes('LAMP') || name.includes('LED')) return 'Lighting';
  if (name.includes('COOL') || name.includes('FAN') || name.includes('HEAT')) return 'Cooling/Heating';
  return 'General';
}

function inferUnit(componentName: string): string {
  const name = componentName.toUpperCase();
  if (name.includes('CABLE')) return 'm';
  if (name.includes('BOLT')) return 'pcs';
  return 'Set';
}

async function main() {
  const excelPath = "C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step17.xlsx";
  console.log(`Reading Excel file: ${excelPath}`);
  const workbook = xlsx.readFile(excelPath);
  const sheet = workbook.Sheets["Matches"];
  if (!sheet) {
    throw new Error("Matches sheet not found");
  }

  const excelData = xlsx.utils.sheet_to_json<any>(sheet);
  console.log(`Found ${excelData.length} rows in Excel.`);

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }

  const client = new Client({ connectionString });
  await client.connect();
  const db = drizzle(client);

  console.log("Clearing existing data...");
  await db.delete(dbInternalsTowerComponents);
  await db.delete(dbInternalsTowers);

  const towersMap = new Map<string, any>();
  const componentsList: any[] = [];

  for (const row of excelData) {
    const towerName = row['TOWER NAME']?.trim();
    if (!towerName) continue;

    const platform = row['TOWER PLATFORM']?.trim() || 'Unknown';
    let height = 'Unknown';
    
    // Extract height from TSxxx pattern if possible
    const tsMatch = towerName.match(/TS(\d+)/i);
    if (tsMatch) {
      height = `${tsMatch[1]}m`;
    }

    if (!towersMap.has(towerName)) {
      towersMap.set(towerName, {
        id: crypto.randomUUID(),
        model: towerName,
        platform: platform,
        height: height
      });
    }

    const componentName = row['COMPONENT']?.trim();
    if (componentName) {
      const towerId = towersMap.get(towerName).id;
      
      // Avoid duplicate components for the same tower (some excel files have duplicate rows for different suppliers)
      const isDuplicate = componentsList.some(c => c.towerId === towerId && c.name === componentName);
      if (!isDuplicate) {
        componentsList.push({
          id: crypto.randomUUID(),
          towerId: towerId,
          name: componentName,
          category: inferCategory(componentName),
          qty: 1, // Defaulting to 1 as QTY is missing in this sheet
          unit: inferUnit(componentName)
        });
      }
    }
  }

  console.log(`Found ${towersMap.size} unique towers.`);
  console.log(`Found ${componentsList.length} unique components to insert.`);

  if (towersMap.size > 0) {
    console.log("Inserting towers...");
    const towersArray = Array.from(towersMap.values());
    // Insert in batches of 1000 to avoid query size limits
    for (let i = 0; i < towersArray.length; i += 1000) {
      await db.insert(dbInternalsTowers).values(towersArray.slice(i, i + 1000));
    }
  }

  if (componentsList.length > 0) {
    console.log("Inserting components...");
    for (let i = 0; i < componentsList.length; i += 1000) {
      await db.insert(dbInternalsTowerComponents).values(componentsList.slice(i, i + 1000));
    }
  }

  await client.end();
  console.log("Seeding complete!");
}

main().catch(console.error);
