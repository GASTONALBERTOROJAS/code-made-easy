import { drizzle } from "drizzle-orm/node-postgres";
import pkg from 'pg';
const { Pool } = pkg;
import { dbInternalsTowerComponents } from "./src/db/migrations/schema.js";
import * as dotenv from "dotenv";

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const db = drizzle(pool);

async function run() {
  const comps = await db.select().from(dbInternalsTowerComponents);
  const modifications = comps.filter(c => c.qty === 999 || c.name.toLowerCase().includes('prueba'));
  console.log(JSON.stringify(modifications, null, 2));
  
  // also get all recent components to see what changed
  const all = comps.sort((a,b) => b.name.localeCompare(a.name)).slice(0, 5);
  console.log("Recent:", all);
  process.exit(0);
}
run();
