# VEGA ERP — Nordex Towers Procurement Platform

Enterprise procurement, sourcing, contracting, conversion, logistics, awarding, financial controlling, and tower engineering catalog platform built with **React 19**, **TypeScript**, **Vite 7**, **TanStack Start / Router**, **Tailwind CSS v4**, **Node.js 24 LTS**, and **PostgreSQL + Drizzle ORM**.

## Documentation Index

| Document | Purpose |
| --- | --- |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Full technical architecture, rendering model (SSR + SPA), 93-table PostgreSQL domain model, Entra ID SSO + RBAC, and maintainability rationale |
| [docs/DEPLOYMENT_AND_OPERATIONS.md](./docs/DEPLOYMENT_AND_OPERATIONS.md) | Azure App Service B2 / Docker deployment runbook, PostgreSQL Flexible Server cutover, Key Vault variables, Azure DevOps CI/CD YAML, and upgrade cadence |
| [docs/VEGA_Network_and_Azure_Architecture_Specification.md](./docs/VEGA_Network_and_Azure_Architecture_Specification.md) | VNet topology, subnet segregation, WAF v2, NSG/firewall rules, and Zero Trust access matrix |
| [CHANGELOG.md](./CHANGELOG.md) | Release history and feature log |

Functional user guides for business teams live inside `docs/` (`GUIA_STEEL.md`, `GUIA_FLANGES.md`, `GUIA_INTERNALS.md`, `GUIA_CONTRACTS.md`, `Guia_CBAM_VEGA_ERP.docx`, `Manual_Completo_Conversion (2).docx`).

## Requirements

- **Node.js 24 LTS** (`>= 24.0.0`)
- **PostgreSQL 16/18** (`vega` primary database + `powerbi_reports` secondary read database)
- **Python 3.11+** (`openpyxl`, `pymupdf`) — optional, only for running the MTF Tower Engineering ETL script

## Environment Variables

Configure locally in `.env` or via **Azure Key Vault / App Service Application Settings** (full details in [docs/DEPLOYMENT_AND_OPERATIONS.md](./docs/DEPLOYMENT_AND_OPERATIONS.md)):

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Main PostgreSQL connection string (`vega`). |
| `DATABASE_URL_PBI` | Recommended | PowerBI Reports PostgreSQL connection string (`powerbi_reports`). Falls back to `DATABASE_URL` with `/powerbi_reports` if unset. |
| `PGSSLMODE` / `PGSSL_REJECT_UNAUTHORIZED` | No | SSL override (`require`, `verify-full`, `disable`). Automatically enabled for `*.postgres.database.azure.com`. |
| `PG_POOL_MAX` / `PG_PBI_POOL_MAX` | No | Max connections per pool (defaults: `10` / `5`). |
| `PORT` / `HOST` | No | HTTP listening port and host (defaults: `8080` / `0.0.0.0`). |
| `APP_URL` | Prod | Public base URL for Entra ID callbacks and supplier email links (e.g. `https://vega.nordex-online.com`). |
| `AZURE_AD_TENANT_ID` / `AZURE_AD_CLIENT_ID` / `AZURE_AD_CLIENT_SECRET` | Prod | Microsoft Entra ID OIDC SSO credentials (when unset, local dev role switcher is active). |
| `AZURE_AD_REDIRECT_URI` / `AZURE_AD_ALLOWED_DOMAINS` | No | Optional OAuth callback override (`${APP_URL}/auth/callback`) and allowed corporate email domains. |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | Prod | Corporate SMTP / Azure Communication Services settings (falls back to Ethereal test accounts in dev if unset). |
| `CAPA_PLANNING_FILE_PATH` | Optional | Server-side workbook path when syncing Capacity Planning without manual upload. |

## Scripts

```bash
# Install dependencies
npm ci

# Local development server (http://localhost:8080)
npm run dev

# Static type-checking (must pass with 0 errors)
npm run typecheck

# Production build (outputs dist/client and dist/server)
npm run build

# Start Node 24 production server (Azure App Service startup command)
npm start

# MTF Tower Engineering Catalog ETL & PostgreSQL sync
python -u scripts/extract_mtf_towers.py "<MTF_FOLDER_PATH>" mtf_towers_extracted.json
npx tsx scripts/load_mtf_towers.ts mtf_towers_extracted.json
```

## Azure App Service Quick Reference

- **Runtime:** Node 24 LTS (Linux, B2 Plan)
- **Build command:** `npm ci && npm run typecheck && npm run build`
- **Startup command:** `npm start` (`node server-node.mjs`)
- **Health probe:** `GET /health` → `200 OK` (`{"status":"ok","service":"vega-erp","timestamp":"..."}`)
