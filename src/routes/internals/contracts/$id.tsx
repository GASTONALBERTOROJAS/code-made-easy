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
  FolderKanban, BarChart3, History, Coins, MapPin, CheckCircle, Truck, Layers, Info
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { COUNTRY_NAMES, REGIONS, PROJECT_STATUS_LABELS, PROJECT_STATUS_COLORS } from "@/lib/constants";
import { getProjectsForContract, type Contract, type Project, type CurrencyOption, type MonthlyQuota, type InternalsLogisticsContract } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { getTowerManufacturers } from "@/functions/projects";

import { 
  getInternalsContracts, 
  getInternalsDemandProjects,
  updateContractBaseInfo,
  addContractSurcharge,
  removeContractSurcharge,
  addContractNegotiation
} from "@/functions/internals-contracts";
import { getInternalsLogisticsContracts } from "@/functions/internals-logistics";
import { NewLogisticsContractDialog } from "./components/NewLogisticsContractDialog";

export const Route = createFileRoute("/internals/contracts/$id")({
  loader: async () => {
    const { projects, contracts } = await getInternalsDemandProjects();
    const [manufacturers, logisticsContracts] = await Promise.all([
      getTowerManufacturers(),
      getInternalsLogisticsContracts()
    ]);
    return { contracts, projects, manufacturers, logisticsContracts };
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

const PAYMENT_TERMS = [
  "Net 30 days",
  "Net 45 days",
  "Net 60 days",
  "EOM + 30 days",
  "EOM + 45 days",
  "EOM + 60 days",
  "120 Days after arrival",
  "Advance Payment",
  "LC at sight",
  "Pending assignment"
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
        <Button variant="outline" size="sm" className="h-7 text-[11px] gap-1.5"><Plus className="h-3 w-3" /> {t("internals.contracts.details.dialog.surcharge.trigger" as any)}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader><DialogTitle>{t("internals.contracts.details.dialog.surcharge.title" as any)}</DialogTitle></DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-[12px]">Surcharge Type</Label>
              <select value={surchargeType} onChange={e => setSurchargeType(e.target.value)} className="h-9 text-[13px] rounded-md border border-input bg-transparent px-3 py-1 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                <option value="thickness">Thickness</option>
                <option value="width">Width</option>
                <option value="weight">Weight</option>
                <option value="grade">Grade</option>
                <option value="custom">Other / Custom</option>
              </select>
            </div>
            <div className="grid gap-2">
              <Label className="text-[12px]">{surchargeType === "custom" ? t("internals.contracts.details.dialog.surcharge.desc" as any) : "Condition"}</Label>
              <Input value={condition} onChange={e => setCondition(e.target.value)} placeholder={surchargeType === "custom" ? "Ej. Z-Testing" : "Ej. > 40mm"} className="h-9 text-[13px]" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="s-idx" checked={isIndexed} onChange={e => setIsIndexed(e.target.checked)} className="rounded" />
            <Label htmlFor="s-idx" className="text-[12px]">{t("internals.contracts.details.dialog.surcharge.indexed" as any)}</Label>
          </div>
          {!isIndexed ? (
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label className="text-[12px]">{t("internals.contracts.details.dialog.surcharge.fixed_value" as any)}</Label>
                <Input type="number" value={amount} onChange={e => setAmount(e.target.value)} className="h-9 text-[13px]" />
              </div>
              <div className="grid gap-2">
                <Label className="text-[12px]">{t("internals.contracts.details.dialog.surcharge.currency" as any)}</Label>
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
              <div className="grid gap-2"><Label className="text-[12px]">{t("internals.contracts.details.dialog.surcharge.index" as any)}</Label><Input value={indexSource} onChange={e => setIndexSource(e.target.value)} className="h-9 text-[13px]" /></div>
              <div className="grid gap-2"><Label className="text-[12px]">{t("internals.contracts.details.dialog.surcharge.formula" as any)}</Label><Input value={formula} onChange={e => setFormula(e.target.value)} className="h-9 text-[13px]" /></div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} className="h-9 text-[13px]">{t("internals.contracts.details.dialog.cancel" as any)}</Button>
          <Button onClick={handleSave} className="h-9 text-[13px] bg-primary">{t("internals.contracts.details.dialog.save" as any)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


// ============================================================
// Main Component
// ============================================================
function ContractDetail() {
  const { t, lang } = useI18n();
  const { id } = Route.useParams();
  const { contracts, projects, manufacturers: loaderManufacturers, logisticsContracts = [] } = Route.useLoaderData();
  const baseContract = contracts.find((c: any) => c.id === id);
  const [contract, setContract] = useState(baseContract);
  const [currentTab, setCurrentTab] = useState("projects");

  const linkedLogistics = useMemo(() => {
    return (logisticsContracts as InternalsLogisticsContract[]).filter(
      l => l.supplyContractId === contract?.id || (contract?.supplierName && l.supplierName.toLowerCase() === contract.supplierName.toLowerCase())
    );
  }, [logisticsContracts, contract]);
  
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
  const [draftCountry, setDraftCountry] = useState(contract ? (COUNTRY_NAMES[contract.supplierCountry as keyof typeof COUNTRY_NAMES] || contract.supplierCountry) : "");
  const [draftVolume, setDraftVolume] = useState(String(contract?.targetVolumeKg || ""));
  const [draftAllowedMfrs, setDraftAllowedMfrs] = useState<Record<string, any[]>>({});

  // Details Draft
  const [draftValidFrom, setDraftValidFrom] = useState(contract?.validFrom || "");
  const [draftValidUntil, setDraftValidUntil] = useState(contract?.validUntil || "");
  const [draftLeadTime, setDraftLeadTime] = useState(String(contract?.productionTimeWeeks || ""));
  const [draftPaymentTerms, setDraftPaymentTerms] = useState(contract?.paymentTerms || "Pending assignment");
  
  const [draftSteelGrades, setDraftSteelGrades] = useState<string[]>(contract?.towerModels || []);
  const [draftCurrencies, setDraftCurrencies] = useState<any[]>(contract?.currencies || []);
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
    if (!contract) return;
    setDraftSupplier(contract.supplierName);
    setDraftCountry(COUNTRY_NAMES[contract.supplierCountry] || contract.supplierCountry);
    setDraftVolume(String(contract.targetVolumeKg));
    const mmap: Record<string, any[]> = {};
    contract.allowedManufacturers.forEach((am: any) => {
      const region = am.region || "Global";
      if (!mmap[region]) mmap[region] = [];
      mmap[region].push({ ...am, incoterm: am.incoterm || contract.incoterm || "" });
    });
    setDraftAllowedMfrs(mmap);
    setIsEditingProjects(true);
  };

  const saveProjects = async () => {
    if (!contract) return;
    const updatedContract = {
      ...contract,
      supplierName: draftSupplier,
      supplierCountry: draftCountry || "XX",
      targetVolumeKg: parseInt(draftVolume) || 50000,
      allowedManufacturers: Object.entries(draftAllowedMfrs).flatMap(([region, mfrs]) => 
        mfrs.map((am: any) => {
          return { ...am, region };
        })
      )
    };
    setContract(updatedContract as any);
    await updateContractBaseInfo({ data: updatedContract as any });
    setIsEditingProjects(false);
  };

  const startEditingDetails = () => {
    if (!contract) return;
    setDraftValidFrom(contract.validFrom.includes("-") ? `${contract.validFrom.split("-")[2]}/${contract.validFrom.split("-")[1]}/${contract.validFrom.split("-")[0]}` : contract.validFrom);
    setDraftValidUntil(contract.validUntil.includes("-") ? `${contract.validUntil.split("-")[2]}/${contract.validUntil.split("-")[1]}/${contract.validUntil.split("-")[0]}` : contract.validUntil);
    setDraftLeadTime(String(contract.productionTimeWeeks));
    setDraftPaymentTerms(contract.paymentTerms || "Pending assignment");
    
    setDraftSteelGrades(contract.towerModels || []);
    setDraftCurrencies(contract.currencies || []);
    setIsEditingDetails(true);
  };

  const saveDetails = async () => {
    if (!contract) return;
    const updatedContract = {
      ...contract,
      productionTimeWeeks: Number(draftLeadTime) || 25,
      validFrom: formatForSave(draftValidFrom) || contract.validFrom,
      validUntil: formatForSave(draftValidUntil) || contract.validUntil,
      paymentTerms: draftPaymentTerms,
      towerModels: draftSteelGrades,
      currencies: draftCurrencies.map(c => ({
        currency: c.currency,
        basePrice: parseFloat(c.basePrice) || 0,
        conditions: c.conditions || "Precio base",
        type: c.type || "Base Price"
      }))
    };
    setContract(updatedContract as any);
    await updateContractBaseInfo({ data: updatedContract as any });
    setIsEditingDetails(false);
  };

  if (!contract) return <div className="p-8 text-center text-muted-foreground">{t("internals.contracts.details.not_found" as any)}</div>;

  const PROJECT_COLORS = ['var(--color-primary)', 'var(--color-success)', 'var(--color-warning)', 'var(--color-info)', '#8C52FF', '#F25C05'];
  const assignedProjects = getProjectsForContract(contract.id, projects as unknown as Project[]);

  const currentMonth = new Date().toISOString().slice(0, 7);
  
  let dynamicConsumed = 0;
  let predictedFutureVolume = 0;
  let dynamicConsumedSets = 0;
  let predictedFutureVolumeSets = 0;

  assignedProjects.forEach(p => {
    const assignment = p.contractAssignments?.find(a => a.contractId === contract.id);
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

  const totalConsumed = contract.consumedVolumeKg + dynamicConsumed;
  const totalExpectedVolume = totalConsumed + predictedFutureVolume;
  
  const totalConsumedSets = (contract.consumedVolumeSets || 0) + dynamicConsumedSets;
  const totalExpectedVolumeSets = totalConsumedSets + predictedFutureVolumeSets;

  const percentageUsed = Math.min((totalExpectedVolume / contract.targetVolumeKg) * 100, 100);
  const remaining = contract.targetVolumeKg - totalExpectedVolume;
  
  const contractTargetSets = contract.targetVolumeSets || 0;
  const remainingSets = Math.max(contractTargetSets - totalExpectedVolumeSets, 0);

  const contractEnd = new Date(contract.validUntil);

  // Manufacturers in use (from assigned projects)
  const manufacturersInUse = useMemo(() => {
    const map = new Map<string, Set<string>>();
    assignedProjects.forEach(p => {
      const tm = [p.supplier1Name, p.supplier2Name].filter((x): x is string => !!x && x !== "-");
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
      
      const assignment = p.contractAssignments?.find(a => a.contractId === contract.id);
      if (!assignment || !p.exworksSchedule || !p.internalsRequiredT) return;
      
      const contractShare = assignment.tonnageAssigned / p.internalsRequiredT;
      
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
  }, [assignedProjects, contract.id]);

  // Derived metrics from the new cumulative chartData
  const lastDataPoint = chartData[chartData.length - 1];
  const finalPredictedVolume = lastDataPoint ? (lastDataPoint.predictedCumulative || lastDataPoint.cumulativeConsumed || 0) : 0;
  
  const estimatedDepletionPoint = chartData.find(d => (d.predictedCumulative || d.cumulativeConsumed || 0) >= contract.targetVolumeKg);
  const depletionDate = estimatedDepletionPoint ? estimatedDepletionPoint.fullMonth : t("internals.contracts.details.forecast.no_depletion" as any);
  const depletionBeforeEnd = estimatedDepletionPoint ? true : false;

  const addSurcharge = async (s: any) => {
    setContract({ ...contract, surcharges: [...(contract.surcharges || []), s] });
    await addContractSurcharge({ data: { contractId: contract.id, ...s } });
  };
  const removeSurcharge = async (id: string) => {
    setContract({ ...contract, surcharges: (contract.surcharges || []).filter((s: any) => s.id !== id) });
    await removeContractSurcharge({ data: { contractId: contract.id, id } });
  };

  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(Math.round(v));

  return (
    <PageShell
      title={contract.supplierName}
      subtitle={`${contract.id} · ${COUNTRY_NAMES[contract.supplierCountry] || contract.supplierCountry}`}
      actions={
        <div className="flex gap-2">
          <Link to="/internals/contracts"><Button variant="outline" className="h-9 gap-1.5 text-[13px]"><ArrowLeft className="h-4 w-4" /> {t("internals.contracts.details.back" as any)}</Button></Link>
          {currentTab === "projects" && (
            isEditingProjects ? (
              <>
                <Button variant="outline" className="h-9 px-4" onClick={() => setIsEditingProjects(false)}>{t("internals.contracts.details.dialog.cancel" as any) || "Cancel"}</Button>
                <Button className="h-9 px-4 bg-success" onClick={saveProjects}>{t("internals.contracts.details.dialog.save" as any) || "Save"}</Button>
              </>
            ) : (
              <Button className="h-9 gap-1.5 bg-primary" onClick={startEditingProjects}><Edit className="w-4 h-4" /> Edit</Button>
            )
          )}
          {currentTab === "details" && (
            isEditingDetails ? (
              <>
                <Button variant="outline" className="h-9 px-4" onClick={() => setIsEditingDetails(false)}>{t("internals.contracts.details.dialog.cancel" as any) || "Cancel"}</Button>
                <Button className="h-9 px-4 bg-success" onClick={saveDetails}>{t("internals.contracts.details.dialog.save" as any) || "Save"}</Button>
              </>
            ) : (
              <Button className="h-9 gap-1.5 bg-primary" onClick={startEditingDetails}><Edit className="w-4 h-4" /> Edit</Button>
            )
          )}
        </div>
      }
    >
      {(contract.paymentTerms === "Pending assignment" || contract.paymentTerms === "Pending assignment") && (
        <div className="mb-6 p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100 flex items-start gap-3 shadow-sm">
          <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="font-semibold text-[14px] text-amber-900 dark:text-amber-200 flex items-center gap-2">
              {t("internals.contracts.banner.pendingTitle" as any)}
            </h4>
            <p className="text-[13px] text-amber-800 dark:text-amber-300 mt-1 leading-relaxed">
              {t("internals.contracts.banner.pendingDesc" as any)}
            </p>
          </div>
        </div>
      )}

      <Tabs value={currentTab} onValueChange={setCurrentTab} className="w-full">
        <TabsList className="mb-6 bg-muted/20 p-1.5 rounded-xl">
          <TabsTrigger value="projects" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><FolderKanban className="h-3.5 w-3.5" /> {t("internals.contracts.details.tab.projects" as any)}</TabsTrigger>
          <TabsTrigger value="details" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><Factory className="h-3.5 w-3.5" /> {t("internals.contracts.details.tab.details" as any)}</TabsTrigger>
          <TabsTrigger value="logistics" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><Truck className="h-3.5 w-3.5" /> Logistics Agreements ({linkedLogistics.length})</TabsTrigger>
          <TabsTrigger value="forecast" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><BarChart3 className="h-3.5 w-3.5" /> {t("internals.contracts.details.tab.forecast" as any)}</TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><History className="h-3.5 w-3.5" /> {t("internals.contracts.details.tab.history" as any)}</TabsTrigger>
        </TabsList>

        {/* ===== TAB: Assigned Projects ===== */}
        <TabsContent value="projects" className="mt-0">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card className="p-0 border-0 rounded-2xl shadow-[var(--shadow-card)] bg-white overflow-hidden">
                <div className="px-6 py-5 border-b border-muted/30">
                  <h3 className="text-[16px] font-semibold flex items-center gap-2">
                    <FolderKanban className="h-4.5 w-4.5 text-primary" /> {t("internals.contracts.details.projects.title" as any)}
                  </h3>
                  <p className="text-[13px] text-muted-foreground mt-1">{t("internals.contracts.details.projects.subtitle" as any)}</p>
                </div>
                
                {/* Visualización: Desglose de Proyectos Asignados */}
                <div className="px-6 py-6 border-b border-muted/20 bg-muted/5">
                  <p className="text-[12px] font-semibold text-muted-foreground mb-3 uppercase tracking-wider">{t("internals.contracts.details.projects.breakdown" as any)}</p>
                  <div className="h-8 w-full bg-muted/30 rounded-full flex overflow-hidden shadow-inner relative">
                    {assignedProjects.map((p, idx) => {
                      const assignment = p.contractAssignments?.find(a => a.contractId === contract.id);
                      const tonnage = assignment?.tonnageAssigned || 0;
                      const pct = (tonnage / contract.targetVolumeKg) * 100;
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
                       const assignment = p.contractAssignments?.find(a => a.contractId === contract.id);
                       return (assignment?.tonnageAssigned || 0) > 0;
                    }).map((p, idx) => {
                      const assignment = p.contractAssignments?.find(a => a.contractId === contract.id);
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
                        <th className="px-6 py-4 font-semibold">{t("internals.contracts.details.projects.table.project" as any)}</th>
                        <th className="px-4 py-4 font-semibold">{t("internals.contracts.details.projects.table.status" as any)}</th>
                        <th className="px-4 py-4 font-semibold">{t("internals.contracts.details.projects.table.country" as any)}</th>
                        <th className="px-4 py-4 font-semibold text-right">{t("internals.contracts.details.projects.table.tons" as any)}</th>
                        <th className="px-4 py-4 font-semibold text-right">{t("internals.contracts.details.projects.table.pct" as any)}</th>
                        <th className="px-6 py-4 font-semibold">{t("internals.contracts.details.projects.table.consumption" as any)}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-muted/20">
                      {assignedProjects.map(p => {
                        const assignment = p.contractAssignments?.find(a => a.contractId === contract.id);
                        const tonnage = assignment?.tonnageAssigned || 0;
                        const pct = (tonnage / contract.targetVolumeKg) * 100;
                        return (
                          <tr key={p.id} className="hover:bg-muted/5 transition-colors">
                            <td className="px-6 py-4">
                              <div className="font-semibold text-[14px] text-foreground">{p.name}</div>
                              <div className="text-[12px] text-muted-foreground mt-0.5">{p.id} · {p.customer}</div>
                            </td>
                            <td className="px-4 py-4">
                              <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide border ${PROJECT_STATUS_COLORS[p.status]}`}>
                                {PROJECT_STATUS_LABELS[p.status]}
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
                        <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">{t("internals.contracts.details.projects.table_empty" as any)}</td></tr>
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
                <h3 className="text-[15px] font-semibold mb-5 flex items-center gap-2"><Activity className="h-4.5 w-4.5 text-primary" /> {t("internals.contracts.details.balance.title" as any)}</h3>
                <div className="space-y-4">
                  <div className="flex justify-between text-[13px]"><span className="text-muted-foreground font-medium">{t("internals.contracts.details.balance.consumed" as any)}</span><span className="font-semibold">{fmt(totalConsumed)}t <span className="text-muted-foreground font-normal ml-1">({fmt(totalConsumedSets)} sets)</span></span></div>
                  <div className="flex justify-between text-[13px]"><span className="text-muted-foreground font-medium">Forecast (Master Schedule)</span><span className="font-semibold text-primary">{fmt(predictedFutureVolume)}t <span className="text-primary/70 font-normal ml-1">({fmt(predictedFutureVolumeSets)} sets)</span></span></div>
                  <div className="flex justify-between text-[13px] items-center">
                    <span className="text-muted-foreground font-medium">{t("internals.contracts.details.balance.target" as any)}</span>
                    {isEditingProjects ? (
                      <div className="flex items-center gap-1">
                        <Input type="number" min="0" value={draftVolume} onChange={e => setDraftVolume(e.target.value)} className="h-7 text-[12px] w-20 text-right px-2" />
                        <span className="text-muted-foreground font-medium">t</span>
                      </div>
                    ) : (
                      <span className="font-semibold">{fmt(contract.targetVolumeKg)}t</span>
                    )}
                  </div>
                  <div className="h-2.5 w-full bg-muted/40 overflow-hidden rounded-full shadow-inner">
                    <div className={`h-full rounded-full transition-all ${percentageUsed > 90 ? "bg-gradient-to-r from-danger to-danger/80" : percentageUsed > 75 ? "bg-gradient-to-r from-warning to-warning/80" : "bg-gradient-to-r from-primary to-primary-light"}`} style={{ width: `${percentageUsed}%` }} />
                  </div>
                  <p className="text-[12px] text-right text-muted-foreground font-medium">{percentageUsed.toFixed(1)}{t("internals.contracts.details.balance.pct_used" as any)}</p>
                  <div className="pt-4 border-t border-muted/30">
                    <p className="text-[13px] text-muted-foreground font-medium">{t("internals.contracts.details.balance.available" as any)}</p>
                    <div className="flex items-baseline gap-3 mt-1">
                      <p className={`text-3xl font-light ${percentageUsed > 90 ? "text-danger" : "text-success"}`}>{fmt(remaining)}<span className="text-sm font-normal ml-1">t</span></p>
                      {contractTargetSets > 0 && <p className="text-lg text-muted-foreground font-medium">{fmt(remainingSets)} sets</p>}
                    </div>
                  </div>
                </div>
              </Card>

              {/* Manufacturers in use */}
              <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white flex flex-col">
                <h3 className="text-[15px] font-semibold mb-4 flex items-center gap-2"><Factory className="h-4.5 w-4.5 text-primary" /> Fabricantes Destino</h3>
                
                <div className="flex-1">
                  <h4 className="text-[11px] font-semibold text-muted-foreground mb-3 uppercase tracking-wider">{t("internals.contracts.details.regions.in_use" as any)}</h4>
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
                  )) : <p className="text-[13px] text-muted-foreground italic">{t("internals.contracts.details.projects.empty" as any)}</p>}
                </div>

                <div className="mt-4 pt-4 border-t border-muted/30 bg-primary/5 -mx-6 -mb-6 p-6 rounded-b-2xl">
                  <h4 className="text-[11px] font-semibold text-primary mb-3 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle className="h-3.5 w-3.5" /> {t("internals.contracts.details.regions.allowed" as any)}
                  </h4>
                  
                  {isEditingProjects ? (
                    <div className="space-y-4">
                      <select onChange={e => { 
                        const val = e.target.value;
                        if (!val || draftAllowedMfrs[val]) return;
                        setDraftAllowedMfrs(prev => ({ ...prev, [val]: [] }));
                        e.target.value = ""; 
                      }} className="w-full h-9 rounded-md border border-border bg-white px-3 text-[12px] text-muted-foreground shadow-sm">
                        <option value="">{t("internals.contracts.new.addRegion" as any)}</option>
                        {Array.from(new Set(loaderManufacturers.map((m: any) => m.region || "Global"))).filter((r: any) => !draftAllowedMfrs[r]).map((r: any) => <option key={r} value={r}>{r}</option>)}
                      </select>
                      
                      <div className="space-y-3">
                        {Object.entries(draftAllowedMfrs).map(([r, manufacturers]) => (
                          <div key={r} className="p-3 bg-white rounded-xl border border-primary/20 shadow-sm">
                            <div className="flex justify-between items-center mb-2">
                              <span className="text-[12px] font-bold text-primary-dark">{r}</span>
                              <button onClick={() => {
                                const next = { ...draftAllowedMfrs };
                                delete next[r];
                                setDraftAllowedMfrs(next);
                              }} className="text-[11px] text-danger hover:underline">{t("common.delete") || "Remove"}</button>
                            </div>
                            <select onChange={e => { 
                              const val = e.target.value;
                              if (!val || manufacturers.some((m: any) => m.manufacturerId === val)) return;
                              setDraftAllowedMfrs(prev => ({ ...prev, [r]: [...prev[r], { manufacturerId: val, incoterm: contract.incoterm || "" }] }));
                              e.target.value = ""; 
                            }} className="h-8 rounded-md border border-border bg-muted/10 px-2 text-[11px] w-full mb-2">
                              <option value="">Add Tower Manufacturer</option>
                              {loaderManufacturers.filter((m: any) => {
                                const notAdded = !manufacturers.some((x: any) => x.manufacturerId === m.id);
                                const mRegion = m.region || "Global";
                                return notAdded && (mRegion === r || r === "Global");
                              }).map((m: any) => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}
                            </select>
                            <div className="flex flex-col gap-2 mt-2">
                              {manufacturers.map((am: any, amIndex: number) => {
                                const tm = loaderManufacturers.find((x: any) => x.id === am.manufacturerId);
                                return (
                                  <div key={am.manufacturerId} className="flex flex-col p-2.5 rounded-lg bg-muted/10 border border-border">
                                    <div className="flex items-center justify-between mb-2">
                                      <span className="text-[12px] font-semibold text-foreground">{tm ? tm.name : am.manufacturerId}</span>
                                      <button onClick={() => {
                                        setDraftAllowedMfrs(prev => ({ ...prev, [r]: prev[r].filter(x => x.manufacturerId !== am.manufacturerId) }));
                                      }} className="text-[10px] text-danger hover:underline">Remove</button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
                                      <div className="flex items-center justify-between">
                                        <span className="text-muted-foreground">Cost:</span>
                                        <div className="relative w-16">
                                          <input type="number" value={am.freightCost || ""} onChange={e => {
                                            const v = e.target.value ? Number(e.target.value) : undefined;
                                            setDraftAllowedMfrs(prev => {
                                              const newMfrs = [...prev[r]];
                                              newMfrs[amIndex] = { ...newMfrs[amIndex], freightCost: v };
                                              return { ...prev, [r]: newMfrs };
                                            });
                                          }} className="h-6 w-full text-right pr-4 rounded border border-border text-[11px] bg-background" />
                                          <span className="absolute right-1 top-1.5 text-[9px] text-muted-foreground">€</span>
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between">
                                        <span className="text-muted-foreground">Min Qty:</span>
                                        <div className="relative w-16">
                                          <input type="number" value={am.moq || ""} onChange={e => {
                                            const v = e.target.value ? Number(e.target.value) : undefined;
                                            setDraftAllowedMfrs(prev => {
                                              const newMfrs = [...prev[r]];
                                              newMfrs[amIndex] = { ...newMfrs[amIndex], moq: v };
                                              return { ...prev, [r]: newMfrs };
                                            });
                                          }} className="h-6 w-full text-right pr-3 rounded border border-border text-[11px] bg-background" />
                                          <span className="absolute right-1 top-1.5 text-[9px] text-muted-foreground">t</span>
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between">
                                        <span className="text-muted-foreground">Transit:</span>
                                        <div className="relative w-16">
                                          <input type="number" value={am.transitTime || ""} onChange={e => {
                                            const v = e.target.value ? Number(e.target.value) : undefined;
                                            setDraftAllowedMfrs(prev => {
                                              const newMfrs = [...prev[r]];
                                              newMfrs[amIndex] = { ...newMfrs[amIndex], transitTime: v };
                                              return { ...prev, [r]: newMfrs };
                                            });
                                          }} className="h-6 w-full text-right pr-4 rounded border border-border text-[11px] bg-background" />
                                          <span className="absolute right-1 top-1.5 text-[9px] text-muted-foreground">wk</span>
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between">
                                        <span className="text-muted-foreground">Incoterm:</span>
                                        <input type="text" value={am.incoterm || ""} onChange={e => {
                                          const v = e.target.value;
                                          setDraftAllowedMfrs(prev => {
                                            const newMfrs = [...prev[r]];
                                            newMfrs[amIndex] = { ...newMfrs[amIndex], incoterm: v };
                                            return { ...prev, [r]: newMfrs };
                                          });
                                        }} className="h-6 w-16 rounded border border-border text-[11px] px-1 bg-background" />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      {Object.entries(
                        contract.allowedManufacturers.reduce((acc: any, am: any) => {
                          const region = am.region || "Global";
                          if (!acc[region]) acc[region] = [];
                          acc[region].push(am);
                          return acc;
                        }, {})
                      ).map(([region, mfrs]: [string, any]) => (
                        <div key={region} className="mb-4">
                          <p className="text-[12px] font-bold text-primary-dark mb-2">{region}</p>
                          <div className="flex flex-col gap-2">
                            {mfrs.map((m: any) => (
                              <div key={m.manufacturerId} className="p-2.5 rounded-lg border border-primary/20 bg-white shadow-sm">
                                <span className="font-semibold text-[12px] text-primary-dark">{m.manufacturerId}</span>
                                <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 mt-2 text-[10.5px]">
                                  {m.incoterm && <div className="text-muted-foreground flex justify-between"><span>Incoterm:</span> <strong className="text-foreground">{m.incoterm}</strong></div>}
                                  {m.freightCost && <div className="text-muted-foreground flex justify-between"><span>Cost:</span> <strong className="text-foreground">{m.freightCost}€/t</strong></div>}
                                  {m.moq && <div className="text-muted-foreground flex justify-between"><span>Min Qty:</span> <strong className="text-foreground">{m.moq}t</strong></div>}
                                  {m.transitTime && <div className="text-muted-foreground flex justify-between"><span>Transit:</span> <strong className="text-foreground">{m.transitTime} wk</strong></div>}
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
              <h3 className="text-[15px] font-semibold mb-4 flex items-center gap-2"><Factory className="h-4 w-4 text-muted-foreground" /> {t("internals.contracts.details.general.title" as any)}</h3>
              <div className="grid grid-cols-2 md:grid-cols-6 gap-y-4 gap-x-6">
                <div><p className="text-[12px] text-muted-foreground">{t("internals.contracts.details.general.status" as any)}</p><Badge variant={contract.status === "active" ? "default" : "outline"} className="mt-1 uppercase text-[10px]">{t(`internals.contracts.status.${contract.status}` as any)}</Badge></div>
                <div><p className="text-[12px] text-muted-foreground">{t("internals.contracts.details.general.year" as any)}</p><p className="mt-1 font-medium">{contract.year}</p></div>
                
                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Calendar className="h-3 w-3" /> {t("internals.contracts.details.general.validity" as any)}</p>
                  {isEditingDetails ? (
                    <div className="flex items-center gap-1 mt-1">
                      <Input type="text" placeholder="DD/MM/YYYY" value={draftValidFrom} onChange={e => setDraftValidFrom(e.target.value)} className="h-7 w-24 text-[11px] px-2" />
                      <span className="text-muted-foreground">→</span>
                      <Input type="text" placeholder="DD/MM/YYYY" value={draftValidUntil} onChange={e => setDraftValidUntil(e.target.value)} className="h-7 w-24 text-[11px] px-2" />
                    </div>
                  ) : (
                    <p className="mt-1 font-medium text-[13px]">{contract.validFrom.includes("-") ? `${contract.validFrom.split("-")[2]}/${contract.validFrom.split("-")[1]}/${contract.validFrom.split("-")[0]}` : contract.validFrom} → {contract.validUntil.includes("-") ? `${contract.validUntil.split("-")[2]}/${contract.validUntil.split("-")[1]}/${contract.validUntil.split("-")[0]}` : contract.validUntil}</p>
                  )}
                </div>
                
                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> {t("internals.contracts.details.general.lead_time" as any)}</p>
                  {isEditingDetails ? (
                    <div className="flex items-center gap-1 mt-1">
                      <Input type="number" min="0" value={draftLeadTime} onChange={e => setDraftLeadTime(e.target.value)} className="h-7 w-16 text-[11px] px-2 text-right" />
                      <span className="text-[11px] text-muted-foreground">{t("internals.contracts.details.general.days" as any)}</span>
                    </div>
                  ) : (
                    <p className="mt-1 font-medium text-[13px]">{contract.productionTimeWeeks} {t("internals.contracts.details.general.weeks" as any) || "weeks"}</p>
                  )}
                </div>

                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1">
                    {t("internals.contracts.details.general.paymentTerms" as any) || "Payment Terms"}
                  </p>
                  {isEditingDetails ? (
                    <select
                      value={draftPaymentTerms}
                      onChange={e => setDraftPaymentTerms(e.target.value)}
                      className="w-full h-7 rounded border border-input bg-background px-2 text-[11px] font-normal focus:ring-1 focus:ring-primary/30 mt-1"
                    >
                      {PAYMENT_TERMS.map(pt => (
                        <option key={pt} value={pt}>
                          {pt === "Pending assignment" ? (lang === "en" ? "Pending assignment" : "Pendiente de asignación") : pt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    (contract.paymentTerms === "Pending assignment" || contract.paymentTerms === "Pending assignment") ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 mt-1">
                        <AlertTriangle className="h-3 w-3" /> {lang === "en" ? "Pending" : "Pendiente"}
                      </span>
                    ) : (
                      <p className="mt-1 font-medium text-[13px]">{contract.paymentTerms || "N/A"}</p>
                    )
                  )}
                </div>

                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Coins className="h-3 w-3" /> {t("internals.contracts.details.currencies.title" as any)}</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {[...new Set(((isEditingDetails ? draftCurrencies : contract.currencies) || []).map((c: any) => c.currency))].map((cur, i) => (
                      <Badge key={i} variant="secondary" className="px-2 py-0.5 text-[11px] font-medium bg-primary/10 text-primary border border-primary/20">{cur}</Badge>
                    ))}
                  </div>
                </div>

                <div className="col-span-2 md:col-span-6 pt-4 border-t border-muted/20">
                  <div className="bg-muted/10 p-3 rounded-lg border border-border">
                    <p className="text-[11px] text-muted-foreground mb-1.5">{t("internals.contracts.details.general.grades" as any)}</p>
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
                            <Badge key={g} variant="secondary" className="text-[10px] py-0.5">{g}<button onClick={() => setDraftSteelGrades(draftSteelGrades.filter((x: string) => x !== g))} className="ml-1 leading-none hover:text-danger">×</button></Badge>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {contract.towerModels?.map((g: string) => (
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
                  <h3 className="text-[15px] font-semibold flex items-center gap-2"><DollarSign className="h-4 w-4 text-muted-foreground" /> {t("internals.contracts.details.basePrices.title" as any)}</h3>
                  {isEditingDetails && (
                    <Button type="button" variant="outline" onClick={() => setDraftCurrencies([...draftCurrencies, { currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price" }])} className="h-7 text-[11px] px-3">
                      <Plus className="w-3 h-3 mr-1" /> Add Condition
                    </Button>
                  )}
                </div>
                <table className="w-full text-[13px]">
                  <thead className="bg-muted/40">
                    <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2 font-semibold">{t("internals.contracts.details.basePrices.type" as any)}</th>
                      <th className="px-4 py-2 font-semibold">{t("internals.contracts.details.basePrices.condition" as any)}</th>
                      <th className="px-4 py-2 font-semibold">{t("internals.contracts.details.basePrices.basePrice" as any)}</th>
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
                        const typeLabel = cur.type === "Base Price" ? t("internals.contracts.new.cond.base" as any) :
                                          cur.type === "Thickness" ? t("internals.contracts.new.cond.thickness" as any) :
                                          cur.type === "Weight" ? t("internals.contracts.new.cond.weight" as any) :
                                          cur.type === "Quality Grade" ? t("internals.contracts.new.cond.quality" as any) :
                                          cur.type === "Custom..." ? t("internals.contracts.new.cond.custom" as any) :
                                          cur.type || t("internals.contracts.new.cond.base" as any);
                        return (
                          <tr key={i}>
                            <td className="px-4 py-3"><Badge variant="outline" className="text-[10px] uppercase font-bold text-foreground">{typeLabel}</Badge></td>
                            <td className="px-4 py-3 font-medium uppercase text-[11px] tracking-wider text-muted-foreground">{cur.conditions}</td>
                            <td className="px-4 py-3 font-mono text-[13px] font-semibold">{cur.basePrice} {cur.currency}/t</td>
                          </tr>
                        );
                      })
                    )}
                    {((isEditingDetails ? draftCurrencies : contract.currencies) || []).length === 0 && (
                      <tr><td colSpan={isEditingDetails ? 4 : 3} className="p-4 text-center text-muted-foreground text-[12px]">{t("internals.contracts.details.basePrices.empty" as any)}</td></tr>
                    )}
                  </tbody>
                </table>
              </Card>

              {/* Surcharges */}
              <Card className="p-6 border-border shadow-[var(--shadow-sm)] h-full">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[15px] font-semibold flex items-center gap-2"><DollarSign className="h-4 w-4 text-muted-foreground" /> {t("internals.contracts.details.surcharges.title" as any)}</h3>
                  <AddSurchargeDialog onAdd={addSurcharge} availableCurrencies={(contract.currencies || []).map((c: any) => c.currency)} />
                </div>
                <table className="w-full text-[13px]">
                  <thead className="bg-muted/40"><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-2 font-semibold">{t("internals.contracts.details.surcharges.type" as any)}</th><th className="px-4 py-2 font-semibold">{t("internals.contracts.details.surcharges.description" as any)}</th>
                    <th className="px-4 py-2 font-semibold">{t("internals.contracts.details.surcharges.value" as any)}</th><th className="px-4 py-2 font-semibold">{t("internals.contracts.details.surcharges.index" as any)}</th>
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
                    {(contract.surcharges || []).length === 0 && <tr><td colSpan={5} className="p-4 text-center text-muted-foreground text-[12px]">{t("internals.contracts.details.surcharges.empty" as any)}</td></tr>}
                  </tbody>
                </table>
              </Card>
            </div>
            

            {/* Monthly quotas */}
            {(contract.monthlyQuotas || []).length > 0 && (() => {
              const quotasByYear = [...(contract.monthlyQuotas || [])]
                .sort((a, b) => a.month.localeCompare(b.month))
                .reduce((acc, q) => {
                  const year = q.month.match(/\d{4}/)?.[0] || "2026";
                  if (!acc[year]) acc[year] = [];
                  acc[year].push(q);
                  return acc;
                }, {} as Record<string, typeof contract.monthlyQuotas>);

              return (
                <Card className="p-6 border-border shadow-[var(--shadow-sm)] lg:col-span-2">
                  <h3 className="text-[15px] font-semibold mb-4 flex items-center gap-2"><BarChart3 className="h-4 w-4 text-muted-foreground" /> {t("internals.contracts.details.quotas.title" as any)}</h3>
                  
                  <Accordion type="multiple" defaultValue={Object.keys(quotasByYear)} className="w-full space-y-3">
                    {Object.entries(quotasByYear).sort(([a], [b]) => a.localeCompare(b)).map(([year, quotas]) => {
                      const yearConsumed = quotas.reduce((sum, q) => sum + q.consumed, 0);
                      const yearMax = quotas.reduce((sum, q) => sum + q.maxTonnage, 0);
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
                              {quotas.map(q => {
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
                </Card>
              );
            })()}
          </div>
        </TabsContent>

        {/* ===== TAB: Logistics Agreements & Tiers ===== */}
        <TabsContent value="logistics" className="mt-0">
          <div className="space-y-6">
            <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Truck className="h-5 w-5 text-primary" />
                    <h3 className="text-[17px] font-bold text-foreground">
                      Logistics Agreements Linked to {contract.supplierName}
                    </h3>
                  </div>
                  <p className="text-[12.5px] text-muted-foreground">
                    Independent forwarder contracts, Incoterms, delivery routing, and quantity-based volume discount brackets.
                  </p>
                </div>

                <NewLogisticsContractDialog
                  supplyContracts={[contract]}
                  onContractCreated={() => {}}
                />
              </div>

              {linkedLogistics.length > 0 ? (
                <div className="grid gap-4 mt-6">
                  {linkedLogistics.map(logContract => {
                    const isDirect = logContract.deliveryDestinationType === "direct_to_site";
                    return (
                      <div
                        key={logContract.id}
                        className="p-5 rounded-xl border border-border/70 bg-muted/10 space-y-4 hover:border-primary/40 transition-colors"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <Truck className={`h-4.5 w-4.5 ${isDirect ? "text-amber-600" : "text-primary"}`} />
                            <span className="font-mono font-bold text-[14px] text-foreground">{logContract.id}</span>
                            <span className="text-muted-foreground/40">•</span>
                            <span className="font-semibold text-[13px] text-foreground">{logContract.logisticsProvider}</span>
                            <Badge variant="outline" className="font-mono font-bold text-[11px] bg-background">
                              {logContract.incoterm}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-2">
                            {isDirect ? (
                              <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[11px] font-semibold gap-1">
                                <MapPin className="h-3 w-3" /> Direct to Site
                              </Badge>
                            ) : (
                              <Badge className="bg-primary/10 text-primary border-primary/20 text-[11px] font-semibold gap-1">
                                <Factory className="h-3 w-3" /> To Tower Manufacturer
                              </Badge>
                            )}
                            <Badge variant="secondary" className="text-[11px] uppercase font-mono">
                              {logContract.status}
                            </Badge>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[12.5px] bg-background p-3 rounded-lg border border-border/60">
                          <div>
                            <span className="text-muted-foreground block text-[11px] uppercase font-semibold">Destination Hub</span>
                            <span className="font-medium text-foreground">{logContract.destinationName}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block text-[11px] uppercase font-semibold">Origin & Route</span>
                            <span className="font-mono text-foreground font-semibold">
                              {logContract.originCountry || "DE"} → {logContract.destinationCountry || "EU"}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block text-[11px] uppercase font-semibold">Transit Time</span>
                            <span className="font-medium text-foreground">{logContract.transitTimeWeeks} weeks door-to-door</span>
                          </div>
                        </div>

                        {/* Volume Tiers */}
                        <div className="space-y-2">
                          <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                            <Layers className="h-3.5 w-3.5 text-success" /> Quantity Discount Brackets (€/set)
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {logContract.tiers.map((t, idx) => {
                              const rangeLabel = t.maxQuantity ? `${t.minQuantity}–${t.maxQuantity} sets` : `${t.minQuantity}+ sets`;
                              const isHighest = idx === logContract.tiers.length - 1 && logContract.tiers.length > 1;
                              return (
                                <div
                                  key={t.id}
                                  className={`p-3 rounded-lg border flex flex-col justify-between ${
                                    isHighest
                                      ? "bg-success/10 border-success/30 text-success"
                                      : "bg-background border-border/80 text-foreground"
                                  }`}
                                >
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-semibold text-muted-foreground">{rangeLabel}</span>
                                    {isHighest && <span className="font-bold text-[10px] text-success">MAX DISCOUNT</span>}
                                  </div>
                                  <p className="text-lg font-bold font-mono mt-1">
                                    {new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(t.costPerSet)}
                                  </p>
                                  {t.notes && <p className="text-[10.5px] text-muted-foreground mt-0.5 truncate">{t.notes}</p>}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {isDirect && (
                          <div className="text-[11.5px] text-amber-800 dark:text-amber-300 bg-amber-500/10 p-2.5 rounded-lg border border-amber-500/20 flex items-center gap-2">
                            <Info className="h-4 w-4 shrink-0" />
                            <span>
                              <strong>Direct to Site Route:</strong> Handles heavy turbine internals (Anchor Cages, Foundation Bolts, MV Cables).
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-12 text-center text-muted-foreground space-y-2">
                  <Truck className="h-8 w-8 mx-auto text-muted-foreground/40" />
                  <p className="text-[14px] font-medium">No dedicated logistics agreements linked to this contract yet.</p>
                  <p className="text-[12px] text-muted-foreground">
                    Click "+ New Logistics Contract" to negotiate specific route pricing and volume brackets.
                  </p>
                </div>
              )}
            </Card>
          </div>
        </TabsContent>

        {/* ===== TAB: Forecast ===== */}
        <TabsContent value="forecast" className="mt-0">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-[16px] font-semibold flex items-center gap-2"><TrendingUp className="h-5 w-5 text-primary" /> {t("internals.contracts.details.forecast.title" as any)} {t("internals.contracts.details.forecast.cumulative" as any)}</h3>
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
                        <Tooltip contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "var(--shadow-lg)", backgroundColor: "var(--color-card)", fontSize: "13px" }} itemStyle={{ fontWeight: 500 }} formatter={(value: number) => [`${fmt(value)}t`, t("internals.contracts.details.forecast.tons" as any)]} />
                        <ReferenceLine y={contract.targetVolumeKg} stroke="var(--color-danger)" strokeDasharray="4 4" label={{ value: `${t("internals.contracts.details.forecast.limit" as any)}: ${fmt(contract.targetVolumeKg)}t`, position: "insideTopLeft", fontSize: 12, fill: "var(--color-danger)", fontWeight: 600 }} />
                        <Area type="monotone" dataKey="cumulativeConsumed" stroke="var(--color-primary)" strokeWidth={3} fillOpacity={1} fill="url(#colorCons)" name={t("internals.contracts.details.forecast.real_consumption" as any)} />
                        <Area type="monotone" dataKey="predictedCumulative" stroke="var(--color-warning)" strokeWidth={3} strokeDasharray="6 4" fillOpacity={1} fill="url(#colorPred)" name={t("internals.contracts.details.forecast.projected_demand" as any)} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : <p className="text-center text-muted-foreground py-12">{t("internals.contracts.details.forecast.no_data" as any)}</p>}
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
                <h3 className="text-[14px] font-semibold mb-4">{t("internals.contracts.details.forecast.projection" as any)}</h3>
                <div className="space-y-4">
                  <div><p className="text-[12px] text-muted-foreground">{t("internals.contracts.details.forecast.final_demand" as any)}</p><p className={`text-xl font-bold ${finalPredictedVolume > contract.targetVolumeKg ? "text-danger" : ""}`}>{fmt(finalPredictedVolume)}<span className="text-sm font-normal text-muted-foreground"> / {fmt(contract.targetVolumeKg)} t</span></p></div>
                  <div><p className="text-[12px] text-muted-foreground">{t("internals.contracts.details.forecast.projected_balance" as any)}</p><p className="text-xl font-bold">{fmt(contract.targetVolumeKg - finalPredictedVolume)}<span className="text-sm font-normal text-muted-foreground"> t</span></p></div>
                  <div><p className="text-[12px] text-muted-foreground">{t("internals.contracts.details.forecast.depletion" as any)}</p><p className="text-xl font-bold">{depletionDate}</p></div>
                  <div className="pt-3 border-t border-border">
                    <p className="text-[12px] text-muted-foreground mb-1">{t("internals.contracts.details.forecast.end_date" as any)}</p>
                    <p className="font-medium text-[13px]">{contract.validUntil}</p>
                  </div>
                </div>
              </Card>

              <Card className={`p-5 border shadow-[var(--shadow-sm)] ${depletionBeforeEnd ? "border-danger/30 bg-danger/5" : (contract.targetVolumeKg - finalPredictedVolume) < 5000 ? "border-warning/30 bg-warning/5" : "border-success/30 bg-success/5"}`}>
                {depletionBeforeEnd ? (
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-danger mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-danger">{t("internals.contracts.details.forecast.alert.danger.title" as any)}</p><p className="text-[12px] text-muted-foreground mt-1">{String(t("internals.contracts.details.forecast.alert.danger.desc" as any)).replace("{date}", depletionDate)}</p></div>
                  </div>
                ) : (contract.targetVolumeKg - finalPredictedVolume) < 5000 ? (
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-warning mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-warning">{t("internals.contracts.details.forecast.alert.warning.title" as any)}</p><p className="text-[12px] text-muted-foreground mt-1">{String(t("internals.contracts.details.forecast.alert.warning.desc" as any)).replace("{tons}", fmt(contract.targetVolumeKg - finalPredictedVolume))}</p></div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <TrendingDown className="h-5 w-5 text-success mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-success">{t("internals.contracts.details.forecast.alert.success.title" as any)}</p><p className="text-[12px] text-muted-foreground mt-1">{t("internals.contracts.details.forecast.alert.success.desc" as any)}</p></div>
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
              <h3 className="text-[15px] font-semibold flex items-center gap-2"><History className="h-4 w-4 text-muted-foreground" /> {t("internals.contracts.details.history.title" as any)}</h3>
              
              <Dialog open={isAddNoteOpen} onOpenChange={setIsAddNoteOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 text-[12px]"><Plus className="h-3 w-3 mr-1" /> Añadir Nota</Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[425px]">
                  <DialogHeader>
                    <DialogTitle>Añadir Nuevo Evento</DialogTitle>
                    <DialogDescription>
                      Registra una nueva negociación, reunión o hito para este contrato.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="desc" className="text-[12px]">Descripción del hito</Label>
                      <Input id="desc" value={newNoteDesc} onChange={(e) => setNewNoteDesc(e.target.value)} placeholder="Ej. Revisión de precios Q4..." className="h-8 text-[13px]" />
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
                        await addContractNegotiation({ data: { contractId: contract.id, ...newNote } });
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
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium uppercase ${n.outcome === "approved" ? "bg-success/10 text-success" : n.outcome === "rejected" ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning"}`}>{n.outcome === "approved" ? t("internals.contracts.details.history.approved" as any) : n.outcome === "rejected" ? t("internals.contracts.details.history.rejected" as any) : t("internals.contracts.details.history.pending" as any)}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">{n.date} · {t("internals.contracts.details.general.year" as any)} {n.year}</p>
                  </div>
                </div>
              ))}
              {(contract.negotiationHistory || []).length === 0 && <p className="text-center text-muted-foreground">{t("internals.contracts.details.history.empty" as any)}</p>}
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}
