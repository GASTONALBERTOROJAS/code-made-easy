import Database from "better-sqlite3";
import { join } from "path";

const dbPath = join(process.cwd(), "sqlite.db");
const db = new Database(dbPath);

const rows = db.prepare(`
  SELECT 
    project_id,
    project_name,
    COUNT(DISTINCT full_tower) as tower_count,
    GROUP_CONCAT(DISTINCT full_tower) as towers
  FROM db_master_schedule
  GROUP BY project_id, project_name
  HAVING tower_count > 1
`).all();

console.log("Projects with multiple tower models:", JSON.stringify(rows, null, 2));
