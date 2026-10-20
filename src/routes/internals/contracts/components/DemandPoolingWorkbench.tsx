import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Layers,
  TrendingDown,
  Factory,
  MapPin,
  Truck,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Building2,
  Info,
  Euro
} from "lucide-react";
import type { InternalsPoolingGroup } from "@/lib/types";

interface DemandPoolingWorkbenchProps {
  poolingGroups: InternalsPoolingGroup[];
}

export function DemandPoolingWorkbench({ poolingGroups }: DemandPoolingWorkbenchProps) {
  const [selectedGroupId, setSelectedGroupId] = useState<string>("all");

  const fmtEur = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

  const totalSavings = poolingGroups.reduce((sum, g) => sum + g.totalSavingsEur, 0);
  const totalSets = poolingGroups.reduce((sum, g) => sum + g.totalSets, 0);
  const totalPooledCost = poolingGroups.reduce((sum, g) => sum + g.pooledTotalCost, 0);
  const totalStandaloneCost = totalPooledCost + totalSavings;
  const overallSavingsPct = totalStandaloneCost > 0 ? (totalSavings / totalStandaloneCost) * 100 : 0;

  const filteredGroups =
    selectedGroupId === "all" ? poolingGroups : poolingGroups.filter(g => g.id === selectedGroupId);

  return (
    <div className="space-y-6">
      {/* Executive Savings Banner */}
      <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-success/10 via-white to-primary/5 relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-6 relative z-10">
          <div className="space-y-1.5 max-w-xl">
            <div className="flex items-center gap-2">
              <Badge className="bg-success text-white border-0 text-[11px] font-bold px-2.5 py-0.5 flex items-center gap-1 shadow-xs">
                <Sparkles className="h-3 w-3" /> Multi-Project Demand Pooling Active
              </Badge>
              <Badge variant="outline" className="text-[11px] font-semibold bg-white/80">
                Logistics Tier Optimization
              </Badge>
            </div>
            <h3 className="text-2xl font-bold tracking-tight text-foreground">
              Cross-Project Volume Grouping & Logistics Savings
            </h3>
            <p className="text-[13px] text-muted-foreground leading-relaxed">
              By combining identical internal component packages across concurrent projects, order batches reach higher volume brackets, driving down the unit logistic cost per set.
            </p>
          </div>

          {/* Savings KPI Cards */}
          <div className="flex items-center gap-4">
            <div className="bg-white p-4 rounded-xl shadow-xs border border-success/20 text-right min-w-[170px]">
              <p className="text-[11px] font-bold text-success uppercase tracking-wider">
                Total Logistics Savings
              </p>
              <p className="text-3xl font-bold text-success mt-1">{fmtEur(totalSavings)}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                -{overallSavingsPct.toFixed(1)}% vs. single project orders
              </p>
            </div>

            <div className="bg-white p-4 rounded-xl shadow-xs border border-border text-right min-w-[150px]">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Pooled Volume
              </p>
              <p className="text-3xl font-light text-foreground mt-1">
                {totalSets} <span className="text-[14px] text-muted-foreground font-normal">sets</span>
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Across {poolingGroups.length} packages</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setSelectedGroupId("all")}
          className={`px-3.5 py-2 rounded-xl text-[12.5px] font-medium transition-all ${
            selectedGroupId === "all"
              ? "bg-primary text-white shadow-xs font-bold"
              : "bg-white text-muted-foreground hover:text-foreground border border-border"
          }`}
        >
          All Pooled Packages ({poolingGroups.length})
        </button>

        {poolingGroups.map(g => (
          <button
            key={g.id}
            onClick={() => setSelectedGroupId(g.id)}
            className={`px-3.5 py-2 rounded-xl text-[12.5px] font-medium flex items-center gap-1.5 transition-all ${
              selectedGroupId === g.id
                ? "bg-primary text-white shadow-xs font-bold"
                : "bg-white text-muted-foreground hover:text-foreground border border-border"
            }`}
          >
            <span>{g.componentCategory}</span>
            <Badge
              variant="secondary"
              className={`text-[10px] px-1.5 py-0 h-4 font-mono ${
                selectedGroupId === g.id ? "bg-white/20 text-white" : "bg-success/15 text-success font-bold"
              }`}
            >
              +{fmtEur(g.totalSavingsEur)}
            </Badge>
          </button>
        ))}
      </div>

      {/* Pooling Groups Cards */}
      <div className="space-y-6">
        {filteredGroups.map(group => {
          const isDirectToSite = group.destinationType === "direct_to_site";
          return (
            <Card
              key={group.id}
              className="p-0 border-0 rounded-2xl shadow-[var(--shadow-card)] bg-white overflow-hidden transition-all hover:shadow-[var(--shadow-md)]"
            >
              {/* Group Header */}
              <div className="p-6 border-b border-border/70 flex flex-wrap items-start justify-between gap-4 bg-muted/5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[17px] font-bold text-foreground">{group.componentCategory}</span>
                    {isDirectToSite ? (
                      <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[11px] font-semibold flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> Direct to Wind Farm Site
                      </Badge>
                    ) : (
                      <Badge className="bg-primary/10 text-primary border-primary/20 text-[11px] font-semibold flex items-center gap-1">
                        <Factory className="h-3 w-3" /> To Tower Manufacturer Factory
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-4 text-[12.5px] text-muted-foreground font-medium">
                    <span>
                      Supplier: <strong className="text-foreground">{group.supplierName}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Destination: <strong className="text-foreground">{group.destinationName}</strong>
                    </span>
                  </div>
                </div>

                {/* Savings Pill */}
                <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-success/30 shadow-xs">
                  <div className="text-right">
                    <p className="text-[10.5px] uppercase tracking-wider font-bold text-success">Volume Savings</p>
                    <p className="text-xl font-bold text-success">{fmtEur(group.totalSavingsEur)}</p>
                  </div>
                  <Badge className="bg-success text-white font-mono font-bold text-[12px] px-2 py-1">
                    -{group.savingsPercentage.toFixed(1)}%
                  </Badge>
                </div>
              </div>

              {/* Special Direct to Site & Nordex Anchor Notice */}
              {group.directToSiteNotice && (
                <div className="px-6 py-3 bg-amber-500/10 border-b border-amber-500/20 text-[12px] text-amber-900 dark:text-amber-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Info className="h-4 w-4 text-amber-700 shrink-0" />
                    <span>{group.directToSiteNotice}</span>
                  </div>
                  {group.anchorCageNordexAvailable && (
                    <Badge className="bg-amber-600 text-white text-[10.5px] font-semibold whitespace-nowrap ml-2">
                      ⚡ Nordex Anchor Transfer Rate Available (€3,100–€4,200)
                    </Badge>
                  )}
                </div>
              )}

              {/* Volume Tier Upgrade Comparison Banner */}
              <div className="px-6 py-3.5 bg-muted/15 border-b border-border/70 flex flex-wrap items-center justify-between text-[12.5px]">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-muted-foreground">Combined Batch Size:</span>
                  <Badge variant="outline" className="font-mono font-bold text-[12px] bg-background">
                    {group.totalSets} total sets
                  </Badge>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="font-semibold text-success">
                    Achieved Tier: <span className="font-mono">{group.pooledTierLabel}</span> @{" "}
                    {fmtEur(group.pooledCostPerSet)} / set
                  </span>
                </div>

                <div className="flex items-center gap-4 text-muted-foreground font-medium">
                  <span>
                    Separate Orders Total:{" "}
                    <span className="line-through">{fmtEur(group.pooledTotalCost + group.totalSavingsEur)}</span>
                  </span>
                  <span>•</span>
                  <span>
                    Pooled Consolidated:{" "}
                    <strong className="text-success">{fmtEur(group.pooledTotalCost)}</strong>
                  </span>
                </div>
              </div>

              {/* Projects Breakdown Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead className="bg-muted/10 border-b border-muted/30">
                    <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                      <th className="px-6 py-3.5">Project</th>
                      <th className="px-4 py-3.5">Country</th>
                      <th className="px-4 py-3.5">Tower Model</th>
                      <th className="px-4 py-3.5 text-center">WTG Sets</th>
                      <th className="px-4 py-3.5">Standalone Rate (Individual)</th>
                      <th className="px-4 py-3.5">Pooled Rate (Grouped)</th>
                      <th className="px-6 py-3.5 text-right">Project Savings</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-muted/20">
                    {group.projects.map(p => {
                      const projectSavings = p.standaloneTotalCost - group.pooledCostPerSet * p.sets;
                      return (
                        <tr key={p.projectId} className="hover:bg-muted/5 transition-colors">
                          <td className="px-6 py-3.5">
                            <div className="font-semibold text-foreground text-[13.5px]">{p.projectName}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">{p.projectId}</div>
                          </td>

                          <td className="px-4 py-3.5 font-medium text-muted-foreground">{p.country}</td>

                          <td className="px-4 py-3.5">
                            <span className="font-mono text-[12px] bg-muted/40 px-2 py-0.5 rounded">
                              {p.towerModel}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-center font-bold font-mono">{p.sets}</td>

                          <td className="px-4 py-3.5">
                            <div className="flex flex-col">
                              <span className="font-mono text-muted-foreground text-[12px]">
                                {fmtEur(p.standaloneCostPerSet)} / set
                              </span>
                              <span className="text-[10px] text-muted-foreground/80">
                                ({p.standaloneTierLabel} bracket)
                              </span>
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="flex flex-col">
                              <span className="font-mono font-bold text-success text-[12.5px]">
                                {fmtEur(group.pooledCostPerSet)} / set
                              </span>
                              <span className="text-[10px] text-success/80">({group.pooledTierLabel})</span>
                            </div>
                          </td>

                          <td className="px-6 py-3.5 text-right font-mono font-bold text-success text-[13.5px]">
                            +{fmtEur(projectSavings)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
