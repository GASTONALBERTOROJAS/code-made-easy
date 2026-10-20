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
import { Scale, Plus, Check } from "lucide-react";
import { upsertInternalsTariff } from "@/functions/internals-tariffs";

interface NewTariffDialogProps {
  onSaved?: () => void;
}

const REGION_OPTIONS = ["DEU/DNK", "ESP/PRT", "TUR", "CHN", "APAC", "US", "GLOBAL"];
const CATEGORY_OPTIONS = ["All", "LV-Cables", "MV-Cables", "Tower Bolts", "Service Lifts", "Internal Platforms"];

export function NewTariffDialog({ onSaved }: NewTariffDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [originCountry, setOriginCountry] = useState("CN");
  const [destinationRegion, setDestinationRegion] = useState("DEU/DNK");
  const [componentCategory, setComponentCategory] = useState("LV-Cables");
  const [commodityCode, setCommodityCode] = useState("8544.49");
  const [tariffPct, setTariffPct] = useState("3.7");
  const [antidumpingPct, setAntidumpingPct] = useState("12.0");
  const [feesPct, setFeesPct] = useState("1.5");
  const [notes, setNotes] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!originCountry || !destinationRegion) {
      toast.error("Please fill in Origin Country and Destination Region");
      return;
    }

    try {
      setIsSubmitting(true);
      await upsertInternalsTariff({
        data: {
          originCountry: originCountry.trim().toUpperCase(),
          destinationRegion: destinationRegion.trim(),
          tariffRate: (Number(tariffPct) || 0) / 100,
          antidumpingRate: (Number(antidumpingPct) || 0) / 100,
          customsFeesRate: (Number(feesPct) || 0) / 100,
          componentCategory: componentCategory === "All" ? null : componentCategory,
          commodityCode: commodityCode.trim() || null,
          notes: notes.trim() || null
        }
      });

      toast.success(`Customs & Foreign Trade rule for ${originCountry} -> ${destinationRegion} saved!`);
      setOpen(false);
      router.invalidate();
      onSaved?.();
    } catch (err: any) {
      toast.error(err.message || "Failed to save customs tariff");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-9 gap-1.5 bg-primary hover:bg-primary-dark text-white text-[13px] shadow-sm">
          <Plus className="h-4 w-4" strokeWidth={2} /> Add / Update Tariff Rate
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[17px] font-bold text-foreground">
            <Scale className="h-5 w-5 text-primary" />
            Foreign Trade & Customs Rule (María Luisa)
          </DialogTitle>
          <DialogDescription className="text-[12.5px] text-muted-foreground">
            Manage Import Tariffs, Antidumping duties, and customs fees. These rates are added during conversion / project costing and are NOT included in supplier contracts.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Origin Country (ISO-2) *
              </Label>
              <Input
                value={originCountry}
                onChange={e => setOriginCountry(e.target.value.toUpperCase())}
                maxLength={2}
                placeholder="CN, PL, TR, DE, IN..."
                className="h-9 font-bold text-[13px] uppercase text-center"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Destination Region *
              </Label>
              <select
                value={destinationRegion}
                onChange={e => setDestinationRegion(e.target.value)}
                className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] font-semibold"
              >
                {REGION_OPTIONS.map(r => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Component Category
              </Label>
              <select
                value={componentCategory}
                onChange={e => setComponentCategory(e.target.value)}
                className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px]"
              >
                {CATEGORY_OPTIONS.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                HS / Commodity Code
              </Label>
              <Input
                value={commodityCode}
                onChange={e => setCommodityCode(e.target.value)}
                placeholder="e.g. 8544.49, 7318.15"
                className="h-9 font-mono text-[13px]"
              />
            </div>
          </div>

          {/* 3 Fee Layers (Customs / Trade) */}
          <div className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-3">
            <Label className="text-[12px] font-bold text-foreground uppercase tracking-wider block">
              Duty & Fee Percentages (Applied to EXWORKS)
            </Label>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-muted-foreground">Import Tariff %</Label>
                <div className="relative">
                  <Input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={tariffPct}
                    onChange={e => setTariffPct(e.target.value)}
                    className="h-9 text-right pr-6 font-mono font-bold text-[13px]"
                  />
                  <span className="absolute right-2 top-2 text-[11px] text-muted-foreground font-semibold">%</span>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-amber-700 dark:text-amber-400 font-semibold">
                  Antidumping %
                </Label>
                <div className="relative">
                  <Input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={antidumpingPct}
                    onChange={e => setAntidumpingPct(e.target.value)}
                    className="h-9 text-right pr-6 font-mono font-bold text-[13px] border-amber-500/40"
                  />
                  <span className="absolute right-2 top-2 text-[11px] text-amber-600 font-semibold">%</span>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] font-medium text-muted-foreground">Port / Admin Fee %</Label>
                <div className="relative">
                  <Input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={feesPct}
                    onChange={e => setFeesPct(e.target.value)}
                    className="h-9 text-right pr-6 font-mono font-bold text-[13px]"
                  />
                  <span className="absolute right-2 top-2 text-[11px] text-muted-foreground font-semibold">%</span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
              Legal Rationale & María Luisa Foreign Trade Notes
            </Label>
            <Input
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. EU Regulation 2024/..., ATR certificate exempts tariffs, specific port surcharge..."
              className="h-9 text-[12.5px]"
            />
          </div>

          <DialogFooter className="pt-2 border-t border-border flex items-center justify-between">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="h-9 text-[13px]">
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-9 px-6 bg-primary hover:bg-primary-dark text-white text-[13px] font-semibold gap-1.5"
            >
              <Check className="h-4 w-4" />
              {isSubmitting ? "Saving..." : "Save Rule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
