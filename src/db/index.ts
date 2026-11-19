import { drizzle } from "drizzle-orm/node-postgres";
import pkg from 'pg';
const { Pool } = pkg;
import * as schema from "./migrations/schema";
import * as dotenv from "dotenv";

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export const db = drizzle(pool, { schema });

const powerBiConnectionString = (process.env.DATABASE_URL_PBI || process.env.DATABASE_URL || "")
  .replace(/\/[^/?]+(\?.*)?$/, "/powerbi_reports$1");

const pbiPool = new Pool({
  connectionString: powerBiConnectionString,
});

export const pbiDb = drizzle(pbiPool, { schema });
