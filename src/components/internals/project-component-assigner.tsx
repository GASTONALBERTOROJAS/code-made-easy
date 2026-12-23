import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Layers,
  MapPin,
  Package,
  Truck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  canonicalizeInternalsCategory,
  filterPricelistsForComponent,
  isDirectToSiteComponent,
  resolveAnchorCageFetForProject,
  resolveLogisticsAgreementForLot,
  resolveMaterialCostForTower,
  resolveServiceLiftMaterialCostForTower,
  resolveTowerLightingMaterialCostForTower,
  type AnchorCageFetResolution,
  type CatalogAnchorCageFetEntry,
  type CatalogLogisticsAgreement,
  type CatalogPricelistOption,
  type FxRatesConfig,
  type SavedComponentAssignment,
} from "@/lib/internals-assignment-engine";
import {
  CANONICAL_TOWER_DOOR_VARIANTS,
  resolveTowerDoorVariantFromTco,
  type TowerDoorTcoResolution,
} from "@/lib/tower-door-variants";
import {
  SERVICE_LIFT_ADDONS,
  SERVICE_LIFT_NORMS,
  resolveServiceLiftConfigForProject,
  type ServiceLiftAddonKey,
  type ServiceLiftNormMode,
  type ServiceLiftProjectResolution,
  type ServiceLiftTcoProjectInput,
} from "@/lib/service-lift-configs";
import { isTowerLightingCategory } from "@/lib/tower-lighting-configs";
import {
  removeInternalsComponentAssignment,
  saveInternalsComponentAssignments,
} from "@/functions/internals-project-assignments";

export interface ProjectTowerEntry {
  model: string;
  count: number;
}

export interface ProjectComponentEntry {
  name: string;
  category?: string;
  qtyPerTower: number;
  totalQty: number;
  unit?: string;
  destination?: string;
}

export interface ProjectComponentAssignerProps {
  projectId: string;
  projectName: string;
  projectCountry: string;
  towerManufacturer: string;
  towers: ProjectTowerEntry[];
  components: ProjectComponentEntry[];
  tcoDoorLock?: string | null;
  tcoLift?: ServiceLiftTcoProjectInput | null;
  copperLmeEurPerKg: number;
  fxRates: FxRatesConfig;
  anchorCageFetMap: CatalogAnchorCageFetEntry[];
  pricelists: CatalogPricelistOption[];
  logisticsAgreements: CatalogLogisticsAgreement[];
  savedAssignments: SavedComponentAssignment[];
  onAssignmentsSaved: (saved: SavedComponentAssignment[]) => void;
  onAssignmentRemoved: (assignmentId: string) => void;
}

interface ComputedRowPreview {
  component: ProjectComponentEntry;
  canonicalCategory: string;
  isAnchorCage: boolean;
  anchorCageFet: AnchorCageFetResolution | null;
  effectiveFetType: string | null;
  isTowerDoor: boolean;
  towerDoorTco: TowerDoorTcoResolution | null;
  effectiveDoorVariantCode: string | null;
  isServiceLift: boolean;
  serviceLiftRes: ServiceLiftProjectResolution | null;
  effectiveLiftNorm: ServiceLiftNormMode;
  effectiveLiftAddons: ServiceLiftAddonKey[];
  deliveryDestination: "Tower Manufacturer" | "Direct to Site";
  availablePricelists: Array<{
    pricelist: CatalogPricelistOption;
    materialCostPerSet: number;
    matchQuality: "exact" | "prefix" | "average" | "none";
    incoterm: string;
    bestCurrency?: "EUR" | "USD" | "CNY";
    missingLiftAddons?: ServiceLiftAddonKey[];
    excludedByLiftRestriction?: boolean;
  }>;
  selectedPricelistId: string;
  selectedPricelist: CatalogPricelistOption | null;
  materialCostPerSet: number;
  priceMatchQuality: "exact" | "prefix" | "average" | "none";
  incoterm: string;
  bestCurrency?: "EUR" | "USD" | "CNY";
  logistics: ReturnType<typeof resolveLogisticsAgreementForLot>;
  unitTotal: number;
  lotTotal: number;
  alreadyAssignedSets: number;
}

function formatEur(value: number): string {
  return `€${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function ProjectComponentAssigner({
  projectId,
  projectName,
  projectCountry,
  towerManufacturer,
  towers,
  components,
  tcoDoorLock,
  tcoLift,
  copperLmeEurPerKg,
  fxRates,
  anchorCageFetMap,
  pricelists,
  logisticsAgreements,
  savedAssignments,
  onAssignmentsSaved,
  onAssignmentRemoved,
}: ProjectComponentAssignerProps) {
  const safeTowers: ProjectTowerEntry[] =
    towers.length > 0 ? towers : [{ model: "Generic", count: 1 }];

  const [selectedTowerModel, setSelectedTowerModel] = useState<string>(
    safeTowers[0]?.model || ""
  );
  const selectedTowerObj =
    safeTowers.find((t) => t.model === selectedTowerModel) || safeTowers[0];
  const maxTowerCount = Math.max(1, Number(selectedTowerObj?.count) || 1);

  const [setsQty, setSetsQty] = useState<number>(maxTowerCount);
  const [selectedByComponent, setSelectedByComponent] = useState<Record<string, string>>({});
  const [manualFetOverride, setManualFetOverride] = useState<string>("");
  const [manualDoorVariantOverride, setManualDoorVariantOverride] = useState<string>("");
  const [manualLiftNormOverride, setManualLiftNormOverride] = useState<ServiceLiftNormMode | "">("");
  const [manualLiftAddonsOverride, setManualLiftAddonsOverride] = useState<ServiceLiftAddonKey[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmNoLogisticsOpen, setConfirmNoLogisticsOpen] = useState(false);

  const effectiveQty = Math.max(1, Math.min(maxTowerCount, Number(setsQty) || 1));

  // Collect all distinct FET types present in Anchor Cage pricelists (for optional manual FET override)
  const allAvailableFetTypes = useMemo(() => {
    const set = new Set<string>();
    for (const pl of pricelists) {
      if (canonicalizeInternalsCategory(pl.category) === "Anchor Cage") {
        for (const item of pl.items) {
          if (item.towerModel) set.add(item.towerModel);
        }
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [pricelists]);

  const handleTowerChange = (newModel: string) => {
    setSelectedTowerModel(newModel);
    const tower = safeTowers.find((t) => t.model === newModel);
    setSetsQty(Math.max(1, Number(tower?.count) || 1));
    setSelectedByComponent({});
    setManualFetOverride("");
    setManualDoorVariantOverride("");
    setManualLiftNormOverride("");
    setManualLiftAddonsOverride(null);
  };

  const rows: ComputedRowPreview[] = useMemo(() => {
    return components.map((comp) => {
      const canonicalCategory = canonicalizeInternalsCategory(comp.name);
      const isAnchorCage = canonicalCategory === "Anchor Cage";
      const anchorCageFet = isAnchorCage
        ? resolveAnchorCageFetForProject(selectedTowerModel, projectCountry, anchorCageFetMap)
        : null;
      const effectiveFetType = isAnchorCage
        ? manualFetOverride || anchorCageFet?.fetType || null
        : null;

      const isTowerDoor = canonicalCategory === "Tower Door";
      const towerDoorTco = isTowerDoor
        ? resolveTowerDoorVariantFromTco(tcoDoorLock, selectedTowerModel)
        : null;
      const autoDoorCode =
        towerDoorTco && towerDoorTco.status === "resolved" ? towerDoorTco.variantCode : null;
      const effectiveDoorVariantCode = isTowerDoor
        ? manualDoorVariantOverride || autoDoorCode || null
        : null;

      const isServiceLift = canonicalCategory === "Service Lift";
      const isTowerLighting = isTowerLightingCategory(canonicalCategory);
      const totalProjectTowers =
        towers.reduce((sum, t) => sum + (Number(t.count) || 0), 0) || effectiveQty;
      const serviceLiftRes = isServiceLift
        ? resolveServiceLiftConfigForProject(projectCountry, tcoLift)
        : null;
      const effectiveLiftNorm: ServiceLiftNormMode = isServiceLift
        ? manualLiftNormOverride || serviceLiftRes?.normMode || "en81_44"
        : "en81_44";
      const effectiveLiftAddons: ServiceLiftAddonKey[] = isServiceLift
        ? manualLiftAddonsOverride ?? serviceLiftRes?.addons ?? []
        : [];

      const lookupModel = isAnchorCage
        ? effectiveFetType || ""
        : isTowerDoor
          ? effectiveDoorVariantCode || ""
          : selectedTowerModel;

      const isSite = isDirectToSiteComponent(comp.name, comp.destination);
      const deliveryDestination: "Tower Manufacturer" | "Direct to Site" = isSite
        ? "Direct to Site"
        : "Tower Manufacturer";
      const destinationHint = isSite
        ? projectCountry
        : `${towerManufacturer} ${projectCountry}`.trim();

      const matchingLists = filterPricelistsForComponent(
        pricelists,
        comp.name,
        comp.category
      );

      const availablePricelists = matchingLists
        .map((pl) => {
          if (isServiceLift) {
            const liftPriceInfo = lookupModel
              ? resolveServiceLiftMaterialCostForTower({
                  pricelist: pl,
                  towerModel: lookupModel,
                  normMode: effectiveLiftNorm,
                  addons: effectiveLiftAddons,
                  requiredSupplierKeyword: serviceLiftRes?.requiredSupplierKeyword ?? null,
                })
              : {
                  materialCostPerSet: 0,
                  currency: pl.currency || "EUR",
                  matchQuality: "none" as const,
                  matchedTowerModel: null,
                  incoterm: (pl.incoterm || "FCA").toUpperCase(),
                  bestCurrency: undefined,
                  missingAddons: [] as ServiceLiftAddonKey[],
                  excludedBySupplierRestriction: false,
                };
            return {
              pricelist: pl,
              materialCostPerSet: liftPriceInfo.materialCostPerSet,
              matchQuality: liftPriceInfo.matchQuality,
              incoterm: liftPriceInfo.incoterm,
              bestCurrency: liftPriceInfo.bestCurrency,
              missingLiftAddons: liftPriceInfo.missingAddons,
              excludedByLiftRestriction: liftPriceInfo.excludedBySupplierRestriction,
            };
          }

          if (isTowerLighting) {
            const tmClean = (towerManufacturer || "").trim();
            const hasAssignedTm =
              Boolean(tmClean) &&
              tmClean !== "-" &&
              tmClean.toLowerCase() !== "sin asignar" &&
              tmClean.toLowerCase() !== "unassigned";
            const parenCountryMatch = tmClean.match(/\(([^)]+)\)/);
            const extractedTmCountry = parenCountryMatch ? parenCountryMatch[1].trim() : null;

            let lightingInfo = lookupModel
              ? resolveTowerLightingMaterialCostForTower(pl, lookupModel, {
                  towerQty: totalProjectTowers,
                  tmName: hasAssignedTm ? tmClean : null,
                  tmCountry: extractedTmCountry || (hasAssignedTm ? null : projectCountry),
                })
              : null;

            if (lightingInfo && !lightingInfo.found && lightingInfo.destinationKey === null && hasAssignedTm) {
              lightingInfo = resolveTowerLightingMaterialCostForTower(pl, lookupModel, {
                towerQty: totalProjectTowers,
                tmName: tmClean,
                tmCountry: projectCountry,
              });
            }

            const hasValidLightingPrice = Boolean(
              lightingInfo && lightingInfo.found && lightingInfo.materialCostPerSet > 0
            );
            return {
              pricelist: pl,
              materialCostPerSet: hasValidLightingPrice && lightingInfo ? lightingInfo.materialCostPerSet : 0,
              matchQuality: hasValidLightingPrice ? ("exact" as const) : ("none" as const),
              incoterm: lightingInfo?.incoterm || (pl.incoterm || "DAP").toUpperCase(),
              bestCurrency: undefined,
            };
          }

          const priceInfo = lookupModel
            ? resolveMaterialCostForTower(
                pl,
                lookupModel,
                copperLmeEurPerKg,
                destinationHint,
                fxRates
              )
            : {
                materialCostPerSet: 0,
                currency: pl.currency || "EUR",
                matchQuality: "none" as const,
                matchedTowerModel: null,
                incoterm: (pl.incoterm || "FCA").toUpperCase(),
                bestCurrency: undefined,
              };
          return {
            pricelist: pl,
            materialCostPerSet: priceInfo.materialCostPerSet,
            matchQuality: priceInfo.matchQuality,
            incoterm: priceInfo.incoterm,
            bestCurrency: priceInfo.bestCurrency,
          };
        })
        .sort((a, b) => {
          const aHasPrice = a.matchQuality !== "none" && a.materialCostPerSet > 0;
          const bHasPrice = b.matchQuality !== "none" && b.materialCostPerSet > 0;
          if (aHasPrice !== bHasPrice) {
            return aHasPrice ? -1 : 1;
          }
          if (a.pricelist.isAwarded !== b.pricelist.isAwarded) {
            return a.pricelist.isAwarded ? -1 : 1;
          }
          if (aHasPrice && bHasPrice) {
            return a.materialCostPerSet - b.materialCostPerSet;
          }
          return a.pricelist.supplierName.localeCompare(b.pricelist.supplierName);
        });

      const selectedPricelistId = selectedByComponent[comp.name] || "";
      const selectedOption =
        availablePricelists.find((o) => o.pricelist.id === selectedPricelistId) || null;

      const logistics = selectedOption
        ? resolveLogisticsAgreementForLot({
            supplierName: selectedOption.pricelist.supplierName,
            category: canonicalCategory,
            deliveryDestination,
            towerManufacturer,
            towerModel: selectedTowerModel,
            projectCountry,
            setsAssigned: effectiveQty,
            logisticsUsdEurRate: fxRates.logisticsUsdEur ?? null,
            logisticsAgreements,
          })
        : {
            found: false,
            logisticsContractId: null,
            logisticsProvider: null,
            destinationName: null,
            incoterm: null,
            tierLabel: null,
            costPerSet: 0,
            currency: "EUR",
          };

      const materialCostPerSet = selectedOption?.materialCostPerSet ?? 0;
      const logisticsCostPerSet = logistics.found ? logistics.costPerSet : 0;
      const unitTotal = Math.round((materialCostPerSet + logisticsCostPerSet) * 100) / 100;
      const lotTotal = Math.round(unitTotal * effectiveQty * 100) / 100;

      const alreadyAssignedSets = savedAssignments
        .filter(
          (a) =>
            a.towerModel === selectedTowerModel &&
            a.componentName.toLowerCase() === comp.name.toLowerCase()
        )
        .reduce((sum, a) => sum + (Number(a.setsAssigned) || 0), 0);

      return {
        component: comp,
        canonicalCategory,
        isAnchorCage,
        anchorCageFet,
        effectiveFetType,
        isTowerDoor,
        towerDoorTco,
        effectiveDoorVariantCode,
        isServiceLift,
        serviceLiftRes,
        effectiveLiftNorm,
        effectiveLiftAddons,
        deliveryDestination,
        availablePricelists,
        selectedPricelistId,
        selectedPricelist: selectedOption?.pricelist || null,
        materialCostPerSet,
        priceMatchQuality: selectedOption?.matchQuality || "none",
        incoterm: selectedOption?.incoterm || "FCA",
        bestCurrency: selectedOption?.bestCurrency,
        logistics,
        unitTotal,
        lotTotal,
        alreadyAssignedSets,
      };
    });
  }, [
    components,
    pricelists,
    selectedTowerModel,
    copperLmeEurPerKg,
    fxRates,
    anchorCageFetMap,
    manualFetOverride,
    tcoDoorLock,
    manualDoorVariantOverride,
    tcoLift,
    manualLiftNormOverride,
    manualLiftAddonsOverride,
    projectCountry,
    towerManufacturer,
    selectedByComponent,
    effectiveQty,
    logisticsAgreements,
    savedAssignments,
  ]);

  const selectedRows = useMemo(
    () => rows.filter((r) => r.selectedPricelist !== null),
    [rows]
  );

  const missingLogisticsRows = useMemo(
    () => selectedRows.filter((r) => !r.logistics.found),
    [selectedRows]
  );

  const totals = useMemo(() => {
    const materialPerSet = selectedRows.reduce((s, r) => s + r.materialCostPerSet, 0);
    const logisticsPerSet = selectedRows.reduce(
      (s, r) => s + (r.logistics.found ? r.logistics.costPerSet : 0),
      0
    );
    const unitTotal = materialPerSet + logisticsPerSet;
    const lotTotal = unitTotal * effectiveQty;
    return {
      materialPerSet: Math.round(materialPerSet * 100) / 100,
      logisticsPerSet: Math.round(logisticsPerSet * 100) / 100,
      unitTotal: Math.round(unitTotal * 100) / 100,
      lotTotal: Math.round(lotTotal * 100) / 100,
    };
  }, [selectedRows, effectiveQty]);

  const executeSave = async (confirmedWithoutLogistics: boolean) => {
    if (selectedRows.length === 0) return;
    setIsSaving(true);
    try {
      const entries = selectedRows.map((row) => ({
        componentName: row.component.name,
        category: row.canonicalCategory,
        deliveryDestination: row.deliveryDestination,
        pricelistId: row.selectedPricelist!.id,
        supplierName: row.selectedPricelist!.supplierName,
        incoterm: row.incoterm,
        setsAssigned: effectiveQty,
        materialCostPerSet: row.materialCostPerSet,
        logisticsContractId: row.logistics.found ? row.logistics.logisticsContractId : null,
        logisticsProvider: row.logistics.found ? row.logistics.logisticsProvider : null,
        logisticsDestination: row.logistics.found ? row.logistics.destinationName : null,
        logisticsTierLabel: row.logistics.found ? row.logistics.tierLabel : null,
        logisticsCostPerSet: row.logistics.found ? row.logistics.costPerSet : 0,
        hasLogisticsAgreement: row.logistics.found,
        confirmedWithoutLogistics: !row.logistics.found && confirmedWithoutLogistics,
        currency: row.selectedPricelist!.currency || "EUR",
      }));

      const res = await saveInternalsComponentAssignments({
        data: {
          projectId,
          towerModel: selectedTowerModel,
          entries,
        },
      });

      if (res.success) {
        onAssignmentsSaved(res.saved);
        setSelectedByComponent({});
        setConfirmNoLogisticsOpen(false);
        toast.success(
          `Assigned ${res.saved.length} component${res.saved.length === 1 ? "" : "s"} for ${effectiveQty} tower${effectiveQty === 1 ? "" : "s"} (${selectedTowerModel})`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("Failed to save component assignments:", msg);
      toast.error(`Error saving assignment: ${msg}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAssignClick = () => {
    if (selectedRows.length === 0) return;
    if (missingLogisticsRows.length > 0) {
      setConfirmNoLogisticsOpen(true);
      return;
    }
    void executeSave(false);
  };

  const handleRemoveSaved = async (assignmentId: string) => {
    setRemovingId(assignmentId);
    try {
      await removeInternalsComponentAssignment({
        data: { id: assignmentId, projectId },
      });
      onAssignmentRemoved(assignmentId);
      toast.success("Component assignment removed");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Error removing assignment: ${msg}`);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div
      className="space-y-3 bg-card/80 p-3.5 rounded-lg border border-primary/20 shadow-2xs"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Bar: Title + Tower Selector + Quantity + Route Context */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-border/50">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-primary shrink-0" />
          <div>
            <h4 className="text-[11.5px] font-bold uppercase tracking-wider text-foreground">
              Assign Suppliers per Component (Price List &amp; Logistics Agreement)
            </h4>
            <p className="text-[11px] text-muted-foreground">
              Select tower model, lot quantity, and supplier per internal component. Logistics tier adjusts automatically by tower count.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded bg-muted/60 border border-border/60 text-muted-foreground">
            <Building2 className="h-3 w-3 text-primary/80" />
            <span>Mfr:</span>
            <strong className="text-foreground">
              {towerManufacturer && towerManufacturer !== "-" ? towerManufacturer : "Unassigned"}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded bg-muted/60 border border-border/60 text-muted-foreground">
            <MapPin className="h-3 w-3 text-emerald-600" />
            <span>Site:</span>
            <strong className="text-foreground">{projectCountry || "Unknown"}</strong>
          </span>
        </div>
      </div>

      {/* Tower Model & Lot Quantity Controls */}
      <div className="flex flex-wrap items-end gap-3 bg-muted/25 p-2.5 rounded-md border border-border/50">
        <div className="flex-1 min-w-[260px] space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
            1. Tower Model
          </label>
          <select
            value={selectedTowerModel}
            onChange={(e) => handleTowerChange(e.target.value)}
            className="w-full h-8 text-[11.5px] rounded-md border border-input bg-background px-2.5 text-foreground font-semibold shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary cursor-pointer"
          >
            {safeTowers.map((tw) => (
              <option key={tw.model} value={tw.model}>
                {tw.model} ({tw.count} {tw.count === 1 ? "tower" : "towers"})
              </option>
            ))}
          </select>
        </div>

        <div className="w-[155px] space-y-1">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
            2. Quantity (Towers)
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={maxTowerCount}
              value={effectiveQty}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (!Number.isNaN(parsed)) {
                  setSetsQty(Math.max(1, Math.min(maxTowerCount, Math.round(parsed))));
                }
              }}
              className="w-16 h-8 text-[12px] rounded-md border border-input bg-background px-2 text-center font-mono font-bold text-foreground shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
            />
            <span className="text-[11px] text-muted-foreground font-mono">
              / {maxTowerCount} max
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
              Selected Lot ({effectiveQty} {effectiveQty === 1 ? "tower" : "towers"})
            </div>
            <div className="text-[13px] font-mono font-bold text-primary">
              {selectedRows.length > 0 ? formatEur(totals.lotTotal) : "—"}
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={selectedRows.length === 0 || isSaving}
            onClick={handleAssignClick}
            className="h-8 px-3 text-[11.5px] font-semibold gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              {isSaving
                ? "Assigning..."
                : `Assign${selectedRows.length > 0 ? ` (${selectedRows.length})` : ""}`}
            </span>
          </Button>
        </div>
      </div>

      {/* Saved Component Assignments Summary */}
      {savedAssignments.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Assigned Components ({savedAssignments.length})
            </span>
            <span className="text-[11px] font-mono font-semibold text-foreground">
              Total Assigned:{" "}
              {formatEur(
                savedAssignments.reduce((sum, a) => sum + (Number(a.totalLotCost) || 0), 0)
              )}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-[165px] overflow-y-auto pr-0.5">
            {savedAssignments.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-border/70 bg-background text-[11px]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-foreground truncate">{a.componentName}</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="font-semibold text-primary">{a.supplierName}</span>
                    <Badge
                      variant="outline"
                      className="text-[9.5px] px-1.5 py-0 h-4 font-mono bg-primary/5 border-primary/25 text-primary"
                    >
                      {a.setsAssigned} {a.setsAssigned === 1 ? "tower" : "towers"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5 flex-wrap">
                    <span className="font-mono truncate max-w-[160px]" title={a.towerModel}>
                      {a.towerModel}
                    </span>
                    <span>·</span>
                    <span className="font-mono">Mat: {formatEur(a.materialCostPerSet)}/set</span>
                    <span>·</span>
                    {a.hasLogisticsAgreement ? (
                      <span className="text-emerald-700 font-mono">
                        Log: {formatEur(a.logisticsCostPerSet)}/set ({a.logisticsTierLabel})
                      </span>
                    ) : (
                      <span className="text-amber-700 font-semibold">
                        No logistics agreement (€0)
                      </span>
                    )}
                    <span>·</span>
                    <span className="font-mono font-bold text-foreground">
                      Lot: {formatEur(a.totalLotCost)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={removingId === a.id}
                  onClick={() => void handleRemoveSaved(a.id)}
                  className="text-muted-foreground hover:text-red-600 hover:bg-red-500/10 rounded p-1 transition-colors cursor-pointer shrink-0"
                  title="Remove assignment"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Per-Component Supplier & Logistics Cross-Reference Table */}
      <div className="border border-border/60 rounded-md overflow-x-auto bg-background">
        <table className="w-full text-left border-collapse text-[11.5px]">
          <thead>
            <tr className="bg-muted/40 border-b border-border/60 text-[10px] uppercase tracking-wider text-muted-foreground">
              <th className="py-2 px-2.5 font-semibold">Internal Component</th>
              <th className="py-2 px-2.5 font-semibold min-w-[240px]">Supplier (Price List)</th>
              <th className="py-2 px-2.5 font-semibold text-right whitespace-nowrap">Material / Set</th>
              <th className="py-2 px-2.5 font-semibold min-w-[200px]">
                Logistics Agreement ({effectiveQty} {effectiveQty === 1 ? "tower" : "towers"})
              </th>
              <th className="py-2 px-2.5 font-semibold text-right whitespace-nowrap">Unit Total</th>
              <th className="py-2 px-2.5 font-semibold text-right whitespace-nowrap">
                Lot Total (×{effectiveQty})
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {rows.map((row) => {
              const isSite = row.deliveryDestination === "Direct to Site";
              const isSelected = row.selectedPricelist !== null;
              return (
                <tr
                  key={row.component.name}
                  className={cn(
                    "transition-colors",
                    isSelected ? "bg-primary/[0.03]" : "hover:bg-muted/20"
                  )}
                >
                  {/* Component + Delivery + Existing Coverage + Anchor Cage FET Badge */}
                  <td className="py-2 px-2.5">
                    <div className="flex items-center gap-1.5">
                      <Package className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                      <span className="font-semibold text-foreground">{row.component.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span
                        className={cn(
                          "px-1.5 py-0 rounded text-[9.5px] font-semibold border",
                          isSite
                            ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
                            : "bg-muted text-muted-foreground border-border/50"
                        )}
                      >
                        {isSite ? "Direct to Site" : "Tower Mfr"}
                      </span>
                      {row.isAnchorCage && row.anchorCageFet && row.anchorCageFet.status === "resolved" && (
                        <span className="px-1.5 py-0 rounded text-[9.5px] font-mono font-bold bg-blue-500/10 text-blue-700 border border-blue-500/30">
                          {row.effectiveFetType} ({row.anchorCageFet.regionKind === "NAT" ? "NAT · DE/AT" : "INT · RoW"})
                          {row.anchorCageFet.weightKg ? ` · ${Math.round(row.anchorCageFet.weightKg).toLocaleString("en-US")} kg` : ""}
                        </span>
                      )}
                      {row.isTowerDoor && row.towerDoorTco && (
                        row.towerDoorTco.status === "resolved" && row.towerDoorTco.variant ? (
                          <span
                            className="px-1.5 py-0 rounded text-[9.5px] font-mono font-bold bg-blue-500/10 text-blue-700 border border-blue-500/30"
                            title={row.towerDoorTco.variant.canonicalLabel}
                          >
                            TCO: {row.towerDoorTco.variant.code} ({row.towerDoorTco.variant.securityClass} · {row.towerDoorTco.variant.panicDevice})
                          </span>
                        ) : row.towerDoorTco.status === "incompatible_tcs_rc4" ? (
                          <span
                            className="px-1.5 py-0 rounded text-[9.5px] font-semibold bg-rose-500/10 text-rose-700 border border-rose-500/30"
                            title={row.towerDoorTco.warning || undefined}
                          >
                            TCS / RC4 Conflict (Steel Only)
                          </span>
                        ) : row.towerDoorTco.status === "out_of_scope_concrete" ? (
                          <span className="px-1.5 py-0 rounded text-[9.5px] font-medium bg-muted text-muted-foreground border border-border">
                            Concrete door (Out of scope)
                          </span>
                        ) : (
                          <span
                            className="px-1.5 py-0 rounded text-[9.5px] font-semibold bg-amber-500/10 text-amber-700 border border-amber-500/30"
                            title={row.towerDoorTco.warning || undefined}
                          >
                            Pending TCO
                          </span>
                        )
                      )}
                      {row.isServiceLift && row.serviceLiftRes && (
                        row.serviceLiftRes.status === "resolved" ? (
                          <span className="px-1.5 py-0 rounded text-[9.5px] font-mono font-bold bg-blue-500/10 text-blue-700 border border-blue-500/30">
                            {row.serviceLiftRes.hasTcoData ? "TCO" : "Auto"}: {row.serviceLiftRes.summaryLabel}
                          </span>
                        ) : row.serviceLiftRes.status === "customer_scope" ? (
                          <span className="px-1.5 py-0 rounded text-[9.5px] font-medium bg-blue-500/10 text-blue-700 border border-blue-500/30">
                            Customer / NA Scope (TCO)
                          </span>
                        ) : (
                          <span className="px-1.5 py-0 rounded text-[9.5px] font-medium bg-muted text-muted-foreground border border-border">
                            Concrete tower lift (Out of scope)
                          </span>
                        )
                      )}
                      {row.alreadyAssignedSets > 0 && (
                        <span
                          className={cn(
                            "text-[9.5px] font-mono font-semibold px-1.5 rounded",
                            row.alreadyAssignedSets >= maxTowerCount
                              ? "bg-emerald-500/10 text-emerald-700"
                              : "bg-amber-500/10 text-amber-700"
                          )}
                        >
                          {row.alreadyAssignedSets}/{maxTowerCount} assigned
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Supplier Price List Selector */}
                  <td className="py-2 px-2.5">
                    {row.isAnchorCage && row.anchorCageFet?.status === "not_required_tcs" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-muted/60 border border-border text-[10.5px] font-medium text-muted-foreground">
                        Not required (TCS hybrid structure)
                      </span>
                    ) : row.isAnchorCage && row.anchorCageFet?.status === "customer_scope_us" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/25 text-[10.5px] font-medium text-blue-700">
                        Customer Scope (US)
                      </span>
                    ) : row.isTowerDoor && row.towerDoorTco?.status === "out_of_scope_concrete" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-muted/60 border border-border text-[10.5px] font-medium text-muted-foreground">
                        Concrete tower door (outside Steel Towers scope)
                      </span>
                    ) : row.isServiceLift && row.serviceLiftRes?.status === "customer_scope" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/25 text-[10.5px] font-medium text-blue-700">
                        Customer / NA Scope (per TCO)
                      </span>
                    ) : row.isServiceLift && row.serviceLiftRes?.status === "out_of_scope_concrete" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-muted/60 border border-border text-[10.5px] font-medium text-muted-foreground">
                        Concrete tower lift (outside Steel Towers scope)
                      </span>
                    ) : row.availablePricelists.length > 0 ? (
                      <div className="space-y-1">
                        {row.isAnchorCage && allAvailableFetTypes.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-semibold text-muted-foreground shrink-0">FET:</span>
                            <select
                              value={manualFetOverride || row.anchorCageFet?.fetType || ""}
                              onChange={(e) => {
                                setManualFetOverride(e.target.value);
                                setSelectedByComponent((prev) => ({ ...prev, [row.component.name]: "" }));
                              }}
                              className="h-6 text-[10.5px] font-mono rounded border border-input bg-muted/30 px-1.5 text-foreground cursor-pointer"
                            >
                              <option value="">-- Select FET Type --</option>
                              {allAvailableFetTypes.map((fet) => (
                                <option key={fet} value={fet}>
                                  {fet}
                                  {row.anchorCageFet?.fetType === fet ? " (Auto)" : ""}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        {row.isTowerDoor && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-semibold text-muted-foreground shrink-0">Door:</span>
                            <select
                              value={row.effectiveDoorVariantCode || ""}
                              onChange={(e) => {
                                setManualDoorVariantOverride(e.target.value);
                                setSelectedByComponent((prev) => ({ ...prev, [row.component.name]: "" }));
                              }}
                              className="h-6 text-[10.5px] font-mono rounded border border-input bg-muted/30 px-1.5 text-foreground cursor-pointer max-w-[260px]"
                            >
                              <option value="">-- Select TCO Door Variant --</option>
                              {CANONICAL_TOWER_DOOR_VARIANTS.map((v) => (
                                <option key={v.code} value={v.code}>
                                  {v.code} · {v.securityClass} · {v.panicDevice} · {v.lockType}
                                  {row.towerDoorTco?.status === "resolved" && row.towerDoorTco.variantCode === v.code
                                    ? " (Auto TCO)"
                                    : ""}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        {row.isServiceLift && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-semibold text-muted-foreground shrink-0">Lift:</span>
                            <select
                              value={row.effectiveLiftNorm}
                              onChange={(e) => {
                                setManualLiftNormOverride(e.target.value as ServiceLiftNormMode);
                                setSelectedByComponent((prev) => ({ ...prev, [row.component.name]: "" }));
                              }}
                              className="h-6 text-[10.5px] font-mono rounded border border-input bg-muted/30 px-1.5 text-foreground cursor-pointer"
                            >
                              {SERVICE_LIFT_NORMS.map((n) => (
                                <option key={n.key} value={n.key}>
                                  {n.shortLabel}
                                  {row.serviceLiftRes?.normMode === n.key ? " (Auto)" : ""}
                                </option>
                              ))}
                            </select>
                            {SERVICE_LIFT_ADDONS.map((addon) => {
                              const active = row.effectiveLiftAddons.includes(addon.key);
                              return (
                                <button
                                  key={addon.key}
                                  type="button"
                                  onClick={() => {
                                    const next = active
                                      ? row.effectiveLiftAddons.filter((k) => k !== addon.key)
                                      : [...row.effectiveLiftAddons, addon.key];
                                    setManualLiftAddonsOverride(next);
                                    setSelectedByComponent((prev) => ({ ...prev, [row.component.name]: "" }));
                                  }}
                                  className={cn(
                                    "px-1.5 py-0.5 rounded text-[9.5px] font-semibold border transition-colors cursor-pointer",
                                    active
                                      ? "bg-blue-600 text-white border-blue-600"
                                      : "bg-muted/30 text-muted-foreground border-border hover:text-foreground"
                                  )}
                                  title={addon.label}
                                >
                                  +{addon.shortLabel}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <select
                          value={row.selectedPricelistId}
                          onChange={(e) =>
                            setSelectedByComponent((prev) => ({
                              ...prev,
                              [row.component.name]: e.target.value,
                            }))
                          }
                          className="w-full h-7 text-[11px] rounded border border-input bg-background px-2 text-foreground shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary cursor-pointer"
                        >
                          <option value="">-- Select supplier from Price List --</option>
                          {row.availablePricelists.map((opt) => {
                            const hasPrice = opt.matchQuality !== "none" && opt.materialCostPerSet > 0;
                            const siteTag = opt.pricelist.manufacturingSite
                              ? ` · ${opt.pricelist.manufacturingSite}`
                              : "";
                            const fxTag = opt.bestCurrency ? ` · Best: ${opt.bestCurrency}` : "";
                            const awardTag = opt.pricelist.isAwarded ? " ★ Awarded" : "";
                            const missingLiftTag =
                              opt.missingLiftAddons && opt.missingLiftAddons.length > 0
                                ? ` · excl. ${SERVICE_LIFT_ADDONS.filter((a) =>
                                    opt.missingLiftAddons!.includes(a.key)
                                  )
                                    .map((a) => a.shortLabel)
                                    .join(", ")}`
                                : "";
                            return (
                              <option
                                key={opt.pricelist.id}
                                value={opt.pricelist.id}
                                disabled={!hasPrice}
                              >
                                {hasPrice
                                  ? `${opt.pricelist.supplierName} — ${formatEur(opt.materialCostPerSet)}/set (${opt.incoterm} · ${opt.pricelist.year}${siteTag}${fxTag}${missingLiftTag}${awardTag})`
                                  : opt.excludedByLiftRestriction
                                    ? `${opt.pricelist.supplierName} — Excluded by TCO supplier restriction`
                                    : `${opt.pricelist.supplierName} — No price for ${
                                        row.isAnchorCage
                                          ? row.effectiveFetType || "this FET"
                                          : row.isTowerDoor
                                            ? row.effectiveDoorVariantCode || "pending TCO variant"
                                            : row.isServiceLift
                                              ? `this tower (${
                                                  (SERVICE_LIFT_NORMS || []).find(
                                                    (n) => n.key === row.effectiveLiftNorm
                                                  )?.shortLabel || row.effectiveLiftNorm
                                                })`
                                              : "this tower"
                                      } (${opt.incoterm} · ${opt.pricelist.year})`}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    ) : (
                      <span className="text-[11px] text-muted-foreground italic">
                        No active Price List for this category
                      </span>
                    )}
                  </td>

                  {/* Material Cost / Set */}
                  <td className="py-2 px-2.5 text-right font-mono">
                    {isSelected ? (
                      <div>
                        <div className="font-semibold text-foreground">
                          {formatEur(row.materialCostPerSet)}
                        </div>
                        <div className="text-[9.5px] text-muted-foreground">
                          {row.incoterm}
                          {row.bestCurrency ? ` · ${row.bestCurrency}` : ""}
                        </div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>

                  {/* Logistics Agreement (Tier by Tower Qty) */}
                  <td className="py-2 px-2.5">
                    {!isSelected ? (
                      <span className="text-muted-foreground text-[11px]">—</span>
                    ) : row.logistics.found ? (
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Truck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className="font-mono font-bold text-emerald-700">
                            {formatEur(row.logistics.costPerSet)} / set
                          </span>
                          <Badge
                            variant="outline"
                            className="text-[9.5px] px-1.5 py-0 h-4 bg-emerald-500/10 text-emerald-700 border-emerald-500/30 font-mono"
                          >
                            {row.logistics.tierLabel}
                          </Badge>
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate max-w-[230px]">
                          {row.logistics.logisticsProvider} → {row.logistics.destinationName}
                        </div>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-700 text-[10.5px] font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>No logistics agreement (€0)</span>
                      </div>
                    )}
                  </td>

                  {/* Unit Total */}
                  <td className="py-2 px-2.5 text-right font-mono font-semibold text-foreground">
                    {isSelected ? formatEur(row.unitTotal) : <span className="text-muted-foreground">—</span>}
                  </td>

                  {/* Lot Total */}
                  <td className="py-2 px-2.5 text-right font-mono font-bold text-primary">
                    {isSelected ? formatEur(row.lotTotal) : <span className="text-muted-foreground">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>

          {selectedRows.length > 0 && (
            <tfoot>
              <tr className="bg-muted/35 border-t border-border font-semibold text-[11.5px]">
                <td colSpan={2} className="py-2 px-2.5 text-foreground">
                  Selected Summary ({selectedRows.length} component{selectedRows.length === 1 ? "" : "s"} ·{" "}
                  {effectiveQty} {effectiveQty === 1 ? "tower" : "towers"})
                </td>
                <td className="py-2 px-2.5 text-right font-mono text-foreground">
                  {formatEur(totals.materialPerSet)}
                </td>
                <td className="py-2 px-2.5 font-mono text-emerald-700">
                  {formatEur(totals.logisticsPerSet)} / set
                  {missingLogisticsRows.length > 0 && (
                    <span className="ml-1.5 text-[10px] text-amber-700 font-sans font-semibold">
                      ({missingLogisticsRows.length} without logistics)
                    </span>
                  )}
                </td>
                <td className="py-2 px-2.5 text-right font-mono text-foreground">
                  {formatEur(totals.unitTotal)}
                </td>
                <td className="py-2 px-2.5 text-right font-mono font-bold text-primary">
                  {formatEur(totals.lotTotal)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Confirmation Dialog when any selected component has No Logistics Agreement (English) */}
      <Dialog open={confirmNoLogisticsOpen} onOpenChange={setConfirmNoLogisticsOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              No Logistics Agreement
            </DialogTitle>
            <DialogDescription>
              The following selected component{missingLogisticsRows.length === 1 ? "" : "s"} for{" "}
              <strong className="text-foreground">{projectName}</strong> ({selectedTowerModel} ×{" "}
              {effectiveQty} {effectiveQty === 1 ? "tower" : "towers"}) do not have an active{" "}
              <strong>Logistics Agreement</strong> for this destination and will be assigned with{" "}
              <strong>€0.00 logistics cost</strong>:
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5 max-h-[220px] overflow-y-auto py-1">
            {missingLogisticsRows.map((row) => (
              <div
                key={row.component.name}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-amber-500/30 bg-amber-500/10 text-xs"
              >
                <div>
                  <div className="font-semibold text-foreground">{row.component.name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    Supplier: <strong className="text-foreground">{row.selectedPricelist?.supplierName}</strong> ·
                    Destination:{" "}
                    {row.deliveryDestination === "Direct to Site"
                      ? `Site (${projectCountry || "Unknown"})`
                      : `Tower Mfr (${towerManufacturer || "Unassigned"})`}
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className="text-[10px] border-amber-500/40 text-amber-700 bg-background shrink-0"
                >
                  No logistics agreement
                </Badge>
              </div>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">
            Do you want to proceed and confirm this assignment without a logistics agreement?
          </p>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => setConfirmNoLogisticsOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isSaving}
              onClick={() => void executeSave(true)}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {isSaving ? "Saving..." : "Confirm & Proceed"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
