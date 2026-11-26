# VEGA ERP — Nordex Towers Procurement Platform

Enterprise procurement, sourcing, contracting, conversion, logistics, awarding, and financial tracking platform built with **React 19**, **TypeScript**, **Vite 7**, **TanStack Start**, **Tailwind CSS v4**, and **PostgreSQL + Drizzle ORM**.

## Requirements

- **Node.js 24 LTS** (`>= 24.0.0`)
- **PostgreSQL 16/18** (`vega` main schema + `powerbi_reports` read database)

## Environment Variables

Copy `.env.example` to `.env` for local development, or configure them in Azure App Service / Key Vault:

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Main PostgreSQL connection string (`vega`). |
| `DATABASE_URL_PBI` | Recommended | PowerBI Reports PostgreSQL connection string (`powerbi_reports`). Falls back to `DATABASE_URL` with `/powerbi_reports` if unset. |
| `PGSSLMODE` | No | SSL override (`require`, `verify-full`, `disable`). Automatically enabled for `*.postgres.database.azure.com`. |
| `PG_POOL_MAX` / `PG_PBI_POOL_MAX` | No | Max connections per pool (defaults: `10` / `5`). |
| `PORT` | No | HTTP listening port (default: `8080`, injected automatically by Azure App Service). |
| `APP_URL` | No | Public base URL for email links (e.g. `https://vega.nordex-online.com`). |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | No | Corporate SMTP settings for notifications (falls back to Ethereal test accounts in dev if unset). |
| `CAPA_PLANNING_FILE_PATH` | No | Optional server-side workbook path when syncing Capa Planning without manual upload. |

## Scripts

```bash
# Install dependencies
npm install

# Local development server (http://localhost:8080)
npm run dev

# Static type-checking
npm run typecheck

# Production build (outputs dist/client and dist/server)
npm run build

# Start Node 24 production server (Azure App Service startup command)
npm start
```

## Azure App Service Deployment

- **Runtime:** Node 24 LTS (Linux)
- **Build command:** `npm ci && npm run build`
- **Startup command:** `npm start` (`node server-node.mjs`)
- **Health probe:** `GET /health` → `200 OK` (`{"status":"ok","service":"vega-erp","timestamp":"..."}`)
