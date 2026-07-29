import xlsx from 'xlsx';
import { drizzle } from 'drizzle-orm/node-postgres';
import pkg from 'pg';
const { Client } = pkg;
import { dbMasterSchedule03Entrega } from './src/db/migrations/schema';
import { eq, isNotNull, isNull, ne } from 'drizzle-orm';
import 'dotenv/config';

function normalizeName(name: string): string {
  return name.trim().toUpperCase().replace(/\s+/g, ' ');
}

function advancedTransform(name: string): string {
  let transformed = name;
  transformed = transformed.replace(/\bCONTROLLED\b/g, '');
  transformed = transformed.replace(/\bFS\b/g, '');
  transformed = transformed.replace(/\bIEC1A\b/g, 'IECIA');
  transformed = transformed.replace(/\bIEC1B\b/g, 'IECIB');
  transformed = transformed.replace(/\bIEC2A\b/g, 'IECIIA');
  transformed = transformed.replace(/\bIEC2B\b/g, 'IECIIB');
  transformed = transformed.replace(/\bIEC3A\b/g, 'IECIIIA');
  transformed = transformed.replace(/\bIEC3B\b/g, 'IECIIIB');
  transformed = transformed.replace(/\bIECS\b/g, 'IECS');
  return transformed.replace(/\s+/g, ' ').trim();
}

async function main() {
  const excelPath = "C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis.xlsx";
  const workbook = xlsx.readFile(excelPath);
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  
  const excelData = xlsx.utils.sheet_to_json<any>(sheet);
  
  // Connect to DB
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }

  const client = new Client({ connectionString });
  await client.connect();
  const db = drizzle(client);

  const dbProjects = await db.select({
    fullTower: dbMasterSchedule03Entrega.fullTower,
  }).from(dbMasterSchedule03Entrega).where(isNotNull(dbMasterSchedule03Entrega.fullTower));

  await client.end();

  // Map of transformed name -> original name (SQL)
  const sqlTowersSet = new Set<string>();
  for (const project of dbProjects) {
    if (project.fullTower && project.fullTower.trim() !== '') {
      const originalName = project.fullTower.trim();
      const normal = normalizeName(originalName);
      const transformed = advancedTransform(normal);
      sqlTowersSet.add(transformed);
    }
  }

  // Categorize rows
  const matchedRows: any[] = [];
  const unmatchedRows: any[] = [];
  
  // Track uniqueness to avoid duplicating the same tower in the match/unmatch lists if it appears multiple times
  const processedTowers = new Set<string>();

  if (excelData.length > 0) {
    const columnAKey = Object.keys(excelData[0])[0];
    
    for (const row of excelData) {
      if (row[columnAKey]) {
        const originalName = String(row[columnAKey]).trim();
        const normal = normalizeName(originalName);
        const transformed = advancedTransform(normal);
        
        // We only add it to the final report once per unique transformed name
        if (!processedTowers.has(transformed)) {
          processedTowers.add(transformed);
          
          if (sqlTowersSet.has(transformed)) {
            matchedRows.push(row);
          } else {
            unmatchedRows.push(row);
          }
        }
      }
    }
  }

  console.log(`Matched: ${matchedRows.length}`);
  console.log(`Unmatched: ${unmatchedRows.length}`);

  // Create new worksheets
  const matchSheet = xlsx.utils.json_to_sheet(matchedRows);
  const unmatchSheet = xlsx.utils.json_to_sheet(unmatchedRows);

  // Append to workbook (remove if they already exist to avoid errors)
  if (workbook.SheetNames.includes("Matched_Towers")) {
    delete workbook.Sheets["Matched_Towers"];
    workbook.SheetNames = workbook.SheetNames.filter(name => name !== "Matched_Towers");
  }
  if (workbook.SheetNames.includes("Unmatched_Towers")) {
    delete workbook.Sheets["Unmatched_Towers"];
    workbook.SheetNames = workbook.SheetNames.filter(name => name !== "Unmatched_Towers");
  }

  xlsx.utils.book_append_sheet(workbook, matchSheet, "Matched_Towers");
  xlsx.utils.book_append_sheet(workbook, unmatchSheet, "Unmatched_Towers");

  // Write back to the same file
  xlsx.writeFile(workbook, excelPath);
  console.log("Excel file successfully updated with new sheets.");
}

main().catch(console.error);
