import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildPgPoolConfig, fetchAzurePostgresAccessToken } from "../src/db/index";

describe("Azure PostgreSQL Managed Identity (UAMI) authentication", () => {
  it("keeps standard DATABASE_URL connection mode intact for local environments", () => {
    const cfg = buildPgPoolConfig({
      role: "main",
      env: {
        DATABASE_URL: "postgresql://postgres:local@127.0.0.1:5432/vega",
      },
    });
    assert.equal(cfg.connectionString, "postgresql://postgres:local@127.0.0.1:5432/vega");
    assert.equal(cfg.ssl, undefined);
  });

  it("configures host, database, user, SSL and async token provider in managed_identity mode", async () => {
    const cfg = buildPgPoolConfig({
      role: "main",
      env: {
        PG_AUTH_MODE: "managed_identity",
        PGHOST: "psql-vega-dev-sdc-001.postgres.database.azure.com",
        PGPORT: "5432",
        PGDATABASE: "psqldb-vega-dev-sdc-001",
        PGUSER: "Task-AzureObject-dbowner-psqldb-vega-dev-sdc-001",
        PG_AZURE_CLIENT_ID: "b3275b90-6781-4ee5-b7c5-5fc5858486b9",
      },
      tokenProvider: async () => "mock-entra-jwt-token",
    });

    assert.equal(cfg.host, "psql-vega-dev-sdc-001.postgres.database.azure.com");
    assert.equal(cfg.port, 5432);
    assert.equal(cfg.database, "psqldb-vega-dev-sdc-001");
    assert.equal(cfg.user, "Task-AzureObject-dbowner-psqldb-vega-dev-sdc-001");
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
    assert.equal(typeof cfg.password, "function");
    const token = await (cfg.password as () => Promise<string>)();
    assert.equal(token, "mock-entra-jwt-token");
  });

  it("requests Azure App Service IDENTITY_ENDPOINT with X-IDENTITY-HEADER and UAMI client_id", async () => {
    let capturedUrl = "";
    let capturedHeader = "";

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      const headers = (init?.headers || {}) as Record<string, string>;
      capturedHeader = headers["X-IDENTITY-HEADER"] || "";
      return new Response(
        JSON.stringify({
          access_token: "entra-db-token-xyz",
          expires_on: String(Math.floor(Date.now() / 1000) + 3600),
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    };

    const result = await fetchAzurePostgresAccessToken(
      {
        IDENTITY_ENDPOINT: "http://127.0.0.1:41956/msi/token",
        IDENTITY_HEADER: "test-identity-header",
        PG_AZURE_CLIENT_ID: "b3275b90-6781-4ee5-b7c5-5fc5858486b9",
      },
      mockFetch
    );

    assert.equal(result.accessToken, "entra-db-token-xyz");
    assert.equal(capturedHeader, "test-identity-header");
    assert.ok(capturedUrl.includes("resource=https%3A%2F%2Fossrdbms-aad.database.windows.net"));
    assert.ok(capturedUrl.includes("client_id=b3275b90-6781-4ee5-b7c5-5fc5858486b9"));
    assert.ok(result.expiresAtMs > Date.now());
  });
});
