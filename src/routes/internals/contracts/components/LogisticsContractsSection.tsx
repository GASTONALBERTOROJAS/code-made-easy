import { useState, useMemo } from "react";
import { useRouter } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Truck,
  Search,
  Filter,
  Factory,
  MapPin,
  Clock,
  Layers,
  Trash2,
  ExternalLink,
  ChevronRight,
  TrendingDown,
  Info,
  Building2,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { toast } from "sonner";
import { deleteInternalsLogisticsContract } from "@/functions/internals-logistics";
import type { InternalsLogisticsContract, DeliveryDestinationType } from "@/lib/types";

interface LogisticsContractsSectionProps {
  logisticsContracts: InternalsLogisticsContract[];
  onOpenNewDialog?: () => void;
}

export function LogisticsContractsSection({
  logisticsContracts,
  onOpenNewDialog
}: LogisticsContractsSectionProps) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filterDestType, setFilterDestType] = useState<string>("all");
  const [filterProvider, setFilterProvider] = useState<string>("all");

  const fmtEur = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

  const providers = useMemo(() => {
    return Array.from(new Set(logisticsContracts.map(c => c.logisticsProvider))).sort();
  }, [logisticsContracts]);

  const filteredContracts = useMemo(() => {
    return logisticsContracts.filter(c => {
      const search = q.trim().toLowerCase();
      if (
        search &&
        !c.id.toLowerCase().includes(search) &&
        !c.supplierName.toLowerCase().includes(search) &&
        !c.logisticsProvider.toLowerCase().includes(search) &&
        !c.destinationName.toLowerCase().includes(search)
      ) {
        return false;
      }

      if (filterDestType !== "all" && c.deliveryDestinationType !== filterDestType) {
        return false;
      }

      if (filterProvider !== "all" && c.logisticsProvider !== filterProvider) {
        return false;
      }

      return true;
    });
  }, [logisticsContracts, q, filterDestType, filterProvider]);

  // KPIs
  const totalActive = logisticsContracts.filter(c => c.status === "active").length;
  const directToSiteCount = logisticsContracts.filter(c => c.deliveryDestinationType === "direct_to_site").length;
  const factoryCount = logisticsContracts.filter(c => c.deliveryDestinationType === "to_tower_manufacturer").length;
  const avgTransitWeeks =
    logisticsContracts.length > 0
      ? (logisticsContracts.filter(c => c.transitTimeWeeks).reduce((sum, c) => sum + (c.transitTimeWeeks || 0), 0) / (logisticsContracts.filter(c => c.transitTimeWeeks).length || 1)).toFixed(1)
      : "0";

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Are you sure you want to delete logistics contract ${id}?`)) return;
    try {
      await deleteInternalsLogisticsContract({ data: { id } });
      toast.success(`Logistics contract ${id} deleted.`);
      router.invalidate();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete logistics contract");
    }
  };

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
            Active Logistics Agreements
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-light text-foreground">{totalActive}</span>
            <span className="text-[12px] text-muted-foreground font-normal">routes negotiated</span>
          </div>
        </Card>

        <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-primary/5 to-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[11.5px] font-semibold text-primary uppercase tracking-wider">
            To Tower Manufacturer
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-light text-primary">{factoryCount}</span>
            <span className="text-[12px] text-primary/70 font-normal">factory delivery hubs</span>
          </div>
        </Card>

        <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-amber-500/5 to-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[11.5px] font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
            Direct to Wind Farm Site
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-light text-amber-700 dark:text-amber-400">{directToSiteCount}</span>
            <span className="text-[12px] text-amber-600/80 font-normal">Anchor, Bolts, MV Cable</span>
          </div>
        </Card>

        <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
            Avg. Transit Time
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-light text-foreground">{avgTransitWeeks}</span>
            <span className="text-[13px] text-muted-foreground font-normal">weeks door-to-door</span>
          </div>
        </Card>
      </div>

      {/* Main Table Card */}
      <Card className="p-0 border-0 rounded-2xl shadow-[var(--shadow-card)] bg-white overflow-hidden">
        {/* Toolbar */}
        <div className="px-6 py-4 border-b border-muted/50 flex flex-wrap items-center gap-3">
          <div className="relative w-[280px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Search provider, supplier, destination..."
              className="pl-9 h-10 text-[13px] bg-muted/20 border-0 shadow-none focus-visible:ring-1 focus-visible:ring-primary/30 rounded-xl"
            />
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <div className="flex items-center gap-1.5 bg-muted/20 p-1 rounded-xl">
              <button
                onClick={() => setFilterDestType("all")}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all ${
                  filterDestType === "all" ? "bg-white shadow-xs text-foreground font-bold" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                All Destinations
              </button>
              <button
                onClick={() => setFilterDestType("to_tower_manufacturer")}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium flex items-center gap-1.5 transition-all ${
                  filterDestType === "to_tower_manufacturer" ? "bg-white shadow-xs text-primary font-bold" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Factory className="h-3.5 w-3.5" /> To Factory
              </button>
              <button
                onClick={() => setFilterDestType("direct_to_site")}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium flex items-center gap-1.5 transition-all ${
                  filterDestType === "direct_to_site" ? "bg-white shadow-xs text-amber-700 font-bold" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <MapPin className="h-3.5 w-3.5" /> Direct to Site
              </button>
            </div>

            {providers.length > 0 && (
              <select
                value={filterProvider}
                onChange={e => setFilterProvider(e.target.value)}
                className="h-10 rounded-xl border-0 bg-muted/20 px-3 text-[12.5px] font-medium text-foreground outline-none cursor-pointer"
              >
                <option value="all">All Forwarders ({providers.length})</option>
                {providers.map(p => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-[13.5px]">
            <thead className="bg-muted/10 border-b border-muted/30">
              <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted-foreground font-semibold">
                <th className="px-6 py-4">Contract ID & Provider</th>
                <th className="px-4 py-4">Supply Contract</th>
                <th className="px-4 py-4">Incoterm</th>
                <th className="px-4 py-4">Routing / Destination</th>
                <th className="px-4 py-4">Transit</th>
                <th className="px-6 py-4">Volume Discount Tiers (€/Set)</th>
                <th className="px-4 py-4 text-center">Status</th>
                <th className="px-4 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-muted/20">
              {filteredContracts.map(c => {
                const isDirect = c.deliveryDestinationType === "direct_to_site";
                return (
                  <tr key={c.id} className="hover:bg-muted/10 transition-colors group">
                    {/* Contract & Provider */}
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1 items-start">
                        <div className="flex items-center gap-2">
                          <Truck className={`h-4 w-4 ${isDirect ? "text-amber-600" : "text-primary"}`} />
                          <span className="font-mono font-bold text-[13px] text-foreground">{c.id}</span>
                        </div>
                        <div className="text-[12px] text-muted-foreground font-medium flex items-center gap-1.5 pl-6">
                          <span>{c.logisticsProvider}</span>
                          <span className="text-muted-foreground/40">•</span>
                          <span className="font-semibold text-foreground/80">{c.supplierName}</span>
                        </div>
                      </div>
                    </td>

                    {/* Linked Supply Contract */}
                    <td className="px-4 py-4">
                      {c.supplyContractId ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-primary/10 text-primary border border-primary/20 w-fit">
                            {c.supplyContractName || c.supplyContractId}
                          </span>
                          <span className="text-[11px] text-muted-foreground">Linked Material Contract</span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-muted-foreground italic bg-muted/30 px-2 py-0.5 rounded">
                          Standalone Agreement
                        </span>
                      )}
                    </td>

                    {/* Incoterm */}
                    <td className="px-4 py-4">
                      <Badge variant="outline" className="font-mono font-bold text-[12px] bg-background">
                        {c.incoterm}
                      </Badge>
                    </td>

                    {/* Destination & Routing */}
                    <td className="px-4 py-4">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          {isDirect ? (
                            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 text-[10.5px] px-2 h-5 font-semibold gap-1">
                              <MapPin className="h-3 w-3" /> Direct to Site
                            </Badge>
                          ) : (
                            <Badge className="bg-primary/10 text-primary border-primary/20 text-[10.5px] px-2 h-5 font-semibold gap-1">
                              <Factory className="h-3 w-3" /> To Tower Mfr
                            </Badge>
                          )}
                        </div>
                        <span className="text-[12.5px] font-medium text-foreground">{c.destinationName}</span>
                        {c.originCountry && (
                          <span className="text-[11px] text-muted-foreground font-mono">
                            Route: {c.originCountry} → {c.destinationCountry || "EU"}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Transit Time */}
                    <td className="px-4 py-4 text-muted-foreground font-medium text-[12.5px]">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 opacity-70" />
                        <span>{c.transitTimeWeeks ? `${c.transitTimeWeeks} wks` : "-"}</span>
                      </div>
                    </td>

                    {/* Volume Tiers */}
                    <td className="px-6 py-4">
                      {c.tiers && c.tiers.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 items-center max-w-[340px]">
                          {c.tiers.map((t, idx) => {
                            const isHighestTier = idx === c.tiers.length - 1 && c.tiers.length > 1;
                            const rangeLabel = t.maxQuantity ? `${t.minQuantity}–${t.maxQuantity} sets` : `${t.minQuantity}+ sets`;
                            return (
                              <div
                                key={t.id}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-mono border flex items-center gap-1.5 transition-colors ${
                                  isHighestTier
                                    ? "bg-success/10 text-success border-success/30 font-bold"
                                    : "bg-muted/20 text-foreground border-border/70"
                                }`}
                                title={t.notes || rangeLabel}
                              >
                                <span className="text-muted-foreground font-medium">{rangeLabel}:</span>
                                <span className="font-bold">{fmtEur(t.costPerSet)}</span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="text-[12px] text-muted-foreground italic">No tiers configured</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="px-4 py-4 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider ${
                          c.status === "active"
                            ? "bg-success/10 text-success"
                            : c.status === "draft"
                            ? "bg-warning/10 text-warning"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-4 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={e => handleDelete(c.id, e)}
                        className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                        title="Delete logistics contract"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                );
              })}

              {filteredContracts.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-muted-foreground">
                    <Truck className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
                    <p className="text-[14px] font-medium">No logistics agreements found matching the criteria.</p>
                    <p className="text-[12px] text-muted-foreground mt-1">
                      Click "+ New Logistics Contract" to register a forwarder rate agreement.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Informative Footer */}
        <div className="px-6 py-3.5 border-t border-muted/30 bg-muted/5 flex flex-wrap items-center justify-between text-[11.5px] text-muted-foreground">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <Factory className="h-3.5 w-3.5 text-primary" />
              <span>Tower Mfr: Delivered to fabrication factory (Lifts, Platforms, Cables)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-amber-600" />
              <span>Direct to Site: Shipped direct to Wind Farm (Anchor Cages, Bolts, MV Cable)</span>
            </span>
          </div>
          <span className="font-medium text-foreground/70">
            Discounts auto-applied based on multi-project grouped volumes.
          </span>
        </div>
      </Card>
    </div>
  );
}
