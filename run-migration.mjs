import { Pool } from 'pg';
import fs from 'fs';
import dotenv from 'dotenv';
dotenv.config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function runMigration() {
  const sql = fs.readFileSync('src/db/migrations/internals.sql', 'utf8');
  const stmts = sql.split('--> statement-breakpoint').map(s => s.trim()).filter(s => s.length > 0);
  for (let i = 0; i < stmts.length; i++) {
    try {
      await pool.query(stmts[i]);
      console.log(`Statement ${i+1}/${stmts.length} executed successfully.`);
    } catch (err) {
      console.error(`Statement ${i+1} failed:`, err.message);
    }
  }
  pool.end();
}
runMigration();
