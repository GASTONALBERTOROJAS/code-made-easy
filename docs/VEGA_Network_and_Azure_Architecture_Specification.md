# M26-8288 VEGA Platform: Communication, Network, Firewall & Azure Architecture Specification

**Project:** M26-8288 – Comprehensive Tower Project Management Platform (VEGA)  
**Business Unit:** Steel Towers Sourcing & Procurement  
**Document Owner:** Rojas, Gaston Alberto (Project Manager - Business / Sourcing)  
**Target Audience:** Nordex IT Infrastructure (Felix Pacheco, Emilio Arias), IT Security & Data Privacy (Daniel Erbe), IT Project Management (Uriel Gonçalves), and BIAM (David Ciaurriz)  
**Classification:** Internal Confidential / IT Architecture & Security Specification  
**Status:** Approved for Implementation  

---

## Executive Summary

The **VEGA Platform (M26-8288)** centralizes and automates the procurement lifecycle, cost tracking, supplier allocations, RFQ tender workflows, and Sourcing Board approvals for the **Steel Towers** business unit at Nordex. 

This document defines the **network architecture, communication flows, subnet segregation, firewall rules (NSGs), and resource access boundaries** required to securely operate the platform and connect:
1. **Internal Nordex Users** (Sourcing, Commodity Buyers, Finance Controlling, Executive Board).
2. **External Tower Makers** (Qualified Fabricators: *Windar, Haizea, CSWind, GRI, Welcon, Cimtas, etc.*).
3. **Microsoft SharePoint Online / M365** (Corporate storage for Master Schedule baselines, specifications, and contracts).
4. **Target Microsoft Azure Cloud Services** for enterprise migration.

---

## 1. System Communication Flows & Architecture

The solution implements a **Zero Trust, 3-Tier Enterprise Architecture** ensuring complete isolation between public supplier endpoints and internal corporate data.

```mermaid
flowchart TD
    subgraph External["External Network (Public Internet)"]
        TM["Tower Makers (Suppliers)<br/>Windar, Haizea, CSWind, GRI, etc."]
    end

    subgraph Corporate["Nordex Corporate Network / Zscaler ZPA"]
        InternalUsers["Internal Users<br/>Sourcing, Finance, Management, VP"]
    end

    subgraph AzureCloud["Microsoft Azure Environment (VNet: 10.200.0.0/16)"]
        subgraph SubnetIngress["Ingress Subnet: snet-ingress-waf (10.200.1.0/24)"]
            WAF["Azure Application Gateway v2<br/>Web Application Firewall (WAF) & TLS Offloading"]
        end

        subgraph SubnetApp["App Tier Subnet: snet-app-tier (10.200.2.0/24)"]
            VEGA["VEGA App Service / Container Apps<br/>Node.js / React 19 / TanStack Start"]
        end

        subgraph SubnetDB["Database Subnet: snet-db-tier (10.200.3.0/24)"]
            DB[("Azure Database for PostgreSQL<br/>Flexible Server (Private Endpoint)")]
        end

        subgraph SecuritySecrets["Security & Identity"]
            KV["Azure Key Vault<br/>(Managed Identity Access)"]
            EntraID["Microsoft Entra ID<br/>(Corporate SSO & MFA)"]
        end
    end

    subgraph M365["Microsoft 365 SaaS (Azure Backbone)"]
        GraphAPI["Microsoft Graph API / SharePoint Online<br/>(Master Schedule & Specs)"]
    end

    %% Traffic flows
    InternalUsers -->|HTTPS:443 / Entra ID SSO| WAF
    TM -->|HTTPS:443 / Ephemeral Magic Link Token| WAF
    WAF -->|HTTP/HTTPS:443-8080 (VNet Peering)| VEGA
    VEGA -->|TCP:5432 (Private Endpoint Only)| DB
    VEGA -->|OAuth 2.0 Client Credentials / HTTPS:443| GraphAPI
    VEGA -->|Managed Identity / HTTPS:443| KV
    InternalUsers -.->|SAML 2.0 / OIDC Authentication| EntraID
```

---

## 2. Network Topography & Subnet Segregation

To guarantee network defense-in-depth, VEGA resides inside a dedicated **Azure Virtual Network (VNet)** (`10.200.0.0/16`) divided into strict functional subnets:

| Subnet Name | Address Space | Tier / Purpose | Exposed To | Network Access Controls |
| :--- | :--- | :--- | :--- | :--- |
| **`snet-ingress-waf`** | `10.200.1.0/24` | **Ingress / Reverse Proxy** (Azure Application Gateway with WAF v2) | Public Internet & Corporate WAN | Inbound HTTPS 443 with OWASP CRS inspection and SSL termination. |
| **`snet-app-tier`** | `10.200.2.0/24` | **Application Tier** (App Service / Azure Container Apps) | Internal VNet Only | No public IP. Only accepts routed traffic from `snet-ingress-waf`. Outbound VNet integration. |
| **`snet-db-tier`** | `10.200.3.0/24` | **Data Tier** (Azure PostgreSQL Flexible Server) | Application Subnet Only | 100% Private Endpoint. Public access disabled. Only accepts inbound on port 5432 from `snet-app-tier`. |
| **`snet-corp-wan`** | `10.0.0.0/8` *(Nordex LAN/ZPA)* | **Corporate Network** (Internal Buyers, Management, Directors) | Nordex Intranet | Connected via Nordex ExpressRoute / Azure Virtual WAN / Zscaler Private Access. |

---

## 3. Resource Access Control & Segregation Matrix

Strict segregation policies govern which resources each user group is permitted to access:

| Actor / Party | Permitted Resources & Endpoints | Prohibited / Restricted Endpoints | Authentication & Authorization |
| :--- | :--- | :--- | :--- |
| **Internal Users**<br/>*(Sourcing, Buyers, Finance, Sourcing Board)* | • Complete VEGA ERP Web Portal.<br/>• Commodity Modules (Steel, Flanges, Internals).<br/>• Conversion RFQs & SOW Allocation Rules.<br/>• Financial Controlling, Landed Cost simulations, & Executive Awarding sign-offs. | • Direct PostgreSQL connection (blocked).<br/>• Direct access to infrastructure underlying services. | **Microsoft Entra ID (SSO)** with Multi-Factor Authentication (MFA) and Role-Based Access Control (RBAC). |
| **Tower Makers (External Suppliers)**<br/>*(Windar, Haizea, CSWind, GRI, etc.)* | • **Exclusively** the Supplier Quoting Portal path: `/portal/*` (e.g. `/portal?token=JWT_HMAC_EXPIRABLE`).<br/>• Input of conversion prices, gross steel tonnage, flange currency exchange rate, and RFQ submission. | • **All internal routes** (`/financial/*`, `/steel/*`, `/flanges/*`, `/internals/*`, `/admin/*`).<br/>• Direct database access (blocked).<br/>• Direct SharePoint access (blocked).<br/>• Other suppliers' bids/quotes (strictly isolated). | **Cryptographic Token (Magic Link)** generated upon RFQ dispatch with time-to-live (TTL) expiration and single-supplier isolation. |
| **VEGA Application Server**<br/>*(System Service Principal)* | • Azure Database for PostgreSQL (Port 5432).<br/>• Microsoft Graph API / SharePoint Online (`https://graph.microsoft.com`).<br/>• Azure Key Vault (Secrets & Connection strings). | • External untrusted internet outbound connections. | **Azure System-Assigned Managed Identity** (Zero stored passwords in source code). |
| **SharePoint Online**<br/>*(M365 Corporate Tenant)* | • Accessible **only** by the VEGA server-side process via Graph API to read Master Schedule Excel files and store contract attachments. | • Direct access by Tower Makers (strictly blocked). | **OAuth 2.0 Client Credentials Grant** with scoped Application Permissions (`Files.ReadWrite.All`, `Sites.Read.All`). |

---

## 4. Firewall & Network Security Group (NSG) Rules

The following firewall and NSG rules must be applied across the perimeter and internal subnets:

### A. Inbound Security Rules (Ingress & NSG)

| Priority | Rule Name | Source | Source Port | Destination | Destination Port | Protocol | Action | Description / Justification |
| :---: | :--- | :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| **100** | `Allow_Corp_HTTPS_WAF` | Nordex Corporate WAN / Zscaler (`10.0.0.0/8`) | Any | `snet-ingress-waf` | `443` | TCP | **ALLOW** | Corporate user access to VEGA platform with Entra ID SSO. |
| **110** | `Allow_TowerMakers_HTTPS_WAF` | Public Internet (`0.0.0.0/0`) *(Geo-filtered to EU, US, TR, CN)* | Any | `snet-ingress-waf` | `443` | TCP | **ALLOW** | External supplier RFQ quoting portal (`/portal/*`) inspected by WAF. |
| **120** | `WAF_URL_Path_Restriction` | Public Internet (`0.0.0.0/0`) | Any | Path != `/portal/*` and Path != `/_build/*` | `443` | TCP | **DENY** | Blocks all external attempts to access internal ERP management routes. |
| **200** | `Allow_WAF_to_AppTier` | `snet-ingress-waf` (`10.200.1.0/24`) | Any | `snet-app-tier` (`10.200.2.0/24`) | `8080`, `443` | TCP | **ALLOW** | Forwarding validated web requests from WAF to Node.js / TanStack Start server. |
| **210** | `Deny_Direct_AppTier_Inbound` | Internet / Any | Any | `snet-app-tier` (`10.200.2.0/24`) | Any | Any | **DENY** | Prevents direct access to application servers bypassing WAF inspection. |
| **300** | `Allow_AppTier_to_PostgreSQL` | `snet-app-tier` (`10.200.2.0/24`) | Any | `snet-db-tier` (`10.200.3.0/24`) | `5432` | TCP | **ALLOW** | Drizzle ORM queries from VEGA application to PostgreSQL Flexible Server. |
| **310** | `Deny_All_Other_to_PostgreSQL` | Any (`*`) | Any | `snet-db-tier` (`10.200.3.0/24`) | Any | Any | **DENY** | Complete database perimeter shielding (no public or office direct IP access). |
| **999** | `Deny_Management_Ports` | Any (`*`) | Any | Entire VNet (`10.200.0.0/16`) | `22`, `3389`, `80` | TCP | **DENY** | Disables SSH, RDP, and non-encrypted HTTP across the infrastructure. |

### B. Outbound Security Rules (Egress)

| Priority | Rule Name | Source | Destination | Dest. Port | Protocol | Action | Description / Justification |
| :---: | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **100** | `Allow_AppTier_to_DB` | `snet-app-tier` | `snet-db-tier` | `5432` | TCP | **ALLOW** | Relational database transactions. |
| **110** | `Allow_AppTier_to_GraphAPI` | `snet-app-tier` | `AzureActiveDirectory` & `Microsoft.SharePoint` (Service Tags) | `443` | TCP | **ALLOW** | SharePoint file synchronization and Master Schedule extraction via Microsoft Graph. |
| **120** | `Allow_AppTier_to_KeyVault` | `snet-app-tier` | `AzureKeyVault` (Service Tag) | `443` | TCP | **ALLOW** | Retrieval of database credentials, encryption salts, and application secrets. |
| **130** | `Allow_AppTier_to_AppInsights` | `snet-app-tier` | `AzureMonitor` (Service Tag) | `443` | TCP | **ALLOW** | Application telemetry, error logging, and audit trail metrics. |
| **900** | `Deny_All_Other_Outbound` | `snet-app-tier` | Internet (`0.0.0.0/0`) | Any | Any | **DENY** | Blocks arbitrary egress traffic to prevent data exfiltration. |

---

## 5. Target Microsoft Azure Services & Migration Stack

The following native Azure services are planned for the production deployment of VEGA, adhering to **Nordex Cloud Architecture & Security Standards**:

```mermaid
graph LR
    subgraph Compute["1. Compute & Application"]
        AppService["Azure App Service (Linux)<br/>or Azure Container Apps (ACA)"]
    end

    subgraph Data["2. Enterprise Database"]
        Postgres["Azure Database for PostgreSQL<br/>Flexible Server (v16+)"]
    end

    subgraph Security["3. Identity & Network Security"]
        Entra["Microsoft Entra ID (SSO / MFA)"]
        WAF_GW["Azure Application Gateway v2 (WAF)"]
        AKV["Azure Key Vault (Managed Identity)"]
        VNet["Azure Virtual Network (VNet & NSGs)"]
    end

    subgraph StorageIntegration["4. Storage & Integration"]
        Graph["Microsoft Graph API (SharePoint)"]
        Blob["Azure Blob Storage (Private Endpoint)"]
    end

    subgraph DevOps["5. DevOps & Observability"]
        ADO["Azure DevOps CI/CD Pipelines"]
        AppInsights["Azure Monitor & Application Insights"]
    end

    WAF_GW --> AppService
    AppService --> Postgres
    AppService --> AKV
    AppService --> Entra
    AppService --> Graph
    AppService --> Blob
    AppService --> AppInsights
    ADO --> AppService
```

### 1. Compute & Hosting Tier
- **Azure App Service (Linux)** or **Azure Container Apps (ACA):**
  - Runs the containerized Node.js 22 / TanStack Start / React 19 application.
  - Native VNet Integration for private egress communication.
  - Automatic scaling based on CPU and memory thresholds during high-load tender campaigns.

### 2. Database Tier
- **Azure Database for PostgreSQL (Flexible Server):**
  - Fully managed PostgreSQL engine compatible with Drizzle ORM.
  - **Network Isolation:** Private Access via VNet Integration / Private Endpoint (zero public IP).
  - **High Availability:** Zone-redundant failover with 99.99% SLA.
  - **Backup & Recovery:** Daily geo-redundant automated backups with point-in-time restore (PITR) up to 35 days.
  - **Encryption:** Storage encrypted with Customer-Managed Keys (CMK) / Azure Key Vault.

### 3. Identity, Access & Perimeter Security
- **Microsoft Entra ID (formerly Azure Active Directory):**
  - Corporate Single Sign-On (SSO) with Multi-Factor Authentication (MFA).
  - Role-Based Access Control (RBAC) groups:
    - `VEGA-Procurement-Buyers` (Commodity sourcing managers).
    - `VEGA-Financial-Controllers` (Controlling & CapEx specialists).
    - `VEGA-Sourcing-Board` (Executive VP, Head of Steel Towers for official project sign-offs).
- **Azure Key Vault:**
  - Secure hardware-security-module (HSM) backed store for database connection strings, JWT signing keys, and API tokens.
  - Integration with **Azure Managed Identity** ensures zero credentials are stored in git repositories or plain configuration files.
- **Azure Application Gateway with WAF v2:**
  - Provides SSL/TLS termination with corporate Nordex certificates.
  - Web Application Firewall running OWASP Core Rule Set (CRS 3.2) defending against SQL injection, cross-site scripting (XSS), and automated scraping.
  - URL Path-based routing: restricts public exposure strictly to `/portal/*`.

### 4. Enterprise Integration & Storage
- **Microsoft Graph API & Azure App Registration:**
  - Enterprise connector to Nordex SharePoint Online document libraries.
  - Automatically ingests Master Schedule Excel updates and uploads signed award dossiers.
- **Azure Blob Storage (with Private Endpoint):**
  - Secure, hot/cool tiered storage for technical RFQ drawings, weld pass certificates, and PDF documentation with short-lived Shared Access Signatures (SAS).

### 5. Observability, Monitoring & CI/CD
- **Application Insights & Azure Monitor:**
  - End-to-end distributed tracing across frontend and server functions.
  - Structured audit logging for contract overrides and executive approvals.
  - Proactive alerts for server latency, error spikes, and failed login attempts.
- **Azure DevOps:**
  - Standardized Git repository with branch policies (main, develop, feature branches).
  - Multi-stage CI/CD pipelines executing linting, TypeScript type-checking (`tsc --noEmit`), automated tests, and Docker container build/deployment.

---

## 6. Summary Matrix: Direct Answers to IT Questionnaire

| IT Questionnaire Item | Official Technical Response for VEGA (M26-8288) |
| :--- | :--- |
| **Communication Flows involving Internal Users, Tower Makers, & SharePoint** | • **Internal Users:** Access full ERP via HTTPS 443 with Entra ID SSO from corporate network.<br>• **Tower Makers:** Access isolated quoting portal (`/portal/*`) via HTTPS 443 over public internet using expirable token links.<br>• **SharePoint:** Accessed exclusively by VEGA backend servers via Microsoft Graph API (HTTPS 443) using OAuth 2.0; external suppliers have zero direct access. |
| **Firewall Rules to be Applied** | • **Inbound to WAF:** Allow TCP 443 from Corporate WAN (all paths) and Internet (path restricted to `/portal/*`).<br>• **App Gateway to App Service:** Allow TCP 8080/443 within VNet.<br>• **App Service to PostgreSQL:** Allow TCP 5432 via Private Endpoint only.<br>• **Deny All:** Inbound 5432 to DB from non-app sources, and all ports 22, 3389, 80 across VNet. |
| **Relevant Subnets for Users** | • **Ingress / WAF Subnet:** `10.200.1.0/24` (App Gateway v2).<br>• **App Service Subnet:** `10.200.2.0/24` (Compute / Node.js).<br>• **Database Subnet:** `10.200.3.0/24` (PostgreSQL Private Endpoint).<br>• **Internal Users:** Nordex Corporate LAN / Zscaler range (`10.0.0.0/8`).<br>• **Tower Makers:** External Internet (`0.0.0.0/0`). |
| **Resources that each Party should Access** | • **Internal Users:** Complete VEGA ERP interface, modules, financial analysis, and awarding boards.<br>• **Tower Makers:** Single RFQ quote submission form corresponding strictly to their issued tender token.<br>• **VEGA App:** PostgreSQL DB, Key Vault secrets, and SharePoint Graph API documents. |
| **Required Ports & Protocols** | • **HTTPS (TCP 443 / TLS 1.3):** For all client-to-WAF, WAF-to-App, and App-to-SharePoint communications.<br>• **TCP 5432:** For App-to-PostgreSQL database transactions over private endpoint. |

---

*Document generated for project M26-8288 VEGA Platform. For questions or technical review, contact Gaston Alberto Rojas (Sourcing Project Manager) or Uriel Gonçalves (IT Project Manager).*
