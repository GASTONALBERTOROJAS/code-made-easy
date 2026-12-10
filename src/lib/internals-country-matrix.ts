export interface CountryPriceEntry {
  price: number;
  incoterm: string;
}

export type CountryPricesMap = Record<string, CountryPriceEntry>;

export const CANONICAL_MATRIX_COUNTRIES = [
  "Germany",
  "Poland",
  "Spain",
  "Czech Republic",
  "Denmark",
  "Portugal",
  "Italy",
  "Turkey",
  "Greece",
  "China",
  "Indonesia",
  "Vietnam",
  "USA",
  "Canada",
  "Mexico",
] as const;

const COUNTRY_NAME_ALIASES: Record<string, string> = {
  germany: "Germany",
  deutschland: "Germany",
  de: "Germany",
  deu: "Germany",
  "deu/dnk": "Germany",
  poland: "Poland",
  polen: "Poland",
  pl: "Poland",
  pol: "Poland",
  spain: "Spain",
  spanien: "Spain",
  es: "Spain",
  esp: "Spain",
  "esp/prt": "Spain",
  "czech republic": "Czech Republic",
  czechia: "Czech Republic",
  "czech rep": "Czech Republic",
  cz: "Czech Republic",
  cze: "Czech Republic",
  denmark: "Denmark",
  daenemark: "Denmark",
  "dänemark": "Denmark",
  dk: "Denmark",
  dnk: "Denmark",
  portugal: "Portugal",
  pt: "Portugal",
  prt: "Portugal",
  italy: "Italy",
  italien: "Italy",
  it: "Italy",
  ita: "Italy",
  turkey: "Turkey",
  tuerkei: "Turkey",
  "türkei": "Turkey",
  "türkiye": "Turkey",
  tr: "Turkey",
  tur: "Turkey",
  greece: "Greece",
  griechenland: "Greece",
  gr: "Greece",
  grc: "Greece",
  china: "China",
  cn: "China",
  chn: "China",
  indonesia: "Indonesia",
  indonesien: "Indonesia",
  id: "Indonesia",
  idn: "Indonesia",
  vietnam: "Vietnam",
  vn: "Vietnam",
  vnm: "Vietnam",
  usa: "USA",
  "united states": "USA",
  us: "USA",
  canada: "Canada",
  kanada: "Canada",
  ca: "Canada",
  can: "Canada",
  mexico: "Mexico",
  mexiko: "Mexico",
  mx: "Mexico",
  mex: "Mexico",
};

export function normalizeMatrixCountryName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  return COUNTRY_NAME_ALIASES[key] || null;
}

export function resolveCountryPriceEntry(
  countryPrices: CountryPricesMap | null | undefined,
  destinationRegionOrCountry: string | null | undefined
): { country: string; price: number; incoterm: string } | null {
  if (!countryPrices || Object.keys(countryPrices).length === 0) return null;
  const canonical = normalizeMatrixCountryName(destinationRegionOrCountry) || destinationRegionOrCountry?.trim() || "";
  if (canonical && countryPrices[canonical] && countryPrices[canonical].price > 0) {
    return {
      country: canonical,
      price: countryPrices[canonical].price,
      incoterm: countryPrices[canonical].incoterm,
    };
  }
  const ciHit = Object.entries(countryPrices).find(
    ([k, v]) => k.toLowerCase() === canonical.toLowerCase() && v && v.price > 0
  );
  if (ciHit) {
    return { country: ciHit[0], price: ciHit[1].price, incoterm: ciHit[1].incoterm };
  }
  return null;
}

export interface ParsedMultiCountryRow {
  towerModel: string;
  sapCode: string | null;
  norm: string;
  countryPrices: CountryPricesMap;
  defaultPrice: number;
  defaultIncoterm: string;
}

export interface MultiCountryParseResult {
  isMultiCountryFormat: boolean;
  countries: Array<{ country: string; incoterm: string }>;
  items: ParsedMultiCountryRow[];
  skippedObsoleteCount: number;
}

function parseNum(val: unknown): number {
  if (typeof val === "number") return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
  if (val === null || val === undefined) return 0;
  const cleaned = String(val).replace(/[^\d.,-]/g, "").trim();
  if (!cleaned) return 0;
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;
  if (lastComma > lastDot) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma) {
    normalized = cleaned.replace(/,/g, "");
  } else if (lastComma >= 0) {
    normalized = cleaned.replace(",", ".");
  }
  const n = parseFloat(normalized);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/**
 * Detects and parses multi-country supplier price matrices (such as Lapp Network Cable MASTER sheet),
 * where a header row defines Tower, SAP-No., obsolete, and multiple Country columns,
 * followed by an optional Incoterm sub-header row right beneath the country names.
 */
export function parseMultiCountryPricelistRows(rows: unknown[][]): MultiCountryParseResult {
  let headerRowIdx = -1;
  let towerIdx = -1;
  let sapIdx = -1;
  let normIdx = -1;
  let obsoleteIdx = -1;
  let countryCols: Array<{ colIdx: number; country: string; incoterm: string }> = [];

  for (let r = 0; r < Math.min(rows.length, 12); r++) {
    const row = rows[r] || [];
    let tCol = -1;
    let sCol = -1;
    let nCol = -1;
    let oCol = -1;
    const detectedCountries: Array<{ colIdx: number; country: string }> = [];

    for (let c = 0; c < row.length; c++) {
      const rawCell = String(row[c] ?? "").trim();
      if (!rawCell) continue;
      const lower = rawCell.toLowerCase();

      if (tCol < 0 && (lower === "tower" || lower === "tower model")) {
        tCol = c;
        continue;
      }
      if (sCol < 0 && (lower.includes("sap-no") || lower.includes("sap no") || lower === "sap")) {
        sCol = c;
        continue;
      }
      if (nCol < 0 && lower === "norm") {
        nCol = c;
        continue;
      }
      if (oCol < 0 && lower === "obsolete") {
        oCol = c;
        continue;
      }

      const mappedCountry = normalizeMatrixCountryName(rawCell);
      if (mappedCountry && rawCell.length <= 24) {
        detectedCountries.push({ colIdx: c, country: mappedCountry });
      }
    }

    if (tCol >= 0 && detectedCountries.length >= 3) {
      headerRowIdx = r;
      towerIdx = tCol;
      sapIdx = sCol;
      normIdx = nCol;
      obsoleteIdx = oCol;

      const subRow = rows[r + 1] || [];
      const subTowerEmpty = !String(subRow[tCol] ?? "").trim();
      countryCols = detectedCountries.map((dc) => {
        const rawInc = subTowerEmpty ? String(subRow[dc.colIdx] ?? "").trim() : "";
        return {
          colIdx: dc.colIdx,
          country: dc.country,
          incoterm: rawInc || "DAP",
        };
      });
      break;
    }
  }

  if (headerRowIdx < 0 || countryCols.length < 3) {
    return {
      isMultiCountryFormat: false,
      countries: [],
      items: [],
      skippedObsoleteCount: 0,
    };
  }

  const subRow = rows[headerRowIdx + 1] || [];
  const hasIncotermSubRow = !String(subRow[towerIdx] ?? "").trim();
  const dataStartIdx = hasIncotermSubRow ? headerRowIdx + 2 : headerRowIdx + 1;

  const items: ParsedMultiCountryRow[] = [];
  let skippedObsoleteCount = 0;

  for (let r = dataStartIdx; r < rows.length; r++) {
    const row = rows[r] || [];
    const towerModel = String(row[towerIdx] ?? "").trim();
    if (!towerModel || towerModel.toLowerCase().includes("total")) continue;

    if (obsoleteIdx >= 0) {
      const obsVal = String(row[obsoleteIdx] ?? "").trim().toLowerCase();
      if (obsVal === "x" || obsVal === "yes" || obsVal === "true" || obsVal === "1" || obsVal === "obsolete") {
        skippedObsoleteCount++;
        continue;
      }
    }

    const sapCode = sapIdx >= 0 && row[sapIdx] !== null && row[sapIdx] !== undefined
      ? String(row[sapIdx]).trim() || null
      : null;
    const norm = normIdx >= 0 && row[normIdx] ? String(row[normIdx]).trim() : "IEC";

    const countryPrices: CountryPricesMap = {};
    for (const cc of countryCols) {
      const p = parseNum(row[cc.colIdx]);
      if (p > 0) {
        countryPrices[cc.country] = {
          price: p,
          incoterm: cc.incoterm,
        };
      }
    }

    if (Object.keys(countryPrices).length === 0) continue;

    const germanyEntry = countryPrices["Germany"] || Object.values(countryPrices)[0];

    items.push({
      towerModel,
      sapCode,
      norm,
      countryPrices,
      defaultPrice: germanyEntry.price,
      defaultIncoterm: germanyEntry.incoterm,
    });
  }

  return {
    isMultiCountryFormat: true,
    countries: countryCols.map((c) => ({ country: c.country, incoterm: c.incoterm })),
    items,
    skippedObsoleteCount,
  };
}
