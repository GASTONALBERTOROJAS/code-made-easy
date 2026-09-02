import { useState, useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  ArrowLeft, Edit, Factory, Calendar, Clock, DollarSign, Activity,
  Plus, Trash2, Globe2, TrendingUp, TrendingDown, AlertTriangle,
  FolderKanban, BarChart3, History, Coins, MapPin, CheckCircle, X
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { COUNTRY_NAMES, REGIONS, PROJECT_STATUS_LABELS, PROJECT_STATUS_COLORS } from "@/lib/constants";
import { getProjectsForContract, type Contract, type Project, type CurrencyOption, type MonthlyQuota } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { getTowerManufacturers } from "@/functions/projects";

import { 
  getFlangesContracts, 
  getFlangesDemandProjects,
  updateContractBaseInfo,
  addContractSurcharge,
  removeContractSurcharge,
  addContractNegotiation
} from "@/functions/flanges-contracts";

export const Route = createFileRoute("/flanges/contracts/$id")({
  loader: async () => {
    const { projects, contracts } = await getFlangesDemandProjects();
    const manufacturers = await getTowerManufacturers();
    return { contracts, projects, manufacturers };
  },
  component: ContractDetail,
});

// ============================================================
// PREDEFINED CONDITIONS
// ============================================================
const PREDEFINED_CONDITIONS = [
  "Base Price",
  "Thickness",
  "Weight",
  "Length",
  "Z-Testing",
  "Base Metal Surcharge",
  "Alloy Surcharge",
  "Quality Grade",
  "Custom..."
];

function AddSurchargeDialog({ onAdd, availableCurrencies }: { onAdd: (s: any) => void, availableCurrencies: string[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [surchargeType, setSurchargeType] = useState("thickness");
  const [condition, setCondition] = useState("");
  const [amount, setAmount] = useState("");
  const [isIndexed, setIsIndexed] = useState(false);
  const [indexSource, setIndexSource] = useState("");
  const [formula, setFormula] = useState("");
  const [currency, setCurrency] = useState(availableCurrencies[0] || "EUR");

  const handleSave = () => {
    if (!condition) return;
    
    // Generate description based on type
    const typeLabels: Record<string, string> = {
      thickness: "Espesor", width: "Ancho", weight: "Peso", grade: "Calidad"
    };
    const finalDesc = surchargeType === "custom" ? condition : `${typeLabels[surchargeType]} ${condition}`;
    
    onAdd({ id: `S-${Date.now()}`, type: surchargeType, description: finalDesc, isIndexed, amount: Number(amount) || 0, currency: !isIndexed ? currency : undefined, indexSource: isIndexed ? indexSource : undefined, formula: isIndexed ? formula : undefined });
    setOpen(false); setCondition(""); setSurchargeType("thickness"); setAmount(""); setIsIndexed(false); setIndexSource(""); setFormula(""); setCurrency("EUR");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 text-[11px] gap-1.5"><Plus className="h-3 w-3" /> {t("flanges.contracts.details.dialog.surcharge.trigger")}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader><DialogTitle>{t("flanges.contracts.details.dialog.surcharge.title")}</DialogTitle></DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-[12px]">Tipo de Recargo</Label>
              <select value={surchargeType} onChange={e => setSurchargeType(e.target.value)} className="h-9 text-[13px] rounded-md border border-input bg-transparent px-3 py-1 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                <option value="thickness">Espesor (Thickness)</option>
                <option value="width">Ancho (Width)</option>
                <option value="weight">Peso (Weight)</option>
                <option value="grade">Calidad (Grade)</option>
                <option value="custom">Otro / Personalizado</option>
              </select>
            </div>
            <div className="grid gap-2">
              <Label className="text-[12px]">{surchargeType === "custom" ? t("flanges.contracts.details.dialog.surcharge.desc") : t("flanges.contracts.details.dialog.surcharge.desc")}</Label>
              <Input value={condition} onChange={e => setCondition(e.target.value)} placeholder={surchargeType === "custom" ? "Ej. Z-Testing" : "Ej. > 40mm"} className="h-9 text-[13px]" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="s-idx" checked={isIndexed} onChange={e => setIsIndexed(e.target.checked)} className="rounded" />
            <Label htmlFor="s-idx" className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.indexed")}</Label>
          </div>
          {!isIndexed ? (
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.fixed_value")}</Label>
                <Input type="number" value={amount} onChange={e => setAmount(e.target.value)} className="h-9 text-[13px]" />
              </div>
              <div className="grid gap-2">
                <Label className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.currency")}</Label>
                <select value={currency} onChange={e => setCurrency(e.target.value)} className="h-9 text-[13px] rounded-md border border-input bg-transparent px-3 py-1 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                  {availableCurrencies.length > 0 ? (
                    availableCurrencies.map(c => <option key={c} value={c}>{c}</option>)
                  ) : (
                    <option value="EUR">EUR</option>
                  )}
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2"><Label className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.index")}</Label><Input value={indexSource} onChange={e => setIndexSource(e.target.value)} className="h-9 text-[13px]" /></div>
              <div className="grid gap-2"><Label className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.formula")}</Label><Input value={formula} onChange={e => setFormula(e.target.value)} className="h-9 text-[13px]" /></div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} className="h-9 text-[13px]">{t("flanges.contracts.details.dialog.cancel")}</Button>
          <Button onClick={handleSave} className="h-9 text-[13px] bg-primary">{t("flanges.contracts.details.dialog.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


// ============================================================
// Main Component
// ============================================================
const diameterGroups = [
  { id: "4-5", minDiameter: 4.0, maxDiameter: 5.0 },
  { id: "5-6", minDiameter: 5.0, maxDiameter: 6.0 },
  { id: "6+", minDiameter: 6.0, maxDiameter: 10.0 }
];

function ContractDetail() {
  const { t } = useI18n();
  const { id } = Route.useParams();
  const { contracts, projects, manufacturers: loaderManufacturers } = Route.useLoaderData();
  const baseContract = contracts.find((c: any) => c.id === id);
  const [contract, setContract] = useState(baseContract);
  const [currentTab, setCurrentTab] = useState("projects");
  
  // History tab states
  const [isAddNoteOpen, setIsAddNoteOpen] = useState(false);
  const [newNoteDesc, setNewNoteDesc] = useState("");
  const [newNoteOutcome, setNewNoteOutcome] = useState<"approved" | "rejected" | "pending">("pending");

  const [forecastView, setForecastView] = useState<"weekly" | "monthly" | "yearly">("weekly");

  // --- Inline Edit States ---
  const [isEditingProjects, setIsEditingProjects] = useState(false);
  const [isEditingDetails, setIsEditingDetails] = useState(false);

  // Projects Draft
  const [draftSupplier, setDraftSupplier] = useState(contract?.supplierName || "");
  const [draftCountry, setDraftCountry] = useState(COUNTRY_NAMES[contract?.supplierCountry] || contract?.supplierCountry || "");
  const [draftVolume, setDraftVolume] = useState(String(contract?.targetVolumeKg || ""));
  const [draftRegionalMatrix, setDraftRegionalMatrix] = useState<Record<string, {
    regionName: string;
    countries?: string[];
    routes?: any[];
    pricingBlocks: Array<{
      currency: string;
      d5_exw?: number | "";
      d5_dap?: number | "";
      d5_56_exw?: number | "";
      d5_56_dap?: number | "";
      d_gt56_exw?: number | "";
      d_gt56_dap?: number | "";
    }>;
  }>>({});

  // Details Draft
  const [draftValidFrom, setDraftValidFrom] = useState(contract?.validFrom || "");
  const [draftValidUntil, setDraftValidUntil] = useState(contract?.validUntil || "");
  const [draftLeadTime, setDraftLeadTime] = useState(String(contract?.leadTimeDays || ""));
  const [draftSteelGrades, setDraftSteelGrades] = useState<string[]>(contract?.flangeTypes || []);
  const [draftCurrencies, setDraftCurrencies] = useState<any[]>(contract?.currencies || []);
  const [draftQuotas, setDraftQuotas] = useState<any[]>(contract?.monthlyQuotas || []);
  const [newGradeInput, setNewGradeInput] = useState("");

  const formatForSave = (d: string) => {
    if (!d) return "";
    if (d.includes("/")) {
      const parts = d.split("/");
      if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return d;
  };

  const startEditingProjects = () => {
    setDraftSupplier(contract.supplierName);
    setDraftCountry(COUNTRY_NAMES[contract.supplierCountry] || contract.supplierCountry);
    setDraftVolume(String(contract.targetVolumeKg));
    // Group allowedManufacturers by region+countries, collecting pricingBlocks per currency
    const mmap: Record<string, any> = {};
    const matrixMap = new Map<string, string>(); // matrixKey -> id
    contract.allowedManufacturers.forEach((am: any) => {
      const region = am.region || "Global";
      const countriesKey = [...(am.countries || [])].sort().join(",");
      const matrixKey = `${region}-${countriesKey}`;
      const currency = am.freightCurrency || contract.primaryCurrency || "EUR";

      if (!matrixMap.has(matrixKey)) {
        const id = Math.random().toString(36).substr(2, 9);
        matrixMap.set(matrixKey, id);
        mmap[id] = {
          regionName: region,
          countries: am.countries || [],
          routes: am.routes ? JSON.parse(JSON.stringify(am.routes)) : [],
          pricingBlocks: [],
        };
      }

      const id = matrixMap.get(matrixKey)!;
      // Check if a block for this currency already exists
      const existingBlock = mmap[id].pricingBlocks.find((b: any) => b.currency === currency);
      if (!existingBlock) {
        let d5_exw: any = "", d5_dap: any = "", d5_56_exw: any = "", d5_56_dap: any = "", d_gt56_exw: any = "", d_gt56_dap: any = "";
        if (am.freightCosts && am.freightCosts.length > 0) {
          const fc1 = am.freightCosts.find((fc: any) => fc.maxDiameter === 5);
          const fc2 = am.freightCosts.find((fc: any) => fc.maxDiameter === 5.6);
          const fc3 = am.freightCosts.find((fc: any) => fc.minDiameter === 5.6);
          if (fc1) { d5_dap = fc1.dapCost || fc1.cost; d5_exw = fc1.exwCost || ""; }
          if (fc2) { d5_56_dap = fc2.dapCost || fc2.cost; d5_56_exw = fc2.exwCost || ""; }
          if (fc3) { d_gt56_dap = fc3.dapCost || fc3.cost; d_gt56_exw = fc3.exwCost || ""; }
        } else if (am.freightCost) {
          d5_dap = am.freightCost;
        }
        mmap[id].pricingBlocks.push({ currency, d5_exw, d5_dap, d5_56_exw, d5_56_dap, d_gt56_exw, d_gt56_dap });
      }
    });
    // Ensure every region has at least one pricing block
    Object.values(mmap).forEach((entry: any) => {
      if (entry.pricingBlocks.length === 0) {
        entry.pricingBlocks.push({ currency: contract.primaryCurrency || "EUR", d5_exw: "", d5_dap: "", d5_56_exw: "", d5_56_dap: "", d_gt56_exw: "", d_gt56_dap: "" });
      }
    });
    setDraftRegionalMatrix(mmap);
    setIsEditingProjects(true);
  };

  const saveProjects = async () => {
    const updatedContract = {
      ...contract,
      supplierName: draftSupplier,
      supplierCountry: draftCountry || "XX",
      targetVolumeKg: parseInt(draftVolume) || 50000,
      allowedManufacturers: Object.entries(draftRegionalMatrix).flatMap(([id, pricing]) => {
        const factoriesInRegion = loaderManufacturers.filter((m: any) => (m.region || "Global") === pricing.regionName);
        // Each pricingBlock becomes a separate manufacturer entry (one per currency)
        return pricing.pricingBlocks.flatMap((block: any) => {
          return factoriesInRegion.map((m: any) => {
            const freightCosts: any[] = [];
            let freightCost = 0;
            if (block.d5_dap !== "" && block.d5_dap !== undefined) {
              const dap = Number(block.d5_dap);
              const exw = Number(block.d5_exw) || 0;
              freightCosts.push({ minDiameter: 0, maxDiameter: 5, cost: dap - exw, exwCost: exw, dapCost: dap });
              freightCost = dap - exw;
            }
            if (block.d5_56_dap !== "" && block.d5_56_dap !== undefined) {
              const dap = Number(block.d5_56_dap);
              const exw = Number(block.d5_56_exw) || 0;
              freightCosts.push({ minDiameter: 5, maxDiameter: 5.6, cost: dap - exw, exwCost: exw, dapCost: dap });
            }
            if (block.d_gt56_dap !== "" && block.d_gt56_dap !== undefined) {
              const dap = Number(block.d_gt56_dap);
              const exw = Number(block.d_gt56_exw) || 0;
              freightCosts.push({ minDiameter: 5.6, maxDiameter: 10, cost: dap - exw, exwCost: exw, dapCost: dap });
            }
            return {
              manufacturerId: m.id,
              region: pricing.regionName,
              countries: pricing.countries,
              freightCurrency: block.currency,
              routes: pricing.routes || [],
              freightCost,
              freightCosts,
            };
          });
        });
      })
    };
    setContract(updatedContract);
    await updateContractBaseInfo({ data: updatedContract });
    setIsEditingProjects(false);
  };

  const startEditingDetails = () => {
    setDraftValidFrom(contract?.validFrom || "");
    setDraftValidUntil(contract?.validUntil || "");
    setDraftLeadTime(String(contract?.leadTimeDays || ""));
    setDraftSteelGrades(contract?.flangeTypes || []);
    setDraftCurrencies(contract?.currencies || []);
    setDraftQuotas(contract?.monthlyQuotas || []);
    setIsEditingDetails(true);
  };

  const saveDetails = async () => {
    const updatedContract = {
      ...contract!,
      leadTimeDays: parseInt(draftLeadTime) || 0,
      validFrom: draftValidFrom || "",
      validUntil: draftValidUntil || "",
      plateConditions: {
        ...(contract as any)?.plateConditions,
        flangeTypes: draftSteelGrades,
      },
      currencies: draftCurrencies.map(c => ({
        currency: c.currency,
        basePrice: parseFloat(c.basePrice) || 0,
        conditions: c.conditions || "Precio base",
        type: c.type || "Base Price",
        incoterm: c.incoterm
      })),
      monthlyQuotas: draftQuotas.map(q => ({
        month: q.month,
        maxTonnage: Number(q.maxTonnage) || 0,
        consumed: Number(q.consumed) || 0,
        regionScope: q.regionScope || "Global"
      })),
    };
    setContract(updatedContract as any);
    await updateContractBaseInfo({ data: updatedContract as any });
    setIsEditingDetails(false);
  };

  if (!contract) return <div className="p-8 text-center text-muted-foreground">{t("flanges.contracts.details.not_found")}</div>;

  const PROJECT_COLORS = ['var(--color-primary)', 'var(--color-success)', 'var(--color-warning)', 'var(--color-info)', '#8C52FF', '#F25C05'];
  const assignedProjects = getProjectsForContract(contract?.id, projects as unknown as Project[]);

  const currentMonth = new Date().toISOString().slice(0, 7);
  
  let dynamicConsumed = 0;
  let predictedFutureVolume = 0;
  let dynamicConsumedSets = 0;
  let predictedFutureVolumeSets = 0;

  assignedProjects.forEach(p => {
    const assignment = p.contractAssignments.find(a => a.contractId === contract?.id);
    if (!assignment) return;
    
    const projectMonth = p.exworksSchedule[0]?.month || "9999-99";
    
    if (projectMonth <= currentMonth) {
      dynamicConsumed += assignment.tonnageAssigned;
      dynamicConsumedSets += assignment.setsAssigned || 0;
    } else {
      predictedFutureVolume += assignment.tonnageAssigned;
      predictedFutureVolumeSets += assignment.setsAssigned || 0;
    }
  });

  const totalConsumed = (contract?.consumedVolumeKg || 0) + dynamicConsumed;
  const totalExpectedVolume = totalConsumed + predictedFutureVolume;
  
  const totalConsumedSets = (contract?.consumedVolumeSets || 0) + dynamicConsumedSets;
  const totalExpectedVolumeSets = totalConsumedSets + predictedFutureVolumeSets;

  const percentageUsed = Math.min((totalExpectedVolume / (contract?.targetVolumeKg || 1)) * 100, 100);
  const remaining = (contract?.targetVolumeKg || 0) - totalExpectedVolume;
  
  const contractTargetSets = contract?.targetVolumeSets || 0;
  const remainingSets = Math.max(contractTargetSets - totalExpectedVolumeSets, 0);

  const contractEnd = new Date(contract?.validUntil);

  // Manufacturers in use (from assigned projects)
  const manufacturersInUse = useMemo(() => {
    const map = new Map<string, Set<string>>();
    assignedProjects.forEach(p => {
      const tm = [p.supplier1Name, p.supplier2Name].filter(x => x && x !== "-") as string[];
      tm.forEach(m => {
        if (!map.has("Global")) map.set("Global", new Set());
        map.get("Global")!.add(m);
      });
    });
    return Array.from(map.entries()).map(([region, manufacturers]) => ({ region, manufacturers: Array.from(manufacturers) }));
  }, [assignedProjects]);

  // Chart data for consumption (Cumulative & Predictive)
  const chartData = useMemo(() => {
    // 1. Calculate future monthly demand from assigned projects based on exworksSchedule (Order Intake)
    const demandByMonth = new Map<string, number>();
    
    assignedProjects.forEach(p => {
      if (p.status === "delivered" || p.status === "sourcing_rejected") return;
      
      const assignment = p.contractAssignments.find(a => a.contractId === contract?.id);
      if (!assignment || !p.exworksSchedule || p.flangesRequiredT === 0) return;
      
      const contractShare = assignment.tonnageAssigned / p.flangesRequiredT;
      
      p.exworksSchedule.forEach(ex => {
        // ex.month is "YYYY-MM"
        demandByMonth.set(ex.month, (demandByMonth.get(ex.month) || 0) + (ex.tonnage * contractShare));
      });
    });

    // 2. Sort months chronologically
    const sortedMonths = Array.from(demandByMonth.keys()).sort();
    
    // 3. Build cumulative timeline
    let runningTotal = 0;
    const data: any[] = [];
    
    const monthMap: Record<string, string> = {
      "01": "Ene", "02": "Feb", "03": "Mar", "04": "Abr",
      "05": "May", "06": "Jun", "07": "Jul", "08": "Ago",
      "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dic"
    };

    sortedMonths.forEach(monthKey => {
      const demand = demandByMonth.get(monthKey) || 0;
      runningTotal += demand;
      
      const [y, m] = monthKey.split("-");
      const shortName = `${monthMap[m]} ${y.slice(2)}`; // e.g. "Ene 26"
      const fullMonth = `${monthMap[m]} ${y}`; // e.g. "Ene 2026"
      
      data.push({
        name: shortName,
        fullMonth: fullMonth,
        cumulativeConsumed: null, // We only plot predicted for this requirement
        predictedCumulative: runningTotal,
        isPrediction: true
      });
    });
    
    return data;
  }, [assignedProjects, contract?.id]);

  // Derived metrics from the new cumulative chartData
  const lastDataPoint = chartData[chartData.length - 1];
  const finalPredictedVolume = lastDataPoint ? (lastDataPoint.predictedCumulative || lastDataPoint.cumulativeConsumed || 0) : 0;
  
  const estimatedDepletionPoint = chartData.find(d => (d.predictedCumulative || d.cumulativeConsumed || 0) >= (contract?.targetVolumeKg || 0));
  const depletionDate = estimatedDepletionPoint ? estimatedDepletionPoint.fullMonth : t("flanges.contracts.details.forecast.no_depletion");
  const depletionBeforeEnd = estimatedDepletionPoint ? true : false;

  const addSurcharge = async (s: any) => {
    setContract({ ...contract!, surcharges: [...(contract?.surcharges || []), s] });
    await addContractSurcharge({ data: { contractId: contract!.id, ...s } as any });
  };
  const removeSurcharge = async (id: string) => {
    setContract({ ...contract!, surcharges: (contract?.surcharges || []).filter(s => s.id !== id) });
    await removeContractSurcharge({ data: { contractId: contract!.id, id } as any });
  };

  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(Math.round(v));

  return (
    <PageShell
      title={contract?.supplierName}
      subtitle={`${contract?.id} Â· ${COUNTRY_NAMES[contract?.supplierCountry] || contract?.supplierCountry}`}
      actions={
        <div className="flex gap-2">
          <Link to="/flanges/contracts"><Button variant="outline" className="h-9 gap-1.5 text-[13px]"><ArrowLeft className="h-4 w-4" /> {t("flanges.contracts.details.back")}</Button></Link>
          {currentTab === "projects" && (
            isEditingProjects ? (
              <>
                <Button variant="outline" className="h-9 px-4" onClick={() => setIsEditingProjects(false)}>{t("flanges.contracts.details.dialog.cancel") || "Cancel"}</Button>
                <Button className="h-9 px-4 bg-success" onClick={saveProjects}>{t("flanges.contracts.details.dialog.save") || "Save"}</Button>
              </>
            ) : (
              <Button className="h-9 gap-1.5 bg-primary" onClick={startEditingProjects}><Edit className="w-4 h-4" /> Edit</Button>
            )
          )}
          {currentTab === "details" && (
            isEditingDetails ? (
              <>
                <Button variant="outline" className="h-9 px-4" onClick={() => setIsEditingDetails(false)}>{t("flanges.contracts.details.dialog.cancel") || "Cancel"}</Button>
                <Button className="h-9 px-4 bg-success" onClick={saveDetails}>{t("flanges.contracts.details.dialog.save") || "Save"}</Button>
              </>
            ) : (
              <Button className="h-9 gap-1.5 bg-primary" onClick={startEditingDetails}><Edit className="w-4 h-4" /> Edit</Button>
            )
          )}
        </div>
      }
    >
      <Tabs value={currentTab} onValueChange={setCurrentTab} className="w-full">
        <TabsList className="mb-6 bg-muted/20 p-1.5 rounded-xl">
          <TabsTrigger value="projects" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><FolderKanban className="h-3.5 w-3.5" /> {t("flanges.contracts.details.tab.projects")}</TabsTrigger>
          <TabsTrigger value="details" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><Factory className="h-3.5 w-3.5" /> {t("flanges.contracts.details.tab.details")}</TabsTrigger>
          <TabsTrigger value="forecast" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><BarChart3 className="h-3.5 w-3.5" /> {t("flanges.contracts.details.tab.forecast")}</TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><History className="h-3.5 w-3.5" /> {t("flanges.contracts.details.tab.history")}</TabsTrigger>
        </TabsList>

        {/* ===== TAB: Assigned Projects ===== */}
        <TabsContent value="projects" className="mt-0">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card className="p-0 border-0 rounded-2xl shadow-[var(--shadow-card)] bg-white overflow-hidden">
                <div className="px-6 py-5 border-b border-muted/30">
                  <h3 className="text-[16px] font-semibold flex items-center gap-2">
                    <FolderKanban className="h-4.5 w-4.5 text-primary" /> {t("flanges.contracts.details.projects.title")}
                  </h3>
                  <p className="text-[13px] text-muted-foreground mt-1">{t("flanges.contracts.details.projects.subtitle")}</p>
                </div>
                
                {/* Visualización: Desglose de Proyectos Asignados */}
                <div className="px-6 py-6 border-b border-muted/20 bg-muted/5">
                  <p className="text-[12px] font-semibold text-muted-foreground mb-3 uppercase tracking-wider">{t("flanges.contracts.details.projects.breakdown")}</p>
                  <div className="h-8 w-full bg-muted/30 rounded-full flex overflow-hidden shadow-inner relative">
                    {assignedProjects.map((p, idx) => {
                      const assignment = p.contractAssignments.find(a => a.contractId === contract?.id);
                      const tonnage = assignment?.tonnageAssigned || 0;
                      const pct = (tonnage / (contract?.targetVolumeKg || 1)) * 100;
                      if (pct === 0) return null;
                      return (
                        <div 
                          key={p.id}
                          className="h-full border-r border-white/20 transition-all hover:brightness-110 flex items-center justify-center overflow-hidden"
                          style={{ width: `${pct}%`, backgroundColor: PROJECT_COLORS[idx % PROJECT_COLORS.length] }}
                          title={`${p.name}: ${pct.toFixed(1)}% (${fmt(tonnage)}t)`}
                        >
                          {pct > 5 && <span className="text-[10px] font-bold text-white mix-blend-overlay">{pct.toFixed(1)}%</span>}
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap gap-4 mt-4">
                    {assignedProjects.filter(p => {
                       const assignment = p.contractAssignments.find(a => a.contractId === contract?.id);
                       return (assignment?.tonnageAssigned || 0) > 0;
                    }).map((p, idx) => {
                      const assignment = p.contractAssignments.find(a => a.contractId === contract?.id);
                      const tonnage = assignment?.tonnageAssigned || 0;
                      return (
                        <div key={p.id} className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                          <span className="h-3 w-3 rounded-full shadow-sm" style={{ backgroundColor: PROJECT_COLORS[idx % PROJECT_COLORS.length] }} />
                          <span className="font-medium text-foreground">{p.name}</span>
                          <span className="text-[11px]">({fmt(tonnage)}t)</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-[13.5px]">
                    <thead className="bg-muted/10 border-b border-muted/30">
                      <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted-foreground">
                        <th className="px-6 py-4 font-semibold">{t("flanges.contracts.details.projects.table.project")}</th>
                        <th className="px-4 py-4 font-semibold">{t("flanges.contracts.details.projects.table.status")}</th>
                        <th className="px-4 py-4 font-semibold">{t("flanges.contracts.details.projects.table.country")}</th>
                        <th className="px-4 py-4 font-semibold text-right">{t("flanges.contracts.details.projects.table.tons")}</th>
                        <th className="px-4 py-4 font-semibold text-right">{t("flanges.contracts.details.projects.table.pct")}</th>
                        <th className="px-6 py-4 font-semibold">{t("flanges.contracts.details.projects.table.consumption")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-muted/20">
                      {assignedProjects.map(p => {
                        const assignment = p.contractAssignments.find(a => a.contractId === contract?.id);
                        const tonnage = assignment?.tonnageAssigned || 0;
                        const pct = (tonnage / (contract?.targetVolumeKg || 1)) * 100;
                        return (
                          <tr key={p.id} className="hover:bg-muted/5 transition-colors">
                            <td className="px-6 py-4">
                              <div className="font-semibold text-[14px] text-foreground">{p.name}</div>
                              <div className="text-[12px] text-muted-foreground mt-0.5">{p.id} Â· {p.customer}</div>
                            </td>
                            <td className="px-4 py-4">
                              <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide border ${(PROJECT_STATUS_COLORS as any)[p.status]}`}>
                                {PROJECT_STATUS_LABELS[p.status as keyof typeof PROJECT_STATUS_LABELS] || p.status}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-muted-foreground font-medium">{COUNTRY_NAMES[p.country] || p.country}</td>
                            <td className="px-4 py-4 text-right font-medium font-mono">{fmt(tonnage)}t</td>
                            <td className="px-4 py-4 text-right font-mono text-muted-foreground">{pct.toFixed(1)}%</td>
                            <td className="px-6 py-4">
                              <div className="w-full max-w-[100px]">
                                <div className="h-2 w-full bg-muted/40 overflow-hidden rounded-full shadow-inner">
                                  <div className="h-full bg-gradient-to-r from-primary to-primary-light rounded-full" style={{ width: `${Math.min(pct, 100)}%` }} />
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {assignedProjects.length === 0 && (
                        <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">{t("flanges.contracts.details.projects.table_empty")}</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            {/* Sidebar: Balance + Regions */}
            <div className="space-y-6">
              {/* Balance */}
              <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-muted/20 to-white">
                <h3 className="text-[15px] font-semibold mb-5 flex items-center gap-2"><Activity className="h-4.5 w-4.5 text-primary" /> {t("flanges.contracts.details.balance.title")}</h3>
                <div className="space-y-4">
                  <div className="flex justify-between text-[13px]"><span className="text-muted-foreground font-medium">{t("flanges.contracts.details.balance.consumed")}</span><span className="font-semibold">{fmt(totalConsumed)}kg</span></div>
                  <div className="flex justify-between text-[13px]"><span className="text-muted-foreground font-medium">Forecast (Master Schedule)</span><span className="font-semibold text-primary">{fmt(predictedFutureVolume)}kg</span></div>
                  <div className="flex justify-between text-[13px] items-center">
                    <span className="text-muted-foreground font-medium">{t("flanges.contracts.details.balance.target")}</span>
                    {isEditingProjects ? (
                      <div className="flex items-center gap-1">
                        <Input type="number" min="0" value={draftVolume} onChange={e => setDraftVolume(e.target.value)} className="h-7 text-[12px] w-20 text-right px-2" />
                        <span className="text-muted-foreground font-medium">kg</span>
                      </div>
                    ) : (
                      <span className="font-semibold">{fmt(contract?.targetVolumeKg || 0)}kg</span>
                    )}
                  </div>
                  <div className="h-2.5 w-full bg-muted/40 overflow-hidden rounded-full shadow-inner">
                    <div className={`h-full rounded-full transition-all ${percentageUsed > 90 ? "bg-gradient-to-r from-danger to-danger/80" : percentageUsed > 75 ? "bg-gradient-to-r from-warning to-warning/80" : "bg-gradient-to-r from-primary to-primary-light"}`} style={{ width: `${percentageUsed}%` }} />
                  </div>
                  <p className="text-[12px] text-right text-muted-foreground font-medium">{percentageUsed.toFixed(1)}{t("flanges.contracts.details.balance.pct_used")}</p>
                  <div className="pt-4 border-t border-muted/30">
                    <p className="text-[13px] text-muted-foreground font-medium">{t("flanges.contracts.details.balance.available")}</p>
                    <div className="flex items-baseline gap-3 mt-1">
                      <p className={`text-3xl font-light ${percentageUsed > 90 ? "text-danger" : "text-success"}`}>{fmt(remaining)}<span className="text-sm font-normal ml-1">kg</span></p>
                    </div>
                  </div>
                </div>
              </Card>

              {/* Manufacturers in use */}
              <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white flex flex-col">
                <h3 className="text-[15px] font-semibold mb-4 flex items-center gap-2"><Factory className="h-4.5 w-4.5 text-primary" /> Fabricantes Destino</h3>
                
                <div className="flex-1">
                  <h4 className="text-[11px] font-semibold text-muted-foreground mb-3 uppercase tracking-wider">{t("flanges.contracts.details.regions.in_use")}</h4>
                  {manufacturersInUse.length > 0 ? manufacturersInUse.map(r => (
                    <div key={r.region} className="mb-4 bg-muted/10 p-3 rounded-xl border border-muted/20">
                      <p className="text-[13px] font-semibold text-foreground flex items-center gap-1.5"><Globe2 className="h-3.5 w-3.5 text-primary/70" /> {r.region}</p>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {r.manufacturers.map(mId => {
                          const tm = loaderManufacturers.find((x: any) => x.id === mId);
                          return <span key={mId} className="px-2 py-1 rounded-md bg-white border border-border text-[11.5px] font-medium shadow-sm">{tm ? tm.name : mId}</span>;
                        })}
                      </div>
                    </div>
                  )) : <p className="text-[13px] text-muted-foreground italic">{t("flanges.contracts.details.projects.empty")}</p>}
                </div>

                <div className="mt-4 pt-4 border-t border-muted/30 bg-primary/5 -mx-6 -mb-6 p-6 rounded-b-2xl">
                  <h4 className="text-[11px] font-semibold text-primary mb-3 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle className="h-3.5 w-3.5" /> {t("flanges.contracts.details.regions.allowed")}
                  </h4>
                                 {isEditingProjects ? (
                    <div className="space-y-4">
                      {/* Add region selector */}
                      <select onChange={e => {
                        const val = e.target.value;
                        if (!val) return;
                        const id = Math.random().toString(36).substr(2, 9);
                        setDraftRegionalMatrix(prev => ({
                          ...prev,
                          [id]: {
                            regionName: val,
                            countries: [],
                            routes: [],
                            pricingBlocks: [{ currency: contract?.primaryCurrency || "EUR", d5_exw: "", d5_dap: "", d5_56_exw: "", d5_56_dap: "", d_gt56_exw: "", d_gt56_dap: "" }],
                          },
                        }));
                        e.target.value = "";
                      }} className="w-full h-9 rounded-md border border-border bg-white px-3 text-[12px] text-muted-foreground shadow-sm">
                        <option value="">{t("flanges.contracts.new.addRegion")}</option>
                        {Array.from(new Set(loaderManufacturers.map((m: any) => m.region || "Global"))).map((r: any) => <option key={r} value={r}>{r}</option>)}
                      </select>

                      <div className="space-y-4">
                        {Object.entries(draftRegionalMatrix).map(([r, pricing]) => (
                          <div key={r} className="p-4 bg-white rounded-xl border border-primary/20 shadow-sm">
                            {/* Region header: name + countries + delete */}
                            <div className="flex justify-between items-start mb-4">
                              <div>
                                <span className="text-[14px] font-bold text-primary-dark flex items-center gap-2"><Globe2 className="h-4 w-4" /> {pricing.regionName}</span>
                                <div className="mt-2 flex items-center gap-2">
                                  <span className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">Countries:</span>
                                  <div className="flex flex-wrap gap-1 items-center">
                                    {(pricing.countries || []).map((c: string) => (
                                      <Badge key={c} variant="secondary" className="text-[10px] py-0 px-1.5 flex gap-1 items-center bg-muted/40 text-muted-foreground">
                                        {c}
                                        <button onClick={() => setDraftRegionalMatrix(prev => ({ ...prev, [r]: { ...prev[r], countries: prev[r].countries!.filter(x => x !== c) } }))} className="hover:text-danger ml-0.5"><X className="h-2 w-2" /></button>
                                      </Badge>
                                    ))}
                                    <select className="h-6 text-[11px] bg-transparent border-0 outline-none text-primary cursor-pointer font-medium px-1" value="" onChange={e => {
                                      if (e.target.value) {
                                        setDraftRegionalMatrix(prev => {
                                          const arr = [...(prev[r].countries || [])];
                                          if (!arr.includes(e.target.value)) arr.push(e.target.value);
                                          return { ...prev, [r]: { ...prev[r], countries: arr } };
                                        });
                                      }
                                    }}>
                                      <option value="" disabled>+ Add country</option>
                                      {Object.values(COUNTRY_NAMES).filter((c: any) => !(pricing.countries || []).includes(c)).map((c: any) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                  </div>
                                </div>
                              </div>
                              <button onClick={() => {
                                const next = { ...draftRegionalMatrix };
                                delete next[r];
                                setDraftRegionalMatrix(next);
                              }} className="text-[11px] text-danger hover:underline">{t("common.delete") || "Remove"}</button>
                            </div>

                            {/* Pricing blocks — one per currency */}
                            <div className="space-y-3">
                              {(pricing.pricingBlocks || []).map((block: any, bIdx: number) => (
                                <div key={bIdx} className="rounded-lg border border-border bg-muted/10 overflow-hidden">
                                  {/* Block header: currency + delete block */}
                                  <div className="flex items-center justify-between px-3 py-2 bg-muted/20 border-b border-border">
                                    <select
                                      value={block.currency}
                                      onChange={e => {
                                        setDraftRegionalMatrix(prev => {
                                          const blocks = [...prev[r].pricingBlocks];
                                          blocks[bIdx] = { ...blocks[bIdx], currency: e.target.value };
                                          return { ...prev, [r]: { ...prev[r], pricingBlocks: blocks } };
                                        });
                                      }}
                                      className="h-6 text-[11px] font-semibold rounded border border-input bg-white px-2 text-primary"
                                    >
                                      <option value="EUR">EUR (€)</option>
                                      <option value="USD">USD ($)</option>
                                      <option value="RMB">RMB (¥)</option>
                                      <option value="CNY">Yuan (¥)</option>
                                    </select>
                                    {pricing.pricingBlocks.length > 1 && (
                                      <button
                                        onClick={() => {
                                          setDraftRegionalMatrix(prev => {
                                            const blocks = prev[r].pricingBlocks.filter((_: any, i: number) => i !== bIdx);
                                            return { ...prev, [r]: { ...prev[r], pricingBlocks: blocks } };
                                          });
                                        }}
                                        className="text-[10px] text-danger hover:underline flex items-center gap-0.5"
                                      >
                                        <X className="h-3 w-3" /> Remove
                                      </button>
                                    )}
                                  </div>

                                  {/* Price table */}
                                  <div className="overflow-x-auto p-3">
                                    <table className="w-full text-[11px] border-collapse">
                                      <thead>
                                        <tr className="border-b border-border text-muted-foreground text-left">
                                          <th className="font-semibold pb-2 w-1/3">Diameter</th>
                                          <th className="font-semibold pb-2">EXW Rate/kg</th>
                                          <th className="font-semibold pb-2">DAP Rate/kg</th>
                                          <th className="font-semibold pb-2 text-right">Freight</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {[
                                          { label: "D <= 5m", exwKey: "d5_exw", dapKey: "d5_dap" },
                                          { label: "5m < D <= 5.6m", exwKey: "d5_56_exw", dapKey: "d5_56_dap" },
                                          { label: "D > 5.6m", exwKey: "d_gt56_exw", dapKey: "d_gt56_dap" },
                                        ].map((row, rowIdx, arr) => (
                                          <tr key={row.label} className={rowIdx < arr.length - 1 ? "border-b border-border/50" : ""}>
                                            <td className="py-2 font-medium">{row.label}</td>
                                            <td className="py-2 pr-2">
                                              <Input
                                                type="number" min="0" step="0.01"
                                                value={block[row.exwKey] ?? ""}
                                                onChange={e => setDraftRegionalMatrix(prev => {
                                                  const blocks = [...prev[r].pricingBlocks];
                                                  blocks[bIdx] = { ...blocks[bIdx], [row.exwKey]: e.target.value };
                                                  return { ...prev, [r]: { ...prev[r], pricingBlocks: blocks } };
                                                })}
                                                className="h-7 text-[11px]"
                                              />
                                            </td>
                                            <td className="py-2 pr-2">
                                              <Input
                                                type="number" min="0" step="0.01"
                                                value={block[row.dapKey] ?? ""}
                                                onChange={e => setDraftRegionalMatrix(prev => {
                                                  const blocks = [...prev[r].pricingBlocks];
                                                  blocks[bIdx] = { ...blocks[bIdx], [row.dapKey]: e.target.value };
                                                  return { ...prev, [r]: { ...prev[r], pricingBlocks: blocks } };
                                                })}
                                                className="h-7 text-[11px]"
                                              />
                                            </td>
                                            <td className="py-2 text-right font-medium text-primary">
                                              {(block[row.dapKey] != null && block[row.dapKey] !== "" && block[row.exwKey] != null && block[row.exwKey] !== "")
                                                ? (Number(block[row.dapKey]) - Number(block[row.exwKey])).toFixed(2)
                                                : "-"}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              ))}

                              {/* Add currency block */}
                              <button
                                onClick={() => {
                                  const usedCurrencies = (pricing.pricingBlocks || []).map((b: any) => b.currency);
                                  const available = ["EUR", "USD", "RMB", "CNY"].find(c => !usedCurrencies.includes(c)) || "EUR";
                                  setDraftRegionalMatrix(prev => ({
                                    ...prev,
                                    [r]: {
                                      ...prev[r],
                                      pricingBlocks: [...prev[r].pricingBlocks, { currency: available, d5_exw: "", d5_dap: "", d5_56_exw: "", d5_56_dap: "", d_gt56_exw: "", d_gt56_dap: "" }],
                                    },
                                  }));
                                }}
                                className="w-full text-[11px] font-medium text-primary flex items-center justify-center border border-dashed border-primary/30 rounded-md py-1.5 bg-primary/5 hover:bg-primary/15 hover:border-primary/50 transition-all"
                              >
                                <Plus className="h-3 w-3 mr-1.5" /> Add Currency
                              </button>
                            </div>

                            {/* Transit routes */}
                            <div className="mt-3 bg-muted/20 p-3 rounded-lg border border-border">
                              <div className="flex flex-col gap-2 w-full max-w-[320px]">
                                {(pricing.routes || []).map((rt: any, idx: number) => (
                                  <div key={rt.id} className="flex items-center gap-1 bg-background rounded-md border border-input shadow-sm p-1 hover:border-primary/40 transition-colors group focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/20">
                                    <select value={rt.mode || "Sea"} onChange={e => {
                                      const newRoutes = [...(pricing.routes || [])];
                                      newRoutes[idx].mode = e.target.value;
                                      setDraftRegionalMatrix(prev => ({ ...prev, [r]: { ...prev[r], routes: newRoutes } }));
                                    }} className="h-7 w-[55px] text-[11px] bg-transparent border-0 outline-none cursor-pointer px-1 text-muted-foreground font-medium appearance-none">
                                      <option value="Sea">Sea</option>
                                      <option value="Train">Train</option>
                                      <option value="Road">Road</option>
                                      <option value="Air">Air</option>
                                    </select>
                                    <div className="h-5 w-px bg-border mx-0.5" />
                                    <Input placeholder="Route name..." value={rt.name} onChange={e => {
                                      const newRoutes = [...(pricing.routes || [])];
                                      newRoutes[idx].name = e.target.value;
                                      setDraftRegionalMatrix(prev => ({ ...prev, [r]: { ...prev[r], routes: newRoutes } }));
                                    }} className="flex-1 h-7 min-w-[90px] text-[11px] px-2 border-0 shadow-none focus-visible:ring-0 bg-transparent placeholder:text-muted-foreground/60" />
                                    <div className="h-5 w-px bg-border mx-0.5" />
                                    <Input type="number" min="0" placeholder="Wks" value={rt.weeks ?? ""} onChange={e => {
                                      const newRoutes = [...(pricing.routes || [])];
                                      newRoutes[idx].weeks = e.target.value;
                                      setDraftRegionalMatrix(prev => ({ ...prev, [r]: { ...prev[r], routes: newRoutes } }));
                                    }} className="h-7 w-[46px] text-[11px] text-center px-1 border-0 shadow-none focus-visible:ring-0 bg-transparent placeholder:text-muted-foreground/60" />
                                    <button onClick={() => {
                                      const newRoutes = [...(pricing.routes || [])];
                                      newRoutes.splice(idx, 1);
                                      setDraftRegionalMatrix(prev => ({ ...prev, [r]: { ...prev[r], routes: newRoutes } }));
                                    }} className="text-muted-foreground hover:text-danger hover:bg-danger/10 p-1.5 rounded transition-all opacity-50 group-hover:opacity-100 focus:opacity-100 outline-none"><X className="h-3 w-3" /></button>
                                  </div>
                                ))}
                                <button onClick={() => {
                                  const newRoutes = [...(pricing.routes || []), { id: Math.random().toString(36).substr(2, 9), name: "", weeks: "", mode: "Sea" }];
                                  setDraftRegionalMatrix(prev => ({ ...prev, [r]: { ...prev[r], routes: newRoutes } }));
                                }} className="text-[11px] font-medium text-primary flex items-center justify-center border border-dashed border-primary/30 rounded-md py-1.5 bg-primary/5 hover:bg-primary/15 hover:border-primary/50 transition-all mt-1">
                                  <Plus className="h-3 w-3 mr-1.5" /> Add Transit Route
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      {Object.values(
                        ((contract as any)?.allowedManufacturers || []).reduce((acc: any, am: any) => {
                          const region = am.region || "Global";
                          const countriesKey = am.countries && am.countries.length > 0 ? [...am.countries].sort().join(",") : "All";
                          const key = `${region}:::${countriesKey}`;
                          if (!acc[key]) acc[key] = { region, countries: am.countries || [], mfrs: [] };
                          acc[key].mfrs.push(am);
                          return acc;
                        }, {})
                      ).map((group: any, idx: number) => (
                        <div key={idx} className="mb-4">
                          <div className="mb-2">
                            <p className="text-[12px] font-bold text-primary-dark">{group.region}</p>
                            {group.countries && group.countries.length > 0 && (
                              <div className="flex flex-wrap gap-1 items-center mt-1">
                                <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider mr-1">Countries:</span>
                                {group.countries.map((c: string) => (
                                  <Badge key={c} variant="secondary" className="text-[9px] py-0 px-1 bg-muted/40">{c}</Badge>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col gap-2">
                            {group.mfrs.map((m: any, mIdx: number) => (
                              <div key={`${m.manufacturerId}-${mIdx}`} className="p-2.5 rounded-lg border border-primary/20 bg-white shadow-sm">
                                <span className="font-semibold text-[12px] text-primary-dark">{m.manufacturerId}</span>
                                <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 mt-2 text-[10.5px]">
                                  {m.incoterm && <div className="text-muted-foreground flex justify-between"><span>Incoterm:</span> <strong className="text-foreground">{m.incoterm}</strong></div>}
                                  {m.freightCosts && m.freightCosts.length > 0 ? (
                                    <div className="col-span-2 border-t border-border/50 pt-2 mt-1">
                                      <span className="text-[11px] text-muted-foreground font-semibold mb-1 block">Freight Costs:</span>
                                      <div className="flex flex-col gap-1">
                                        {m.freightCosts.map((fc: any, i: number) => (
                                          <div key={i} className="flex justify-between items-center text-[11px]">
                                            <span className="text-muted-foreground">{fc.minDiameter}-{fc.maxDiameter}m</span>
                                            <strong className="text-foreground">{fc.cost} {m.freightCurrency || "EUR"}/kg</strong>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  ) : m.freightCost ? (
                                    <div className="text-muted-foreground flex justify-between"><span>Cost:</span> <strong className="text-foreground">{m.freightCost} {m.freightCurrency || "EUR"}/kg</strong></div>
                                  ) : null}
                                  {m.moq && <div className="text-muted-foreground flex justify-between"><span>Min Qty:</span> <strong className="text-foreground">{m.moq}t</strong></div>}
                                  {m.routes && m.routes.length > 0 && (
                                    <div className="mt-3 border-t border-border/50 pt-2 col-span-2">
                                      <span className="text-[11px] text-muted-foreground font-semibold mb-1 block">{t("flanges.contracts.logistics.title")}:</span>
                                      <div className="flex flex-col gap-1">
                                        {m.routes.map((rt: any, i: number) => (
                                          <div key={i} className="flex justify-between items-center text-[11px]">
                                            <span className="text-muted-foreground font-medium">
                                              {rt.mode} - {rt.name || "Transit Route"}
                                            </span>
                                            <strong className="text-foreground">{rt.weeks || rt.transitTimeWeeks} {t("flanges.contracts.logistics.weeks_short")}</strong>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </Card>
            </div>
          </div>
        </TabsContent>

        
        <TabsContent value="details" className="mt-0">
          <div className="flex flex-col gap-6 transition-all">

            {/* General */}
            <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
              <h3 className="text-[15px] font-semibold mb-4 flex items-center gap-2"><Factory className="h-4 w-4 text-muted-foreground" /> {t("flanges.contracts.details.general.title")}</h3>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-y-4 gap-x-6">
                <div><p className="text-[12px] text-muted-foreground">{t("flanges.contracts.details.general.status")}</p><Badge variant={contract?.status === "active" ? "default" : "outline"} className="mt-1 uppercase text-[10px]">{t(`flanges.contracts.status.${contract?.status}` as any)}</Badge></div>
                <div><p className="text-[12px] text-muted-foreground">{t("flanges.contracts.details.general.lead_time")}</p><p className="mt-1 font-medium">{((contract as any)?.leadTimeDays) || "-"} {t("flanges.contracts.details.general.days")}</p></div>
                
                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Calendar className="h-3 w-3" /> {t("flanges.contracts.details.general.validity")}</p>
                  {isEditingDetails ? (
                    <div className="flex items-center gap-1 mt-1">
                      <Input type="text" placeholder="DD/MM/YYYY" value={draftValidFrom} onChange={e => setDraftValidFrom(e.target.value)} className="h-7 w-24 text-[11px] px-2" />
                      <span className="text-muted-foreground">â†’</span>
                      <Input type="text" placeholder="DD/MM/YYYY" value={draftValidUntil} onChange={e => setDraftValidUntil(e.target.value)} className="h-7 w-24 text-[11px] px-2" />
                    </div>
                  ) : (
                    <p className="mt-1 font-medium text-[13px]">{contract.validFrom.includes("-") ? `${contract.validFrom.split("-")[2]}/${contract.validFrom.split("-")[1]}/${contract.validFrom.split("-")[0]}` : contract.validFrom} â†’ {contract.validUntil.includes("-") ? `${contract.validUntil.split("-")[2]}/${contract.validUntil.split("-")[1]}/${contract.validUntil.split("-")[0]}` : contract.validUntil}</p>
                  )}
                </div>
                
                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> {t("flanges.contracts.details.general.lead_time")}</p>
                  {isEditingDetails ? (
                    <div className="flex items-center gap-1 mt-1">
                      <Input type="number" min="0" value={draftLeadTime} onChange={e => setDraftLeadTime(e.target.value)} className="h-7 w-16 text-[11px] px-2 text-right" />
                      <span className="text-[11px] text-muted-foreground">{t("flanges.contracts.details.general.days")}</span>
                    </div>
                  ) : (
                    <p className="mt-1 font-medium text-[13px]">{contract.leadTimeDays} {t("flanges.contracts.details.general.days")}</p>
                  )}
                </div>

                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Coins className="h-3 w-3" /> {t("flanges.contracts.details.currencies.title")}</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {[...new Set(((isEditingDetails ? draftCurrencies : contract.currencies) || []).map((c: any) => c.currency))].map((cur, i) => (
                      <Badge key={i} variant="secondary" className="px-2 py-0.5 text-[11px] font-medium bg-primary/10 text-primary border border-primary/20">{cur}</Badge>
                    ))}
                  </div>
                </div>

                <div className="col-span-2 md:col-span-5 pt-4 border-t border-muted/20">
                  <div className="bg-muted/10 p-3 rounded-lg border border-border">
                    <p className="text-[11px] text-muted-foreground mb-1.5">{t("flanges.contracts.details.general.grades")}</p>
                    {isEditingDetails ? (
                      <div className="flex flex-col gap-2">
                        <Input 
                          placeholder="Press enter to add..." 
                          value={newGradeInput} 
                          onChange={e => setNewGradeInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' && newGradeInput.trim()) {
                              e.preventDefault();
                              const g = newGradeInput.trim().toUpperCase();
                              if (!draftSteelGrades.includes(g)) setDraftSteelGrades([...draftSteelGrades, g]);
                              setNewGradeInput("");
                            }
                          }}
                          className="h-7 text-[11px] px-2 bg-white" 
                        />
                        <div className="flex flex-wrap gap-1">
                          {draftSteelGrades.map((g: string) => (
                            <Badge key={g} variant="secondary" className="text-[10px] py-0.5">{g}<button onClick={() => setDraftSteelGrades(draftSteelGrades.filter((x: string) => x !== g))} className="ml-1 leading-none hover:text-danger">Ã—</button></Badge>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {contract.flangeTypes?.map((g: string) => (
                          <span key={g} className="px-1.5 py-0.5 bg-primary/10 text-primary-dark rounded text-[10px] font-medium">{g}</span>
                        )) || <span className="text-[11px] italic text-muted-foreground">N/A</span>}
                      </div>
                    )}
                  </div>
                </div>

              </div>
            </Card>


            {/* Tables Container */}
            <div className="col-span-full grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Base Prices */}
              <Card className="p-6 border-border shadow-[var(--shadow-sm)] h-full">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[15px] font-semibold flex items-center gap-2"><DollarSign className="h-4 w-4 text-muted-foreground" /> {t("flanges.contracts.details.basePrices.title")}</h3>
                  {isEditingDetails && (
                    <Button type="button" variant="outline" onClick={() => setDraftCurrencies([...draftCurrencies, { currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price" }])} className="h-7 text-[11px] px-3">
                      <Plus className="w-3 h-3 mr-1" /> Add Condition
                    </Button>
                  )}
                </div>
                <table className="w-full text-[13px]">
                  <thead className="bg-muted/40">
                    <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2 font-semibold">{t("flanges.contracts.details.basePrices.type")}</th>
                      <th className="px-4 py-2 font-semibold">{t("flanges.contracts.details.basePrices.condition")}</th>
                      <th className="px-4 py-2 font-semibold">{t("flanges.contracts.details.basePrices.basePrice")}</th>
                      {isEditingDetails && <th className="px-2 py-2"></th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {isEditingDetails ? (
                      draftCurrencies.map((c: any, i: number) => (
                        <tr key={i} className="hover:bg-muted/5">
                          <td className="px-2 py-2">
                            <select value={c.type} onChange={e => {
                              const newCur = [...draftCurrencies];
                              newCur[i].type = e.target.value;
                              newCur[i].conditions = e.target.value !== "Custom..." ? e.target.value : "";
                              setDraftCurrencies(newCur);
                            }} className="h-7 w-full max-w-[120px] rounded-md border border-input bg-muted/10 px-1 text-[11px]">
                              {["Base Price", "Thickness", "Weight", "Length", "Z-Testing", "Base Metal Surcharge", "Alloy Surcharge", "Quality Grade", "Custom..."].map(cond => <option key={cond} value={cond}>{cond}</option>)}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <Input placeholder="Conditions" value={c.conditions} onChange={e => {
                              const newCur = [...draftCurrencies];
                              newCur[i].conditions = e.target.value;
                              setDraftCurrencies(newCur);
                            }} className="h-7 w-full text-[11px] px-2" />
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex items-center gap-1">
                              <Input type="number" placeholder="Cost" value={c.basePrice} onChange={e => {
                                const newCur = [...draftCurrencies];
                                newCur[i].basePrice = e.target.value;
                                setDraftCurrencies(newCur);
                              }} className="h-7 w-20 text-[11px] px-2 text-right" />
                              <select value={c.currency} onChange={e => {
                                const newCur = [...draftCurrencies];
                                newCur[i].currency = e.target.value;
                                setDraftCurrencies(newCur);
                              }} className="h-7 w-16 rounded-md border border-input bg-white px-1 text-[11px]">
                                <option value="EUR">EUR</option><option value="USD">USD</option><option value="CNY">CNY</option>
                              </select>
                            </div>
                          </td>
                          <td className="px-1 py-2 text-right">
                            <button onClick={() => setDraftCurrencies(draftCurrencies.filter((_: any, idx: number) => idx !== i))} className="text-muted-foreground hover:text-danger p-1"><Trash2 className="h-3.5 w-3.5" /></button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      (contract.currencies || []).map((cur: any, i: number) => {
                        const typeLabel = cur.type === "Base Price" ? t("flanges.contracts.new.cond.base") :
                                          cur.type === "Thickness" ? t("flanges.contracts.new.cond.thickness") :
                                          cur.type === "Weight" ? t("flanges.contracts.new.cond.weight") :
                                          cur.type === "Quality Grade" ? t("flanges.contracts.new.cond.quality") :
                                          cur.type === "Custom..." ? t("flanges.contracts.new.cond.custom") :
                                          cur.type || t("flanges.contracts.new.cond.base");
                        return (
                          <tr key={i}>
                            <td className="px-4 py-3"><Badge variant="outline" className="text-[10px] uppercase font-bold text-foreground">{typeLabel}</Badge></td>
                            <td className="px-4 py-3 font-medium uppercase text-[11px] tracking-wider text-muted-foreground">{cur.conditions}</td>
                            <td className="px-4 py-3 font-mono text-[13px] font-semibold">{cur.basePrice} {cur.currency}/kg</td>
                          </tr>
                        );
                      })
                    )}
                    {((isEditingDetails ? draftCurrencies : contract.currencies) || []).length === 0 && (
                      <tr><td colSpan={isEditingDetails ? 4 : 3} className="p-4 text-center text-muted-foreground text-[12px]">{t("flanges.contracts.details.basePrices.empty")}</td></tr>
                    )}
                  </tbody>
                </table>
              </Card>

              {/* Surcharges */}
              <Card className="p-6 border-border shadow-[var(--shadow-sm)] h-full">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[15px] font-semibold flex items-center gap-2"><DollarSign className="h-4 w-4 text-muted-foreground" /> {t("flanges.contracts.details.surcharges.title")}</h3>
                  <AddSurchargeDialog onAdd={addSurcharge} availableCurrencies={(contract.currencies || []).map((c: any) => c.currency)} />
                </div>
                <table className="w-full text-[13px]">
                  <thead className="bg-muted/40"><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-2 font-semibold">{t("flanges.contracts.details.surcharges.type")}</th><th className="px-4 py-2 font-semibold">{t("flanges.contracts.details.surcharges.description")}</th>
                    <th className="px-4 py-2 font-semibold">{t("flanges.contracts.details.surcharges.value")}</th><th className="px-4 py-2 font-semibold">{t("flanges.contracts.details.surcharges.index")}</th>
                    <th className="px-4 py-2"></th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {(contract.surcharges || []).map((s: any) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3"><Badge variant="outline" className={`text-[10px] uppercase font-bold ${s.isIndexed ? "text-primary border-primary/30 bg-primary/5" : "text-foreground"}`}>{s.isIndexed ? "Indexed" : "Fixed"}</Badge></td>
                        <td className="px-4 py-3 font-medium">{s.description}</td>
                        <td className="px-4 py-3 font-mono text-[12px]">{s.isIndexed ? s.formula : `+${s.amount} ${s.currency || "EUR"}`}</td>
                        <td className="px-4 py-3 text-muted-foreground">{s.isIndexed ? s.indexSource : "-"}</td>
                        <td className="px-4 py-3 text-right">
                          <button onClick={() => removeSurcharge(s.id)} className="text-muted-foreground hover:text-danger p-1"><Trash2 className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    ))}
                    {(contract.surcharges || []).length === 0 && <tr><td colSpan={5} className="p-4 text-center text-muted-foreground text-[12px]">{t("flanges.contracts.details.surcharges.empty")}</td></tr>}
                  </tbody>
                </table>
              </Card>
            </div>
            

            {/* Monthly quotas */}
            {(isEditingDetails || (contract.monthlyQuotas || []).length > 0) && (() => {
              const quotasToUse = isEditingDetails ? draftQuotas : (contract.monthlyQuotas || []);
              
              const quotasByYear = [...quotasToUse]
                .sort((a, b) => a.month.localeCompare(b.month))
                .reduce((acc, q) => {
                  const year = q.month.match(/\d{4}/)?.[0] || "2026";
                  if (!acc[year]) acc[year] = [];
                  acc[year].push(q);
                  return acc;
                }, {} as Record<string, typeof contract.monthlyQuotas>);

              return (
                <Card className="p-6 border-border shadow-[var(--shadow-sm)] lg:col-span-2">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-[15px] font-semibold flex items-center gap-2"><BarChart3 className="h-4 w-4 text-muted-foreground" /> {t("flanges.contracts.details.quotas.title")}</h3>
                    {isEditingDetails && (
                      <Button type="button" variant="outline" onClick={() => {
                        const nextMonth = draftQuotas.length > 0 
                          ? new Date(new Date(draftQuotas[draftQuotas.length - 1].month + "-01").setMonth(new Date(draftQuotas[draftQuotas.length - 1].month + "-01").getMonth() + 1)).toISOString().slice(0, 7)
                          : "2026-01";
                        setDraftQuotas([...draftQuotas, { month: nextMonth, maxTonnage: 1000, consumed: 0, regionScope: "Global" }]);
                      }} className="h-7 text-[11px] px-3">
                        <Plus className="w-3 h-3 mr-1" /> AÃ±adir Cuota
                      </Button>
                    )}
                  </div>
                  
                  {isEditingDetails ? (
                    <div className="space-y-3">
                      {draftQuotas.map((q, idx) => (
                        <div key={idx} className="grid grid-cols-[200px_140px_1fr_auto] gap-3 items-center p-3 rounded-xl border border-muted/30 bg-muted/5">
                          <Input type="month" value={q.month} onChange={e => {
                            const nq = [...draftQuotas];
                            nq[idx].month = e.target.value;
                            setDraftQuotas(nq);
                          }} className="h-9 text-[12px] bg-background" />
                          <select
                            value={q.regionScope || "Global"}
                            onChange={e => {
                              const nq = [...draftQuotas];
                              nq[idx].regionScope = e.target.value;
                              setDraftQuotas(nq);
                            }}
                            className="h-9 rounded-md border border-input bg-background px-2 text-[12px]"
                          >
                            <option value="Global">Global</option>
                            <option value="EU">EU</option>
                            <option value="TR">TR</option>
                            <option value="US">US</option>
                            <option value="CA">CA</option>
                          </select>
                          <div className="relative">
                            <Label className="absolute -top-2 left-3 bg-muted/5 px-1 text-[10px] text-muted-foreground uppercase font-bold tracking-wide">{t("flanges.contracts.details.maxVolume")}</Label>
                            <Input type="number" min="0" value={q.maxTonnage} onChange={e => {
                              const nq = [...draftQuotas];
                              nq[idx].maxTonnage = e.target.value;
                              setDraftQuotas(nq);
                            }} className="h-9 text-[12px] bg-background" />
                          </div>
                          <Button variant="ghost" onClick={() => setDraftQuotas(draftQuotas.filter((_, i) => i !== idx))} className="h-9 w-9 p-0 shrink-0 text-danger hover:text-danger hover:bg-danger/10"><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      ))}
                      {draftQuotas.length === 0 && <div className="text-center p-4 text-[13px] text-muted-foreground border-2 border-dashed border-muted/30 rounded-xl">No hay cuotas definidas</div>}
                    </div>
                  ) : (
                    <Accordion type="multiple" defaultValue={Object.keys(quotasByYear)} className="w-full space-y-3">
                      {Object.entries(quotasByYear).sort(([a], [b]) => a.localeCompare(b)).map(([year, quotas]) => {
                        const yearConsumed = (quotas as any[]).reduce((sum: number, q: any) => sum + q.consumed, 0);
                        const yearMax = (quotas as any[]).reduce((sum: number, q: any) => sum + q.maxTonnage, 0);
                        const yearPct = yearMax > 0 ? (yearConsumed / yearMax) * 100 : 0;
                        
                        return (
                          <AccordionItem key={year} value={year} className="border border-border rounded-lg px-4 bg-muted/20 data-[state=open]:bg-background data-[state=open]:shadow-sm transition-all">
                            <AccordionTrigger className="hover:no-underline py-3">
                            <div className="flex items-center justify-between w-full pr-4">
                              <span className="font-semibold text-[15px]">{year}</span>
                              <div className="flex items-center gap-4 text-[13px] font-normal text-muted-foreground">
                                <span>{fmt(yearConsumed)} / {fmt(yearMax)}t</span>
                                <div className="w-24 h-1.5 bg-border rounded-full overflow-hidden hidden sm:block">
                                  <div className={`h-full rounded-full ${yearPct > 90 ? "bg-danger" : yearPct > 75 ? "bg-warning" : "bg-primary"}`} style={{ width: `${Math.min(yearPct, 100)}%` }} />
                                </div>
                                <span className="w-8 text-right font-medium">{yearPct.toFixed(0)}%</span>
                              </div>
                            </div>
                          </AccordionTrigger>
                          <AccordionContent className="pt-2 pb-4">
                            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                              {(quotas as any[]).map((q: any) => {
                                const pct = q.maxTonnage > 0 ? (q.consumed / q.maxTonnage) * 100 : 0;
                                return (
                                  <div key={`${q.month}-${q.regionScope || 'Global'}`} className="p-3.5 rounded-lg border border-border bg-card shadow-sm">
                                    <div className="flex items-center justify-between mb-1">
                                      <p className="text-[12px] font-medium text-muted-foreground">{q.month}</p>
                                      {q.regionScope && q.regionScope !== "Global" && (
                                        <span className="text-[9px] font-bold uppercase tracking-wider bg-primary/10 text-primary px-1.5 py-0.5 rounded-sm">{q.regionScope}</span>
                                      )}
                                    </div>
                                    <p className="text-[17px] font-semibold">{fmt(q.consumed)}<span className="text-[11px] font-normal text-muted-foreground"> / {fmt(q.maxTonnage)}t</span></p>
                                    <div className="h-1.5 w-full bg-muted overflow-hidden rounded-full mt-2.5">
                                      <div className={`h-full rounded-full ${pct > 90 ? "bg-danger" : pct > 75 ? "bg-warning" : "bg-primary"}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                                    </div>
                                    <p className="text-[10px] text-right mt-1 text-muted-foreground font-medium">{pct.toFixed(0)}%</p>
                                  </div>
                                );
                              })}
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      );
                    })}
                  </Accordion>
                  )}
                </Card>
              );
            })()}
          </div>
        </TabsContent>

        {/* ===== TAB: Forecast ===== */}
        <TabsContent value="forecast" className="mt-0">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-[16px] font-semibold flex items-center gap-2"><TrendingUp className="h-5 w-5 text-primary" /> {t("flanges.contracts.details.forecast.title")} {t("flanges.contracts.details.forecast.cumulative")}</h3>
                </div>
                {chartData.length > 0 ? (
                  <div className="h-[320px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 20, right: 30, left: -10, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorCons" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="colorPred" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--color-warning)" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="var(--color-warning)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" opacity={0.5} />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }} tickFormatter={(val) => `${val/1000}k`} domain={[0, contract.targetVolumeKg * 1.1]} />
                        <Tooltip contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "var(--shadow-lg)", backgroundColor: "var(--color-card)", fontSize: "13px" }} itemStyle={{ fontWeight: 500 }} formatter={(value: number) => [`${fmt(value)}t`, t("flanges.contracts.details.forecast.tons")]} />
                        <ReferenceLine y={contract.targetVolumeKg} stroke="var(--color-danger)" strokeDasharray="4 4" label={{ value: `${t("flanges.contracts.details.forecast.limit")}: ${fmt(contract.targetVolumeKg)}t`, position: "insideTopLeft", fontSize: 12, fill: "var(--color-danger)", fontWeight: 600 }} />
                        <Area type="monotone" dataKey="cumulativeConsumed" stroke="var(--color-primary)" strokeWidth={3} fillOpacity={1} fill="url(#colorCons)" name={t("flanges.contracts.details.forecast.real_consumption")} />
                        <Area type="monotone" dataKey="predictedCumulative" stroke="var(--color-warning)" strokeWidth={3} strokeDasharray="6 4" fillOpacity={1} fill="url(#colorPred)" name={t("flanges.contracts.details.forecast.projected_demand")} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : <p className="text-center text-muted-foreground py-12">{t("flanges.contracts.details.forecast.no_data")}</p>}
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
                <h3 className="text-[14px] font-semibold mb-4">{t("flanges.contracts.details.forecast.projection")}</h3>
                <div className="space-y-4">
                  <div><p className="text-[12px] text-muted-foreground">{t("flanges.contracts.details.forecast.final_demand")}</p><p className={`text-xl font-bold ${finalPredictedVolume > contract.targetVolumeKg ? "text-danger" : ""}`}>{fmt(finalPredictedVolume)}<span className="text-sm font-normal text-muted-foreground"> / {fmt(contract.targetVolumeKg)} kg</span></p></div>
                  <div><p className="text-[12px] text-muted-foreground">{t("flanges.contracts.details.forecast.projected_balance")}</p><p className="text-xl font-bold">{fmt(contract.targetVolumeKg - finalPredictedVolume)}<span className="text-sm font-normal text-muted-foreground"> kg</span></p></div>
                  <div><p className="text-[12px] text-muted-foreground">{t("flanges.contracts.details.forecast.depletion")}</p><p className="text-xl font-bold">{depletionDate}</p></div>
                  <div className="pt-3 border-t border-border">
                    <p className="text-[12px] text-muted-foreground mb-1">{t("flanges.contracts.details.forecast.end_date")}</p>
                    <p className="font-medium text-[13px]">{contract.validUntil}</p>
                  </div>
                </div>
              </Card>

              <Card className={`p-5 border shadow-[var(--shadow-sm)] ${depletionBeforeEnd ? "border-danger/30 bg-danger/5" : (contract.targetVolumeKg - finalPredictedVolume) < 5000 ? "border-warning/30 bg-warning/5" : "border-success/30 bg-success/5"}`}>
                {depletionBeforeEnd ? (
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-danger mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-danger">{t("flanges.contracts.details.forecast.alert.danger.title")}</p><p className="text-[12px] text-muted-foreground mt-1">{t("flanges.contracts.details.forecast.alert.danger.desc").replace("{date}", depletionDate)}</p></div>
                  </div>
                ) : (contract.targetVolumeKg - finalPredictedVolume) < 5000 ? (
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-warning mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-warning">{t("flanges.contracts.details.forecast.alert.warning.title")}</p><p className="text-[12px] text-muted-foreground mt-1">{t("flanges.contracts.details.forecast.alert.warning.desc").replace("{tons}", fmt(contract.targetVolumeKg - finalPredictedVolume))}</p></div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <TrendingDown className="h-5 w-5 text-success mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-success">{t("flanges.contracts.details.forecast.alert.success.title")}</p><p className="text-[12px] text-muted-foreground mt-1">{t("flanges.contracts.details.forecast.alert.success.desc")}</p></div>
                  </div>
                )}
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* ===== TAB: History ===== */}
        <TabsContent value="history" className="mt-0">
          <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-[15px] font-semibold flex items-center gap-2"><History className="h-4 w-4 text-muted-foreground" /> {t("flanges.contracts.details.history.title")}</h3>
              
              <Dialog open={isAddNoteOpen} onOpenChange={setIsAddNoteOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 text-[12px]"><Plus className="h-3 w-3 mr-1" /> {t("flanges.contracts.details.addNote")}</Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[425px]">
                  <DialogHeader>
                    <DialogTitle>{t("flanges.contracts.details.addEvent")}</DialogTitle>
                    <DialogDescription>
                      {t("flanges.contracts.details.addEventDesc")}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="desc" className="text-[12px]">{t("flanges.contracts.details.milestoneDesc")}</Label>
                      <Input id="desc" value={newNoteDesc} onChange={(e) => setNewNoteDesc(e.target.value)} placeholder={t("flanges.contracts.details.milestoneDescPlaceholder")} className="h-8 text-[13px]" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[12px]">Estado / Resultado</Label>
                      <div className="flex gap-2">
                        <button onClick={() => setNewNoteOutcome("pending")} className={`flex-1 py-1.5 text-[12px] rounded-md font-medium border ${newNoteOutcome === "pending" ? "border-warning bg-warning/10 text-warning" : "border-border text-muted-foreground hover:bg-muted/50"}`}>En proceso</button>
                        <button onClick={() => setNewNoteOutcome("approved")} className={`flex-1 py-1.5 text-[12px] rounded-md font-medium border ${newNoteOutcome === "approved" ? "border-success bg-success/10 text-success" : "border-border text-muted-foreground hover:bg-muted/50"}`}>Aprobado</button>
                        <button onClick={() => setNewNoteOutcome("rejected")} className={`flex-1 py-1.5 text-[12px] rounded-md font-medium border ${newNoteOutcome === "rejected" ? "border-danger bg-danger/10 text-danger" : "border-border text-muted-foreground hover:bg-muted/50"}`}>Rechazado</button>
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsAddNoteOpen(false)} className="h-8 text-[12px]">Cancelar</Button>
                    <Button 
                      className="h-8 text-[12px]"
                      disabled={!newNoteDesc.trim()}
                      onClick={async () => {
                        const today = new Date();
                        const newNote = {
                          id: `N-NEW-${Date.now()}`,
                          date: today.toISOString().split('T')[0],
                          description: newNoteDesc,
                          year: today.getFullYear(),
                          outcome: newNoteOutcome
                        };
                        setContract({
                          ...contract,
                          negotiationHistory: [newNote, ...(contract.negotiationHistory || [])]
                        });
                        setNewNoteDesc("");
                        setNewNoteOutcome("pending");
                        setIsAddNoteOpen(false);
                        await addContractNegotiation({ data: { contractId: contract.id, ...newNote } as any });
                      }}
                    >
                      Guardar Evento
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
            <div className="space-y-4">
              {(contract.negotiationHistory || []).map((n: any, i: number) => (
                <div key={n.id} className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className={`h-3 w-3 rounded-full ${n.outcome === "approved" ? "bg-success" : n.outcome === "rejected" ? "bg-danger" : "bg-warning"}`} />
                    {i < (contract.negotiationHistory || []).length - 1 && <div className="w-px flex-1 bg-border mt-1" />}
                  </div>
                  <div className="pb-4">
                    <div className="flex items-center gap-2">
                      <p className="text-[13px] font-medium">{n.description}</p>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium uppercase ${n.outcome === "approved" ? "bg-success/10 text-success" : n.outcome === "rejected" ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning"}`}>{n.outcome === "approved" ? t("flanges.contracts.details.history.approved") : n.outcome === "rejected" ? t("flanges.contracts.details.history.rejected") : t("flanges.contracts.details.history.pending")}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">{n.date} Â· {t("flanges.contracts.details.general.year")} {n.year}</p>
                  </div>
                </div>
              ))}
              {(contract.negotiationHistory || []).length === 0 && <p className="text-center text-muted-foreground">{t("flanges.contracts.details.history.empty")}</p>}
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}


