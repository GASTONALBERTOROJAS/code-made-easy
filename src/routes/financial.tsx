import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef, useEffect, useMemo } from "react";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  getFinancialProjectsData,
  type FinancialProjectDetail,
  type FinancialGlobalSummary,
  type SalesSqlProjectComparisonItem,
} from "@/functions/financial";
import { FileSpreadsheet, Search, Check, ChevronDown } from "lucide-react";

export const Route = createFileRoute("/financial")({
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: (search.tab as string) || "consolidated",
    };
  },
  loader: async () => {
    try {
      const data = await getFinancialProjectsData();
      return data;
    } catch (e) {
      console.error("Error loading financial projects data:", e);
      return {
        projects: [] as FinancialProjectDetail[],
        summary: {
          annualTowersQty: 0,
          totalActualCommitted: 0,
          avgCostPerTower: 0,
          projectsCount: 0,
          awardedProjectsCount: 0,
          targetBudgetPool: null,
          netAnnualSavings: null,
          netSavingsPercentage: null,
          departmentalCommitted: { steel: 0, flanges: 0, internals: 0, conversion: 0, logistics: 0 },
        } as FinancialGlobalSummary,
        salesSqlComparisons: [] as SalesSqlProjectComparisonItem[],
      };
    }
  },
  component: FinancialPage,
  head: () => ({
    meta: [
      { title: "Cost Baseline Comparison — Nordex ERP" },
      { name: "description", content: "Component-level cost comparison across Gate 3, Gate 4 and ERP." },
    ],
  }),
});

function FinancialPage() {
  const loaderData = Route.useLoaderData();
  const salesSqlComparisons: SalesSqlProjectComparisonItem[] = loaderData?.salesSqlComparisons || [];
  const [salesSqlSearch, setSalesSqlSearch] = useState("");
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const projectMenuRef = useRef<HTMLDivElement>(null);

  const [selectedSalesProjectKey, setSelectedSalesProjectKey] = useState<string>(
    () =>
      loaderData?.salesSqlComparisons?.[0]
        ? `${loaderData.salesSqlComparisons[0].projectKey}::${loaderData.salesSqlComparisons[0].projectName}`
        : ""
  );
  const [salesUnitMode, setSalesUnitMode] = useState<"total" | "per_wtg">("total");

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (projectMenuRef.current && !projectMenuRef.current.contains(e.target as Node)) {
        setIsProjectMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredSalesList = useMemo(() => {
    const q = salesSqlSearch.trim().toLowerCase();
    if (!q) return salesSqlComparisons;
    return salesSqlComparisons.filter(
      (item) =>
        item.projectName.toLowerCase().includes(q) ||
        item.projectKey.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q) ||
        (item.projectId || "").toLowerCase().includes(q)
    );
  }, [salesSqlComparisons, salesSqlSearch]);

  const activeItem =
    salesSqlComparisons.find((i) => `${i.projectKey}::${i.projectName}` === selectedSalesProjectKey) ||
    salesSqlComparisons[0] ||
    null;

  const wtgDiv = activeItem ? Math.max(1, activeItem.wtgCount) : 1;
  const fmtVal = (v: number | null | undefined) => {
    if (v === null || v === undefined) return "—";
    const scaled = salesUnitMode === "per_wtg" ? Math.round(v / wtgDiv) : Math.round(v);
    return `€ ${scaled.toLocaleString()}`;
  };

  const sc = activeItem?.salesComparison;
  const g3 = sc?.gate3 ?? null;
  const g4 = sc?.gate4 ?? null;

  type BreakdownLine = { label: string; amount: number | null };
  type ComparisonRow = {
    label: string;
    isTotal?: boolean;
    g3: number | null;
    g3Breakdown: BreakdownLine[];
    g4: number | null;
    g4Breakdown: BreakdownLine[];
    erp: number | null;
    erpBreakdown: BreakdownLine[];
  };

  const comparisonRows: ComparisonRow[] = sc
    ? [
        {
          label: "Tower Shell",
          g3: g3 ? g3.towerShellTotal : null,
          g3Breakdown: g3
            ? [
                { label: "Base Shell", amount: g3.shellRaw > 0 ? g3.shellRaw : null },
                { label: "Adjustment", amount: g3.adjustmentsTotal !== 0 ? g3.adjustmentsTotal : null },
              ]
            : [],
          g4: g4 ? g4.towerShellTotal : null,
          g4Breakdown: g4
            ? [
                { label: "Base Shell", amount: g4.shellRaw > 0 ? g4.shellRaw : null },
                { label: "Adjustment", amount: g4.adjustmentsTotal !== 0 ? g4.adjustmentsTotal : null },
              ]
            : [],
          erp: sc.erpShellTotal > 0 ? sc.erpShellTotal : null,
          erpBreakdown: [
            { label: "Steel", amount: sc.erpSteelTotal > 0 ? sc.erpSteelTotal : null },
            { label: "Flanges", amount: sc.erpFlangesTotal > 0 ? sc.erpFlangesTotal : null },
            { label: "Conversion", amount: sc.erpConversionTotal > 0 ? sc.erpConversionTotal : null },
          ],
        },
        {
          label: "Tower Internals",
          g3: g3 ? g3.towerInternalsTotal : null,
          g3Breakdown: g3
            ? [
                { label: "Internals Base", amount: g3.internalsRaw > 0 ? g3.internalsRaw : null },
                { label: "Optionals", amount: g3.optionalsTotal !== 0 ? g3.optionalsTotal : null },
              ]
            : [],
          g4: g4 ? g4.towerInternalsTotal : null,
          g4Breakdown: g4
            ? [
                { label: "Internals Base", amount: g4.internalsRaw > 0 ? g4.internalsRaw : null },
                { label: "Optionals", amount: g4.optionalsTotal !== 0 ? g4.optionalsTotal : null },
              ]
            : [],
          erp: sc.erpInternalsTotal > 0 ? sc.erpInternalsTotal : null,
          erpBreakdown: [
            { label: "Internals Base", amount: sc.erpInternalsBaseTotal > 0 ? sc.erpInternalsBaseTotal : null },
            { label: "Damper", amount: sc.erpDamperTotal > 0 ? sc.erpDamperTotal : null },
            { label: "MV Cables", amount: sc.erpMvCablesTotal > 0 ? sc.erpMvCablesTotal : null },
            { label: "Optionals", amount: sc.erpOptionalsTotal > 0 ? sc.erpOptionalsTotal : null },
          ],
        },
        {
          label: "Total Cost",
          isTotal: true,
          g3: g3 ? g3.comparableTotal : null,
          g3Breakdown: [],
          g4: g4 ? g4.comparableTotal : null,
          g4Breakdown: [],
          erp: sc.erpComparableTotal > 0 ? sc.erpComparableTotal : null,
          erpBreakdown: [],
        },
      ]
    : [];

  return (
    <PageShell title="" subtitle="">
      <div className="space-y-4 pb-10">
        <Card className="border-border rounded-xl shadow-sm bg-card overflow-visible">
          {/* Top Control Bar */}
          <div className="p-4 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-muted/20">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-primary" />
              Cost Baseline Comparison (Gate 3 · Gate 4 · ERP)
            </h3>

            <div className="flex flex-wrap items-center gap-2">
              {/* Single Searchable Project Selector */}
              <div className="relative" ref={projectMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setIsProjectMenuOpen((prev) => !prev);
                    setSalesSqlSearch("");
                  }}
                  className="h-8 w-[310px] rounded-md border border-border bg-background px-2.5 text-xs font-semibold text-foreground flex items-center justify-between gap-2 hover:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <span className="truncate">
                    {activeItem
                      ? `${activeItem.projectName} (${activeItem.country} · ${activeItem.wtgCount} WTG)`
                      : "Select project..."}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                </button>

                {isProjectMenuOpen && (
                  <div className="absolute right-0 top-9 z-50 w-[340px] rounded-xl border border-border bg-popover shadow-lg p-2 space-y-1.5">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <Input
                        autoFocus
                        value={salesSqlSearch}
                        onChange={(e) => setSalesSqlSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setIsProjectMenuOpen(false);
                        }}
                        placeholder="Type project name, country or ID..."
                        className="h-8 pl-8 text-xs bg-background"
                      />
                    </div>
                    <div className="max-h-64 overflow-y-auto space-y-0.5">
                      {filteredSalesList.length === 0 ? (
                        <div className="px-2.5 py-3 text-xs text-muted-foreground text-center">
                          No projects found
                        </div>
                      ) : (
                        filteredSalesList.map((item) => {
                          const key = `${item.projectKey}::${item.projectName}`;
                          const isSelected =
                            activeItem && `${activeItem.projectKey}::${activeItem.projectName}` === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => {
                                setSelectedSalesProjectKey(key);
                                setIsProjectMenuOpen(false);
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                                isSelected
                                  ? "bg-primary/10 text-primary font-semibold"
                                  : "hover:bg-muted text-foreground"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="truncate">{item.projectName}</div>
                                <div className="text-[10px] text-muted-foreground font-mono truncate">
                                  {item.projectKey} · {item.country} · {item.wtgCount} WTG
                                </div>
                              </div>
                              {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="inline-flex rounded-md border border-border bg-background p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSalesUnitMode("total")}
                  className={`px-2.5 py-1 rounded font-semibold ${salesUnitMode === "total" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                >
                  Total €
                </button>
                <button
                  type="button"
                  onClick={() => setSalesUnitMode("per_wtg")}
                  className={`px-2.5 py-1 rounded font-semibold ${salesUnitMode === "per_wtg" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                >
                  € / WTG
                </button>
              </div>
            </div>
          </div>

          {/* Active Project Strip */}
          {activeItem && (
            <div className="px-4 py-2.5 border-b border-border bg-muted/10">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="font-bold text-sm text-foreground">{activeItem.projectName}</span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {activeItem.projectKey} {activeItem.projectId ? `· ID ${activeItem.projectId}` : ""}
                </Badge>
                <span className="text-muted-foreground">
                  {activeItem.country} · {activeItem.wtgCount} WTG · {activeItem.towerModel}
                </span>
              </div>
            </div>
          )}

          {/* Main 3-Row Comparison Matrix with Nordex Blue Header */}
          <div className="overflow-x-auto">
            <Table className="tabular-nums">
              <TableHeader>
                <TableRow className="bg-primary hover:bg-primary border-b border-primary">
                  <TableHead className="min-w-[220px] text-primary-foreground font-bold uppercase text-[11px] tracking-wider py-3">
                    Component
                  </TableHead>
                  <TableHead className="text-right min-w-[150px] text-primary-foreground font-bold uppercase text-[11px] tracking-wider py-3">
                    Gate 3
                  </TableHead>
                  <TableHead className="text-right min-w-[150px] text-primary-foreground font-bold uppercase text-[11px] tracking-wider py-3">
                    Gate 4
                  </TableHead>
                  <TableHead className="text-right min-w-[230px] text-primary-foreground font-bold uppercase text-[11px] tracking-wider py-3 bg-primary/90 border-x border-white/15">
                    ERP
                  </TableHead>
                  <TableHead className="text-right min-w-[170px] text-primary-foreground font-bold uppercase text-[11px] tracking-wider py-3">
                    Delta (ERP vs Gate 4)
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs font-mono">
                {comparisonRows.map((r, idx) => {
                  const delta = r.erp !== null && r.g4 !== null ? r.erp - r.g4 : null;
                  const deltaPct = r.g4 && r.g4 > 0 && delta !== null ? ((delta / r.g4) * 100).toFixed(1) : null;
                  const scaledDelta =
                    delta !== null
                      ? salesUnitMode === "per_wtg"
                        ? Math.round(delta / wtgDiv)
                        : Math.round(delta)
                      : null;

                  return (
                    <TableRow
                      key={idx}
                      className={
                        r.isTotal
                          ? "bg-primary/15 hover:bg-primary/15 border-t-2 border-primary font-extrabold text-sm"
                          : "hover:bg-muted/20 border-b border-border"
                      }
                    >
                      <TableCell className="font-sans py-3.5 align-top font-bold text-foreground">
                        {r.label}
                      </TableCell>
                      <TableCell className="text-right py-3.5 align-top">
                        <div className="font-bold text-foreground">{fmtVal(r.g3)}</div>
                        {r.g3Breakdown.length > 0 && (
                          <div className="mt-1.5 space-y-0.5 text-[11px] font-normal text-muted-foreground border-t border-border/60 pt-1.5">
                            {r.g3Breakdown.map((line) => (
                              <div key={line.label} className="flex items-center justify-between gap-4">
                                <span className="font-sans">{line.label}</span>
                                <span className="font-mono text-foreground/85">{fmtVal(line.amount)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right py-3.5 align-top">
                        <div className="font-bold text-foreground">{fmtVal(r.g4)}</div>
                        {r.g4Breakdown.length > 0 && (
                          <div className="mt-1.5 space-y-0.5 text-[11px] font-normal text-muted-foreground border-t border-border/60 pt-1.5">
                            {r.g4Breakdown.map((line) => (
                              <div key={line.label} className="flex items-center justify-between gap-4">
                                <span className="font-sans">{line.label}</span>
                                <span className="font-mono text-foreground/85">{fmtVal(line.amount)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right py-3.5 align-top bg-slate-50/70 dark:bg-slate-900/30 border-x border-border/50">
                        <div className="font-bold text-foreground">{fmtVal(r.erp)}</div>
                        {r.erpBreakdown.length > 0 && (
                          <div className="mt-1.5 space-y-0.5 text-[11px] font-normal text-muted-foreground border-t border-border/60 pt-1.5">
                            {r.erpBreakdown.map((line) => (
                              <div key={line.label} className="flex items-center justify-between gap-4">
                                <span className="font-sans">{line.label}</span>
                                <span className="font-mono text-foreground/85">{fmtVal(line.amount)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right py-3.5 align-top">
                        {scaledDelta !== null ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[11px] ${
                              scaledDelta <= 0
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            }`}
                          >
                            {scaledDelta > 0 ? "+" : ""}€ {scaledDelta.toLocaleString()}
                            {deltaPct ? ` (${Number(deltaPct) > 0 ? "+" : ""}${deltaPct}%)` : ""}
                          </span>
                        ) : (
                          <span className="text-muted-foreground font-normal">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
