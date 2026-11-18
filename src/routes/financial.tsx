import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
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
import { FileSpreadsheet, Search } from "lucide-react";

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
      { title: "Financial Dept — Gate 3 & Gate 4 vs ERP" },
      { name: "description", content: "Component-level cost comparison between Sales SQL (Gate 3 & Gate 4) and ERP." },
    ],
  }),
});

function FinancialPage() {
  const loaderData = Route.useLoaderData();
  const salesSqlComparisons: SalesSqlProjectComparisonItem[] = loaderData?.salesSqlComparisons || [];
  const [salesSqlSearch, setSalesSqlSearch] = useState("");
  const [selectedSalesProjectKey, setSelectedSalesProjectKey] = useState<string>(
    () =>
      loaderData?.salesSqlComparisons?.[0]
        ? `${loaderData.salesSqlComparisons[0].projectKey}::${loaderData.salesSqlComparisons[0].projectName}`
        : ""
  );
  const [salesUnitMode, setSalesUnitMode] = useState<"total" | "per_wtg">("total");

  const filteredSalesList = salesSqlComparisons.filter((item) => {
    const q = salesSqlSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.projectName.toLowerCase().includes(q) ||
      item.projectKey.toLowerCase().includes(q) ||
      item.country.toLowerCase().includes(q) ||
      (item.projectId || "").toLowerCase().includes(q)
    );
  });

  const activeItem =
    filteredSalesList.find((i) => `${i.projectKey}::${i.projectName}` === selectedSalesProjectKey) ||
    filteredSalesList[0] ||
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

  type MatrixRow = {
    label: string;
    subLabel?: string;
    isGroup?: boolean;
    isTotal?: boolean;
    g3: number | null;
    g4: number | null;
    erp: number | null;
  };

  const matrixRows: MatrixRow[] = sc
    ? [
        {
          label: "Tower Shell",
          subLabel: "ERP: Steel + Flanges + Conversion | SQL: Shell + Adjustment",
          isGroup: true,
          g3: g3 ? g3.towerShellTotal : null,
          g4: g4 ? g4.towerShellTotal : null,
          erp: sc.erpShellTotal > 0 ? sc.erpShellTotal : null,
        },
        {
          label: "Steel",
          g3: null,
          g4: null,
          erp: sc.erpSteelTotal > 0 ? sc.erpSteelTotal : null,
        },
        {
          label: "Flanges",
          g3: null,
          g4: null,
          erp: sc.erpFlangesTotal > 0 ? sc.erpFlangesTotal : null,
        },
        {
          label: "Conversion",
          g3: null,
          g4: null,
          erp: sc.erpConversionTotal > 0 ? sc.erpConversionTotal : null,
        },
        {
          label: "Tower shell - Supplier I (SQL Base)",
          g3: g3 ? g3.shellRaw : null,
          g4: g4 ? g4.shellRaw : null,
          erp: null,
        },
        {
          label: "Adjustment (Applied to Tower Shell)",
          g3: g3 && g3.adjustmentsTotal !== 0 ? g3.adjustmentsTotal : null,
          g4: g4 && g4.adjustmentsTotal !== 0 ? g4.adjustmentsTotal : null,
          erp: null,
        },
        {
          label: "Tower Internals",
          subLabel: "ERP: Internals + Damper + MV Cables + Optionals | SQL: Internals + Optionals",
          isGroup: true,
          g3: g3 ? g3.towerInternalsTotal : null,
          g4: g4 ? g4.towerInternalsTotal : null,
          erp: sc.erpInternalsTotal > 0 ? sc.erpInternalsTotal : null,
        },
        {
          label: "Internals Base (Ladder, Platforms, Lift, Electrical)",
          g3: null,
          g4: null,
          erp: sc.erpInternalsBaseTotal > 0 ? sc.erpInternalsBaseTotal : null,
        },
        {
          label: "Damper",
          g3: null,
          g4: null,
          erp: sc.erpDamperTotal > 0 ? sc.erpDamperTotal : null,
        },
        {
          label: "MV Cables",
          g3: null,
          g4: null,
          erp: sc.erpMvCablesTotal > 0 ? sc.erpMvCablesTotal : null,
        },
        {
          label: "Optionals (TCO / SQL TOWER Options)",
          g3: g3 && g3.optionalsTotal !== 0 ? g3.optionalsTotal : null,
          g4: g4 && g4.optionalsTotal !== 0 ? g4.optionalsTotal : null,
          erp: sc.erpOptionalsTotal > 0 ? sc.erpOptionalsTotal : null,
        },
        {
          label: "Tower Internals - Supplier I (SQL Base)",
          g3: g3 ? g3.internalsRaw : null,
          g4: g4 ? g4.internalsRaw : null,
          erp: null,
        },
        {
          label: "TOTAL COMPARABLE (Tower Shell + Tower Internals)",
          isTotal: true,
          g3: g3 ? g3.comparableTotal : null,
          g4: g4 ? g4.comparableTotal : null,
          erp: sc.erpComparableTotal > 0 ? sc.erpComparableTotal : null,
        },
      ]
    : [];

  return (
    <PageShell
      title="Financial Dept — Gate 3 & Gate 4 vs ERP"
      subtitle="Component-level cost validation against 02_procesado.commercialsales_projects_costs_cleaned."
    >
      <div className="space-y-4 pb-10">
        <Card className="border-border rounded-xl shadow-xs bg-card overflow-hidden">
          <div className="p-4 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-muted/20">
            <div>
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-primary" />
                Sales SQL vs ERP — Project Component Comparison (Gate 3 &amp; Gate 4)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {salesSqlComparisons.length} matched projects in 02_procesado.commercialsales_projects_costs_cleaned
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-52">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={salesSqlSearch}
                  onChange={(e) => setSalesSqlSearch(e.target.value)}
                  placeholder="Filter project list..."
                  className="h-8 pl-8 text-xs bg-background"
                />
              </div>

              <select
                value={activeItem ? `${activeItem.projectKey}::${activeItem.projectName}` : ""}
                onChange={(e) => setSelectedSalesProjectKey(e.target.value)}
                className="h-8 rounded-md border border-border bg-background px-2.5 text-xs font-semibold text-foreground max-w-[300px]"
              >
                {filteredSalesList.map((item) => {
                  const key = `${item.projectKey}::${item.projectName}`;
                  return (
                    <option key={key} value={key}>
                      {item.projectName} ({item.country} · {item.wtgCount} WTG)
                    </option>
                  );
                })}
              </select>

              <div className="inline-flex rounded-md border border-border bg-background p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSalesUnitMode("total")}
                  className={`px-2 py-1 rounded font-semibold ${salesUnitMode === "total" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                >
                  Total €
                </button>
                <button
                  type="button"
                  onClick={() => setSalesUnitMode("per_wtg")}
                  className={`px-2 py-1 rounded font-semibold ${salesUnitMode === "per_wtg" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                >
                  € / WTG
                </button>
              </div>
            </div>
          </div>

          {activeItem && (
            <div className="px-4 py-2.5 border-b border-border bg-muted/10 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold text-foreground">{activeItem.projectName}</span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {activeItem.projectKey} {activeItem.projectId ? `· SQL ID ${activeItem.projectId}` : ""}
                </Badge>
                <span className="text-muted-foreground">
                  {activeItem.country} · {activeItem.wtgCount} WTG · {activeItem.towerModel}
                </span>
              </div>
              <div className="text-[11px] font-mono text-muted-foreground">
                {g3 ? `Gate 3 Calc #${g3.calculationId ?? "—"}` : "No Gate 3"} · {g4 ? `Gate 4 Calc #${g4.calculationId ?? "—"}` : "No Gate 4"}
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow className="text-[11px]">
                  <TableHead className="min-w-[300px]">Component</TableHead>
                  <TableHead className="text-right min-w-[140px]">Gate 3 (Sales)</TableHead>
                  <TableHead className="text-right min-w-[140px]">Gate 4 (Sales)</TableHead>
                  <TableHead className="text-right min-w-[140px]">ERP</TableHead>
                  <TableHead className="text-right min-w-[160px]">Delta (ERP vs Gate 4)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs font-mono">
                {matrixRows.map((r, idx) => {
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
                          ? "bg-primary/10 border-t-2 border-border font-extrabold text-sm"
                          : r.isGroup
                            ? "bg-muted/40 font-bold border-t border-border"
                            : "hover:bg-muted/20 text-muted-foreground"
                      }
                    >
                      <TableCell className={`font-sans ${r.isGroup || r.isTotal ? "text-foreground" : "pl-7 text-[11.5px]"}`}>
                        <div>{r.label}</div>
                        {r.subLabel && (
                          <div className="text-[10px] font-normal text-muted-foreground">{r.subLabel}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">{fmtVal(r.g3)}</TableCell>
                      <TableCell className="text-right">{fmtVal(r.g4)}</TableCell>
                      <TableCell className="text-right">{fmtVal(r.erp)}</TableCell>
                      <TableCell
                        className={`text-right font-bold ${
                          scaledDelta === null
                            ? "text-muted-foreground font-normal"
                            : scaledDelta <= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {scaledDelta !== null
                          ? `${scaledDelta > 0 ? "+" : ""}€ ${scaledDelta.toLocaleString()}${deltaPct ? ` (${Number(deltaPct) > 0 ? "+" : ""}${deltaPct}%)` : ""}`
                          : "—"}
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
