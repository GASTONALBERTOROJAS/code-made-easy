const xlsx = require('xlsx');
const { drizzle } = require('drizzle-orm/node-postgres');
const { Client } = require('pg');
const { dbMasterSchedule03Entrega } = require('./src/db/migrations/schema');
const { isNotNull } = require('drizzle-orm');
require('dotenv/config');

async function main() {
  // 1. Read Excel file
  const excelPath = "C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis.xlsx";
  const workbook = xlsx.readFile(excelPath);
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  
  const excelData = xlsx.utils.sheet_to_json(sheet);
  
  const excelTowersSet = new Set();
  
  if (excelData.length > 0) {
    const columnAKey = Object.keys(excelData[0])[0];
    for (const row of excelData) {
      if (row[columnAKey]) {
        excelTowersSet.add(String(row[columnAKey]).trim());
      }
    }
  }

  const excelTowers = Array.from(excelTowersSet);
  console.log(`Unique towers in Excel Column A: ${excelTowers.length}`);

  // 2. Read SQL Database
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

  const sqlTowersSet = new Set();
  for (const project of dbProjects) {
    if (project.fullTower && project.fullTower.trim() !== '') {
      sqlTowersSet.add(project.fullTower.trim());
    }
  }

  const sqlTowers = Array.from(sqlTowersSet);
  console.log(`Unique fullTower values in SQL Database: ${sqlTowers.length}`);

  // 3. Compare
  let matches = 0;
  let unmatchedInExcel = [];
  let unmatchedInSql = [];

  for (const excelTower of excelTowers) {
    if (sqlTowersSet.has(excelTower)) {
      matches++;
    } else {
      unmatchedInExcel.push(excelTower);
    }
  }

  for (const sqlTower of sqlTowers) {
    if (!excelTowersSet.has(sqlTower)) {
      unmatchedInSql.push(sqlTower);
    }
  }

  console.log(`\n--- ANALYSIS RESULTS ---`);
  console.log(`1. Total unique towers in Excel: ${excelTowers.length}`);
  console.log(`2. Total unique towers in SQL: ${sqlTowers.length}`);
  console.log(`3. Matches (Excel towers found in SQL): ${matches}`);
  console.log(`4. Unmatched in Excel (in Excel but NOT in SQL): ${unmatchedInExcel.length}`);
  console.log(`5. Unmatched in SQL (in SQL but NOT in Excel): ${unmatchedInSql.length}`);

  if (unmatchedInExcel.length > 0) {
    console.log(`\n--- Top 10 Unmatched in Excel ---`);
    console.log(unmatchedInExcel.slice(0, 10).join('\n'));
  }

  if (unmatchedInSql.length > 0) {
    console.log(`\n--- Top 10 Unmatched in SQL ---`);
    console.log(unmatchedInSql.slice(0, 10).join('\n'));
  }
}

main().catch(console.error);
