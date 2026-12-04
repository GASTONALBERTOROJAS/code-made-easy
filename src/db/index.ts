import { drizzle } from "drizzle-orm/node-postgres";
import pkg from 'pg';
const { Pool } = pkg;
import * as schema from "./migrations/schema";
import * as dotenv from "dotenv";

dotenv.config();

function resolveSslConfig(connectionString: string | undefined): boolean | { rejectUnauthorized: boolean } | undefined {
  if (!connectionString) return undefined;
  if (process.env.PGSSLMODE === "disable") return false;
  const requiresSsl =
    process.env.PGSSLMODE === "require" ||
    process.env.PGSSLMODE === "verify-full" ||
    connectionString.includes("sslmode=require") ||
    connectionString.includes(".postgres.database.azure.com");
  if (!requiresSsl) return undefined;
  return {
    rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED === "true",
  };
}

const globalForDb = globalThis as typeof globalThis & {
  __vegaPgPool?: InstanceType<typeof Pool>;
  __vegaPbiPgPool?: InstanceType<typeof Pool>;
};

const mainConnectionString = process.env.DATABASE_URL;

const pool =
  globalForDb.__vegaPgPool ??
  new Pool({
    connectionString: mainConnectionString,
    ssl: resolveSslConfig(mainConnectionString),
    max: Number(process.env.PG_POOL_MAX || 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

if (!globalForDb.__vegaPgPool) {
  pool.on("error", (err) => {
    console.error("[db:vega] Unexpected idle PostgreSQL client error:", err.message);
  });
  globalForDb.__vegaPgPool = pool;
}

export const db = drizzle(pool, { schema });

const powerBiConnectionString =
  process.env.DATABASE_URL_PBI ||
  (process.env.DATABASE_URL || "").replace(/\/[^/?]+(\?.*)?$/, "/powerbi_reports$1");

const pbiPool =
  globalForDb.__vegaPbiPgPool ??
  new Pool({
    connectionString: powerBiConnectionString,
    ssl: resolveSslConfig(powerBiConnectionString),
    max: Number(process.env.PG_PBI_POOL_MAX || 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

if (!globalForDb.__vegaPbiPgPool) {
  pbiPool.on("error", (err) => {
    console.error("[db:powerbi_reports] Unexpected idle PostgreSQL client error:", err.message);
  });
  globalForDb.__vegaPbiPgPool = pbiPool;
}

export const pbiDb = drizzle(pbiPool, { schema });
