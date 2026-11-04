import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Truck,
  Plus,
  Trash2,
  Factory,
  MapPin,
  Check,
  Layers,
  ArrowRight,
  Info
} from "lucide-react";
import { createInternalsLogisticsContract } from "@/functions/internals-logistics";
import type { Contract, DeliveryDestinationType } from "@/lib/types";

export interface SupplyContractOption {
  id: string;
  contractName?: string;
  supplierName?: string;
  supplierCountry?: string;
  year?: number;
  [key: string]: any;
}

interface NewLogisticsContractDialogProps {
  supplyContracts: SupplyContractOption[];
  onContractCreated?: () => void;
}

const COMMON_PROVIDERS = [
  "DHL Global Forwarding",
  "DSV Road & Project Transport",
  "Kuehne+Nagel Logistics",
  "DB Schenker Heavy Cargo",
  "Nordex Internal Transport Hub",
  "Supplier Direct Freight"
];

const INCOTERMS = ["DAP", "EXW", "FCA", "DDP", "CPT", "CIP"];

export function NewLogisticsContractDialog({
  supplyContracts,
  onContractCreated
}: NewLogisticsContractDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [id, setId] = useState(`LOG-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`);
  const [supplyContractId, setSupplyContractId] = useState<string>("");
  const [supplierName, setSupplierName] = useState("");
  const [logisticsProvider, setLogisticsProvider] = useState("DHL Global Forwarding");
  const [incoterm, setIncoterm] = useState("DAP");
  const [destinationType, setDestinationType] = useState<DeliveryDestinationType>("to_tower_manufacturer");
  const [destinationName, setDestinationName] = useState("");
  const [originCountry, setOriginCountry] = useState("DE");
  const [destinationCountry, setDestinationCountry] = useState("ES");
  const [transitWeeks, setTransitWeeks] = useState("2");
  const [status, setStatus] = useState<"active" | "draft" | "expired">("active");
  const [notes, setNotes] = useState("");

  // Volume Tiers State
  const [tiers, setTiers] = useState<
    { min: number; max: number | null; cost: number; currency: string; notes: string }[]
  >([
    { min: 1, max: 5, cost: 12000, currency: "EUR", notes: "1–5 sets standard transport" },
    { min: 6, max: 15, cost: 9500, currency: "EUR", notes: "Volume discount 6–15 consolidated" },
    { min: 16, max: null, cost: 7800, currency: "EUR", notes: "Maximum discount 16+ full convoy" }
  ]);

  const handleSupplyContractChange = (contractId: string) => {
    setSupplyContractId(contractId);
    if (!contractId) return;
    const found = supplyContracts.find(c => c.id === contractId);
    if (found) {
      setSupplierName(found.supplierName || "");
      if (found.supplierCountry) setOriginCountry(found.supplierCountry);
    }
  };

  const addTier = () => {
    const last = tiers[tiers.length - 1];
    const nextMin = last && last.max !== null ? last.max + 1 : (last ? last.min + 10 : 1);
    setTiers([...tiers, { min: nextMin, max: null, cost: last ? Math.round(last.cost * 0.85) : 8000, currency: "EUR", notes: "" }]);
  };

  const removeTier = (index: number) => {
    setTiers(tiers.filter((_, i) => i !== index));
  };

  const updateTier = (index: number, field: "min" | "max" | "cost" | "notes", val: any) => {
    setTiers(
      tiers.map((t, i) => (i === index ? { ...t, [field]: val } : t))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !supplierName || !destinationName || !logisticsProvider) {
      toast.error("Please fill in all required fields (ID, Supplier, Destination, Provider)");
      return;
    }

    try {
      setIsSubmitting(true);
      await createInternalsLogisticsContract({
        data: {
          id: id.trim(),
          supplyContractId: supplyContractId ? supplyContractId : null,
          supplierName: supplierName.trim(),
          logisticsProvider: logisticsProvider.trim(),
          incoterm,
          deliveryDestinationType: destinationType,
          destinationName: destinationName.trim(),
          originCountry: originCountry.trim().toUpperCase(),
          destinationCountry: destinationCountry.trim().toUpperCase(),
          transitTimeWeeks: Number(transitWeeks) || 2,
          currency: "EUR",
          status,
          notes: notes.trim() || null,
          tiers: tiers.map((t, idx) => ({
            id: `TIER-${id}-${idx + 1}-${Date.now()}`,
            minQuantity: t.min,
            maxQuantity: t.max !== null && !isNaN(t.max) ? t.max : null,
            costPerSet: t.cost,
            currency: t.currency,
            notes: t.notes || null
          }))
        }
      });

      toast.success(`Logistics contract ${id} created successfully with ${tiers.length} volume discount tiers!`);
      setOpen(false);
      router.invalidate();
      onContractCreated?.();
    } catch (err: any) {
      toast.error(err.message || "Failed to create logistics contract");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-9 gap-1.5 bg-primary hover:bg-primary-dark text-white text-[13px] shadow-sm">
          <Plus className="h-4 w-4" strokeWidth={2} /> New Logistics Contract
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[720px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[17px] font-bold text-foreground">
            <Truck className="h-5 w-5 text-primary" />
            Create Separate Logistics Contract
          </DialogTitle>
          <DialogDescription className="text-[12.5px] text-muted-foreground">
            Define forwarder agreements, Incoterms, delivery routing (Tower Manufacturer vs Direct to Site), and volume-based discount tiers.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-2">
          {/* Top Row: ID & Linked Supply Contract */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Logistics Contract ID *
              </Label>
              <Input
                value={id}
                onChange={e => setId(e.target.value)}
                placeholder="e.g. LOG-2027-LYNXEO-ESP"
                className="h-9 font-mono text-[13px]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Linked Supply Contract (Material)
              </Label>
              <select
                value={supplyContractId}
                onChange={e => handleSupplyContractChange(e.target.value)}
                className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px]"
              >
                <option value="">(Standalone Logistics - No Master Contract)</option>
                {supplyContracts.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.contractName || c.id} — {c.supplierName} ({c.year})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Supplier & Provider */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Internals Supplier Name *
              </Label>
              <Input
                value={supplierName}
                onChange={e => setSupplierName(e.target.value)}
                placeholder="e.g. Lynxeo, Prysmian, Hailo..."
                className="h-9 text-[13px]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Logistics Provider / Forwarder *
              </Label>
              <div className="flex gap-1.5">
                <Input
                  value={logisticsProvider}
                  onChange={e => setLogisticsProvider(e.target.value)}
                  placeholder="e.g. DHL, DSV, Kuehne+Nagel..."
                  className="h-9 text-[13px] flex-1"
                  required
                />
                <select
                  onChange={e => {
                    if (e.target.value) setLogisticsProvider(e.target.value);
                  }}
                  className="h-9 w-10 px-1 border border-border rounded-md bg-muted/20 text-[11px]"
                  title="Quick select standard provider"
                >
                  <option value="">▼</option>
                  {COMMON_PROVIDERS.map(p => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Destination Routing & Incoterm */}
          <div className="p-4 rounded-xl border border-border/80 bg-muted/15 space-y-3.5">
            <div className="flex items-center justify-between">
              <Label className="text-[12px] font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-primary" /> Delivery Destination & Routing
              </Label>
              <Badge variant="outline" className="text-[11px] font-medium bg-background">
                {destinationType === "to_tower_manufacturer" ? "Factory Delivery" : "Wind Farm Direct"}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-[11.5px] font-medium text-muted-foreground">
                  Destination Type *
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDestinationType("to_tower_manufacturer")}
                    className={`h-10 rounded-lg border text-left px-3 text-[12px] flex items-center gap-2 transition-all ${
                      destinationType === "to_tower_manufacturer"
                        ? "border-primary bg-primary/10 font-bold text-primary shadow-xs"
                        : "border-border bg-background hover:bg-muted/40 text-muted-foreground"
                    }`}
                  >
                    <Factory className="h-4 w-4 shrink-0" />
                    <span>To Tower Mfr</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDestinationType("direct_to_site")}
                    className={`h-10 rounded-lg border text-left px-3 text-[12px] flex items-center gap-2 transition-all ${
                      destinationType === "direct_to_site"
                        ? "border-amber-600 bg-amber-500/10 font-bold text-amber-700 dark:text-amber-400 shadow-xs"
                        : "border-border bg-background hover:bg-muted/40 text-muted-foreground"
                    }`}
                  >
                    <MapPin className="h-4 w-4 shrink-0" />
                    <span>Direct to Site</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11.5px] font-medium text-muted-foreground">
                  Destination Name / Hub *
                </Label>
                <Input
                  value={destinationName}
                  onChange={e => setDestinationName(e.target.value)}
                  placeholder={
                    destinationType === "to_tower_manufacturer"
                      ? "e.g. Haizea Wind (Bilbao), Kintech (Izmir)"
                      : "e.g. Wind Farm Site Direct (EU/Spain)"
                  }
                  className="h-10 text-[13px]"
                  required
                />
              </div>
            </div>

            {destinationType === "direct_to_site" && (
              <div className="text-[11.5px] p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Direct-to-Site Components:</strong> Reserved for heavy components shipped directly to wind farm sites (e.g., <strong>Anchor Cages</strong>, <strong>Foundation Bolts</strong>, <strong>MV Cable</strong>). Nordex-supplied anchor cage option can be flagged.
                </span>
              </div>
            )}
          </div>

          {/* Incoterm, Countries & Transit Time */}
          <div className="grid grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Incoterm
              </Label>
              <select
                value={incoterm}
                onChange={e => setIncoterm(e.target.value)}
                className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] font-semibold"
              >
                {INCOTERMS.map(inc => (
                  <option key={inc} value={inc}>
                    {inc}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Origin Country
              </Label>
              <Input
                value={originCountry}
                onChange={e => setOriginCountry(e.target.value.toUpperCase())}
                maxLength={2}
                placeholder="DE"
                className="h-9 text-[13px] uppercase font-bold text-center"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Dest. Region
              </Label>
              <Input
                value={destinationCountry}
                onChange={e => setDestinationCountry(e.target.value.toUpperCase())}
                placeholder="ES / TUR / EU"
                className="h-9 text-[13px] uppercase font-bold text-center"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Transit (Weeks)
              </Label>
              <Input
                type="number"
                min="0"
                value={transitWeeks}
                onChange={e => setTransitWeeks(e.target.value)}
                placeholder="2"
                className="h-9 text-[13px] text-center"
              />
            </div>
          </div>

          {/* VOLUME DISCOUNT TIERS (Core Business Requirement) */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between border-b border-border/70 pb-2">
              <div>
                <Label className="text-[13px] font-bold text-foreground flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-success" />
                  Volume Discount Tiers (€ per Set)
                </Label>
                <p className="text-[11.5px] text-muted-foreground">
                  Logistics cost decreases as order quantity increases. Multiple projects pooled together achieve higher tiers.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addTier}
                className="h-7 text-[11px] gap-1 border-dashed"
              >
                <Plus className="h-3 w-3" /> Add Tier Bracket
              </Button>
            </div>

            <div className="space-y-2">
              {tiers.map((tier, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2.5 p-2 rounded-lg bg-muted/20 border border-border text-[12.5px]"
                >
                  <span className="font-mono text-muted-foreground font-bold w-6 text-center">
                    #{idx + 1}
                  </span>

                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      min="1"
                      value={tier.min}
                      onChange={e => updateTier(idx, "min", Number(e.target.value))}
                      className="h-8 w-16 text-center text-[12px]"
                      placeholder="Min"
                    />
                    <span className="text-muted-foreground text-[11px]">to</span>
                    <Input
                      type="number"
                      min={tier.min}
                      value={tier.max === null ? "" : tier.max}
                      onChange={e =>
                        updateTier(idx, "max", e.target.value === "" ? null : Number(e.target.value))
                      }
                      className="h-8 w-16 text-center text-[12px]"
                      placeholder="∞ (+)"
                    />
                    <span className="text-muted-foreground text-[11px]">sets</span>
                  </div>

                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />

                  <div className="relative w-28">
                    <Input
                      type="number"
                      min="0"
                      value={tier.cost}
                      onChange={e => updateTier(idx, "cost", Number(e.target.value))}
                      className="h-8 text-right pr-6 font-mono font-bold text-[12px] bg-background"
                      placeholder="0"
                    />
                    <span className="absolute right-2 top-2 text-[10px] text-muted-foreground font-semibold">
                      €/set
                    </span>
                  </div>

                  <Input
                    value={tier.notes}
                    onChange={e => updateTier(idx, "notes", e.target.value)}
                    placeholder="Description (e.g. Standard road trailer, volume convoys...)"
                    className="h-8 text-[11.5px] flex-1 bg-background"
                  />

                  {tiers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeTier(idx)}
                      className="text-destructive p-1.5 hover:bg-destructive/10 rounded-md transition-colors"
                      title="Remove tier"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
              Contract Terms & Operating Notes
            </Label>
            <Input
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Includes offloading equipment, customs transit T1 form, direct delivery notice 48h in advance..."
              className="h-9 text-[12.5px]"
            />
          </div>

          <DialogFooter className="pt-2 border-t border-border flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              className="h-9 text-[13px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-9 px-6 bg-primary hover:bg-primary-dark text-white text-[13px] font-semibold gap-1.5"
            >
              <Check className="h-4 w-4" />
              {isSubmitting ? "Saving..." : "Save Logistics Contract"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
