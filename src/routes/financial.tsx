import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useState, useMemo } from "react";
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
import { FileSpreadsheet, Search, ChevronDown, ChevronRight } from "lucide-react";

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
      { name: "description", content: "Component-level cost comparison across Gate 3, Gate 4 and Actual Cost." },
    ],
  }),
});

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

function formatCostValue(
  v: number | null | undefined,
  wtgDiv: number,
  unitMode: "total" | "per_wtg"
): string {
  if (v === null || v === undefined) return "—";
  const scaled = unitMode === "per_wtg" ? Math.round(v / wtgDiv) : Math.round(v);
  return `€ ${scaled.toLocaleString()}`;
}

function buildComparisonRows(item: SalesSqlProjectComparisonItem): ComparisonRow[] {
  const sc = item.salesComparison;
  if (!sc) return [];
  const g3 = sc.gate3 ?? null;
  const g4 = sc.gate4 ?? null;

  return [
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
  ];
}

function getProjectRowKey(item: SalesSqlProjectComparisonItem): string {
  return `${item.projectKey}::${item.projectName}`;
}

function FinancialPage() {
  const loaderData = Route.useLoaderData();
  const salesSqlComparisons: SalesSqlProjectComparisonItem[] = loaderData?.salesSqlComparisons || [];
  const [salesSqlSearch, setSalesSqlSearch] = useState("");
  const [salesUnitMode, setSalesUnitMode] = useState<"total" | "per_wtg">("total");
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());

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

  const toggleProjectRow = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allFilteredExpanded =
    filteredSalesList.length > 0 &&
    filteredSalesList.every((item) => expandedKeys.has(getProjectRowKey(item)));

  const toggleExpandAll = () => {
    if (allFilteredExpanded) {
      setExpandedKeys(new Set());
      return;
    }
    setExpandedKeys(new Set(filteredSalesList.map(getProjectRowKey)));
  };

  return (
    <PageShell title="" subtitle="">
      <div className="max-w-5xl mx-auto space-y-4 pb-10">
        <Card className="border-border rounded-xl shadow-sm bg-card overflow-hidden">
          {/* Top Control Bar */}
          <div className="p-3 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-muted/20">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-primary" />
                Cost Baseline Comparison (Gate 3 · Gate 4 · Actual Cost)
              </h3>
              <Badge variant="secondary" className="text-[10px] font-mono">
                {filteredSalesList.length} projects
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={salesSqlSearch}
                  onChange={(e) => setSalesSqlSearch(e.target.value)}
                  placeholder="Search project, country, ID..."
                  className="h-8 w-[220px] pl-8 text-xs bg-background"
                />
              </div>

              <button
                type="button"
                onClick={toggleExpandAll}
                className="h-8 px-2.5 rounded-md border border-border bg-background text-[11px] font-semibold text-foreground hover:bg-muted/50 transition-colors"
              >
                {allFilteredExpanded ? "Collapse all" : "Expand all"}
              </button>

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

          {/* Master Accordion Table: All Projects */}
          <div className="overflow-x-auto">
            <Table className="tabular-nums table-fixed w-full">
              <TableHeader>
                <TableRow className="bg-primary hover:bg-primary border-b border-primary">
                  <TableHead className="text-center w-[34%] text-primary-foreground font-bold uppercase text-[11px] tracking-wider py-2 px-3">
                    Project
                  </TableHead>
                  <TableHead className="text-center w-[22%] text-primary-foreground font-bold uppercase text-[11px] tracking-wider py-2 px-3">
                    Gate 3
                  </TableHead>
                  <TableHead className="text-center w-[22%] text-primary-foreground font-bold uppercase text-[11px] tracking-wider py-2 px-3">
                    Gate 4
                  </TableHead>
                  <TableHead className="text-center w-[22%] text-primary-foreground font-bold uppercase text-[11px] tracking-wider py-2 px-3 bg-primary/90 border-l border-white/15">
                    Actual Cost
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs font-mono">
                {filteredSalesList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center font-sans text-muted-foreground">
                      No projects match "{salesSqlSearch}".
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredSalesList.map((item) => {
                    const rowKey = getProjectRowKey(item);
                    const isExpanded = expandedKeys.has(rowKey);
                    const wtgDiv = Math.max(1, item.wtgCount);
                    const fmt = (v: number | null | undefined) =>
                      formatCostValue(v, wtgDiv, salesUnitMode);
                    const sc = item.salesComparison;
                    const g3Total = sc?.gate3 ? sc.gate3.comparableTotal : null;
                    const g4Total = sc?.gate4 ? sc.gate4.comparableTotal : null;
                    const erpTotal = sc && sc.erpComparableTotal > 0 ? sc.erpComparableTotal : null;
                    const detailRows = isExpanded ? buildComparisonRows(item) : [];

                    return (
                      <Fragment key={rowKey}>
                        <TableRow
                          onClick={() => toggleProjectRow(rowKey)}
                          className={`cursor-pointer border-b border-border transition-colors ${
                            isExpanded ? "bg-primary/5 hover:bg-primary/10" : "hover:bg-muted/25"
                          }`}
                        >
                          <TableCell className="font-sans py-2.5 px-3 align-middle">
                            <div className="flex items-start gap-2">
                              <span className="mt-0.5 text-muted-foreground shrink-0">
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5 text-primary" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="font-bold text-foreground truncate">
                                  {item.projectName}
                                </div>
                                <div className="text-[10.5px] text-muted-foreground truncate">
                                  <span className="font-mono">{item.projectKey}</span>
                                  {item.projectId ? ` · ID ${item.projectId}` : ""} · {item.country} ·{" "}
                                  {item.wtgCount} WTG
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-center py-2.5 px-3 align-middle font-bold text-foreground">
                            {fmt(g3Total)}
                          </TableCell>
                          <TableCell className="text-center py-2.5 px-3 align-middle font-bold text-foreground">
                            {fmt(g4Total)}
                          </TableCell>
                          <TableCell className="text-center py-2.5 px-3 align-middle font-bold text-foreground bg-slate-50/70 dark:bg-slate-900/30 border-l border-border/50">
                            {fmt(erpTotal)}
                          </TableCell>
                        </TableRow>

                        {isExpanded && (
                          <TableRow className="bg-muted/15 hover:bg-muted/15 border-b border-border">
                            <TableCell colSpan={4} className="p-2.5">
                              <div className="rounded-lg border border-border bg-background overflow-hidden">
                                <Table className="tabular-nums table-fixed w-full">
                                  <TableHeader>
                                    <TableRow className="bg-muted/40 hover:bg-muted/40 border-b border-border">
                                      <TableHead className="text-center w-[34%] text-muted-foreground font-bold uppercase text-[10px] tracking-wider py-1.5 px-3">
                                        Component
                                      </TableHead>
                                      <TableHead className="text-center w-[22%] text-muted-foreground font-bold uppercase text-[10px] tracking-wider py-1.5 px-3">
                                        Gate 3
                                      </TableHead>
                                      <TableHead className="text-center w-[22%] text-muted-foreground font-bold uppercase text-[10px] tracking-wider py-1.5 px-3">
                                        Gate 4
                                      </TableHead>
                                      <TableHead className="text-center w-[22%] text-muted-foreground font-bold uppercase text-[10px] tracking-wider py-1.5 px-3 border-l border-border/50">
                                        Actual Cost
                                      </TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody className="text-xs font-mono">
                                    {detailRows.map((r) => (
                                      <TableRow
                                        key={r.label}
                                        className={
                                          r.isTotal
                                            ? "bg-primary/10 hover:bg-primary/10 border-t border-primary/40 font-extrabold"
                                            : "hover:bg-muted/15 border-b border-border/60"
                                        }
                                      >
                                        <TableCell className="text-center font-sans py-2 px-3 align-top font-semibold text-foreground">
                                          {r.label}
                                        </TableCell>
                                        <TableCell className="text-center py-2 px-3 align-top">
                                          <div className="font-bold text-foreground">{fmt(r.g3)}</div>
                                          {r.g3Breakdown.length > 0 && (
                                            <div className="mx-auto max-w-[175px] mt-1 space-y-0.5 text-[10.5px] font-normal text-muted-foreground border-t border-border/50 pt-1">
                                              {r.g3Breakdown.map((line) => (
                                                <div key={line.label} className="flex items-center justify-between gap-2">
                                                  <span className="font-sans truncate">{line.label}</span>
                                                  <span className="font-mono text-foreground/85 shrink-0">
                                                    {fmt(line.amount)}
                                                  </span>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </TableCell>
                                        <TableCell className="text-center py-2 px-3 align-top">
                                          <div className="font-bold text-foreground">{fmt(r.g4)}</div>
                                          {r.g4Breakdown.length > 0 && (
                                            <div className="mx-auto max-w-[175px] mt-1 space-y-0.5 text-[10.5px] font-normal text-muted-foreground border-t border-border/50 pt-1">
                                              {r.g4Breakdown.map((line) => (
                                                <div key={line.label} className="flex items-center justify-between gap-2">
                                                  <span className="font-sans truncate">{line.label}</span>
                                                  <span className="font-mono text-foreground/85 shrink-0">
                                                    {fmt(line.amount)}
                                                  </span>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </TableCell>
                                        <TableCell className="text-center py-2 px-3 align-top bg-slate-50/60 dark:bg-slate-900/20 border-l border-border/50">
                                          <div className="font-bold text-foreground">{fmt(r.erp)}</div>
                                          {r.erpBreakdown.length > 0 && (
                                            <div className="mx-auto max-w-[175px] mt-1 space-y-0.5 text-[10.5px] font-normal text-muted-foreground border-t border-border/50 pt-1">
                                              {r.erpBreakdown.map((line) => (
                                                <div key={line.label} className="flex items-center justify-between gap-2">
                                                  <span className="font-sans truncate">{line.label}</span>
                                                  <span className="font-mono text-foreground/85 shrink-0">
                                                    {fmt(line.amount)}
                                                  </span>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
