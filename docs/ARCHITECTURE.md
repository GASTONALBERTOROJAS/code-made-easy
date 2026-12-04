# VEGA ERP — Technical Architecture Documentation

**Project:** M26-8288 — Comprehensive Tower Project Management Platform (VEGA ERP)  
**Business Unit:** Nordex Global Supply Chain — Steel Towers Sourcing & Procurement  
**Status:** Production-Ready Architecture Baseline (v2.0)  
**Last Updated:** 2026-12-04  

> **Architecture Alignment Note:** An early conceptual diagram for VEGA listed *Next.js 14 + Prisma ORM + next-intl*. During implementation, the team standardized on **React 19 + TypeScript + Vite 7 + TanStack Start + Drizzle ORM** running on **Node.js 24 LTS** to eliminate Vercel/Next.js framework lock-in, reduce runtime complexity on Azure App Service, and keep the codebase aligned with standard React + TypeScript development skills. All planned **Microsoft Azure** infrastructure components (Azure App Service B2, Azure Database for PostgreSQL Flexible Server, Microsoft Entra ID, Azure Key Vault, Azure Blob Storage, Azure Communication Services, Microsoft Graph / SharePoint, and Azure DevOps) remain unchanged.

---

## 1. Technology Stack

| Layer | Technology | Version | Purpose |
| --- | --- | --- | --- |
| **UI Library** | React | 19.2 | Component-based user interface |
| **Language** | TypeScript | 5.8 (strict) | End-to-end static type safety across UI, server functions, and DB queries |
| **Build & Bundler** | Vite | 7.3 | Fast ESM dev server, production bundling (`dist/client` & `dist/server`), route code splitting |
| **Full-Stack Framework** | TanStack Start & TanStack Router | 1.167+ | File-based typed routing (`src/routes/`) and typed RPC server functions (`createServerFn`) |
| **Data Fetching & Caching** | TanStack Query | 5.83 | Client-side caching, invalidation, and reactive state synchronization |
| **Styling & UI Kit** | Tailwind CSS v4 + Radix UI | 4.2 | Corporate Nordex theme (`src/styles.css`) and accessible UI primitives (`src/components/ui/`) |
| **Runtime Server** | Node.js LTS | 24.x | Standalone HTTP server (`server-node.mjs`) serving static assets + SSR/RPC routes + `/health` |
| **Database** | PostgreSQL | 16 / 18 | Primary relational store (`vega` + read-only `powerbi_reports`), schemas `03_entrega` & `02_procesado` |
| **ORM & Validation** | Drizzle ORM + Zod | 0.45 / 3.24 | Typed SQL queries (`src/db/migrations/schema.ts`) and runtime input validation |
| **PDF & Documents** | PDFKit & SheetJS (`xlsx`) | 0.21 / 0.18 | Official quotation receipt PDFs, award confirmation PDFs, and Excel/CSV import-export |
| **Email Transport** | Nodemailer | 9.0 | Corporate SMTP / Azure Communication Services dispatch (with Ethereal dev fallback) |
| **ETL Tooling** | Python (`openpyxl`, `pymupdf`) + `tsx` | Python 3.11+ | Automated ingestion of MTF Tower Engineering drawings/Excels and Capacity Planning workbooks |
| **Internationalization** | Custom React Context (`src/lib/i18n.tsx`) | — | Lightweight ES / EN localization via `useI18n()` hook |

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Users["Users & External Partners"]
        Internal["Nordex Internal Users<br/>(Buyers, Finance, VP, Directors)"]
        Suppliers["External Tower Makers<br/>(KGW, Welcon, Windar, Haizea, etc.)"]
    end

    subgraph Azure["Microsoft Azure — Resource Group: VEGA"]
        WAF["Azure Application Gateway<br/>(WAF v2 + TLS)"]
        Entra["Microsoft Entra ID<br/>(SSO OIDC + MFA + RBAC)"]
        App["Azure App Service (Linux B2)<br/>Node.js 24 LTS · server-node.mjs<br/>React 19 + TanStack Start + Drizzle ORM"]
        PG[("Azure Database for PostgreSQL<br/>Flexible Server (Private Endpoint)<br/>Schemas: 03_entrega & 02_procesado")]
        KV["Azure Key Vault<br/>(DB URLs, SSO & Mail Secrets)"]
        Blob["Azure Blob Storage<br/>(Attachments & Documents)"]
        Mail["Azure Communication Services<br/>/ Corporate SMTP"]
        Graph["Microsoft Graph API<br/>(SharePoint Online Sync)"]
    end

    Internal -->|HTTPS / Entra ID SSO| WAF
    Suppliers -->|HTTPS / Signed Portal Token| WAF
    WAF --> App
    App <-->|OIDC / Session Validation| Entra
    App <-->|TLS TCP 5432| PG
    App -->|Managed Identity| KV
    App <--> Blob
    App -->|RFQ & Award PDFs| Mail
    App <--> Graph
```

*(For full VNet subnet topology, NSGs, and firewall rules, see [VEGA_Network_and_Azure_Architecture_Specification.md](./VEGA_Network_and_Azure_Architecture_Specification.md).)*

---

## 3. Rendering & Execution Model

VEGA uses a **Hybrid SSR + SPA** model tailored to transactional enterprise applications:

1. **Initial Page Load & Server Functions (Server-Side):**
   - `server-node.mjs` serves hashed static assets from `dist/client/` directly and delegates application routes and RPC calls to the TanStack Start server bundle (`dist/server/server.js`).
   - All database reads/writes, Entra ID session verification, PDF generation, and SMTP dispatch run strictly on the server via `createServerFn` modules in `src/functions/`. Database credentials and secrets are never exposed to the browser.
2. **In-App Navigation (SPA):**
   - Once loaded, client-side navigation between routes uses TanStack Router + TanStack Query, delivering responsive SPA transitions without full-page reloads.
3. **No Static Site Generation (SSG):**
   - SSG is intentionally not used because project schedules, contract balances, RFQ quotes, CBAM prices, and awarding statuses are live transactional data.

---

## 4. Repository Structure & Module Map

```text
├── server-node.mjs               # Production Node.js 24 HTTP server & /health endpoint
├── vite.config.ts                # Vite 7 + TanStack Start + Tailwind CSS v4 configuration
├── scripts/                      # Repeatable ETL & data loaders (MTF Towers, migrations)
├── docs/                         # Technical architecture, runbooks, network specs, user guides
└── src/
    ├── db/
    │   ├── index.ts              # PostgreSQL connection pools (vega + powerbi_reports) with Azure SSL
    │   └── migrations/schema.ts  # Drizzle ORM schema (93 relational tables)
    ├── functions/                # Server Functions (createServerFn + Zod validation)
    ├── server/                   # Server-only services (Entra ID auth, mailer, PDF generators, CBAM engine)
    ├── lib/                      # Shared domain engines (CBAM, Internals assignment, i18n, RBAC roles)
    ├── components/               # Reusable React components & Radix UI primitives (components/ui/)
    └── routes/                   # 46 file-based TanStack Start routes
```

### Functional Modules (46 Route Files)

| Module | Routes | Key Capabilities |
| --- | --- | --- |
| **Executive Dashboard & Projects** | `/dashboard`, `/projects`, `/projects/$id` | Master Schedule overview, project KPIs, Capacity Planning CW schedules, TCO specs |
| **Tower Engineering Catalog** | `/towers` | Centralized MTF Tower catalog (`212` configs, `910` sections, `1,813` flanges, `10,903` shell plates), Status 25/40/50 & design maturity, CSV export |
| **Steel Plates** | `/steel/*` (`contracts`, `projects`, `rules`, `suppliers`, `analysis`, `comparison`) | Mill contracts, monthly quotas, regional/manufacturer allocation rules, project coverage matrix, batch surcharges |
| **Flanges & Door Frames** | `/flanges/*` (`contracts`, `projects`, `rules`, `suppliers`, `catalog`, `analysis`) | Tiered diameter pricing, country-scoped rates, Tower BOM weights, allocation rules & CBAM flags |
| **Tower Internals** | `/internals/*` (`pricelists`, `contracts`, `projects`, `rules`, `suppliers`) | 2026/2027 multi-category price lists, Anchor Cage FET & FX optimizer, BOM catalog, component assignments, logistics tiers |
| **Tower Conversion & RFQs** | `/conversion`, `/conversion/projects`, `/conversion/rules` | Tower manufacturer capacity limits, RFQ generation & dispatch, multi-model quotes, landed cost breakdown, GSM rules, audit log |
| **External Supplier Portals** | `/portal/quote`, `/portal/logistics` | Isolated token-based portal for tower makers (single-tower entry, multi-model tabs, save draft, dynamic `5. OTHERS` items, live PDF receipt) and logistics quotes |
| **Logistics** | `/logistics` | Sea/inland transport evaluation templates (POL/POD, pre-run, main-run, CO2 tax, bunker hedging) & automated logistics team email notifications |
| **Awarding & Sourcing Board** | `/awarding` | Multi-supplier WTG split allocation, strict VP Segregation of Duties (Buyer proposes → VP approves/rejects), immutable audit trail, **automated Award Confirmation email + PDF** to awarded supplier(s) |
| **Financial Dept & EU CBAM** | `/financial` | Consolidated cost baselines vs. commercial benchmarks (Gate 3/4), EU CBAM master parameters & ETS quarterly/forecast pricing, customs imports & certificate tracking |
| **Identity & Administration** | `/login`, `/auth/callback`, `/users`, `/settings` | Microsoft Entra ID OIDC SSO login, RBAC user directory (`7` roles), system settings |

---

## 5. Data Architecture (PostgreSQL + Drizzle ORM)

All schemas are defined in [src/db/migrations/schema.ts](../src/db/migrations/schema.ts) (**93 tables** across `03_entrega` and `02_procesado`):

- **Master Schedule & Production Planning:** `db_master_schedule`, `db_project_tower_production_schedules`, `db_tower_models`, `db_tower_bom`, `commercialsales_projects_costs_cleaned`
- **MTF Tower Engineering Catalog:** `db_tower_engineering_master`, `db_tower_engineering_sections`, `db_tower_engineering_flanges`, `db_tower_engineering_shells`
- **Steel Commodity:** `db_steel_contracts`, `db_steel_contract_prices`, `db_steel_contract_manufacturers`, `db_steel_contract_grades`, `db_steel_contract_quotas`, `db_steel_contract_surcharges`, `db_steel_contract_history`, `db_steel_suppliers`, `db_steel_supplier_contacts`, `db_steel_allocation_rules`, `db_steel_project_assignments`
- **Flanges & Door Frames:** `db_flanges_contracts`, `db_flanges_contract_prices`, `db_flanges_contract_price_countries`, `db_flanges_contract_manufacturers`, `db_flanges_freight_costs`, `db_flanges_contract_grades`, `db_flanges_contract_quotas`, `db_flanges_contract_surcharges`, `db_flanges_contract_history`, `db_flanges_suppliers`, `db_flanges_supplier_contacts`, `db_flanges_allocation_rules`, `db_flanges_project_assignments`, `db_advanced_allocation_rules`, `db_advanced_allocation_actions`
- **Internals & Anchor Cages:** `db_internals_towers`, `db_internals_tower_components`, `db_internals_component_catalog`, `db_internals_categories`, `db_internals_tower_bom_items`, `db_internals_pricelists`, `db_internals_pricelist_items`, `db_internals_anchor_cage_fet_map`, `db_internals_market_indices`, `db_internals_tariffs`, `db_internals_contracts` (+ prices/manufacturers/models/quotas/surcharges/history), `db_internals_logistics_contracts`, `db_internals_logistics_tiers`, `db_internals_project_assignments`, `db_internals_component_assignments`
- **Conversion, RFQs & Logistics:** `db_conversion_manufacturers`, `db_conversion_manufacturer_contacts`, `db_conversion_manufacturer_capacity`, `db_conversion_manufacturer_logistics_routes`, `db_conversion_projects`, `db_conversion_project_assignments`, `db_conversion_rfqs`, `db_conversion_rfq_bom_items`, `db_conversion_rfq_conversion_items`, `db_conversion_rfq_audit_log`, `db_conversion_gsm_rules`, `db_conversion_allocation_rules`, `db_contract_override_notifications`, `db_project_logistics_evaluations`, `db_project_logistics_items`
- **Awarding & Governance:** `db_awarding_decisions` (including VP sign-off, frozen CBAM forecast, and supplier award notification tracking), `db_awarding_allocations`, `db_awarding_comments`, `db_awarding_audit_log`, `db_user_notifications`
- **Financial & EU CBAM:** `db_project_cbam_costs`, `db_cbam_parameters`, `db_cbam_ets_prices`, `db_cbam_customs_imports`, `db_cbam_import_allocations`, `db_cbam_certificate_purchases`
- **Auth & RBAC:** `db_users`, `db_user_sessions`, `db_auth_oauth_states`

---

## 6. Security, Authentication & Governance

1. **Internal Users — Microsoft Entra ID (OIDC + PKCE):**
   - Implemented in [src/server/entra-auth.ts](../src/server/entra-auth.ts).
   - Uses OAuth 2.0 Authorization Code Flow with PKCE (`db_auth_oauth_states`), HTTP-only session cookies (`vega_session`) stored hashed (SHA-256) in `db_user_sessions`, and domain allow-listing (`AZURE_AD_ALLOWED_DOMAINS`).
   - Role-Based Access Control (RBAC) across 7 corporate roles: `director`, `steel`, `flanges`, `internals`, `conversion`, `awarding`, `financial`.
   - **Segregation of Duties (SoD)** enforced server-side in Awarding: Buyers propose WTG allocations and submit for VP approval; only the Vice President can execute final approval/rejection; finalized awards are immutably locked.
2. **External Suppliers — Scoped Token Isolation:**
   - Tower manufacturers never authenticate into Entra ID or internal ERP routes.
   - Access is restricted strictly to `/portal/quote?token=<uuid>` with time-limited token expiration (`token_expires_at`) and 24-hour post-submission grace period, scoped exclusively to that supplier's own RFQ.
3. **Database & Transport Security:**
   - Automatic TLS/SSL enforcement in [src/db/index.ts](../src/db/index.ts) whenever `DATABASE_URL` targets `*.postgres.database.azure.com` or `PGSSLMODE=require`.
   - Zero secrets stored in source code; all credentials loaded from environment variables / Azure Key Vault.

---

## 7. Maintainability & Long-Term Supportability

- **Standard React Skills:** Over 90% of the codebase is standard React 19, TypeScript, Tailwind CSS, and TanStack Query/Router—maintainable by any standard React/Node.js developer without Next.js-specific expertise.
- **No Hosting Lock-In:** Runs on any standard Node.js 24 LTS runtime (Azure App Service, Azure Container Apps, AKS, or on-premise Linux/Windows) via the 150-line `server-node.mjs` wrapper.
- **Clean Backend Separation:** All business logic and Drizzle queries live in `src/functions/*.ts` and `src/server/*.ts`. If an independent REST API layer is ever required in the future, server functions can be extracted without rewriting UI components.
- **Database Portability:** Standard PostgreSQL schemas and Drizzle ORM mean local development and Azure Database for PostgreSQL Flexible Server share the exact same schema and SQL dialect with zero code changes required for cloud migration.
