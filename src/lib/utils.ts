import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const COUNTRY_MAP: Record<string, string> = {
  CN: "China",
  DE: "Germany",
  ES: "Spain",
  IT: "Italy",
  NO: "Norway",
  IN: "India",
  TR: "Turkey",
  PL: "Poland",
  US: "United States",
  DK: "Denmark",
  KR: "South Korea",
  CZ: "Czech Republic",
  FR: "France",
  BR: "Brazil",
  UK: "United Kingdom",
  GB: "United Kingdom",
};

export function normalizeCountryOrSite(raw: string | null | undefined): string {
  if (!raw) return "";
  let s = raw.trim();
  const upper = s.toUpperCase();
  if (COUNTRY_MAP[upper]) {
    return COUNTRY_MAP[upper];
  }
  s = s.replace(/\[([A-Z]{2})\]/g, (_, code) => {
    return COUNTRY_MAP[code] ? `[${COUNTRY_MAP[code]}]` : `[${code}]`;
  });
  s = s.replace(/\bTR\b/g, "Turkey");
  s = s.replace(/\bCN\b/g, "China");
  return s;
}
