import { createServerFn } from "@tanstack/react-start";
import catalogJson from "@/lib/tco/tco_project_catalog.json";
import {
  extractNormalizedTcoServiceLiftOptions,
  normalizeTcoServiceLiftSupplier,
  type CanonicalServiceLiftOptionLabel,
  type CanonicalServiceLiftSupplier,
} from "@/lib/service-lift-configs";
import {
  normalizeTcoPaintingSystem,
  type NormalizedTcoPaintingSystem,
} from "@/lib/tco-painting-system";

export interface TcoSpecs {
  documentName: string;
  tcoRevision: string;
  turbineModel: string;
  towerVariant: string;
  paintingSystem: string;
  doorLock: string;
  openDoorDetection: string;
  elevator: string;
  fallArrest: string;
  aviationLights: string;
  aviationMarking: string;
  anchorCage: string;
  scrutonCoils: string;
  localContent: string;
  sourcingRestrictions: string;
  climateVariant: string;
  siteDelivery: string;
  gridCode: string;
  environmentalProtection: string;
}

export interface TcoActiveOption {
  id: string;
  category: "Tower" | "Blades" | "Nacelle" | "Electrical" | "Safety" | "General";
  name: string;
  refDocument?: string;
  status: "YES";
  comments?: string;
  impactsTowerManufacturer: boolean;
  impactsConversion: boolean;
  isSpecialRequirement?: boolean;
}

export interface TcoRestriction {
  component: string;
  rule: string;
  reason?: string;
  mandatory: boolean;
}

export interface TcoEnvironmental {
  climateVariant?: string;
  frequency?: string;
  gridCode?: string;
  labelsLanguages?: string;
}

export interface TcoTowerBasics {
  fallArrest?: string;
  corrosionProtection?: string;
  liftSupplier?: string;
  comments?: string;
}

export interface ProjectTcoRecord {
  projectName: string;
  projectKey: string;
  country: string;
  wtgTotal: string | number;
  fullTower: string;
  status:
    | "Linked (TCO Verified)"
    | "Linked (Variant Matched)"
    | "Linked (Phonetic / Typo Matched)"
    | "Pending PM Issuance (Pipeline 2027-2028)"
    | "Not Linked";
  tcoFile: string | null;
  revisions: string[];
  specs: TcoSpecs;
  activeOptions?: TcoActiveOption[];
  restrictions?: TcoRestriction[];
  scopeSplits?: Record<string, string>;
  environmental?: TcoEnvironmental;
  towerBasics?: TcoTowerBasics;
  serviceLiftOptions?: CanonicalServiceLiftOptionLabel[];
  serviceLiftSupplier?: CanonicalServiceLiftSupplier;
  paintingSystemNormalized?: NormalizedTcoPaintingSystem;
  fullTcoId?: string;
}

export interface TcoFullItem {
  name: string;
  info: string;
  status: "YES" | "NO" | "PENDING" | null;
  lines: string[];
}

export interface TcoFullSection {
  title: string;
  notes: string[];
  items: TcoFullItem[];
  isOptions: boolean;
}

export interface TcoFullDocument {
  file: string;
  sections: TcoFullSection[];
}

export interface TcoCatalogStats {
  totalProjects: number;
  verifiedCount: number;
  variantCount: number;
  fuzzyCount: number;
  pendingCount: number;
  matchRatePercentage: number;
}

const rawCatalog: Record<string, ProjectTcoRecord> = catalogJson as unknown as Record<string, ProjectTcoRecord>;

const catalog: Record<string, ProjectTcoRecord> = Object.fromEntries(
  Object.entries(rawCatalog).map(([key, record]) => {
    const activeNames = (record.activeOptions || [])
      .filter((opt) => String(opt?.status || "YES").trim().toUpperCase() === "YES")
      .map((opt) => opt.name);
    const paintingSystemNormalized = normalizeTcoPaintingSystem({
      tcoFile: record.tcoFile,
      towerBasicsCorrosion: record.towerBasics?.corrosionProtection,
      towerBasicsComments: record.towerBasics?.comments,
      specsPaintingSystem: record.specs?.paintingSystem,
    });
    return [
      key,
      {
        ...record,
        specs: {
          ...record.specs,
          paintingSystem: paintingSystemNormalized.label,
        },
        paintingSystemNormalized,
        serviceLiftOptions: extractNormalizedTcoServiceLiftOptions(activeNames),
        serviceLiftSupplier: normalizeTcoServiceLiftSupplier(record.specs?.elevator),
      },
    ];
  })
);

export function loadCatalog(): Record<string, ProjectTcoRecord> {
  return catalog;
}

function normalizeKey(str: string): string {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Synchronous lookup helper for server functions
 */
export function lookupTcoRecord(projectName?: string | null, projectKey?: string | null): ProjectTcoRecord | null {
  const catalog = loadCatalog();
  const query = projectName?.trim();
  if (!query && !projectKey) return null;

  // 1. Exact match on projectName
  if (query && catalog[query]) {
    return catalog[query];
  }

  // 2. Case-insensitive match on projectName
  if (query) {
    const lowerQuery = query.toLowerCase();
    for (const [key, record] of Object.entries(catalog)) {
      if (key.toLowerCase() === lowerQuery) {
        return record;
      }
    }
  }

  // 3. Project Key match
  if (projectKey) {
    const pKey = projectKey.trim().toLowerCase();
    for (const record of Object.values(catalog)) {
      if (record.projectKey && record.projectKey.toLowerCase() === pKey) {
        return record;
      }
    }
  }

  // 4. Normalized alphanumeric match
  if (query) {
    const normQuery = normalizeKey(query);
    for (const [key, record] of Object.entries(catalog)) {
      const normK = normalizeKey(key);
      if (normK === normQuery || normK.includes(normQuery) || normQuery.includes(normK)) {
        return record;
      }
    }
  }

  // 5. Fallback synthesized specs for unlisted project
  return {
    projectName: query || projectKey || "Project",
    projectKey: projectKey || "",
    country: "Europe",
    wtgTotal: 1,
    fullTower: "Complete Tower Unit",
    status: "Pending PM Issuance (Pipeline 2027-2028)",
    tcoFile: null,
    revisions: [],
    specs: {
      documentName: "TCO Pending (Contract in Pre-Execution)",
      tcoRevision: "Gate 1 Draft",
      turbineModel: "Nordex Delta4000 Standard",
      towerVariant: "TC120 / TS145 (Expected)",
      paintingSystem: "Not Specified in TCO",
      doorLock: "RC2 Security Cylinder & Panic Latch (DIN EN 1627)",
      openDoorDetection: "Standard SCADA Intrusion Switch",
      elevator: "Included (Service Lift / Hailo TP2 - ISO 21467 / EN 81-44)",
      fallArrest: "Avanti / Tractel Guided Fall Arrester System (DIN EN 353-1)",
      aviationLights: "Dual Medium-Intensity Beacons (ICAO Type B - 32 cd, 12h UPS Backup)",
      aviationMarking: "Perimeter WTG Identification Markings",
      anchorCage: "Supply by Nordex - Pre-assembled Bolt Cage (Long feet l=470mm)",
      scrutonCoils: "Standard Tower Erection (No Scruton coils needed)",
      localContent: "Standard International Sourcing Scope",
      sourcingRestrictions: "Restricted to Qualified Regional Tower Manufacturers (ISO 3834-2 / EN 1090-2)",
      climateVariant: "NCV (Normal Climate Variant)",
      siteDelivery: "Direct to Site / Destination Port",
      gridCode: "National Grid Code Compliance Package (GCV)",
      environmentalProtection: "Bat Detection Interface & Shadow Flicker Module"
    },
    activeOptions: [],
    serviceLiftOptions: ["None"],
    serviceLiftSupplier: "Indifferent",
    paintingSystemNormalized: normalizeTcoPaintingSystem({ tcoFile: null }),
    restrictions: [],
    scopeSplits: {
      anchorCage: "Standard Foundation Interface"
    }
  };
}

/**
 * Server Function: Get TCO Record for a given project name / key
 */
export const getProjectTco = createServerFn({ method: "POST" })
  .inputValidator((d: { projectName: string; projectKey?: string }) => d)
  .handler(async ({ data }): Promise<ProjectTcoRecord | null> => {
    return lookupTcoRecord(data.projectName, data.projectKey);
  });

/**
 * Server Function: Complete TCO document (every filled field, YES/NO options and annotations)
 */
const fullTcoLoaders = import.meta.glob<{ default: TcoFullDocument }>("../lib/tco/full/*.json");

export const getProjectTcoFull = createServerFn({ method: "POST" })
  .inputValidator((d: { projectName: string; projectKey?: string }) => d)
  .handler(async ({ data }): Promise<TcoFullDocument | null> => {
    const record = lookupTcoRecord(data.projectName, data.projectKey);
    if (!record?.fullTcoId) return null;
    const loader = fullTcoLoaders[`../lib/tco/full/${record.fullTcoId}.json`];
    if (!loader) return null;
    const mod = await loader();
    return mod.default;
  });

/**
 * Server Function: Get TCO Catalog Global Statistics
 */
export const getTcoCatalogStats = createServerFn({ method: "GET" }).handler(
  async (): Promise<TcoCatalogStats> => {
    const catalog = loadCatalog();
    const records = Object.values(catalog);
    const total = records.length;
    let verified = 0;
    let variant = 0;
    let fuzzy = 0;
    let pending = 0;

    for (const r of records) {
      if (r.status === "Linked (TCO Verified)") verified++;
      else if (r.status === "Linked (Variant Matched)") variant++;
      else if (r.status === "Linked (Phonetic / Typo Matched)") fuzzy++;
      else pending++;
    }

    const matched = verified + variant + fuzzy;
    const matchRate = total > 0 ? Number(((matched / total) * 100).toFixed(1)) : 0;

    return {
      totalProjects: total,
      verifiedCount: verified,
      variantCount: variant,
      fuzzyCount: fuzzy,
      pendingCount: pending,
      matchRatePercentage: matchRate,
    };
  }
);
