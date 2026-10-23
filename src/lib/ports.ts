export interface DischargePort {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  unlocode?: string;
  region: "Europe" | "North America" | "South America" | "Asia-Pacific" | "Other";
  isStandard?: boolean;
}

export const STANDARD_DISCHARGE_PORTS: DischargePort[] = [
  // Canada
  { id: "CAHAL", name: "Halifax Port", country: "Canada", countryCode: "CA", unlocode: "CAHAL", region: "North America", isStandard: true },
  { id: "CASJB", name: "Saint John", country: "Canada", countryCode: "CA", unlocode: "CASJB", region: "North America", isStandard: true },
  { id: "CAQUE", name: "Port of Quebec", country: "Canada", countryCode: "CA", unlocode: "CAQUE", region: "North America", isStandard: true },
  { id: "CABEC", name: "Becancour", country: "Canada", countryCode: "CA", unlocode: "CABEC", region: "North America", isStandard: true },
  { id: "CAMTR", name: "Montreal", country: "Canada", countryCode: "CA", unlocode: "CAMTR", region: "North America", isStandard: true },

  // Spain
  { id: "ESBIO", name: "Bilbao", country: "Spain", countryCode: "ES", unlocode: "ESBIO", region: "Europe", isStandard: true },
  { id: "ESFRO", name: "Ferrol", country: "Spain", countryCode: "ES", unlocode: "ESFRO", region: "Europe", isStandard: true },
  { id: "ESSDR", name: "Santander", country: "Spain", countryCode: "ES", unlocode: "ESSDR", region: "Europe", isStandard: true },
  { id: "ESAVS", name: "Avilés", country: "Spain", countryCode: "ES", unlocode: "ESAVS", region: "Europe", isStandard: true },
  { id: "ESMOT", name: "Motril", country: "Spain", countryCode: "ES", unlocode: "ESMOT", region: "Europe", isStandard: true },
  { id: "ESVLC", name: "Valencia", country: "Spain", countryCode: "ES", unlocode: "ESVLC", region: "Europe", isStandard: true },
  { id: "ESTAR", name: "Tarragona", country: "Spain", countryCode: "ES", unlocode: "ESTAR", region: "Europe", isStandard: true },

  // Germany
  { id: "DEROS", name: "Rostock", country: "Germany", countryCode: "DE", unlocode: "DEROS", region: "Europe", isStandard: true },
  { id: "DEHAM", name: "Hamburg", country: "Germany", countryCode: "DE", unlocode: "DEHAM", region: "Europe", isStandard: true },
  { id: "DEBKE", name: "Brake", country: "Germany", countryCode: "DE", unlocode: "DEBKE", region: "Europe", isStandard: true },
  { id: "DECUX", name: "Cuxhaven", country: "Germany", countryCode: "DE", unlocode: "DECUX", region: "Europe", isStandard: true },
  { id: "DELUB", name: "Lubmin", country: "Germany", countryCode: "DE", unlocode: "DELUB", region: "Europe", isStandard: true },
  { id: "DEEME", name: "Emden", country: "Germany", countryCode: "DE", unlocode: "DEEME", region: "Europe", isStandard: true },

  // Denmark
  { id: "DKESB", name: "Esbjerg", country: "Denmark", countryCode: "DK", unlocode: "DKESB", region: "Europe", isStandard: true },
  { id: "DKGRE", name: "Grenaa", country: "Denmark", countryCode: "DK", unlocode: "DKGRE", region: "Europe", isStandard: true },
  { id: "DKAAR", name: "Aarhus", country: "Denmark", countryCode: "DK", unlocode: "DKAAR", region: "Europe", isStandard: true },
  { id: "DKORH", name: "Odense", country: "Denmark", countryCode: "DK", unlocode: "DKORH", region: "Europe", isStandard: true },

  // Poland
  { id: "PLGDN", name: "Gdańsk", country: "Poland", countryCode: "PL", unlocode: "PLGDN", region: "Europe", isStandard: true },
  { id: "PLGDY", name: "Gdynia", country: "Poland", countryCode: "PL", unlocode: "PLGDY", region: "Europe", isStandard: true },
  { id: "PLSZZ", name: "Szczecin", country: "Poland", countryCode: "PL", unlocode: "PLSZZ", region: "Europe", isStandard: true },
  { id: "PLSWI", name: "Świnoujście", country: "Poland", countryCode: "PL", unlocode: "PLSWI", region: "Europe", isStandard: true },

  // United Kingdom
  { id: "GBHUL", name: "Hull", country: "United Kingdom", countryCode: "GB", unlocode: "GBHUL", region: "Europe", isStandard: true },
  { id: "GBGSY", name: "Grimsby", country: "United Kingdom", countryCode: "GB", unlocode: "GBGSY", region: "Europe", isStandard: true },
  { id: "GBABD", name: "Aberdeen", country: "United Kingdom", countryCode: "GB", unlocode: "GBABD", region: "Europe", isStandard: true },
  { id: "GBCAT", name: "Campbeltown", country: "United Kingdom", countryCode: "GB", unlocode: "GBCAT", region: "Europe", isStandard: true },
  { id: "GBNCL", name: "Newcastle", country: "United Kingdom", countryCode: "GB", unlocode: "GBNCL", region: "Europe", isStandard: true },

  // Sweden & Finland
  { id: "SEKAN", name: "Karlshamn", country: "Sweden", countryCode: "SE", unlocode: "SEKAN", region: "Europe", isStandard: true },
  { id: "SEOXE", name: "Oxelösund", country: "Sweden", countryCode: "SE", unlocode: "SEOXE", region: "Europe", isStandard: true },
  { id: "SEGVX", name: "Gävle", country: "Sweden", countryCode: "SE", unlocode: "SEGVX", region: "Europe", isStandard: true },
  { id: "FIKOK", name: "Kokkola", country: "Finland", countryCode: "FI", unlocode: "FIKOK", region: "Europe", isStandard: true },
  { id: "FIPOR", name: "Pori / Tahkoluoto", country: "Finland", countryCode: "FI", unlocode: "FIPOR", region: "Europe", isStandard: true },

  // United States
  { id: "USHOU", name: "Houston", country: "United States", countryCode: "US", unlocode: "USHOU", region: "North America", isStandard: true },
  { id: "USCRP", name: "Corpus Christi", country: "United States", countryCode: "US", unlocode: "USCRP", region: "North America", isStandard: true },
  { id: "USDUL", name: "Duluth", country: "United States", countryCode: "US", unlocode: "USDUL", region: "North America", isStandard: true },
  { id: "USVAN", name: "Vancouver (WA)", country: "United States", countryCode: "US", unlocode: "USVAN", region: "North America", isStandard: true },

  // Brazil
  { id: "BRSSZ", name: "Santos", country: "Brazil", countryCode: "BR", unlocode: "BRSSZ", region: "South America", isStandard: true },
  { id: "BRPEC", name: "Pecém", country: "Brazil", countryCode: "BR", unlocode: "BRPEC", region: "South America", isStandard: true },
  { id: "BRSUA", name: "Suape", country: "Brazil", countryCode: "BR", unlocode: "BRSUA", region: "South America", isStandard: true },

  // Turkey
  { id: "TRALI", name: "Aliaga / Izmir", country: "Turkey", countryCode: "TR", unlocode: "TRALI", region: "Europe", isStandard: true },
  { id: "TRGEM", name: "Gemlik", country: "Turkey", countryCode: "TR", unlocode: "TRGEM", region: "Europe", isStandard: true },
  { id: "TRDER", name: "Derince", country: "Turkey", countryCode: "TR", unlocode: "TRDER", region: "Europe", isStandard: true },

  // Australia & New Zealand
  { id: "AUGEL", name: "Geelong", country: "Australia", countryCode: "AU", unlocode: "AUGEL", region: "Asia-Pacific", isStandard: true },
  { id: "AUADL", name: "Port Adelaide", country: "Australia", countryCode: "AU", unlocode: "AUADL", region: "Asia-Pacific", isStandard: true },
  { id: "AUNTL", name: "Newcastle", country: "Australia", countryCode: "AU", unlocode: "AUNTL", region: "Asia-Pacific", isStandard: true },

  // South Africa
  { id: "ZANGQ", name: "Ngqura", country: "South Africa", countryCode: "ZA", unlocode: "ZANGQ", region: "Other", isStandard: true },
  { id: "ZASAL", name: "Saldanha", country: "South Africa", countryCode: "ZA", unlocode: "ZASAL", region: "Other", isStandard: true },
];

const LOCAL_STORAGE_KEY = "nordex_master_discharge_ports";

export function getCustomDischargePorts(): DischargePort[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function getAllDischargePorts(): DischargePort[] {
  const custom = getCustomDischargePorts();
  const map = new Map<string, DischargePort>();

  // Add standard ports first
  for (const port of STANDARD_DISCHARGE_PORTS) {
    map.set(port.name.trim().toLowerCase(), port);
  }

  // Add custom ports
  for (const port of custom) {
    map.set(port.name.trim().toLowerCase(), port);
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function normalizePortName(input: string): string {
  if (!input) return "";
  return input
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (word.startsWith("(") || (word.toUpperCase() === word && word.length <= 4)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export function findExistingPort(name: string): DischargePort | undefined {
  const clean = name.trim().toLowerCase();
  if (!clean) return undefined;
  return getAllDischargePorts().find(
    (p) => p.name.trim().toLowerCase() === clean || (p.unlocode && p.unlocode.toLowerCase() === clean)
  );
}

export function registerNewDischargePort(params: {
  name: string;
  country: string;
  unlocode?: string;
  region?: "Europe" | "North America" | "South America" | "Asia-Pacific" | "Other";
}): { success: boolean; port: DischargePort; alreadyExists?: boolean } {
  const normalizedName = normalizePortName(params.name);
  const normalizedCountry = normalizePortName(params.country);
  const cleanUnlocode = params.unlocode ? params.unlocode.trim().toUpperCase() : undefined;

  // Check if it already exists
  const existing = findExistingPort(normalizedName);
  if (existing) {
    return { success: true, port: existing, alreadyExists: true };
  }

  const newId = cleanUnlocode || `PORT-${Date.now()}`;
  const newPort: DischargePort = {
    id: newId,
    name: normalizedName,
    country: normalizedCountry || "Global",
    countryCode: cleanUnlocode ? cleanUnlocode.slice(0, 2) : "GL",
    unlocode: cleanUnlocode,
    region: params.region || "Other",
    isStandard: false,
  };

  if (typeof window !== "undefined") {
    try {
      const current = getCustomDischargePorts();
      const updated = [...current, newPort];
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    } catch (err) {
      console.error("Failed to persist custom discharge port to localStorage:", err);
    }
  }

  return { success: true, port: newPort, alreadyExists: false };
}
