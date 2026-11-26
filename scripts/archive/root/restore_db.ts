import { drizzle } from "drizzle-orm/node-postgres";
import pkg from 'pg';
const { Pool } = pkg;
import { dbInternalsTowerComponents } from "./src/db/migrations/schema.js";
import * as dotenv from "dotenv";
import * as fs from "fs";

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const db = drizzle(pool);

async function run() {
  try {
    const content = fs.readFileSync("C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\data-1785247417211.csv", "utf-8");
    const lines = content.split(/\r?\n/).filter(l => l.trim() !== '');
    
    // Skip header
    const dataLines = lines.slice(1);
    
    const componentsToInsert = dataLines.map((line, idx) => {
      // Parse CSV line properly
      const cols = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          cols.push(current);
          current = '';
        } else {
          current += char;
        }
      }
      cols.push(current);
      
      if (cols.length < 6) return null;
      
      return {
        id: cols[0],
        towerId: cols[1],
        name: cols[2],
        category: cols[3],
        qty: parseInt(cols[4] || "1", 10),
        unit: cols[5],
      };
    }).filter(Boolean) as any[];

    console.log(`Deleting all existing components...`);
    await db.delete(dbInternalsTowerComponents);
    
    console.log(`Inserting ${componentsToInsert.length} components from CSV...`);
    // Insert in chunks to avoid Postgres parameter limits
    for (let i = 0; i < componentsToInsert.length; i += 100) {
      const chunk = componentsToInsert.slice(i, i + 100);
      await db.insert(dbInternalsTowerComponents).values(chunk);
    }
    
    console.log("Database restored successfully!");
  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}
run();
