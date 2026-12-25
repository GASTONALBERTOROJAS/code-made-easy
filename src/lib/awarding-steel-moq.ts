export type SteelMoqBundleStatus = "reached" | "shortfall" | "no_moq";

export interface SteelContractRouteLike {
  contractId: string;
  region?: string | null;
  manufacturerName?: string | null;
  moq?: number | null;
}

export interface AwardingProjectSteelMoqEntry {
  entryId: string;
  projectKey: string;
  projectName: string;
  awardingStatus: string;
  steelMill: string;
  steelContractId: string;
  steelContractName: string;
  destinationRegion: string;
  towerManufacturer: string;
  towerModel: string;
  wtgCount: number;
  netSteelTonnes: number;
  grossSteelTonnes: number;
  moqTonnes: number | null;
  source: "rfq" | "steel_assignment";
  rfqId?: string | null;
}

export interface SteelMoqBundle {
  bundleKey: string;
  steelMill: string;
  steelContractId: string;
  steelContractName: string;
  destinationRegion: string;
  moqTonnes: number | null;
  status: SteelMoqBundleStatus;
  combinedGrossTonnes: number;
  combinedNetTonnes: number;
  totalWtg: number;
  selectedProjectCount: number;
  totalProjectCount: number;
  progressPct: number;
  /** Positive = surplus above MOQ; negative = shortfall needed to reach MOQ; 0 if no MOQ */
  deltaTonnes: number;
  entries: AwardingProjectSteelMoqEntry[];
}

export interface SteelMoqPortfolioSummary {
  totalBundles: number;
  reachedCount: number;
  shortfallCount: number;
  noMoqCount: number;
  totalCombinedGrossTonnes: number;
  totalCombinedNetTonnes: number;
}

const EXCLUDED_DEFAULT_STATUSES = new Set(["rejected", "revision_requested"]);

const REGION_FROM_COUNTRY_MAP: Record<string, string> = {
  turkey: "Turkey",
  tr: "Turkey",
  turkiye: "Turkey",
  türkiye: "Turkey",
  spain: "Europe",
  es: "Europe",
  germany: "Europe",
  de: "Europe",
  portugal: "Europe",
  pt: "Europe",
  france: "Europe",
  fr: "Europe",
  denmark: "Europe",
  dk: "Europe",
  poland: "Europe",
  pl: "Europe",
  italy: "Europe",
  it: "Europe",
  greece: "Europe",
  gr: "Europe",
  uk: "Europe",
  "united kingdom": "Europe",
  sweden: "Europe",
  finland: "Europe",
  austria: "Europe",
  china: "Asia",
  cn: "Asia",
  vietnam: "Asia",
  vn: "Asia",
  korea: "Asia",
  kr: "Asia",
  "south korea": "Asia",
  indonesia: "Asia",
  id: "Asia",
  india: "Asia",
  in: "Asia",
  usa: "Americas",
  us: "Americas",
  "united states": "Americas",
  mexico: "Americas",
  mx: "Americas",
  brazil: "Americas",
  br: "Americas",
};

function normalizeToken(raw: string | null | undefined): string {
  return (raw || "")
    .trim()
    .toLowerCase()
    .replace(/-[a-z]{2}$/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeDestinationRegion(
  regionOrCountry: string | null | undefined
): string {
  const cleaned = (regionOrCountry || "").trim();
  if (!cleaned) return "Unassigned Region";
  const lower = cleaned.toLowerCase();
  if (lower === "eu" || lower === "emea" || lower === "europe") return "Europe";
  if (lower === "tr" || lower === "turkey" || lower === "türkiye") return "Turkey";
  if (lower === "apac" || lower === "asia") return "Asia";
  if (lower === "americas" || lower === "na" || lower === "latam" || lower === "us") {
    return "Americas";
  }
  if (REGION_FROM_COUNTRY_MAP[lower]) {
    return REGION_FROM_COUNTRY_MAP[lower];
  }
  return cleaned;
}

/**
 * Resolves the exact Steel Mill route MOQ and destination region from
 * `db_steel_contract_manufacturers` for a given contract and Tower Manufacturer.
 * Fail-closed: returns `moqTonnes: null` when no MOQ is defined on the contract.
 */
export function resolveSteelContractRouteMoq(params: {
  routes: ReadonlyArray<SteelContractRouteLike>;
  contractId: string;
  towerManufacturer?: string | null;
  fallbackRegionOrCountry?: string | null;
}): { moqTonnes: number | null; destinationRegion: string } {
  const contractRoutes = params.routes.filter((r) => r.contractId === params.contractId);
  const fallbackRegion = normalizeDestinationRegion(params.fallbackRegionOrCountry);

  if (contractRoutes.length === 0) {
    return { moqTonnes: null, destinationRegion: fallbackRegion };
  }

  const normTm = normalizeToken(params.towerManufacturer);
  if (normTm) {
    // 1. Exact normalized manufacturer match (e.g. "EIFFAGE" <-> "EIFFAGE-ES", "Gesbey" <-> "Gesbey-TR")
    const exactRoute = contractRoutes.find(
      (r) => normalizeToken(r.manufacturerName) === normTm
    );
    if (exactRoute) {
      const moq = Number(exactRoute.moq) > 0 ? Number(exactRoute.moq) : null;
      return {
        moqTonnes: moq,
        destinationRegion: exactRoute.region
          ? normalizeDestinationRegion(exactRoute.region)
          : fallbackRegion,
      };
    }

    // 2. Partial containment match (e.g. "Windar Aviles" <-> "Windar")
    const partialRoute = contractRoutes.find((r) => {
      const rm = normalizeToken(r.manufacturerName);
      return rm.length >= 4 && normTm.length >= 4 && (rm.includes(normTm) || normTm.includes(rm));
    });
    if (partialRoute) {
      const moq = Number(partialRoute.moq) > 0 ? Number(partialRoute.moq) : null;
      return {
        moqTonnes: moq,
        destinationRegion: partialRoute.region
          ? normalizeDestinationRegion(partialRoute.region)
          : fallbackRegion,
      };
    }
  }

  // 3. Region match on the contract
  const regionRoutes = contractRoutes.filter(
    (r) => normalizeDestinationRegion(r.region) === fallbackRegion
  );
  if (regionRoutes.length > 0) {
    const moqs = regionRoutes
      .map((r) => Number(r.moq) || 0)
      .filter((m) => m > 0);
    return {
      moqTonnes: moqs.length > 0 ? Math.max(...moqs) : null,
      destinationRegion: fallbackRegion,
    };
  }

  // 4. Fallback to first route's region only if fallbackRegion was unassigned
  const firstRoute = contractRoutes[0];
  const moqs = contractRoutes.map((r) => Number(r.moq) || 0).filter((m) => m > 0);
  return {
    moqTonnes: moqs.length > 0 ? Math.max(...moqs) : null,
    destinationRegion:
      fallbackRegion !== "Unassigned Region"
        ? fallbackRegion
        : normalizeDestinationRegion(firstRoute.region),
  };
}

/**
 * Deduplicates competing RFQs for the same project inside the same
 * `(steelContractId, destinationRegion)` bundle so a project's Gross Steel tonnage
 * is never double-counted when multiple Tower Manufacturers bid for the same project.
 */
export function deduplicateProjectBundleEntries(
  entries: ReadonlyArray<AwardingProjectSteelMoqEntry>
): AwardingProjectSteelMoqEntry[] {
  const byProjectAndBundle = new Map<string, AwardingProjectSteelMoqEntry>();

  for (const entry of entries) {
    const key = [
      entry.projectKey.trim().toLowerCase(),
      entry.steelContractId.trim().toLowerCase(),
      entry.destinationRegion.trim().toLowerCase(),
    ].join("::");

    const existing = byProjectAndBundle.get(key);
    if (!existing) {
      byProjectAndBundle.set(key, { ...entry });
      continue;
    }

    // Prefer RFQ source over steel assignment, or higher Gross Steel / higher MOQ
    const combinedTms = Array.from(
      new Set(
        [existing.towerManufacturer, entry.towerManufacturer]
          .flatMap((s) => s.split(","))
          .map((s) => s.trim())
          .filter(Boolean)
      )
    ).join(", ");

    const bestMoq =
      existing.moqTonnes !== null && entry.moqTonnes !== null
        ? Math.max(existing.moqTonnes, entry.moqTonnes)
        : existing.moqTonnes ?? entry.moqTonnes;

    const preferIncoming =
      (entry.source === "rfq" && existing.source !== "rfq") ||
      (entry.grossSteelTonnes > existing.grossSteelTonnes && existing.grossSteelTonnes === 0);

    const winner = preferIncoming ? entry : existing;
    byProjectAndBundle.set(key, {
      ...winner,
      towerManufacturer: combinedTms || winner.towerManufacturer,
      moqTonnes: bestMoq,
    });
  }

  return Array.from(byProjectAndBundle.values());
}

/**
 * Builds Awarding Steel Mill MOQ bundles grouped by
 * `Steel Mill + Contract + Destination Region`, combining Gross Steel tonnage across
 * all included (non-rejected, non-excluded) projects to verify MOQ fulfillment.
 */
export function buildSteelMoqBundles(
  rawEntries: ReadonlyArray<AwardingProjectSteelMoqEntry>,
  excludedEntryIds: ReadonlySet<string> = new Set()
): { bundles: SteelMoqBundle[]; summary: SteelMoqPortfolioSummary } {
  const eligible = rawEntries.filter(
    (e) =>
      !EXCLUDED_DEFAULT_STATUSES.has((e.awardingStatus || "").trim().toLowerCase()) &&
      (e.steelMill.trim().length > 0 || e.steelContractName.trim().length > 0)
  );

  const deduped = deduplicateProjectBundleEntries(eligible);
  const grouped = new Map<string, AwardingProjectSteelMoqEntry[]>();

  for (const entry of deduped) {
    const bundleKey = [
      entry.steelContractId.trim().toLowerCase() || entry.steelMill.trim().toLowerCase(),
      entry.destinationRegion.trim().toLowerCase(),
    ].join("::");
    const list = grouped.get(bundleKey) || [];
    list.push(entry);
    grouped.set(bundleKey, list);
  }

  const bundles: SteelMoqBundle[] = [];

  for (const [bundleKey, entries] of grouped.entries()) {
    const sortedEntries = [...entries].sort(
      (a, b) => b.grossSteelTonnes - a.grossSteelTonnes || a.projectName.localeCompare(b.projectName)
    );
    const first = sortedEntries[0];

    const moqs = sortedEntries
      .map((e) => (e.moqTonnes !== null && e.moqTonnes > 0 ? e.moqTonnes : 0))
      .filter((m) => m > 0);
    const moqTonnes = moqs.length > 0 ? Math.max(...moqs) : null;

    const selected = sortedEntries.filter((e) => !excludedEntryIds.has(e.entryId));
    const combinedGrossTonnes = Math.round(
      selected.reduce((sum, e) => sum + (Number(e.grossSteelTonnes) || 0), 0)
    );
    const combinedNetTonnes = Math.round(
      selected.reduce((sum, e) => sum + (Number(e.netSteelTonnes) || 0), 0)
    );
    const totalWtg = selected.reduce((sum, e) => sum + (Number(e.wtgCount) || 0), 0);

    let status: SteelMoqBundleStatus = "no_moq";
    let progressPct = 100;
    let deltaTonnes = 0;

    if (moqTonnes !== null && moqTonnes > 0) {
      deltaTonnes = Math.round(combinedGrossTonnes - moqTonnes);
      progressPct = Math.min(100, Math.round((combinedGrossTonnes / moqTonnes) * 100));
      status = combinedGrossTonnes >= moqTonnes ? "reached" : "shortfall";
    }

    bundles.push({
      bundleKey,
      steelMill: first.steelMill,
      steelContractId: first.steelContractId,
      steelContractName: first.steelContractName,
      destinationRegion: first.destinationRegion,
      moqTonnes,
      status,
      combinedGrossTonnes,
      combinedNetTonnes,
      totalWtg,
      selectedProjectCount: selected.length,
      totalProjectCount: sortedEntries.length,
      progressPct,
      deltaTonnes,
      entries: sortedEntries,
    });
  }

  const statusRank: Record<SteelMoqBundleStatus, number> = {
    shortfall: 0,
    reached: 1,
    no_moq: 2,
  };
  bundles.sort(
    (a, b) =>
      statusRank[a.status] - statusRank[b.status] ||
      b.combinedGrossTonnes - a.combinedGrossTonnes ||
      a.steelMill.localeCompare(b.steelMill)
  );

  const summary: SteelMoqPortfolioSummary = {
    totalBundles: bundles.length,
    reachedCount: bundles.filter((b) => b.status === "reached").length,
    shortfallCount: bundles.filter((b) => b.status === "shortfall").length,
    noMoqCount: bundles.filter((b) => b.status === "no_moq").length,
    totalCombinedGrossTonnes: bundles.reduce((sum, b) => sum + b.combinedGrossTonnes, 0),
    totalCombinedNetTonnes: bundles.reduce((sum, b) => sum + b.combinedNetTonnes, 0),
  };

  return { bundles, summary };
}
