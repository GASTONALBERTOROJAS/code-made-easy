import { drizzle } from "drizzle-orm/node-postgres";
import pkg from "pg";
import type { PoolConfig } from "pg";
const { Pool } = pkg;
import * as schema from "./migrations/schema";
import * as dotenv from "dotenv";

dotenv.config();

const AZURE_POSTGRES_RESOURCE = "https://ossrdbms-aad.database.windows.net";
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;

interface CachedEntraToken {
  accessToken: string;
  expiresAtMs: number;
}

const globalForDb = globalThis as typeof globalThis & {
  __vegaPgPool?: InstanceType<typeof Pool>;
  __vegaPbiPgPool?: InstanceType<typeof Pool>;
  __vegaPgEntraToken?: CachedEntraToken;
};

export function resolveSslConfig(
  connectionTarget: string | undefined
): boolean | { rejectUnauthorized: boolean } | undefined {
  if (!connectionTarget) return undefined;
  if (process.env.PGSSLMODE === "disable") return false;
  const requiresSsl =
    process.env.PGSSLMODE === "require" ||
    process.env.PGSSLMODE === "verify-full" ||
    connectionTarget.includes("sslmode=require") ||
    connectionTarget.includes(".postgres.database.azure.com");
  if (!requiresSsl) return undefined;
  return {
    rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED === "true",
  };
}

export async function fetchAzurePostgresAccessToken(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<CachedEntraToken> {
  const clientId = (env.PG_AZURE_CLIENT_ID || env.AZURE_CLIENT_ID || "").trim();
  const identityEndpoint = (env.IDENTITY_ENDPOINT || "").trim();
  const identityHeader = (env.IDENTITY_HEADER || "").trim();

  let url: string;
  const headers: Record<string, string> = {};

  if (identityEndpoint && identityHeader) {
    // Azure App Service Managed Identity endpoint
    const params = new URLSearchParams({
      "api-version": "2019-08-01",
      resource: AZURE_POSTGRES_RESOURCE,
    });
    if (clientId) {
      params.set("client_id", clientId);
    }
    url = `${identityEndpoint}?${params.toString()}`;
    headers["X-IDENTITY-HEADER"] = identityHeader;
  } else {
    // Azure VM / Container IMDS fallback
    const params = new URLSearchParams({
      "api-version": "2018-02-01",
      resource: AZURE_POSTGRES_RESOURCE,
    });
    if (clientId) {
      params.set("client_id", clientId);
    }
    url = `http://169.254.169.254/metadata/identity/oauth2/token?${params.toString()}`;
    headers["Metadata"] = "true";
  }

  const res = await fetchImpl(url, { method: "GET", headers });
  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    throw new Error(
      `[db:vega] Failed to acquire Azure Managed Identity PostgreSQL token (HTTP ${res.status}): ${bodyText}`
    );
  }

  const payload = (await res.json()) as {
    access_token?: string;
    expires_on?: string | number;
    expires_in?: string | number;
  };
  if (!payload.access_token) {
    throw new Error("[db:vega] Azure Managed Identity token response missing access_token.");
  }

  let expiresAtMs = Date.now() + 45 * 60 * 1000;
  if (payload.expires_on !== undefined) {
    const parsedEpoch = Number(payload.expires_on);
    if (Number.isFinite(parsedEpoch) && parsedEpoch > 0) {
      expiresAtMs = parsedEpoch > 1e12 ? parsedEpoch : parsedEpoch * 1000;
    } else {
      const parsedDate = Date.parse(String(payload.expires_on));
      if (Number.isFinite(parsedDate)) {
        expiresAtMs = parsedDate;
      }
    }
  } else if (payload.expires_in !== undefined) {
    const seconds = Number(payload.expires_in);
    if (Number.isFinite(seconds) && seconds > 0) {
      expiresAtMs = Date.now() + seconds * 1000;
    }
  }

  return {
    accessToken: payload.access_token,
    expiresAtMs,
  };
}

async function getCachedAzurePostgresToken(): Promise<string> {
  const cached = globalForDb.__vegaPgEntraToken;
  if (cached && cached.expiresAtMs - TOKEN_REFRESH_BUFFER_MS > Date.now()) {
    return cached.accessToken;
  }
  const fresh = await fetchAzurePostgresAccessToken();
  globalForDb.__vegaPgEntraToken = fresh;
  return fresh.accessToken;
}

export function buildPgPoolConfig(params: {
  role: "main" | "pbi";
  env?: NodeJS.ProcessEnv;
  tokenProvider?: () => Promise<string>;
}): PoolConfig {
  const env = params.env ?? process.env;
  const max =
    params.role === "main"
      ? Number(env.PG_POOL_MAX || 10)
      : Number(env.PG_PBI_POOL_MAX || 5);
  const authMode = (env.PG_AUTH_MODE || "").trim().toLowerCase();

  if (authMode === "managed_identity") {
    const host = (env.PGHOST || "").trim();
    const database =
      params.role === "main"
        ? (env.PGDATABASE || "").trim()
        : (env.PGDATABASE_PBI || env.PGDATABASE || "").trim();
    const user = (env.PGUSER || "").trim();

    return {
      host,
      port: Number(env.PGPORT || 5432),
      database,
      user,
      password: params.tokenProvider ?? getCachedAzurePostgresToken,
      ssl:
        env.PGSSLMODE === "disable"
          ? false
          : { rejectUnauthorized: env.PGSSL_REJECT_UNAUTHORIZED === "true" },
      max,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    };
  }

  const connectionString =
    params.role === "main"
      ? env.DATABASE_URL
      : env.DATABASE_URL_PBI ||
        (env.DATABASE_URL || "").replace(/\/[^/?]+(\?.*)?$/, "/powerbi_reports$1");

  return {
    connectionString,
    ssl: resolveSslConfig(connectionString),
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  };
}

const pool =
  globalForDb.__vegaPgPool ?? new Pool(buildPgPoolConfig({ role: "main" }));

if (!globalForDb.__vegaPgPool) {
  pool.on("error", (err) => {
    console.error("[db:vega] Unexpected idle PostgreSQL client error:", err.message);
  });
  globalForDb.__vegaPgPool = pool;
}

export const db = drizzle(pool, { schema });

const pbiPool =
  globalForDb.__vegaPbiPgPool ?? new Pool(buildPgPoolConfig({ role: "pbi" }));

if (!globalForDb.__vegaPbiPgPool) {
  pbiPool.on("error", (err) => {
    console.error("[db:powerbi_reports] Unexpected idle PostgreSQL client error:", err.message);
  });
  globalForDb.__vegaPbiPgPool = pbiPool;
}

export const pbiDb = drizzle(pbiPool, { schema });
