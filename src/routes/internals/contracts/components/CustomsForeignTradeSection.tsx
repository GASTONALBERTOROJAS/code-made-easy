import { useState, useMemo } from "react";
import { useRouter } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Scale,
  Calculator,
  Search,
  Plus,
  Trash2,
  Globe2,
  Percent,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Info,
  CheckCircle2,
  Sparkles
} from "lucide-react";
import { toast } from "sonner";
import { deleteInternalsTariff } from "@/functions/internals-tariffs";
import type { InternalsTariff } from "@/lib/types";

interface CustomsForeignTradeSectionProps {
  tariffs: InternalsTariff[];
  onOpenNewDialog?: () => void;
}

export function CustomsForeignTradeSection({
  tariffs,
  onOpenNewDialog
}: CustomsForeignTradeSectionProps) {
  const router = useRouter();
  const [q, setQ] = useState("");

  // Landed Cost Simulator State
  const [simExwPrice, setSimExwPrice] = useState<number>(45000);
  const [simQuantity, setSimQuantity] = useState<number>(12);
  const [simLogisticsCost, setSimLogisticsCost] = useState<number>(7800);
  const [simOrigin, setSimOrigin] = useState<string>("CN");
  const [simDestination, setSimDestination] = useState<string>("ESP/PRT");

  const fmtEur = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

  const filteredTariffs = useMemo(() => {
    return tariffs.filter(t => {
      const search = q.trim().toLowerCase();
      if (!search) return true;
      return (
        t.originCountry.toLowerCase().includes(search) ||
        t.destinationRegion.toLowerCase().includes(search) ||
        (t.componentCategory || "").toLowerCase().includes(search) ||
        (t.commodityCode || "").toLowerCase().includes(search) ||
        (t.notes || "").toLowerCase().includes(search)
      );
    });
  }, [tariffs, q]);

  // Landed Cost Calculation in Realtime
  const simCalculation = useMemo(() => {
    const match = tariffs.find(
      t =>
        t.originCountry.toUpperCase() === simOrigin.toUpperCase() &&
        t.destinationRegion.toUpperCase() === simDestination.toUpperCase()
    );

    const tariffRate = match ? match.tariffRate : 0;
    const antidumpingRate = match ? match.antidumpingRate : 0;
    const customsFeesRate = match ? match.customsFeesRate : 0;

    const totalExw = simExwPrice * simQuantity;
    const totalLogistics = simLogisticsCost * simQuantity;

    const tariffAmount = totalExw * tariffRate;
    const antidumpingAmount = totalExw * antidumpingRate;
    const customsFeesAmount = totalExw * customsFeesRate;
    const totalCustoms = tariffAmount + antidumpingAmount + customsFeesAmount;

    const totalLandedCost = totalExw + totalLogistics + totalCustoms;
    const landedPerSet = simQuantity > 0 ? totalLandedCost / simQuantity : 0;

    const pctExw = totalLandedCost > 0 ? (totalExw / totalLandedCost) * 100 : 0;
    const pctLogistics = totalLandedCost > 0 ? (totalLogistics / totalLandedCost) * 100 : 0;
    const pctCustoms = totalLandedCost > 0 ? (totalCustoms / totalLandedCost) * 100 : 0;

    return {
      match,
      tariffRate,
      antidumpingRate,
      customsFeesRate,
      totalExw,
      totalLogistics,
      tariffAmount,
      antidumpingAmount,
      customsFeesAmount,
      totalCustoms,
      totalLandedCost,
      landedPerSet,
      pctExw,
      pctLogistics,
      pctCustoms
    };
  }, [simExwPrice, simQuantity, simLogisticsCost, simOrigin, simDestination, tariffs]);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to remove this customs tariff rule?")) return;
    try {
      await deleteInternalsTariff({ data: { id } });
      toast.success("Tariff rule deleted");
      router.invalidate();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete tariff");
    }
  };

  return (
    <div className="space-y-6">
      {/* Informative Header Callout */}
      <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-r from-blue-500/10 via-white to-amber-500/10">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-primary text-white shadow-xs">
            <Scale className="h-6 w-6" />
          </div>
          <div className="space-y-1 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-foreground">
                Foreign Trade & Customs Regulations (María Luisa)
              </h3>
              <Badge variant="outline" className="text-[11px] font-semibold bg-white">
                Layer 3 of 3: Conversion Costing
              </Badge>
            </div>
            <p className="text-[13px] text-muted-foreground leading-relaxed">
              Import Tariffs, Antidumping duties, and customs handling fees are maintained by the Foreign Trade department (María Luisa) and applied during project/conversion costing. They are strictly separate from negotiated supplier component contracts.
            </p>
          </div>
        </div>
      </Card>

      {/* 3-Layer Landed Cost Interactive Simulator */}
      <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-primary" />
              <h4 className="text-[16px] font-bold text-foreground">
                3-Layer Total Landed Cost Simulator
              </h4>
            </div>
            <p className="text-[12.5px] text-muted-foreground">
              Simulate total landed costs combining negotiated EXWORKS price, volume-discounted logistics tier, and foreign trade duties.
            </p>
          </div>

          <div className="bg-primary/5 px-4 py-2 rounded-xl border border-primary/20 text-right">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
              Total Landed Cost
            </span>
            <span className="text-2xl font-bold text-primary font-mono">
              {fmtEur(simCalculation.landedPerSet)}{" "}
              <span className="text-[13px] text-muted-foreground font-normal">/ set</span>
            </span>
          </div>
        </div>

        {/* Simulator Controls */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 bg-muted/15 p-4 rounded-xl border border-border/70">
          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              1. EXWORKS Price (€/set)
            </Label>
            <Input
              type="number"
              min="0"
              value={simExwPrice}
              onChange={e => setSimExwPrice(Number(e.target.value) || 0)}
              className="h-9 font-mono font-bold text-[13px] bg-background"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Order Quantity (Sets)
            </Label>
            <Input
              type="number"
              min="1"
              value={simQuantity}
              onChange={e => setSimQuantity(Number(e.target.value) || 1)}
              className="h-9 font-mono font-bold text-[13px] bg-background text-center"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              2. Logistics Cost (€/set)
            </Label>
            <Input
              type="number"
              min="0"
              value={simLogisticsCost}
              onChange={e => setSimLogisticsCost(Number(e.target.value) || 0)}
              className="h-9 font-mono font-bold text-[13px] bg-background text-right"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Origin Country
            </Label>
            <select
              value={simOrigin}
              onChange={e => setSimOrigin(e.target.value)}
              className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] font-bold uppercase"
            >
              {Array.from(new Set(tariffs.map(t => t.originCountry))).map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Dest. Region
            </Label>
            <select
              value={simDestination}
              onChange={e => setSimDestination(e.target.value)}
              className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] font-bold uppercase"
            >
              {Array.from(new Set(tariffs.map(t => t.destinationRegion))).map(r => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Visual 3-Segment Cost Breakdown Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[12px] font-medium text-muted-foreground">
            <span>Cost Layer Breakdown</span>
            <span>Total Investment: {fmtEur(simCalculation.totalLandedCost)}</span>
          </div>

          <div className="h-6 w-full rounded-full overflow-hidden flex shadow-inner bg-muted/40">
            <div
              className="h-full bg-primary flex items-center justify-center text-white text-[11px] font-bold"
              style={{ width: `${simCalculation.pctExw}%` }}
              title={`Layer 1 (EXWORKS): ${fmtEur(simCalculation.totalExw)} (${simCalculation.pctExw.toFixed(1)}%)`}
            >
              {simCalculation.pctExw > 15 ? `EXW ${simCalculation.pctExw.toFixed(0)}%` : ""}
            </div>
            <div
              className="h-full bg-info flex items-center justify-center text-white text-[11px] font-bold border-l border-white/20"
              style={{ width: `${simCalculation.pctLogistics}%` }}
              title={`Layer 2 (Logistics): ${fmtEur(simCalculation.totalLogistics)} (${simCalculation.pctLogistics.toFixed(1)}%)`}
            >
              {simCalculation.pctLogistics > 10 ? `Logistics ${simCalculation.pctLogistics.toFixed(0)}%` : ""}
            </div>
            <div
              className="h-full bg-amber-500 flex items-center justify-center text-white text-[11px] font-bold border-l border-white/20"
              style={{ width: `${simCalculation.pctCustoms}%` }}
              title={`Layer 3 (Customs / Trade): ${fmtEur(simCalculation.totalCustoms)} (${simCalculation.pctCustoms.toFixed(1)}%)`}
            >
              {simCalculation.pctCustoms > 5 ? `Customs ${simCalculation.pctCustoms.toFixed(0)}%` : ""}
            </div>
          </div>

          {/* 3 Detailed Layer Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            <div className="p-3.5 rounded-xl border border-primary/20 bg-primary/5 space-y-1">
              <span className="text-[11px] font-bold text-primary uppercase tracking-wider block">
                Layer 1: EXWORKS Material
              </span>
              <p className="text-xl font-bold text-foreground font-mono">
                {fmtEur(simCalculation.totalExw)}
              </p>
              <p className="text-[11.5px] text-muted-foreground">
                {fmtEur(simExwPrice)}/set • Direct supplier contract price
              </p>
            </div>

            <div className="p-3.5 rounded-xl border border-info/20 bg-info/5 space-y-1">
              <span className="text-[11px] font-bold text-info uppercase tracking-wider block">
                Layer 2: Logistics Transport
              </span>
              <p className="text-xl font-bold text-foreground font-mono">
                {fmtEur(simCalculation.totalLogistics)}
              </p>
              <p className="text-[11.5px] text-muted-foreground">
                {fmtEur(simLogisticsCost)}/set • From volume-discounted tier
              </p>
            </div>

            <div className="p-3.5 rounded-xl border border-amber-500/20 bg-amber-500/5 space-y-1">
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider block">
                Layer 3: Foreign Trade Duties
              </span>
              <p className="text-xl font-bold text-amber-700 dark:text-amber-400 font-mono">
                {fmtEur(simCalculation.totalCustoms)}
              </p>
              <p className="text-[11.5px] text-muted-foreground">
                Tariff: {(simCalculation.tariffRate * 100).toFixed(1)}% • Antidumping:{" "}
                {(simCalculation.antidumpingRate * 100).toFixed(1)}% • Fee:{" "}
                {(simCalculation.customsFeesRate * 100).toFixed(1)}%
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Customs & Tariffs Table */}
      <Card className="p-0 border-0 rounded-2xl shadow-[var(--shadow-card)] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-muted/50 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-[280px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Search origin, destination, HS code..."
              className="pl-9 h-10 text-[13px] bg-muted/20 border-0 shadow-none focus-visible:ring-1 focus-visible:ring-primary/30 rounded-xl"
            />
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[12px] font-semibold">
              {filteredTariffs.length} Active Duty Rules
            </Badge>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13.5px]">
            <thead className="bg-muted/10 border-b border-muted/30">
              <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted-foreground font-semibold">
                <th className="px-6 py-4">Origin → Destination</th>
                <th className="px-4 py-4">Component Category</th>
                <th className="px-4 py-4">Commodity / HS Code</th>
                <th className="px-4 py-4 text-right">Import Tariff</th>
                <th className="px-4 py-4 text-right">Antidumping</th>
                <th className="px-4 py-4 text-right">Customs Fee</th>
                <th className="px-4 py-4 text-right font-bold text-foreground">Total Duty Rate</th>
                <th className="px-6 py-4">Foreign Trade Notes</th>
                <th className="px-4 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-muted/20">
              {filteredTariffs.map(t => {
                const totalDutyPct = ((t.tariffRate + t.antidumpingRate + t.customsFeesRate) * 100).toFixed(1);
                return (
                  <tr key={t.id} className="hover:bg-muted/10 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-[13px]">
                      <span className="bg-muted/30 px-2 py-1 rounded">
                        {t.originCountry} → {t.destinationRegion}
                      </span>
                    </td>

                    <td className="px-4 py-4 font-medium text-foreground">
                      {t.componentCategory ? (
                        <Badge variant="secondary" className="font-semibold text-[11.5px]">
                          {t.componentCategory}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground italic text-[12px]">All Categories</span>
                      )}
                    </td>

                    <td className="px-4 py-4 font-mono text-[12.5px] text-muted-foreground">
                      {t.commodityCode || "8544.49"}
                    </td>

                    <td className="px-4 py-4 text-right font-mono font-medium">
                      {(t.tariffRate * 100).toFixed(1)}%
                    </td>

                    <td className="px-4 py-4 text-right font-mono font-bold text-amber-700 dark:text-amber-400">
                      {t.antidumpingRate > 0 ? (
                        <span>{(t.antidumpingRate * 100).toFixed(1)}%</span>
                      ) : (
                        <span className="text-muted-foreground font-normal">0.0%</span>
                      )}
                    </td>

                    <td className="px-4 py-4 text-right font-mono text-muted-foreground">
                      {(t.customsFeesRate * 100).toFixed(1)}%
                    </td>

                    <td className="px-4 py-4 text-right font-mono font-bold text-foreground">
                      <span className={`px-2 py-0.5 rounded ${Number(totalDutyPct) > 10 ? "bg-amber-500/15 text-amber-800 dark:text-amber-300" : "bg-muted/40"}`}>
                        {totalDutyPct}%
                      </span>
                    </td>

                    <td className="px-6 py-4 text-[12px] text-muted-foreground max-w-[280px] truncate">
                      {t.notes || "—"}
                    </td>

                    <td className="px-4 py-4 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(t.id)}
                        className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                        title="Delete tariff rule"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                );
              })}

              {filteredTariffs.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-muted-foreground">
                    No customs tariff rules configured. Click "Add / Update Tariff Rate" to add entries.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
