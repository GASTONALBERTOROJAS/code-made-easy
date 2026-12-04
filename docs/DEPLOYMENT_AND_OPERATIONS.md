# VEGA ERP — Deployment, Migration & Operations Runbook

**Project:** M26-8288 — VEGA ERP (Steel Towers Procurement Platform)  
**Target Platform:** Microsoft Azure (Resource Group: `VEGA`)  
**Runtime:** Node.js 24 LTS · PostgreSQL 16/18  
**Last Updated:** 2026-12-04  

---

## 1. Target Azure Infrastructure

| Component | Recommended Azure Service | Notes |
| --- | --- | --- |
| **Web Application** | **Azure App Service (Linux, B2 Plan)** *(or Azure Container Apps)* | Single Node.js 24 LTS process (`server-node.mjs`) serving both static assets (`dist/client`) and SSR/RPC routes (`dist/server`) |
| **Database** | **Azure Database for PostgreSQL Flexible Server** | Private Endpoint in `snet-db-tier`; schemas `03_entrega` and `02_procesado`; automated daily backups (35-day retention) |
| **Identity & SSO** | **Microsoft Entra ID** | App Registration with OIDC redirect URI `https://<vega-host>/auth/callback` |
| **Secrets Management** | **Azure Key Vault** | Referenced from App Service via System-Assigned Managed Identity (`@Microsoft.KeyVault(...)`) |
| **Email Dispatch** | **Azure Communication Services** or **Nordex Corporate SMTP** | Used for RFQ invitations, quotation PDF receipts, Logistics notifications, and Awarded Supplier confirmation PDFs |
| **File & SharePoint Integration** | **Azure Blob Storage** + **Microsoft Graph API** | Replaces local OneDrive file paths for Capacity Planning and MTF Tower Engineering ingestion in cloud environments |
| **CI/CD** | **Azure DevOps (Repos + Pipelines)** | Automated typecheck, build, and zero-downtime deployment to App Service staging/production slots |

---

## 2. Environment Variables & Key Vault Configuration

Configure all secrets in **Azure Key Vault** and expose them as App Service Application Settings:

| Variable | Required | Example / Default | Description |
| --- | :---: | --- | --- |
| `DATABASE_URL` | **Yes** | `postgresql://user:pass@vega-pg.postgres.database.azure.com:5432/vega?sslmode=require` | Primary PostgreSQL connection string (`vega` database) |
| `DATABASE_URL_PBI` | Recommended | `postgresql://.../powerbi_reports?sslmode=require` | Secondary Power BI reporting DB (falls back to `DATABASE_URL` with `/powerbi_reports` if omitted) |
| `PGSSLMODE` | No | `require` | SSL mode (`require`, `verify-full`, `disable`). Automatically enabled for `*.postgres.database.azure.com` |
| `PGSSL_REJECT_UNAUTHORIZED` | Prod: `true` | `true` | Enforce server TLS certificate validation against Azure root CA |
| `PG_POOL_MAX` / `PG_PBI_POOL_MAX` | No | `10` / `5` | Max PostgreSQL pool connections per worker |
| `PORT` | No | `8080` | Listening port (automatically injected by Azure App Service) |
| `HOST` | No | `0.0.0.0` | Network bind address |
| `APP_URL` | **Yes (Prod)** | `https://vega.nordex-online.com` | Canonical public URL used in Entra ID callbacks and supplier email links |
| `AZURE_AD_TENANT_ID` | **Yes (Prod)** | `<guid>` | Nordex Microsoft Entra ID Tenant ID |
| `AZURE_AD_CLIENT_ID` | **Yes (Prod)** | `<guid>` | VEGA Entra ID App Registration Client ID |
| `AZURE_AD_CLIENT_SECRET` | **Yes (Prod)** | Key Vault secret | Entra ID Client Secret (rotate before expiry) |
| `AZURE_AD_REDIRECT_URI` | No | `${APP_URL}/auth/callback` | Explicit OAuth2 callback URI (must match App Registration) |
| `AZURE_AD_ALLOWED_DOMAINS` | Recommended | `nordex-online.com` | Comma-separated allowed email domains for internal SSO login |
| `SMTP_HOST` / `SMTP_PORT` | **Yes (Prod)** | `smtp.office365.com` / `587` | Corporate SMTP or Azure Communication Services SMTP relay |
| `SMTP_USER` / `SMTP_PASS` | **Yes (Prod)** | Key Vault secret | SMTP authentication credentials |
| `SMTP_FROM` | Recommended | `"Nordex Global Procurement" <no-reply@nordex-online.com>` | Sender display address |
| `CAPA_PLANNING_FILE_PATH` | Optional | `/mnt/sharepoint/...` | Optional default workbook path for server-side Capacity Planning sync |

> **Local Dev Mode Note:** When `AZURE_AD_TENANT_ID` / `CLIENT_ID` / `CLIENT_SECRET` are unset, the application runs in local development mode with role switching enabled. Once Entra ID variables are configured in Azure, full SSO authentication is automatically enforced.

---

## 3. Local Development & Build Commands

### Prerequisites
- **Node.js 24 LTS** (`>= 24.0.0`)
- **PostgreSQL 16 or 18**
- **Python 3.11+** with `openpyxl` and `pymupdf` (only required when running the MTF Tower Engineering ETL script)

### Standard Commands
```bash
# 1. Install dependencies (reproducible lockfile install)
npm ci

# 2. Run local development server (http://localhost:8080)
npm run dev

# 3. Run strict TypeScript validation (must pass with 0 errors before release)
npm run typecheck

# 4. Build production bundles (outputs dist/client and dist/server)
npm run build

# 5. Start production Node.js 24 server
npm start
```

---

## 4. Database Migration: Local PostgreSQL → Azure Flexible Server

Because local development uses standard PostgreSQL and Drizzle ORM, migrating to **Azure Database for PostgreSQL Flexible Server** requires **no schema or code rewrites**.

### Step-by-Step Cutover
1. **Provision Azure PostgreSQL Flexible Server** (PostgreSQL 16/18, Private Endpoint enabled in `snet-db-tier`) and create databases `vega` (and `powerbi_reports` if applicable).
2. **Export local database cleanly:**
   ```bash
   pg_dump --format=custom --no-owner --no-privileges \
     --schema=03_entrega --schema=02_procesado \
     -d vega -f vega_prod_dump.dump
   ```
3. **Restore into Azure PostgreSQL Flexible Server:**
   ```bash
   pg_restore --no-owner --no-privileges --clean --if-exists \
     -d "postgresql://<admin>@<server>.postgres.database.azure.com:5432/vega?sslmode=require" \
     vega_prod_dump.dump
   ```
4. **Verify row counts & connectivity** from the App Service subnet (`snet-app-tier`) and update `DATABASE_URL` in Azure Key Vault.
5. **Runtime self-healing columns:** Core governance and notification columns (`db_awarding_decisions`, `db_conversion_rfqs`, `db_cbam_*`) also include idempotent `ADD COLUMN IF NOT EXISTS` guards on startup to prevent drift during incremental releases.

---

## 5. Azure App Service Deployment & CI/CD

### Option A: Azure App Service (Linux, Node 24 LTS) — Recommended
- **Runtime Stack:** Node 24 LTS (`NODE|24-lts`)
- **Startup Command:** `npm start` (executes `node server-node.mjs`)
- **Health Check Path:** `/health` → returns HTTP `200 OK` with `{"status":"ok","service":"vega-erp","timestamp":"..."}`
- **Always On:** Enabled (prevents cold starts and keeps connection pools warm)
- **HTTPS Only:** Enabled; Minimum TLS Version `1.2`

### Sample Azure DevOps Pipeline (`azure-pipelines.yml`)
```yaml
trigger:
  branches:
    include:
      - main

pool:
  vmImage: ubuntu-latest

steps:
  - task: NodeTool@0
    inputs:
      versionSpec: '24.x'
    displayName: 'Install Node.js 24 LTS'

  - script: |
      npm ci
      npm run typecheck
      npm run build
      npm prune --omit=dev
    displayName: 'Install, Typecheck, and Build VEGA ERP'

  - task: ArchiveFiles@2
    inputs:
      rootFolderOrFile: '$(System.DefaultWorkingDirectory)'
      includeRootFolder: false
      archiveType: 'zip'
      archiveFile: '$(Build.ArtifactStagingDirectory)/vega-erp.zip'
      replaceExistingArchive: true
    displayName: 'Package Production Bundle'

  - task: AzureWebApp@1
    inputs:
      azureSubscription: '<Nordex-Azure-Service-Connection>'
      appType: 'webAppLinux'
      appName: 'app-vega-erp-prod'
      package: '$(Build.ArtifactStagingDirectory)/vega-erp.zip'
      runtimeStack: 'NODE|24-lts'
      startUpCommand: 'npm start'
    displayName: 'Deploy to Azure App Service'
```

### Option B: Container Deployment (Docker / Azure Container Apps / AKS)
If IT prefers containerized hosting, build a minimal multi-stage image based on `node:24-alpine` that runs `npm ci && npm run build`, copies `dist/`, `node_modules/`, `package.json`, and `server-node.mjs`, exposes port `8080`, and sets `CMD ["node", "server-node.mjs"]`.

---

## 6. Data Synchronization & ETL Workflows

### MTF Tower Engineering Catalog Sync
Populates `db_tower_engineering_master`, `db_tower_engineering_sections`, `db_tower_engineering_flanges`, and `db_tower_engineering_shells` from the MTF Tower Development repository (PDF final drawings + `*_for_Procurement.xlsm` + fallback `*_for_MLC.xlsx`):

```bash
# 1. Extract from MTF folder (or SharePoint-mounted directory) into consolidated JSON
python -u scripts/extract_mtf_towers.py "<MTF_FOLDER_PATH>" mtf_towers_extracted.json

# 2. Idempotently load into PostgreSQL (03_entrega) and sync db_tower_models
npx tsx scripts/load_mtf_towers.ts mtf_towers_extracted.json
```

### Capacity Planning Sync
Capacity Planning weekly schedules (`db_project_tower_production_schedules`) can be uploaded directly through the VEGA UI or synced from the configured workbook path (`CAPA_PLANNING_FILE_PATH`). When running in Azure, SharePoint workbooks should be fetched via **Microsoft Graph API** or staged in **Azure Blob Storage**.

---

## 7. Operations, Monitoring & Maintenance

### Health & Observability
- **Liveness / Readiness Probe:** `GET /health` (Azure App Service Health Check interval: 1 minute).
- **Application Logs:** Standard stdout/stderr structured logs (`[db:vega]`, `[awarding]`, `[conversion-rfqs]`, `[mailer]`) collected automatically by **Azure Monitor / Application Insights**.
- **Audit Trails:** All governance-critical actions are persisted in immutable database tables:
  - `db_awarding_audit_log` (Supplier allocations, VP approvals/rejections, supplier email notifications)
  - `db_conversion_rfq_audit_log` (Locked RFQ edits with mandatory justifications)
  - `db_contract_override_notifications` (Contract allocation overrides)
  - `db_internals_bom_history` (Internals BOM changes)

### Backup & Disaster Recovery
- **PostgreSQL:** Azure Flexible Server automated point-in-time restore (PITR) with 35-day retention + geo-redundant backup enabled for Production.
- **Secrets Rotation:** Rotate `AZURE_AD_CLIENT_SECRET`, PostgreSQL credentials, and SMTP credentials in Azure Key Vault according to Nordex security policy; restart App Service or rely on Key Vault reference auto-refresh.

### Upgrade & Patching Cadence
| Component | Cadence | Procedure |
| --- | --- | --- |
| **Security Patches (`npm audit`)** | Monthly | Update patch/minor dependencies in a feature branch, run `npm run typecheck && npm run build`, deploy to staging slot, smoke-test `/health` and key modules, swap to production |
| **Node.js Runtime** | Annual / LTS cycle | Node.js 24 LTS is supported through April 2028; test next LTS (Node 26 LTS) in staging App Service slot before switching |
| **React / Vite / TanStack / Drizzle** | Semi-annual | Upgrade minor versions incrementally following official migration notes; Drizzle schema remains backward-compatible with PostgreSQL |
| **PostgreSQL Engine** | Per Azure Flexible Server lifecycle | Perform in-place major version upgrade via Azure Portal after testing on a restored staging clone |
