// @ts-nocheck
import { useState, useMemo, useEffect } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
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
import { cn } from "@/lib/utils";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  ArrowLeft, Edit, Factory, Calendar, Clock, DollarSign, Activity,
  Plus, Trash2, Globe2, TrendingUp, TrendingDown, AlertTriangle,
  FolderKanban, BarChart3, History, Coins, MapPin, CheckCircle,
  Search, Check, X, Layers, FileText,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { toast } from "sonner";
import { COUNTRY_NAMES, REGIONS, PROJECT_STATUS_LABELS, PROJECT_STATUS_COLORS, INCOTERMS } from "@/lib/constants";
import { getProjectsForContract, type Contract, type Project, type CurrencyOption, type MonthlyQuota, type TowerBatchSurcharges, NORDEX_TOWER_MODELS } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { AddSurchargeDialog } from "@/components/steel-add-surcharge-dialog";
import { getTowerManufacturers } from "@/functions/projects";

import { 
  getSteelContracts, 
  getSteelDemandProjects,
  updateContractBaseInfo,
  addContractSurcharge,
  removeContractSurcharge,
  addContractNegotiation,
  updateContractTowerBatchSurcharges,
  updateContractGeneralSurcharges,
  deleteSteelContract
} from "@/functions/steel-contracts";

export const Route = createFileRoute("/steel/contracts/$id")({
  loader: async () => {
    const { projects, contracts } = await getSteelDemandProjects();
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
  "Tower Model",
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
  "LC 120 days from B/L date",
  "Advance Payment",
  "LC at sight",
  "Custom..."
];

// AddSurchargeDialog imported from @/components/steel-add-surcharge-dialog


// ============================================================
// Main Component
// ============================================================
function ContractDetail() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const router = useRouter();
  const { id } = Route.useParams();
  const { contracts, projects, manufacturers: loaderManufacturers } = Route.useLoaderData();
  const baseContract = contracts.find((c: any) => c.id === id);
  const [contract, setContract] = useState(baseContract);

  useEffect(() => {
    if (baseContract) {
      setContract(baseContract);
    }
  }, [baseContract]);
  const contractCurrency = contract?.primaryCurrency || contract?.currencies?.[0]?.currency || "EUR";
  const [currentTab, setCurrentTab] = useState("projects");

  const handleDeleteContract = async () => {
    if (!contract) return;
    const name = contract.contractName || contract.id;
    const confirmMsg = lang === "es"
      ? `¿Estás seguro de que deseas eliminar permanentemente el contrato "${name}"? Esta acción no se puede deshacer.`
      : `Are you sure you want to permanently delete contract "${name}"? This action cannot be undone.`;
    if (!window.confirm(confirmMsg)) return;

    const toastId = toast.loading(lang === "es" ? "Eliminando contrato..." : "Deleting contract...");
    try {
      await deleteSteelContract({ data: { id: contract.id } });
      await router.invalidate();
      toast.success(lang === "es" ? "Contrato eliminado correctamente" : "Contract deleted successfully", { id: toastId });
      navigate({ to: "/steel/contracts" });
    } catch (err: any) {
      console.error("Error deleting contract:", err);
      toast.error((lang === "es" ? "Error al eliminar el contrato: " : "Error deleting contract: ") + (err?.message || "Error"), { id: toastId });
    }
  };
  
  // Master Schedule Full Towers extraction
  const availableFullTowers = useMemo(() => {
    const fromProjects = (projects || []).flatMap((p: any) => [
      p.towerType,
      ...(p.towers || []).map((t: any) => t.model)
    ]).filter(Boolean);

    const fallbackFullTowers = [
      "N163/5.X - 118m - TS118",
      "N163/5.X - 164m - TS164",
      "N163/6.X - 118m - TS118",
      "N163/6.X - 164m - TS164",
      "N149/5.X - 105m - TS105",
      "N149/5.X - 125m - TS125",
      "N149/5.X - 164m - TS164",
      "N149/4.0-4.5 - 105m - TS105",
      "N149/4.0-4.5 - 125m - TS125",
      "N155/4800 - 120m - TS120",
      "N155/5.X - 120m - TS120",
      "N175/6.X - 112m - TS112",
      "N175/6.X - 179m - TS179",
      "N133/4800 - 110m - TS110",
      "N131/3900 - 106m - TS106",
      "N131/3600 - 106m - TS106",
      "N117/3600 - 106m - TS106",
      "N117/3000 - 91m - TS91",
      "N80/2500 - 80m - TS80",
    ];

    const combined = Array.from(new Set([...fromProjects, ...fallbackFullTowers]));
    return combined.filter((t: string) => t && t !== "Generic" && t !== "-").sort();
  }, [projects]);
  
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
  const [draftCountry, setDraftCountry] = useState(contract?.supplierCountry ? COUNTRY_NAMES[contract.supplierCountry] || contract.supplierCountry : "");
  const [draftVolume, setDraftVolume] = useState(String(contract?.targetVolumeT || ""));
  const [draftAllowedMfrs, setDraftAllowedMfrs] = useState<Record<string, any[]>>({});

  // Details Draft
  const [draftContractName, setDraftContractName] = useState(contract?.contractName || "");
  const [draftYear, setDraftYear] = useState(String(contract?.year || new Date().getFullYear()));
  const [draftValidFrom, setDraftValidFrom] = useState(contract?.validFrom || "");
  const [draftValidUntil, setDraftValidUntil] = useState(contract?.validUntil || "");
  const [draftLeadTime, setDraftLeadTime] = useState(String(contract?.productionTimeWeeks || 25));
  const [draftMinThick, setDraftMinThick] = useState(String(contract?.plateConditions?.minThickness || 0));
  const [draftMaxThick, setDraftMaxThick] = useState(String(contract?.plateConditions?.maxThickness || 0));
  const [draftMaxWidth, setDraftMaxWidth] = useState(String(contract?.plateConditions?.maxWidth || 0));
  const [draftMaxLength, setDraftMaxLength] = useState(String(contract?.plateConditions?.maxLength || 0));
  const [draftMaxWeight, setDraftMaxWeight] = useState(String(contract?.plateConditions?.maxWeight || 0));
  const [draftSteelGrades, setDraftSteelGrades] = useState<string[]>(contract?.plateConditions?.steelGrades || []);
  const [draftCurrencies, setDraftCurrencies] = useState<any[]>(contract?.currencies || []);
  const [draftQuotas, setDraftQuotas] = useState<any[]>(contract?.monthlyQuotas || []);
  const [newGradeInput, setNewGradeInput] = useState("");
  const [draftStatus, setDraftStatus] = useState(contract?.status || "active");
  const [draftSurcharges, setDraftSurcharges] = useState<any[]>(contract?.surcharges || []);
  const [draftBatchSurcharges, setDraftBatchSurcharges] = useState<TowerBatchSurcharges>(
    contract?.towerBatchSurcharges || {
      tower1: 80,
      tower2: 50,
      tower3: 30,
      tower4: 15,
      towerOver4: 0,
    }
  );
  const [isSavingBatchQuick, setIsSavingBatchQuick] = useState(false);

  const saveBatchSurchargesQuick = async () => {
    if (!contract) return;
    try {
      setIsSavingBatchQuick(true);
      await updateContractTowerBatchSurcharges({
        data: {
          contractId: contract.id,
          towerBatchSurcharges: draftBatchSurcharges,
          currency: contractCurrency
        }
      });
      setContract({ ...contract, towerBatchSurcharges: draftBatchSurcharges });
      toast.success(lang === "es" ? "Recargos por lote de torres guardados con éxito" : "Tower batch surcharges saved successfully");
    } catch (e: any) {
      toast.error(e?.message || "Error updating surcharges");
    } finally {
      setIsSavingBatchQuick(false);
    }
  };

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
    setDraftVolume(String(contract.targetVolumeT));
    const mmap: Record<string, any[]> = {};
    (contract.allowedManufacturers || []).forEach((am: any) => {
      const region = am.region || "Global";
      if (!mmap[region]) mmap[region] = [];
      mmap[region].push({ 
        ...am, 
        incoterm: am.incoterm || contract.incoterm || "DAP",
        paymentTerms: am.paymentTerms || "",
        freightCost: am.freightCost !== undefined && am.freightCost !== null ? am.freightCost : "",
        moq: am.moq !== undefined && am.moq !== null ? am.moq : (am.moqT !== undefined && am.moqT !== null ? am.moqT : ""),
        transitTime: am.transitTime !== undefined && am.transitTime !== null ? am.transitTime : (am.transitTimeWeeks !== undefined && am.transitTimeWeeks !== null ? am.transitTimeWeeks : ""),
      });
    });
    setDraftAllowedMfrs(mmap);
    setIsEditingProjects(true);
  };

  const saveProjects = async () => {
    if (!contract) return;
    const updatedAllowedMfrs = Object.entries(draftAllowedMfrs).flatMap(([region, mfrs]) => 
      mfrs.map((am: any) => ({
        ...am,
        region,
        freightCost: (am.freightCost !== undefined && am.freightCost !== null && am.freightCost !== "") ? Math.max(0, Number(am.freightCost)) : null,
        moq: (am.moq !== undefined && am.moq !== null && am.moq !== "") ? Math.max(0, Number(am.moq)) : null,
        moqT: (am.moq !== undefined && am.moq !== null && am.moq !== "") ? Math.max(0, Number(am.moq)) : null,
        transitTime: (am.transitTime !== undefined && am.transitTime !== null && am.transitTime !== "") ? Math.max(0, Number(am.transitTime)) : null,
        transitTimeWeeks: (am.transitTime !== undefined && am.transitTime !== null && am.transitTime !== "") ? Math.max(0, Number(am.transitTime)) : null,
        paymentTerms: am.paymentTerms || null,
        incoterm: am.incoterm || null,
      }))
    );

    const updatedContract = {
      ...contract,
      supplierName: draftSupplier,
      supplierCountry: draftCountry || "XX",
      targetVolumeT: parseInt(draftVolume) || 50000,
      allowedManufacturers: updatedAllowedMfrs
    };
    setContract(updatedContract);
    await updateContractBaseInfo({ data: updatedContract });
    await router.invalidate();
    setIsEditingProjects(false);
    toast.success("Contract manufacturer details saved successfully");
  };

  const handleAddGrade = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && newGradeInput.trim()) {
      e.preventDefault();
      const grade = newGradeInput.trim().toUpperCase();
      if (!draftSteelGrades.includes(grade)) {
        setDraftSteelGrades([...draftSteelGrades, grade]);
      }
      setNewGradeInput("");
    }
  };

  const commitNewGrade = () => {
    if (newGradeInput.trim()) {
      const grade = newGradeInput.trim().toUpperCase();
      if (!draftSteelGrades.includes(grade)) {
        setDraftSteelGrades(prev => [...prev, grade]);
      }
      setNewGradeInput("");
    }
  };

  const toggleSteelGrade = (grade: string) => {
    setDraftSteelGrades(prev => prev.filter(g => g !== grade));
  };

  const startEditingDetails = () => {
    if (!contract) return;
    setDraftContractName(contract.contractName || contract.id);
    setDraftYear(String(contract.year || new Date().getFullYear()));
    setDraftValidFrom(contract.validFrom.includes("-") ? `${contract.validFrom.split("-")[2]}/${contract.validFrom.split("-")[1]}/${contract.validFrom.split("-")[0]}` : contract.validFrom);
    setDraftValidUntil(contract.validUntil.includes("-") ? `${contract.validUntil.split("-")[2]}/${contract.validUntil.split("-")[1]}/${contract.validUntil.split("-")[0]}` : contract.validUntil);
    setDraftLeadTime(String(contract.productionTimeWeeks));
    setDraftMinThick(String(contract.plateConditions.minThickness || 0));
    setDraftMaxThick(String(contract.plateConditions.maxThickness || 0));
    setDraftMaxWidth(String(contract.plateConditions.maxWidth || 0));
    setDraftMaxLength(String(contract.plateConditions.maxLength || 0));
    setDraftMaxWeight(String(contract.plateConditions.maxWeight || 0));
    setDraftSteelGrades(contract.plateConditions?.steelGrades ? [...contract.plateConditions.steelGrades] : []);
    setDraftCurrencies(contract.currencies || []);
    setDraftQuotas(contract.monthlyQuotas || []);
    setDraftSurcharges(contract.surcharges ? JSON.parse(JSON.stringify(contract.surcharges)) : []);
    setDraftBatchSurcharges(contract.towerBatchSurcharges || {
      tower1: 80,
      tower2: 50,
      tower3: 30,
      tower4: 15,
      towerOver4: 0,
    });
    setDraftStatus(contract.status || "active");
    setNewGradeInput("");
    setIsEditingDetails(true);
  };

  const saveDetails = async () => {
    if (!contract) return;

    // Auto-commit any pending grade input before saving
    let effectiveGrades = [...draftSteelGrades];
    if (newGradeInput.trim()) {
      const pieces = newGradeInput.trim().split(/[,;\s]+/).map(p => p.trim().toUpperCase()).filter(Boolean);
      for (const p of pieces) {
        if (!effectiveGrades.includes(p)) effectiveGrades.push(p);
      }
      setDraftSteelGrades(effectiveGrades);
      setNewGradeInput("");
    }

    const updatedContract = {
      ...contract,
      contractName: draftContractName.trim() || contract.contractName,
      year: Number(draftYear) || contract.year,
      status: draftStatus || contract.status,
      productionTimeWeeks: Number(draftLeadTime) || 25,
      validFrom: formatForSave(draftValidFrom) || contract.validFrom,
      validUntil: formatForSave(draftValidUntil) || contract.validUntil,
      towerBatchSurcharges: draftBatchSurcharges,
      plateConditions: {
        ...contract.plateConditions,
        minThickness: parseInt(draftMinThick) || 0,
        maxThickness: parseInt(draftMaxThick) || 0,
        maxWidth: parseInt(draftMaxWidth) || 0,
        maxLength: parseInt(draftMaxLength) || 0,
        maxWeight: parseInt(draftMaxWeight) || 0,
        steelGrades: effectiveGrades,
      },
      currencies: draftCurrencies.map(c => ({
        currency: c.currency,
        basePrice: parseFloat(c.basePrice) || 0,
        conditions: c.conditions || "Base price",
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
    setContract(updatedContract);
    const { allowedManufacturers, ...detailsToUpdate } = updatedContract;
    try {
      await Promise.all([
        updateContractBaseInfo({ data: detailsToUpdate }),
        updateContractTowerBatchSurcharges({
          data: {
            contractId: contract.id,
            towerBatchSurcharges: draftBatchSurcharges,
            currency: contractCurrency
          }
        })
      ]);
      await router.invalidate();
      setIsEditingDetails(false);
      toast.success(lang === "es" ? "Detalles del contrato guardados con éxito" : "Contract details saved successfully");
    } catch (err: any) {
      console.error("Error saving contract details:", err);
      toast.error((lang === "es" ? "Error al guardar los detalles: " : "Error saving details: ") + (err?.message || "Error"));
    }
  };

  if (!contract) return <div className="p-8 text-center text-muted-foreground">{t("steel.contracts.details.not_found")}</div>;

  const PROJECT_COLORS = ['var(--color-primary)', 'var(--color-success)', 'var(--color-warning)', 'var(--color-info)', '#8C52FF', '#F25C05'];
  const assignedProjects = getProjectsForContract(contract.id, projects as unknown as Project[]);

  const currentMonth = new Date().toISOString().slice(0, 7);
  
  let dynamicConsumed = 0;
  let predictedFutureVolume = 0;

  assignedProjects.forEach(p => {
    const assignment = p.contractAssignments.find(a => a.contractId === contract.id);
    if (!assignment) return;
    
    const projectMonth = p.exworksSchedule[0]?.month || "9999-99";
    
    if (projectMonth <= currentMonth) {
      dynamicConsumed += assignment.tonnageAssigned;
    } else {
      predictedFutureVolume += assignment.tonnageAssigned;
    }
  });

  const totalConsumed = contract.consumedVolumeT + dynamicConsumed;
  const totalExpectedVolume = totalConsumed + predictedFutureVolume;

  const percentageUsed = Math.min((totalExpectedVolume / contract.targetVolumeT) * 100, 100);
  const remaining = contract.targetVolumeT - totalExpectedVolume;

  const contractEnd = new Date(contract.validUntil);

  // Manufacturers in use (from assigned projects)
  const manufacturersInUse = useMemo(() => {
    const map = new Map<string, Set<string>>();
    assignedProjects.forEach(p => {
      const tm = [p.supplier1Name, p.supplier2Name].filter(x => x && x !== "-");
      tm.forEach(m => {
        if (!map.has("Global")) map.set("Global", new Set());
        if (m) map.get("Global")!.add(m);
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
      
      const assignment = p.contractAssignments.find(a => a.contractId === contract.id);
      if (!assignment || !p.exworksSchedule || p.steelRequiredT === 0) return;
      
      const contractShare = assignment.tonnageAssigned / p.steelRequiredT;
      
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
    
    const monthMap: Record<string, string> = lang === "es" ? {
      "01": "Ene", "02": "Feb", "03": "Mar", "04": "Abr",
      "05": "May", "06": "Jun", "07": "Jul", "08": "Ago",
      "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dic"
    } : {
      "01": "Jan", "02": "Feb", "03": "Mar", "04": "Apr",
      "05": "May", "06": "Jun", "07": "Jul", "08": "Aug",
      "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dec"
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
  
  const estimatedDepletionPoint = chartData.find(d => (d.predictedCumulative || d.cumulativeConsumed || 0) >= contract.targetVolumeT);
  const depletionDate = estimatedDepletionPoint ? estimatedDepletionPoint.fullMonth : t("steel.contracts.details.forecast.no_depletion");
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
      title={contract.contractName || contract.supplierName}
      subtitle={`${contract.supplierName} · ${COUNTRY_NAMES[contract.supplierCountry] || contract.supplierCountry}`}
      actions={
        <div className="flex gap-2">
          <Link to="/steel/contracts"><Button variant="outline" className="h-9 gap-1.5 text-[13px]"><ArrowLeft className="h-4 w-4" /> {t("steel.contracts.details.back")}</Button></Link>
          {currentTab === "projects" && (
            isEditingProjects ? (
              <>
                <Button variant="outline" className="h-9 px-4" onClick={() => setIsEditingProjects(false)}>{t("steel.contracts.details.dialog.cancel") || "Cancel"}</Button>
                <Button className="h-9 px-4 bg-success" onClick={saveProjects}>{t("steel.contracts.details.dialog.save") || "Save"}</Button>
              </>
            ) : (
              <Button className="h-9 gap-1.5 bg-primary" onClick={startEditingProjects}><Edit className="w-4 h-4" /> Edit</Button>
            )
          )}
          {currentTab === "details" && (
            isEditingDetails ? (
              <>
                <Button variant="outline" className="h-9 px-4" onClick={() => setIsEditingDetails(false)}>{t("steel.contracts.details.dialog.cancel") || "Cancel"}</Button>
                <Button className="h-9 px-4 bg-success" onClick={saveDetails}>{t("steel.contracts.details.dialog.save") || "Save"}</Button>
              </>
            ) : (
              <Button className="h-9 gap-1.5 bg-primary" onClick={startEditingDetails}><Edit className="w-4 h-4" /> Edit</Button>
            )
          )}
          <Button 
            variant="outline" 
            onClick={handleDeleteContract} 
            className="h-9 gap-1.5 text-[13px] border-danger/40 text-danger hover:bg-danger/10 hover:border-danger/60 transition-colors" 
            title={lang === "es" ? "Eliminar Contrato" : "Delete Contract"}
          >
            <Trash2 className="h-4 w-4 text-danger" /> 
            {lang === "es" ? "Eliminar" : "Delete"}
          </Button>
        </div>
      }
    >
      <Tabs value={currentTab} onValueChange={setCurrentTab} className="w-full">
        <TabsList className="mb-6 bg-muted/20 p-1.5 rounded-xl">
          <TabsTrigger value="projects" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><FolderKanban className="h-3.5 w-3.5" /> {t("steel.contracts.details.tab.projects")}</TabsTrigger>
          <TabsTrigger value="details" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><Factory className="h-3.5 w-3.5" /> {t("steel.contracts.details.tab.details")}</TabsTrigger>
          <TabsTrigger value="forecast" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><BarChart3 className="h-3.5 w-3.5" /> {t("steel.contracts.details.tab.forecast")}</TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><History className="h-3.5 w-3.5" /> {t("steel.contracts.details.tab.history")}</TabsTrigger>
        </TabsList>

        {/* ===== TAB: Assigned Projects ===== */}
        <TabsContent value="projects" className="mt-0">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card className="p-0 border-0 rounded-2xl shadow-[var(--shadow-card)] bg-white overflow-hidden">
                <div className="px-6 py-5 border-b border-muted/30">
                  <h3 className="text-[16px] font-semibold flex items-center gap-2">
                    <FolderKanban className="h-4.5 w-4.5 text-primary" /> {t("steel.contracts.details.projects.title")}
                  </h3>
                  <p className="text-[13px] text-muted-foreground mt-1">{t("steel.contracts.details.projects.subtitle")}</p>
                </div>
                
                {/* Visualización: Desglose de Proyectos Asignados */}
                <div className="px-6 py-6 border-b border-muted/20 bg-muted/5">
                  <p className="text-[12px] font-semibold text-muted-foreground mb-3 uppercase tracking-wider">{t("steel.contracts.details.projects.breakdown")}</p>
                  <div className="h-8 w-full bg-muted/30 rounded-full flex overflow-hidden shadow-inner relative">
                    {assignedProjects.map((p, idx) => {
                      const assignment = p.contractAssignments.find(a => a.contractId === contract.id);
                      const tonnage = assignment?.tonnageAssigned || 0;
                      const pct = (tonnage / contract.targetVolumeT) * 100;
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
                       const assignment = p.contractAssignments.find(a => a.contractId === contract.id);
                       return (assignment?.tonnageAssigned || 0) > 0;
                    }).map((p, idx) => {
                      const assignment = p.contractAssignments.find(a => a.contractId === contract.id);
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
                        <th className="px-6 py-4 font-semibold">{t("steel.contracts.details.projects.table.project")}</th>
                        <th className="px-4 py-4 font-semibold">{t("steel.contracts.details.projects.table.status")}</th>
                        <th className="px-4 py-4 font-semibold">{t("steel.contracts.details.projects.table.country")}</th>
                        <th className="px-4 py-4 font-semibold text-right">{t("steel.contracts.details.projects.table.tons")}</th>
                        <th className="px-4 py-4 font-semibold text-right">{t("steel.contracts.details.projects.table.pct")}</th>
                        <th className="px-6 py-4 font-semibold">{t("steel.contracts.details.projects.table.consumption")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-muted/20">
                      {assignedProjects.map(p => {
                        const assignment = p.contractAssignments.find(a => a.contractId === contract.id);
                        const tonnage = assignment?.tonnageAssigned || 0;
                        const pct = (tonnage / contract.targetVolumeT) * 100;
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
                        <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">{t("steel.contracts.details.projects.table_empty")}</td></tr>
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
                <h3 className="text-[15px] font-semibold mb-5 flex items-center gap-2"><Activity className="h-4.5 w-4.5 text-primary" /> {t("steel.contracts.details.balance.title")}</h3>
                <div className="space-y-4">
                  <div className="flex justify-between text-[13px]"><span className="text-muted-foreground font-medium">{t("steel.contracts.details.balance.consumed")}</span><span className="font-semibold">{fmt(totalConsumed)} tons</span></div>
                  <div className="flex justify-between text-[13px]"><span className="text-muted-foreground font-medium">Forecast (Master Schedule)</span><span className="font-semibold text-primary">{fmt(predictedFutureVolume)} tons</span></div>
                  <div className="flex justify-between text-[13px] items-center">
                    <span className="text-muted-foreground font-medium">{t("steel.contracts.details.balance.target")}</span>
                    {isEditingProjects ? (
                      <div className="flex items-center gap-1">
                        <Input type="number" min="0" value={draftVolume} onChange={e => setDraftVolume(e.target.value)} className="h-7 text-[12px] w-20 text-right px-2" />
                        <span className="text-muted-foreground font-medium">tons</span>
                      </div>
                    ) : (
                      <span className="font-semibold">{fmt(contract.targetVolumeT)} tons</span>
                    )}
                  </div>
                  <div className="h-2.5 w-full bg-muted/40 overflow-hidden rounded-full shadow-inner">
                    <div className={`h-full rounded-full transition-all ${percentageUsed > 90 ? "bg-gradient-to-r from-danger to-danger/80" : percentageUsed > 75 ? "bg-gradient-to-r from-warning to-warning/80" : "bg-gradient-to-r from-primary to-primary-light"}`} style={{ width: `${percentageUsed}%` }} />
                  </div>
                  <p className="text-[12px] text-right text-muted-foreground font-medium">{percentageUsed.toFixed(1)}{t("steel.contracts.details.balance.pct_used")}</p>
                  <div className="pt-4 border-t border-muted/30">
                    <p className="text-[13px] text-muted-foreground font-medium">{t("steel.contracts.details.balance.available")}</p>
                    <p className={`text-3xl font-light mt-1 ${percentageUsed > 90 ? "text-danger" : "text-success"}`}>{fmt(remaining)}<span className="text-sm font-normal ml-1.5">tons</span></p>
                  </div>
                </div>
              </Card>

              {/* Manufacturers in use */}
              <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white flex flex-col">
                <h3 className="text-[15px] font-semibold mb-4 flex items-center gap-2"><Factory className="h-4.5 w-4.5 text-primary" /> {t("steel.contracts.details.destinationMfrs") || "Destination Manufacturers"}</h3>
                
                <div className="flex-1">
                  <h4 className="text-[11px] font-semibold text-muted-foreground mb-3 uppercase tracking-wider">{t("steel.contracts.details.regions.in_use")}</h4>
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
                  )) : <p className="text-[13px] text-muted-foreground italic">{t("steel.contracts.details.projects.empty")}</p>}
                </div>

                <div className="mt-4 pt-4 border-t border-muted/30 bg-primary/5 -mx-6 -mb-6 p-6 rounded-b-2xl">
                  <h4 className="text-[11px] font-semibold text-primary mb-3 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle className="h-3.5 w-3.5" /> {t("steel.contracts.details.regions.allowed")}
                  </h4>
                  
                  {isEditingProjects ? (
                    <div className="space-y-4">
                      <select onChange={e => { 
                        const val = e.target.value;
                        if (!val || draftAllowedMfrs[val]) return;
                        setDraftAllowedMfrs(prev => ({ ...prev, [val]: [] }));
                        e.target.value = ""; 
                      }} className="w-full h-9 rounded-md border border-border bg-white px-3 text-[12px] text-muted-foreground shadow-sm">
                        <option value="">{t("steel.contracts.new.addRegion")}</option>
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
                              setDraftAllowedMfrs(prev => ({ 
                                ...prev, 
                                [r]: [...prev[r], { 
                                  manufacturerId: val, 
                                  incoterm: contract.incoterm || "DAP",
                                  paymentTerms: "",
                                  freightCost: "",
                                  moq: "",
                                  transitTime: ""
                                }] 
                              }));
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
                                  <div key={am.manufacturerId} className="flex flex-col p-3 rounded-xl bg-white border border-border shadow-xs">
                                      <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-border/50">
                                        <span className="text-[12px] font-semibold text-foreground">{tm ? tm.name : am.manufacturerId}</span>
                                        <button onClick={() => {
                                          setDraftAllowedMfrs(prev => ({ ...prev, [r]: prev[r].filter(x => x.manufacturerId !== am.manufacturerId) }));
                                        }} className="text-[11px] text-danger hover:underline font-medium">Delete</button>
                                      </div>
                                      <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                                        {/* Cost */}
                                        <div className="flex flex-col gap-1">
                                          <label className="text-[10.5px] font-medium text-muted-foreground">Cost (€/t)</label>
                                          <input
                                            type="number"
                                            min={0}
                                            placeholder="0"
                                            value={am.freightCost ?? ""}
                                            onKeyDown={e => {
                                              if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                                            }}
                                            onChange={e => {
                                              const raw = e.target.value;
                                              const v = raw !== "" ? Math.max(0, Number(raw)) : "";
                                              setDraftAllowedMfrs(prev => {
                                                const newMfrs = [...prev[r]];
                                                newMfrs[amIndex] = { ...newMfrs[amIndex], freightCost: v };
                                                return { ...prev, [r]: newMfrs };
                                              });
                                            }}
                                            className="h-7.5 w-full px-2 rounded-md border border-border text-[11px] bg-background focus:outline-none focus:ring-1 focus:ring-primary/40"
                                          />
                                        </div>

                                        {/* MOQ */}
                                        <div className="flex flex-col gap-1">
                                          <label className="text-[10.5px] font-medium text-muted-foreground">MOQ (tons)</label>
                                          <input
                                            type="number"
                                            min={0}
                                            placeholder="0"
                                            value={am.moq ?? ""}
                                            onKeyDown={e => {
                                              if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                                            }}
                                            onChange={e => {
                                              const raw = e.target.value;
                                              const v = raw !== "" ? Math.max(0, Number(raw)) : "";
                                              setDraftAllowedMfrs(prev => {
                                                const newMfrs = [...prev[r]];
                                                newMfrs[amIndex] = { ...newMfrs[amIndex], moq: v, moqT: v };
                                                return { ...prev, [r]: newMfrs };
                                              });
                                            }}
                                            className="h-7.5 w-full px-2 rounded-md border border-border text-[11px] bg-background focus:outline-none focus:ring-1 focus:ring-primary/40"
                                          />
                                        </div>

                                        {/* Transit */}
                                        <div className="flex flex-col gap-1">
                                          <label className="text-[10.5px] font-medium text-muted-foreground">Transit (weeks)</label>
                                          <input
                                            type="number"
                                            min={0}
                                            placeholder="0"
                                            value={am.transitTime ?? ""}
                                            onKeyDown={e => {
                                              if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                                            }}
                                            onChange={e => {
                                              const raw = e.target.value;
                                              const v = raw !== "" ? Math.max(0, Number(raw)) : "";
                                              setDraftAllowedMfrs(prev => {
                                                const newMfrs = [...prev[r]];
                                                newMfrs[amIndex] = { ...newMfrs[amIndex], transitTime: v, transitTimeWeeks: v };
                                                return { ...prev, [r]: newMfrs };
                                              });
                                            }}
                                            className="h-7.5 w-full px-2 rounded-md border border-border text-[11px] bg-background focus:outline-none focus:ring-1 focus:ring-primary/40"
                                          />
                                        </div>

                                        {/* Incoterm */}
                                        <div className="flex flex-col gap-1">
                                          <label className="text-[10.5px] font-medium text-muted-foreground">Incoterm</label>
                                          <select
                                            value={am.incoterm || ""}
                                            onChange={e => {
                                              const v = e.target.value;
                                              setDraftAllowedMfrs(prev => {
                                                const newMfrs = [...prev[r]];
                                                newMfrs[amIndex] = { ...newMfrs[amIndex], incoterm: v };
                                                return { ...prev, [r]: newMfrs };
                                              });
                                            }}
                                            className="h-7.5 w-full rounded-md border border-border text-[11px] px-2 bg-background font-medium focus:outline-none focus:ring-1 focus:ring-primary/40"
                                          >
                                            <option value="">Select...</option>
                                            {am.incoterm && !INCOTERMS.includes(am.incoterm) && (
                                              <option value={am.incoterm}>{am.incoterm}</option>
                                            )}
                                            {INCOTERMS.map(inc => (
                                              <option key={inc} value={inc}>{inc}</option>
                                            ))}
                                          </select>
                                        </div>

                                        {/* Payment Terms */}
                                        <div className="flex flex-col gap-1 col-span-2 pt-0.5">
                                          <label className="text-[10.5px] font-medium text-muted-foreground">Payment Terms</label>
                                          <select
                                            value={am.paymentTerms || ""}
                                            onChange={e => {
                                              const v = e.target.value;
                                              setDraftAllowedMfrs(prev => {
                                                const newMfrs = [...prev[r]];
                                                newMfrs[amIndex] = { ...newMfrs[amIndex], paymentTerms: v };
                                                return { ...prev, [r]: newMfrs };
                                              });
                                            }}
                                            className="h-7.5 w-full rounded-md border border-border text-[11px] px-2 bg-background font-medium focus:outline-none focus:ring-1 focus:ring-primary/40"
                                          >
                                            <option value="">Select Payment Terms...</option>
                                            {am.paymentTerms && !PAYMENT_TERMS.includes(am.paymentTerms) && (
                                              <option value={am.paymentTerms}>{am.paymentTerms}</option>
                                            )}
                                            {PAYMENT_TERMS.map(pt => (
                                              <option key={pt} value={pt}>{pt}</option>
                                            ))}
                                          </select>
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
                            {mfrs.map((m: any) => {
                              const tm = loaderManufacturers?.find((x: any) => x.id === m.manufacturerId);
                              return (
                                <div key={m.manufacturerId} className="p-2.5 rounded-lg border border-primary/20 bg-white shadow-sm">
                                  <span className="font-semibold text-[12px] text-primary-dark">{tm ? tm.name : m.manufacturerId}</span>
                                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 mt-2 text-[11px]">
                                    <div className="text-muted-foreground flex items-center gap-1.5">
                                      <span>Incoterm:</span> <strong className="text-foreground font-semibold">{m.incoterm || "—"}</strong>
                                    </div>
                                    <div className="text-muted-foreground flex items-center gap-1.5">
                                      <span>Cost:</span> <strong className="text-foreground font-semibold">{(m.freightCost !== undefined && m.freightCost !== null && m.freightCost !== "") ? `${m.freightCost}€/t` : "—"}</strong>
                                    </div>
                                    <div className="text-muted-foreground flex items-center gap-1.5">
                                      <span>MOQ:</span> <strong className="text-foreground font-semibold">{(m.moq !== undefined && m.moq !== null && m.moq !== "") ? `${m.moq} tons` : (m.moqT !== undefined && m.moqT !== null && m.moqT !== "") ? `${m.moqT} tons` : "—"}</strong>
                                    </div>
                                    <div className="text-muted-foreground flex items-center gap-1.5">
                                      <span>Transit:</span> <strong className="text-foreground font-semibold">{(m.transitTime || m.transitTimeWeeks) ? `${m.transitTime || m.transitTimeWeeks} weeks` : "—"}</strong>
                                    </div>
                                    <div className="text-muted-foreground flex items-center gap-1.5 col-span-2 pt-1.5 border-t border-border/40">
                                      <span>Payment Terms:</span> <strong className="text-foreground font-semibold">{m.paymentTerms || "—"}</strong>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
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

            {/* Split Details Layout: Contract Terms & Plate Specs */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              {/* Card 1: Contract Terms */}
              <Card className="p-6 border-border shadow-[var(--shadow-sm)] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4 pb-2 border-b border-border/50">
                    <h3 className="text-[15px] font-semibold flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      {lang === "es" ? "Condiciones del Contrato" : "Contract Terms"}
                    </h3>
                    {!isEditingDetails && (
                      <Badge variant={contract.status === "active" ? "default" : "outline"} className="uppercase text-[10px] font-bold tracking-wide">
                        {t(`steel.contracts.status.${contract.status}` as never)}
                      </Badge>
                    )}
                  </div>

                  <div className="space-y-3.5 text-[12px]">
                    {/* Contract Name (editable in Edit mode) */}
                    {isEditingDetails && (
                      <div className="pb-3 border-b border-border/40">
                        <p className="text-[11px] font-medium text-muted-foreground mb-1">
                          {lang === "es" ? "Nombre del Contrato" : "Contract Name"}
                        </p>
                        <Input
                          type="text"
                          value={draftContractName}
                          onChange={e => setDraftContractName(e.target.value)}
                          placeholder="e.g. Ilsenburger-2027-01"
                          className="h-8 w-full text-[12px] font-mono px-2.5"
                        />
                      </div>
                    )}

                    {/* 1. Validity (First at top) */}
                    <div className="pb-3 border-b border-border/40">
                      <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5 mb-1">
                        <Calendar className="h-3.5 w-3.5 text-primary" />
                        <span>{t("steel.contracts.details.general.validity")}</span>
                        <span className="text-[9.5px] font-mono px-1.5 py-0.2 bg-muted/70 rounded text-muted-foreground font-semibold">PO</span>
                      </p>
                      {isEditingDetails ? (
                        <div className="flex items-center gap-2 mt-1">
                          <Input type="text" placeholder="DD/MM/YYYY" value={draftValidFrom} onChange={e => setDraftValidFrom(e.target.value)} className="h-8 w-28 text-[11.5px] px-2" />
                          <span className="text-muted-foreground">→</span>
                          <Input type="text" placeholder="DD/MM/YYYY" value={draftValidUntil} onChange={e => setDraftValidUntil(e.target.value)} className="h-8 w-28 text-[11.5px] px-2" />
                        </div>
                      ) : (
                        <p className="text-[13.5px] font-semibold text-foreground mt-0.5">
                          {contract.validFrom.includes("-") ? `${contract.validFrom.split("-")[2]}/${contract.validFrom.split("-")[1]}/${contract.validFrom.split("-")[0]}` : contract.validFrom} → {contract.validUntil.includes("-") ? `${contract.validUntil.split("-")[2]}/${contract.validUntil.split("-")[1]}/${contract.validUntil.split("-")[0]}` : contract.validUntil}
                        </p>
                      )}
                    </div>

                    {/* 2. Grid for other contract details */}
                    <div className="grid grid-cols-2 gap-4">
                      {/* Status (when editing) */}
                      {isEditingDetails && (
                        <div>
                          <p className="text-[11px] font-medium text-muted-foreground mb-1">{t("steel.contracts.details.general.status")}</p>
                          <select 
                            value={draftStatus} 
                            onChange={e => setDraftStatus(e.target.value)} 
                            className="h-8 w-full text-[11.5px] bg-background border border-border rounded-md px-2 font-medium focus:outline-none focus:ring-1 focus:ring-primary/40"
                          >
                            <option value="active">{t("steel.contracts.status.active")}</option>
                            <option value="negotiating">{t("steel.contracts.status.negotiating")}</option>
                            <option value="draft">{t("steel.contracts.status.draft")}</option>
                            <option value="expired">{t("steel.contracts.status.expired")}</option>
                          </select>
                        </div>
                      )}

                      {/* Year */}
                      <div>
                        <p className="text-[11px] font-medium text-muted-foreground mb-1">{t("steel.contracts.details.general.year")}</p>
                        {isEditingDetails ? (
                          <Input
                            type="number"
                            min={2020}
                            max={2035}
                            value={draftYear}
                            onChange={e => setDraftYear(e.target.value)}
                            className="h-8 w-28 text-[12px] font-mono px-2"
                          />
                        ) : (
                          <p className="text-[13px] font-semibold text-foreground mt-0.5">{contract.year}</p>
                        )}
                      </div>

                      {/* Lead Time */}
                      <div>
                        <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5 mb-1">
                          <Clock className="h-3.5 w-3.5 text-primary" />
                          <span>{t("steel.contracts.details.general.lead_time")}</span>
                        </p>
                        {isEditingDetails ? (
                          <div className="flex items-center gap-1.5">
                            <Input type="number" min="0" value={draftLeadTime} onChange={e => setDraftLeadTime(e.target.value)} className="h-8 w-20 text-[11.5px] px-2 text-right" />
                            <span className="text-[11px] text-muted-foreground font-medium">weeks</span>
                          </div>
                        ) : (
                          <p className="text-[13px] font-semibold text-foreground mt-0.5">{contract.productionTimeWeeks} weeks</p>
                        )}
                      </div>

                      {/* Currencies */}
                      <div className="col-span-2 pt-2 border-t border-border/40">
                        <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5 mb-1">
                          <Coins className="h-3.5 w-3.5 text-primary" />
                          <span>{t("steel.contracts.details.currencies.title")}</span>
                        </p>
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {[...new Set(((isEditingDetails ? draftCurrencies : contract.currencies) || []).map((c: any) => c.currency))].map((cur, i) => (
                            <Badge key={i} variant="secondary" className="px-2 py-0.5 text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20">{String(cur)}</Badge>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>

              {/* Card 2: Plate Technical Conditions */}
              <Card className="p-6 border-border shadow-[var(--shadow-sm)] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4 pb-2 border-b border-border/50">
                    <h3 className="text-[15px] font-semibold flex items-center gap-2">
                      <Factory className="h-4 w-4 text-primary" />
                      {t("steel.contracts.details.general.plate_conditions")}
                    </h3>
                  </div>

                  <div className="space-y-3.5">
                    {/* 3 Metric Cards */}
                    <div className="grid grid-cols-3 gap-2.5">
                      {/* Thickness */}
                      <div className="bg-muted/15 p-2.5 rounded-xl border border-border/60">
                        <p className="text-[10.5px] font-medium text-muted-foreground mb-1">{t("steel.contracts.details.general.thickness")}</p>
                        {isEditingDetails ? (
                          <div className="flex items-center gap-1 mt-1">
                            <Input type="number" value={draftMinThick} onChange={e => setDraftMinThick(e.target.value)} className="h-7 w-12 text-[11px] px-1 text-center" />
                            <span className="text-[11px] text-muted-foreground">-</span>
                            <Input type="number" value={draftMaxThick} onChange={e => setDraftMaxThick(e.target.value)} className="h-7 w-12 text-[11px] px-1 text-center" />
                            <span className="text-[10px] text-muted-foreground font-medium">mm</span>
                          </div>
                        ) : (
                          <p className="text-[13.5px] font-bold text-foreground">
                            {contract.plateConditions.minThickness} - {contract.plateConditions.maxThickness}
                            <span className="text-[10.5px] font-normal text-muted-foreground ml-0.5">mm</span>
                          </p>
                        )}
                      </div>

                      {/* Dimensions */}
                      <div className="bg-muted/15 p-2.5 rounded-xl border border-border/60">
                        <p className="text-[10.5px] font-medium text-muted-foreground mb-1">{t("steel.contracts.details.general.dims")}</p>
                        {isEditingDetails ? (
                          <div className="flex items-center gap-1 mt-1">
                            <Input type="number" value={draftMaxWidth} onChange={e => setDraftMaxWidth(e.target.value)} className="h-7 w-14 text-[11px] px-1 text-center" />
                            <span className="text-[11px] text-muted-foreground">×</span>
                            <Input type="number" value={draftMaxLength} onChange={e => setDraftMaxLength(e.target.value)} className="h-7 w-14 text-[11px] px-1 text-center" />
                            <span className="text-[10px] text-muted-foreground font-medium">mm</span>
                          </div>
                        ) : (
                          <p className="text-[13.5px] font-bold text-foreground">
                            {fmt(contract.plateConditions.maxWidth)}
                            <span className="text-[10.5px] font-normal text-muted-foreground mx-0.5">×</span>
                            {fmt(contract.plateConditions.maxLength)}
                            <span className="text-[10.5px] font-normal text-muted-foreground ml-0.5">mm</span>
                          </p>
                        )}
                      </div>

                      {/* Max Weight */}
                      <div className="bg-muted/15 p-2.5 rounded-xl border border-border/60">
                        <p className="text-[10.5px] font-medium text-muted-foreground mb-1">{t("steel.contracts.details.general.weight")}</p>
                        {isEditingDetails ? (
                          <div className="flex items-center gap-1 mt-1">
                            <Input type="number" value={draftMaxWeight} onChange={e => setDraftMaxWeight(e.target.value)} className="h-7 w-16 text-[11px] px-1.5 text-center" />
                            <span className="text-[10px] text-muted-foreground font-medium">tons</span>
                          </div>
                        ) : (
                          <p className="text-[13.5px] font-bold text-foreground">
                            {fmt(contract.plateConditions.maxWeight)}
                            <span className="text-[10.5px] font-normal text-muted-foreground ml-0.5">tons</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Steel Grades integrated directly below */}
                    <div className="pt-2 border-t border-border/40">
                      <Label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
                        <Layers className="w-3.5 h-3.5 text-primary" />
                        <span>{t("steel.contracts.details.general.grades")}</span>
                      </Label>
                      {isEditingDetails ? (
                        <div className="flex flex-wrap gap-1.5 items-center bg-background p-2 rounded-xl border border-border shadow-2xs min-h-[46px]">
                          {draftSteelGrades.map((g: string) => (
                            <Badge
                              key={g}
                              variant="secondary"
                              className="font-bold text-[12px] flex items-center gap-1.5 pl-3 pr-1.5 py-1 bg-primary/10 text-primary hover:bg-primary/20"
                            >
                              {g}
                              <button
                                type="button"
                                onClick={() => toggleSteelGrade(g)}
                                className="h-4 w-4 rounded-full hover:bg-primary/20 flex items-center justify-center transition-colors text-primary hover:text-danger leading-none"
                              >
                                <span className="sr-only">{t("common.delete")}</span>
                                ×
                              </button>
                            </Badge>
                          ))}
                          <Input 
                            value={newGradeInput}
                            onChange={e => setNewGradeInput(e.target.value)}
                            onKeyDown={handleAddGrade}
                            onBlur={commitNewGrade}
                            placeholder={draftSteelGrades.length === 0 ? t("steel.contracts.new.addGrade") : t("steel.contracts.new.addGradeMore")}
                            className="h-7 flex-1 min-w-[140px] text-[12px] px-2 py-0 border-0 bg-transparent shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                          />
                        </div>
                      ) : contract.plateConditions?.steelGrades?.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {contract.plateConditions.steelGrades.map((g: string) => (
                            <Badge
                              key={g}
                              variant="secondary"
                              className="font-bold text-[12px] px-3 py-1 bg-primary/10 text-primary border border-primary/20"
                            >
                              {g}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <div className="py-0.5">
                          <span className="text-[11.5px] italic text-muted-foreground">
                            {lang === "es" ? "Todas las calidades estándar" : "All standard grades"}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            </div>


            {/* Tables Container */}
            <div className="col-span-full grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Base Prices */}
              <Card className="p-6 border-border shadow-[var(--shadow-sm)] h-full">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[15px] font-semibold flex items-center gap-2"><DollarSign className="h-4 w-4 text-muted-foreground" /> {t("steel.contracts.details.basePrices.title")}</h3>
                    {(contract.currencies || []).some((c: any) => c.type === "Tower Model") && (
                      <Badge variant="outline" className="text-[10px] font-bold text-purple-700 bg-purple-50 border-purple-200">
                        {lang === "es" ? "Cotización por Modelo (Asia)" : "Tower Model Pricing (Asia)"}
                      </Badge>
                    )}
                  </div>
                  {isEditingDetails && (
                    <Button type="button" variant="outline" onClick={() => setDraftCurrencies([...draftCurrencies, { currency: contractCurrency, basePrice: "", type: (contract.currencies || []).some((c: any) => c.type === "Tower Model") ? "Tower Model" : "Base Price", conditions: "" }])} className="h-7 text-[11px] px-3">
                      <Plus className="w-3 h-3 mr-1" /> Add Condition
                    </Button>
                  )}
                </div>
                <table className="w-full text-[13px]">
                  <thead className="bg-muted/40">
                    <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2.5 font-semibold w-36">{t("steel.contracts.details.basePrices.type")}</th>
                      <th className="px-4 py-2.5 font-semibold">{t("steel.contracts.details.basePrices.condition")}</th>
                      <th className="px-4 py-2.5 font-semibold text-right w-36">{t("steel.contracts.details.basePrices.basePrice")}</th>
                      {isEditingDetails && <th className="px-2 py-2.5 w-8"></th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {isEditingDetails ? (
                      draftCurrencies.map((c: any, i: number) => {
                        const isStandardBase = c.type === "Base Price" || !c.type;
                        return (
                          <tr key={i} className="hover:bg-muted/5 transition-colors">
                            <td className="px-2 py-2 align-middle">
                              <select
                                value={c.type}
                                onChange={e => {
                                  const newCur = [...draftCurrencies];
                                  newCur[i].type = e.target.value;
                                  if (e.target.value === "Base Price") {
                                    newCur[i].conditions = lang === "es" ? "Tarifa General Contrato" : "General Contract Baseline";
                                  } else if (e.target.value !== "Custom...") {
                                    newCur[i].conditions = "";
                                  }
                                  setDraftCurrencies(newCur);
                                }}
                                className="h-8 w-full max-w-[130px] rounded-md border border-input bg-background px-2 text-[11.5px] font-medium"
                              >
                                {["Base Price", "Tower Model", "Custom..."].map(cond => (
                                  <option key={cond} value={cond}>
                                    {cond === "Base Price" ? (lang === "es" ? "Base Estándar" : "Standard Base") : cond}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-2 py-2 align-middle">
                              {c.type === "Tower Model" ? (
                                <>
                                  <Input 
                                    list={`tower-models-draft-${i}`}
                                    placeholder="Model (e.g. N163/5.X - 118m - TS118)" 
                                    value={c.conditions} 
                                    onChange={e => {
                                      const newCur = [...draftCurrencies];
                                      newCur[i].conditions = e.target.value;
                                      setDraftCurrencies(newCur);
                                    }} 
                                    className="h-8 w-full text-[12px] px-2 bg-background border-border/80" 
                                  />
                                  <datalist id={`tower-models-draft-${i}`}>
                                    {(availableFullTowers.length > 0 ? availableFullTowers : NORDEX_TOWER_MODELS).map(m => <option key={m} value={m} />)}
                                  </datalist>
                                </>
                              ) : (
                                <Input
                                  placeholder={isStandardBase ? (lang === "es" ? "Tarifa General Contrato" : "General Contract Baseline") : "Conditions"}
                                  value={c.conditions}
                                  onChange={e => {
                                    const newCur = [...draftCurrencies];
                                    newCur[i].conditions = e.target.value;
                                    setDraftCurrencies(newCur);
                                  }}
                                  className="h-8 w-full text-[12px] px-2 bg-background border-border/80"
                                />
                              )}
                            </td>
                            <td className="px-2 py-2 align-middle">
                              <div className="flex items-center gap-1.5 justify-end">
                                <Input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder="Cost"
                                  value={c.basePrice}
                                  onChange={e => {
                                    const newCur = [...draftCurrencies];
                                    newCur[i].basePrice = e.target.value;
                                    setDraftCurrencies(newCur);
                                  }}
                                  className="h-8 w-24 text-[12px] px-2 text-right font-mono font-semibold bg-background border-border/80"
                                />
                                <select
                                  value={c.currency || contractCurrency}
                                  onChange={e => {
                                    const newCur = [...draftCurrencies];
                                    newCur[i].currency = e.target.value;
                                    setDraftCurrencies(newCur);
                                  }}
                                  className="h-8 px-1.5 rounded-md border border-primary/20 bg-primary/5 text-[11px] font-bold text-primary select-none focus:outline-none cursor-pointer"
                                >
                                  <option value="EUR">EUR/ton</option>
                                  <option value="USD">USD/ton</option>
                                  <option value="CNY">CNY/ton</option>
                                  <option value="GBP">GBP/ton</option>
                                  <option value="INR">INR/ton</option>
                                </select>
                              </div>
                            </td>
                            <td className="px-1 py-2 align-middle text-right">
                              <button
                                onClick={() => setDraftCurrencies(draftCurrencies.filter((_: any, idx: number) => idx !== i))}
                                className="text-muted-foreground hover:text-danger p-1 rounded transition-colors"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      (contract.currencies || []).map((cur: any, i: number) => {
                        const isStandardBase = cur.type === "Base Price" || !cur.type;
                        const typeLabel = isStandardBase ? (lang === "es" ? "Base Estándar" : "Standard Base") :
                                          cur.type === "Thickness" ? t("steel.contracts.new.cond.thickness") :
                                          cur.type === "Weight" ? t("steel.contracts.new.cond.weight") :
                                          cur.type === "Quality Grade" ? t("steel.contracts.new.cond.quality") :
                                          cur.type === "Tower Model" ? (t("steel.contracts.new.cond.towerModel" as never) || "Tower Model") :
                                          cur.type === "Custom..." ? t("steel.contracts.new.cond.custom") :
                                          cur.type;

                        const conditionText = isStandardBase && (!cur.conditions || cur.conditions.trim().toLowerCase() === "base price" || cur.conditions.trim().toLowerCase() === "precio base")
                          ? (lang === "es" ? "Tarifa General Contrato" : "General Contract Baseline")
                          : cur.conditions;

                        return (
                          <tr key={i} className="hover:bg-muted/5 transition-colors">
                            <td className="px-4 py-3 align-middle">
                              <Badge
                                variant="outline"
                                className={cn(
                                  "text-[9.5px] uppercase font-bold",
                                  isStandardBase
                                    ? "text-emerald-700 bg-emerald-50 border-emerald-200/60 dark:text-emerald-400 dark:bg-emerald-950/40 dark:border-emerald-800/40"
                                    : cur.type === "Tower Model"
                                    ? "text-purple-700 bg-purple-50 border-purple-200/60 dark:text-purple-400 dark:bg-purple-950/40 dark:border-purple-800/40"
                                    : "text-foreground border-border"
                                )}
                              >
                                {typeLabel}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 align-middle font-medium text-[12px] text-foreground">
                              {conditionText}
                            </td>
                            <td className="px-4 py-3 align-middle font-mono text-[13px] font-semibold text-right">
                              {cur.basePrice} {cur.currency || contractCurrency}/ton
                            </td>
                          </tr>
                        );
                      })
                    )}
                    {((isEditingDetails ? draftCurrencies : contract.currencies) || []).length === 0 && (
                      <tr><td colSpan={isEditingDetails ? 4 : 3} className="p-4 text-center text-muted-foreground text-[12px]">{t("steel.contracts.details.basePrices.empty")}</td></tr>
                    )}
                  </tbody>
                </table>
              </Card>

              {/* Surcharges — unified table */}
              <Card className="p-6 border-border shadow-[var(--shadow-sm)] h-full flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[15px] font-semibold flex items-center gap-2">
                      <DollarSign className="h-4 w-4 text-muted-foreground" />
                      {t("steel.contracts.details.surcharges.title")}
                    </h3>
                  </div>
                  <AddSurchargeDialog onAdd={addSurcharge} availableCurrencies={[contractCurrency]} contractCurrency={contractCurrency} availableFullTowers={availableFullTowers} />
                </div>

                {(() => {
                  const PLATE_TECHNICAL_TYPES = ["thickness", "quality_grade", "grade", "weight", "length", "z_test", "z-test", "ztesting"];
                  
                  const surchargesSource = isEditingDetails ? draftSurcharges : (contract.surcharges || []);
                  const allSurcharges = surchargesSource.filter((s: any) => {
                    const t = (s.type || "").toLowerCase().replace(/[- ]/g, "_");
                    return t !== "tower_batch";
                  });

                  const getCategoryMeta = (s: any) => {
                    const t = (s.type || "").toLowerCase().replace(/[- ]/g, "_");
                    const d = (s.description || "").toLowerCase();
                    if (t === "tower_model" || t === "model" || Boolean(s.model) || d.includes("modelo") || d.includes("tower model") || d.includes("model ")) {
                      return {
                        label: lang === "es" ? "Modelo Torre" : "Tower Model",
                        badgeClass: "text-purple-700 bg-purple-50 border-purple-200/60 dark:text-purple-400 dark:bg-purple-950/40 dark:border-purple-800/40"
                      };
                    }
                    if (
                      PLATE_TECHNICAL_TYPES.includes(t) ||
                      d.includes("thick") || d.includes("espesor") ||
                      d.includes("grade") || d.includes("grado") ||
                      d.includes("z-test") || d.includes("z test") ||
                      (!s.isIndexed && (d.includes("weight") || d.includes("length")))
                    ) {
                      return {
                        label: lang === "es" ? "Técnico Chapa" : "Plate Technical",
                        badgeClass: "text-emerald-700 bg-emerald-50 border-emerald-200/60 dark:text-emerald-400 dark:bg-emerald-950/40 dark:border-emerald-800/40"
                      };
                    }
                    return {
                      label: lang === "es" ? "Mercado" : "Market / Index",
                      badgeClass: "text-blue-700 bg-blue-50 border-blue-200/60 dark:text-blue-400 dark:bg-blue-950/40 dark:border-blue-800/40"
                    };
                  };

                  return (
                    <div className="flex-1 overflow-x-auto">
                      <table className="w-full text-[12.5px] rounded-lg overflow-hidden border border-border/50">
                        <thead className="bg-muted/30">
                          <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                            <th className="px-4 py-2.5 font-semibold w-28">
                              {lang === "es" ? "Categoría" : "Category"}
                            </th>
                            <th className="px-4 py-2.5 font-semibold w-20">
                              {t("steel.contracts.details.surcharges.type")}
                            </th>
                            <th className="px-4 py-2.5 font-semibold min-w-[160px]">
                              {t("steel.contracts.details.surcharges.description")}
                            </th>
                            <th className="px-4 py-2.5 font-semibold text-right min-w-[140px]">
                              {t("steel.contracts.details.surcharges.value")}
                            </th>
                            <th className="px-4 py-2.5 font-semibold min-w-[100px]">
                              {t("steel.contracts.details.surcharges.index")}
                            </th>
                            <th className="px-2 py-2.5 w-8"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {allSurcharges.length > 0 ? (
                            allSurcharges.map((s: any) => {
                              const meta = getCategoryMeta(s);
                              return (
                                <tr key={s.id} className="hover:bg-muted/5 transition-colors">
                                  <td className="px-4 py-2.5 align-middle">
                                    <Badge variant="outline" className={cn("text-[9.5px] font-bold uppercase", meta.badgeClass)}>
                                      {meta.label}
                                    </Badge>
                                  </td>
                                  <td className="px-4 py-2.5 align-middle">
                                    <Badge variant="outline" className={cn("text-[10px] uppercase font-bold", s.isIndexed ? "text-primary border-primary/30 bg-primary/5" : "text-amber-700 border-amber-300/50 bg-amber-50/60 dark:text-amber-400 dark:bg-amber-950/30")}>
                                      {s.isIndexed ? (lang === "es" ? "Indexado" : "Indexed") : (lang === "es" ? "Fijo" : "Fixed")}
                                    </Badge>
                                  </td>
                                  <td className="px-4 py-2.5 align-middle font-medium text-[12.5px] text-foreground">
                                    {isEditingDetails ? (
                                      <Input
                                        value={s.description || ""}
                                        onChange={e => {
                                          const val = e.target.value;
                                          setDraftSurcharges(prev => prev.map((item: any) => item.id === s.id ? { ...item, description: val } : item));
                                        }}
                                        className="h-8 text-[12px] bg-background border-border/80"
                                      />
                                    ) : (
                                      s.description
                                    )}
                                  </td>
                                  <td className="px-4 py-2.5 align-middle font-mono text-[12px] text-right font-semibold">
                                    {isEditingDetails ? (
                                      s.isIndexed ? (
                                        <Input
                                          value={s.formula || ""}
                                          onChange={e => {
                                            const val = e.target.value;
                                            setDraftSurcharges(prev => prev.map((item: any) => item.id === s.id ? { ...item, formula: val } : item));
                                          }}
                                          placeholder="Formula"
                                          className="h-8 text-[12px] font-mono font-semibold text-right bg-background border-border/80"
                                        />
                                      ) : (
                                        <div className="relative inline-block w-full">
                                          <Input
                                            type="number"
                                            step="any"
                                            min="0"
                                            value={s.amount !== undefined && s.amount !== null ? s.amount : ""}
                                            onChange={e => {
                                              const val = e.target.value === "" ? 0 : parseFloat(e.target.value) || 0;
                                              setDraftSurcharges(prev => prev.map((item: any) => item.id === s.id ? { ...item, amount: val } : item));
                                            }}
                                            className="h-8 text-[13px] font-mono font-semibold pr-16 text-right bg-background border-border/80"
                                          />
                                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10.5px] font-bold text-muted-foreground pointer-events-none">
                                            +{s.currency || contractCurrency}/ton
                                          </span>
                                        </div>
                                      )
                                    ) : (
                                      s.isIndexed ? s.formula : `+${s.amount} ${s.currency || "EUR"}/ton`
                                    )}
                                  </td>
                                  <td className="px-4 py-2.5 align-middle text-muted-foreground text-[11px]">
                                    {isEditingDetails && s.isIndexed ? (
                                      <Input
                                        value={s.indexSource || ""}
                                        onChange={e => {
                                          const val = e.target.value;
                                          setDraftSurcharges(prev => prev.map((item: any) => item.id === s.id ? { ...item, indexSource: val } : item));
                                        }}
                                        placeholder="Index Source"
                                        className="h-8 text-[11px] bg-background border-border/80"
                                      />
                                    ) : (
                                      s.isIndexed ? s.indexSource : "—"
                                    )}
                                  </td>
                                  <td className="px-2 py-2.5 align-middle text-right">
                                    <button
                                      onClick={() => removeSurcharge(s.id)}
                                      className="text-muted-foreground hover:text-danger p-1 rounded transition-colors"
                                      title={lang === "es" ? "Eliminar recargo" : "Delete surcharge"}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td colSpan={6} className="px-4 py-4 text-left text-muted-foreground text-[12px]">
                                {lang === "es" ? "Sin recargos registrados para este contrato." : "No surcharges registered for this contract."}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </Card>
            </div>

            {/* Tower Batch Surcharges Card */}
            <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Factory className="h-4 w-4 text-primary" />
                  <h3 className="text-[15px] font-semibold text-foreground">
                    {t("steel.contracts.batch.calloutTitle" as never)}
                  </h3>
                  <Badge variant="outline" className="text-[10.5px] font-bold text-primary border-primary/20 bg-primary/5">
                    {lang === "es" ? `Aplicado a la chapa (${contractCurrency}/ton)` : `Applied to plate steel (${contractCurrency}/ton)`}
                  </Badge>
                </div>
                {!isEditingDetails && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={saveBatchSurchargesQuick}
                    disabled={isSavingBatchQuick}
                    className="h-8 text-[12px] gap-1.5 shrink-0"
                  >
                    <CheckCircle className="w-3.5 h-3.5 text-success" />
                    {isSavingBatchQuick ? (lang === "es" ? "Guardando..." : "Saving...") : (lang === "es" ? "Guardar Recargos" : "Save Surcharges")}
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-4">
                {[
                  { key: "tower1" as const, label: lang === "es" ? "1 Torre" : "1 Tower", defaultVal: 80 },
                  { key: "tower2" as const, label: lang === "es" ? "2 Torres" : "2 Towers", defaultVal: 50 },
                  { key: "tower3" as const, label: lang === "es" ? "3 Torres" : "3 Towers", defaultVal: 30 },
                  { key: "tower4" as const, label: lang === "es" ? "4 Torres" : "4 Towers", defaultVal: 15 },
                  { key: "towerOver4" as const, label: lang === "es" ? "> 4 Torres" : "> 4 Towers", defaultVal: 0 },
                ].map(tier => {
                  const currentVal = draftBatchSurcharges[tier.key] ?? tier.defaultVal;
                  return (
                    <div
                      key={tier.key}
                      className="p-3 rounded-xl border border-border/80 bg-background hover:border-primary/40 transition-colors flex flex-col gap-2 shadow-2xs"
                    >
                      <span className="text-[13px] font-bold text-foreground">{tier.label}</span>
                      <div className="relative">
                        <Input
                          type="number"
                          step="any"
                          min="0"
                          value={currentVal}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setDraftBatchSurcharges(prev => ({ ...prev, [tier.key]: val }));
                          }}
                          className="h-8.5 text-[13px] font-bold pr-16 text-right bg-muted/10 border-border/80"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10.5px] font-bold text-muted-foreground pointer-events-none">
                          +{contractCurrency}/ton
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
            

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
                    <h3 className="text-[15px] font-semibold flex items-center gap-2"><BarChart3 className="h-4 w-4 text-muted-foreground" /> {t("steel.contracts.details.quotas.title")}</h3>
                    {isEditingDetails && (
                      <Button type="button" variant="outline" onClick={() => {
                        const nextMonth = draftQuotas.length > 0 
                          ? new Date(new Date(draftQuotas[draftQuotas.length - 1].month + "-01").setMonth(new Date(draftQuotas[draftQuotas.length - 1].month + "-01").getMonth() + 1)).toISOString().slice(0, 7)
                          : "2026-01";
                        setDraftQuotas([...draftQuotas, { month: nextMonth, maxTonnage: 1000, consumed: 0, regionScope: "Global" }]);
                      }} className="h-7 text-[11px] px-3">
                        <Plus className="w-3 h-3 mr-1" /> Add Quota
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
                            <Label className="absolute -top-2 left-3 bg-muted/5 px-1 text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Max Volume</Label>
                            <Input type="number" min="0" value={q.maxTonnage} onChange={e => {
                              const nq = [...draftQuotas];
                              nq[idx].maxTonnage = e.target.value;
                              setDraftQuotas(nq);
                            }} className="h-9 text-[12px] bg-background" />
                          </div>
                          <Button variant="ghost" onClick={() => setDraftQuotas(draftQuotas.filter((_, i) => i !== idx))} className="h-9 w-9 p-0 shrink-0 text-danger hover:text-danger hover:bg-danger/10"><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      ))}
                      {draftQuotas.length === 0 && <div className="text-center p-4 text-[13px] text-muted-foreground border-2 border-dashed border-muted/30 rounded-xl">No quotas defined</div>}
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
                                <span>{fmt(yearConsumed)} / {fmt(yearMax)} tons</span>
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
                                    <p className="text-[17px] font-semibold">{fmt(q.consumed)}<span className="text-[11px] font-normal text-muted-foreground"> / {fmt(q.maxTonnage)} tons</span></p>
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
                  <h3 className="text-[16px] font-semibold flex items-center gap-2"><TrendingUp className="h-5 w-5 text-primary" /> {t("steel.contracts.details.forecast.title")} {t("steel.contracts.details.forecast.cumulative")}</h3>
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
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }} tickFormatter={(val) => `${val/1000}k`} domain={[0, contract.targetVolumeT * 1.1]} />
                        <Tooltip contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "var(--shadow-lg)", backgroundColor: "var(--color-card)", fontSize: "13px" }} itemStyle={{ fontWeight: 500 }} formatter={(value: number) => [`${fmt(value)}t`, t("steel.contracts.details.forecast.tons")]} />
                        <ReferenceLine y={contract.targetVolumeT} stroke="var(--color-danger)" strokeDasharray="4 4" label={{ value: `${t("steel.contracts.details.forecast.limit")}: ${fmt(contract.targetVolumeT)} tons`, position: "insideTopLeft", fontSize: 12, fill: "var(--color-danger)", fontWeight: 600 }} />
                        <Area type="monotone" dataKey="cumulativeConsumed" stroke="var(--color-primary)" strokeWidth={3} fillOpacity={1} fill="url(#colorCons)" name={t("steel.contracts.details.forecast.real_consumption")} />
                        <Area type="monotone" dataKey="predictedCumulative" stroke="var(--color-warning)" strokeWidth={3} strokeDasharray="6 4" fillOpacity={1} fill="url(#colorPred)" name={t("steel.contracts.details.forecast.projected_demand")} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : <p className="text-center text-muted-foreground py-12">{t("steel.contracts.details.forecast.no_data")}</p>}
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
                <h3 className="text-[14px] font-semibold mb-4">{t("steel.contracts.details.forecast.projection")}</h3>
                <div className="space-y-4">
                  <div><p className="text-[12px] text-muted-foreground">{t("steel.contracts.details.forecast.final_demand")}</p><p className={`text-xl font-bold ${finalPredictedVolume > contract.targetVolumeT ? "text-danger" : ""}`}>{fmt(finalPredictedVolume)}<span className="text-sm font-normal text-muted-foreground"> / {fmt(contract.targetVolumeT)} tons</span></p></div>
                  <div><p className="text-[12px] text-muted-foreground">{t("steel.contracts.details.forecast.projected_balance")}</p><p className="text-xl font-bold">{fmt(contract.targetVolumeT - finalPredictedVolume)}<span className="text-sm font-normal text-muted-foreground"> tons</span></p></div>
                  <div><p className="text-[12px] text-muted-foreground">{t("steel.contracts.details.forecast.depletion")}</p><p className="text-xl font-bold">{depletionDate}</p></div>
                  <div className="pt-3 border-t border-border">
                    <p className="text-[12px] text-muted-foreground mb-1 flex items-center gap-1.5">
                      <span>{t("steel.contracts.details.forecast.end_date")}</span>
                      <span className="text-[9.5px] font-mono px-1 py-0.2 bg-muted/70 rounded text-muted-foreground font-semibold">PO Cut-off</span>
                    </p>
                    <p className="font-medium text-[13px]">{contract.validUntil}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{t("steel.contracts.details.validitySub" as never)}</p>
                  </div>
                </div>
              </Card>

              <Card className={`p-5 border shadow-[var(--shadow-sm)] ${depletionBeforeEnd ? "border-danger/30 bg-danger/5" : (contract.targetVolumeT - finalPredictedVolume) < 5000 ? "border-warning/30 bg-warning/5" : "border-success/30 bg-success/5"}`}>
                {depletionBeforeEnd ? (
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-danger mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-danger">{t("steel.contracts.details.forecast.alert.danger.title")}</p><p className="text-[12px] text-muted-foreground mt-1">{t("steel.contracts.details.forecast.alert.danger.desc").replace("{date}", depletionDate)}</p></div>
                  </div>
                ) : (contract.targetVolumeT - finalPredictedVolume) < 5000 ? (
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-warning mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-warning">{t("steel.contracts.details.forecast.alert.warning.title")}</p><p className="text-[12px] text-muted-foreground mt-1">{t("steel.contracts.details.forecast.alert.warning.desc").replace("{tons}", fmt(contract.targetVolumeT - finalPredictedVolume))}</p></div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <TrendingDown className="h-5 w-5 text-success mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-success">{t("steel.contracts.details.forecast.alert.success.title")}</p><p className="text-[12px] text-muted-foreground mt-1">{t("steel.contracts.details.forecast.alert.success.desc")}</p></div>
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
              <h3 className="text-[15px] font-semibold flex items-center gap-2"><History className="h-4 w-4 text-muted-foreground" /> {t("steel.contracts.details.history.title")}</h3>
              
              <Dialog open={isAddNoteOpen} onOpenChange={setIsAddNoteOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 text-[12px]"><Plus className="h-3 w-3 mr-1" /> Add Note</Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[425px]">
                  <DialogHeader>
                    <DialogTitle>Add New Event</DialogTitle>
                    <DialogDescription>
                      Record a new negotiation, meeting or milestone for this contract.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="desc" className="text-[12px]">Milestone description</Label>
                      <Input id="desc" value={newNoteDesc} onChange={(e) => setNewNoteDesc(e.target.value)} placeholder="E.g. Q4 price review..." className="h-8 text-[13px]" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[12px]">Status / Outcome</Label>
                      <div className="flex gap-2">
                        <button onClick={() => setNewNoteOutcome("pending")} className={`flex-1 py-1.5 text-[12px] rounded-md font-medium border ${newNoteOutcome === "pending" ? "border-warning bg-warning/10 text-warning" : "border-border text-muted-foreground hover:bg-muted/50"}`}>{t("steel.contracts.details.history.pending")}</button>
                        <button onClick={() => setNewNoteOutcome("approved")} className={`flex-1 py-1.5 text-[12px] rounded-md font-medium border ${newNoteOutcome === "approved" ? "border-success bg-success/10 text-success" : "border-border text-muted-foreground hover:bg-muted/50"}`}>{t("steel.contracts.details.history.approved")}</button>
                        <button onClick={() => setNewNoteOutcome("rejected")} className={`flex-1 py-1.5 text-[12px] rounded-md font-medium border ${newNoteOutcome === "rejected" ? "border-danger bg-danger/10 text-danger" : "border-border text-muted-foreground hover:bg-muted/50"}`}>{t("steel.contracts.details.history.rejected")}</button>
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsAddNoteOpen(false)} className="h-8 text-[12px]">Cancel</Button>
                    <Button 
                      className="h-8 text-[12px]"
                      disabled={!newNoteDesc.trim()}
                      onClick={async () => {
                        const today = new Date();
                        const newRecord = {
                          id: `N-NEW-${Date.now()}`,
                          date: today.toISOString().split('T')[0],
                          description: newNoteDesc,
                          year: today.getFullYear(),
                          outcome: newNoteOutcome
                        };
                        setContract((prev: any) => prev ? { ...prev, negotiations: [...(prev.negotiations || []), newRecord] } : prev);
                        setNewNoteDesc("");
                        setNewNoteOutcome("pending");
                        setIsAddNoteOpen(false);
                        await addContractNegotiation({ data: { contractId: contract.id, ...newRecord } });
                      }}
                    >
                      Save Event
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
            <div className="space-y-4">
              {(contract.negotiations || []).map((n: any, i: number) => (
                <div key={n.id} className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className={`h-3 w-3 rounded-full ${n.outcome === "approved" ? "bg-success" : n.outcome === "rejected" ? "bg-danger" : "bg-warning"}`} />
                    {i < (contract.negotiations || []).length - 1 && <div className="w-px flex-1 bg-border mt-1" />}
                  </div>
                  <div className="pb-4">
                    <div className="flex items-center gap-2">
                      <p className="text-[13px] font-medium">{n.description}</p>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium uppercase ${n.outcome === "approved" ? "bg-success/10 text-success" : n.outcome === "rejected" ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning"}`}>{n.outcome === "approved" ? t("steel.contracts.details.history.approved") : n.outcome === "rejected" ? t("steel.contracts.details.history.rejected") : t("steel.contracts.details.history.pending")}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">{n.date} · {t("steel.contracts.details.general.year")} {n.year}</p>
                  </div>
                </div>
              ))}
              {(contract.negotiations || []).length === 0 && <p className="text-center text-muted-foreground">{t("steel.contracts.details.history.empty")}</p>}
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}
