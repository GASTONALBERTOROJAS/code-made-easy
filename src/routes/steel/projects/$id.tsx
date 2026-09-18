import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ArrowLeft, CheckCircle, Calculator, Building, Truck, AlertTriangle,
  CalendarDays, GitMerge, Settings2, FileText, Anchor, Info, AlertCircle, Factory,
  Save, X, Wand2
} from "lucide-react";
import { COUNTRY_NAMES, PROJECT_STATUS_LABELS, PROJECT_STATUS_COLORS } from "@/lib/constants";
import { getCompatibleContracts, calculatePlateLandedCost, type ProjectContractAssignment, type Project, type Contract } from "@/lib/types";
import { getSteelDemandProjects } from "@/functions/steel-contracts";
import { useI18n } from "@/lib/i18n";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export const Route = createFileRoute("/steel/projects/$id")({
  loader: async () => {
    const { projects, contracts } = await getSteelDemandProjects();
    return { projects, contracts };
  },
  component: ProjectDetail,
});

function PlateCostBreakdownPopover({
  contract,
  project,
  manufacturerId
}: {
  contract: Contract;
  project: Project;
  manufacturerId?: string;
}) {
  const { t, lang } = useI18n();
  const breakdown = calculatePlateLandedCost(contract, project, manufacturerId);
  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(v);
  const numTowers = project.numTowers || 1;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1 font-bold text-primary hover:underline hover:text-primary-dark cursor-pointer text-[11px] bg-primary/5 hover:bg-primary/10 px-1.5 py-0.5 rounded border border-primary/20 transition-colors">
          <span>{fmt(breakdown.landedCostPerTon)} {breakdown.currency}/t</span>
          <Info className="w-3 h-3 text-primary" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4 text-[12px] space-y-3 shadow-xl border-border bg-white" align="start">
        <div className="flex items-center justify-between border-b pb-2">
          <div className="flex items-center gap-1.5 font-bold text-foreground">
            <Calculator className="w-4 h-4 text-primary" />
            <span>{t("steel.projects.landedCost.title" as never)}</span>
          </div>
          <Badge variant="outline" className="text-[10px] font-mono font-bold text-primary border-primary/30">
            {numTowers} {numTowers === 1 ? (lang === "es" ? "Torre" : "Tower") : (lang === "es" ? "Torres" : "Towers")}
          </Badge>
        </div>

        <div className="space-y-2 text-[11.5px]">
          <div className="flex justify-between items-center text-muted-foreground">
            <span>{t("steel.projects.landedCost.basePrice" as never)}</span>
            <span className="font-mono font-semibold text-foreground">{fmt(breakdown.basePrice)} {breakdown.currency}/t</span>
          </div>

          <div className="flex justify-between items-center text-muted-foreground">
            <span className="flex items-center gap-1">
              {t("steel.projects.landedCost.batchSurcharge" as never, { n: numTowers, unit: numTowers === 1 ? "WTG" : "WTGs" })}
            </span>
            <span className={`font-mono font-semibold ${breakdown.batchSurcharge > 0 ? "text-amber-600" : "text-foreground"}`}>
              +{fmt(breakdown.batchSurcharge)} {breakdown.currency}/t
            </span>
          </div>

          <div className="flex justify-between items-center text-muted-foreground">
            <span>{t("steel.projects.landedCost.thickSurcharge" as never, { thick: project.plateSpecs?.thickness || 0 })}</span>
            <span className="font-mono font-semibold text-foreground">
              +{fmt(breakdown.thicknessSurcharge)} {breakdown.currency}/t
            </span>
          </div>

          {project.plateSpecs?.grade && (
            <div className="flex justify-between items-center text-muted-foreground">
              <span>{t("steel.projects.landedCost.gradeSurcharge" as never, { grade: project.plateSpecs.grade })}</span>
              <span className="font-mono font-semibold text-foreground">
                +{fmt(breakdown.gradeSurcharge)} {breakdown.currency}/t
              </span>
            </div>
          )}

          {breakdown.towerModelSurcharge > 0 && (
            <div className="flex justify-between items-center text-muted-foreground">
              <span>{t("steel.projects.landedCost.modelSurcharge" as never, { model: breakdown.appliedTowerModel || project.towerType })}</span>
              <span className="font-mono font-semibold text-purple-600">
                +{fmt(breakdown.towerModelSurcharge)} {breakdown.currency}/t
              </span>
            </div>
          )}

          <div className="flex justify-between items-center text-muted-foreground">
            <span>{t("steel.projects.landedCost.freight" as never)}</span>
            <span className="font-mono font-semibold text-foreground">
              +{fmt(breakdown.freightCost)} {breakdown.currency}/t
            </span>
          </div>
        </div>

        <div className="border-t pt-2 space-y-1">
          <div className="flex justify-between items-center font-bold text-[12.5px] text-foreground">
            <span>{t("steel.projects.landedCost.total" as never)}</span>
            <span className="font-mono text-primary font-bold">{fmt(breakdown.landedCostPerTon)} {breakdown.currency}/t</span>
          </div>
          <div className="flex justify-between items-center text-[11px] text-muted-foreground">
            <span>{t("steel.projects.landedCost.impact" as never, { tons: fmt(breakdown.plateTonnage) })}</span>
            <span className="font-mono font-bold text-foreground">~{fmt(Math.round(breakdown.totalCost))} {breakdown.currency}</span>
          </div>
        </div>

        <div className="p-2 rounded-md bg-muted/30 text-[10.5px] text-muted-foreground leading-snug border border-muted/30">
          {t("steel.projects.landedCost.calcBase" as never, { batch: breakdown.batchSurcharge, curr: breakdown.currency, tons: fmt(breakdown.plateTonnage) })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ProjectDetail() {
  const { id } = Route.useParams();
  const { projects: loadedProjects, contracts } = Route.useLoaderData();
  const projects = loadedProjects as unknown as Project[];
  const { t, lang } = useI18n();
  const baseProject = projects.find((p: any) => p.id === id);
  const [project, setProject] = useState(baseProject);
  const [spotNegotiationState, setSpotNegotiationState] = useState<"pending" | "yes" | "no">("pending");
  const [spotForm, setSpotForm] = useState({
    proveedor: "",
    incoterm: "",
    logistica: "",
    paymentTerms: "",
    productionTime: "",
    leadTime: "",
    totalPrice: "",
    tonnage: ""
  });

  if (!project) return <div className="p-8 text-center">Proyecto no encontrado</div>;

  const compatibleContracts = getCompatibleContracts(project, contracts);
  const uniqueSuppliers = Array.from(new Set(contracts.map((c: any) => c.supplierName))).sort();

  // Exworks total vs Assigned Total
  const totalRequired = project.steelRequiredT;
  const totalAssigned = (project.contractAssignments ?? []).reduce((acc, a) => acc + a.tonnageAssigned, 0);
  const isFullyAssigned = totalAssigned >= totalRequired;
  const remainingRequired = Math.max(0, totalRequired - totalAssigned);

  const currentTonnage = spotForm.tonnage ? Number(spotForm.tonnage) : remainingRequired;
  const isTonnageExceeding = currentTonnage > remainingRequired;

  const totalPriceNum = Number(spotForm.totalPrice) || 0;
  const logisticsCostNum = Number(spotForm.logistica) || 0;
  const isPriceInvalid = spotForm.totalPrice !== "" && totalPriceNum <= logisticsCostNum;

  // Handle assigning a contract
  const assignContract = (contractId: string, tonnage: number) => {
    const existing = (project.contractAssignments ?? []).find(a => a.contractId === contractId);
    let newAssignments: ProjectContractAssignment[];
    if (existing) {
      newAssignments = (project.contractAssignments ?? []).map(a => 
        a.contractId === contractId ? { ...a, tonnageAssigned: a.tonnageAssigned + tonnage } : a
      );
    } else {
      newAssignments = [...(project.contractAssignments ?? []), { contractId, tonnageAssigned: tonnage }];
    }
    setProject({ ...project, contractAssignments: newAssignments });
  };

  const removeAssignment = (contractId: string) => {
    setProject({ ...project, contractAssignments: (project.contractAssignments ?? []).filter(a => a.contractId !== contractId) });
  };

  const markAsSpot = () => {
    setProject({ ...project, spotRequired: true, contractAssignments: [] });
  };

  const approveConsumption = () => {
    setProject({ ...project, status: "approved" });
  };

  const handleSaveSpot = () => {
    // Basic validation
    if (!spotForm.proveedor || !spotForm.totalPrice || isTonnageExceeding || isPriceInvalid) return;
    
    const assignedTonnage = currentTonnage;
    const newTotalAssigned = totalAssigned + assignedTonnage;
    const isNowFullyAssigned = newTotalAssigned >= totalRequired;

    const newAssignment = {
      contractId: `SPOT-${spotForm.proveedor.replace(/\s+/g, '-').toUpperCase()}-${Date.now().toString().slice(-4)}`,
      tonnageAssigned: assignedTonnage
    };

    setProject({ 
      ...project, 
      status: isNowFullyAssigned ? "pre_approved" : project.status, 
      spotRequired: true, 
      contractAssignments: [...(project.contractAssignments ?? []), newAssignment] 
    });

    if (isNowFullyAssigned) {
      setSpotNegotiationState("no");
    } else {
      // Clear form for next entry
      setSpotForm({
        proveedor: "",
        incoterm: "",
        logistica: "",
        paymentTerms: "",
        productionTime: "",
        leadTime: "",
        totalPrice: "",
        tonnage: ""
      });
    }
  };

  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(v);

  return (
    <PageShell 
      title={project.name} 
      subtitle={`Gestión de Demanda · ${project.customer} · ${COUNTRY_NAMES[project.destination] || project.destination}`}
      actions={
        <div className="flex gap-2">
          <Link to="/steel/projects">
            <Button variant="outline" className="h-9 gap-1.5 text-[13px]">
              <ArrowLeft className="h-4 w-4" /> Volver
            </Button>
          </Link>
          {project.status !== "approved" && project.status !== "delivered" && (
            <Button 
              onClick={approveConsumption}
              disabled={!isFullyAssigned && !project.spotRequired}
              className="h-9 gap-1.5 bg-success hover:bg-success-dark text-[13px] text-white disabled:opacity-50"
            >
              <CheckCircle className="h-4 w-4" /> Aprobar Proyecto
            </Button>
          )}
        </div>
      }
    >
      {project.volumeShortfall && (
        <div className="mb-6 bg-gradient-to-r from-orange-500/20 to-orange-500/10 border-2 border-orange-500/50 rounded-2xl p-5 flex items-start gap-4 shadow-lg shadow-orange-500/10 backdrop-blur-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1.5 h-full bg-orange-500 animate-pulse"></div>
          <div className="h-12 w-12 rounded-full bg-orange-600 flex items-center justify-center shrink-0 shadow-md">
            <AlertTriangle className="h-6 w-6 text-white" />
          </div>
          <div className="flex-1">
            <h4 className="font-bold text-[16px] text-orange-700 uppercase tracking-wide">{t("steel.projects.alert.insufficient.title" as never)}</h4>
            <p className="text-[13px] text-orange-950/90 mt-1.5 leading-relaxed">
              {t("steel.projects.alert.insufficient.desc" as never, { tons: project.shortfallTonnage })}
            </p>
          </div>
        </div>
      )}

      {project.spotRequired && spotNegotiationState === "pending" && project.status !== "pre_approved" && project.status !== "approved" && (
        <div className="mb-6 bg-gradient-to-r from-danger/10 to-danger/5 border border-danger/20 rounded-2xl p-5 flex flex-col gap-4 shadow-[var(--shadow-sm)] backdrop-blur-sm">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-full bg-danger/20 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5 text-danger" />
            </div>
            <div>
              <h4 className="font-semibold text-[15px] text-danger-dark">{t("steel.projects.spot.marked" as never)}</h4>
              <p className="text-[13px] text-danger/80 mt-1.5 leading-relaxed">
                {t("steel.projects.spot.question" as never)}
              </p>
            </div>
          </div>
          <div className="flex gap-2 ml-13 pl-13">
            <Button onClick={() => setSpotNegotiationState("yes")} className="h-8 bg-danger hover:bg-danger-dark text-white text-[12.5px] px-4 rounded-lg">
              {t("steel.projects.spot.yes" as never)}
            </Button>
            <Button onClick={() => setSpotNegotiationState("no")} variant="outline" className="h-8 border-danger/30 text-danger-dark hover:bg-danger/10 bg-white/50 text-[12.5px] px-4 rounded-lg">
              {t("steel.projects.spot.no" as never)}
            </Button>
          </div>
        </div>
      )}

      {project.spotRequired && spotNegotiationState === "no" && project.status !== "pre_approved" && project.status !== "approved" && (
        <div className="mb-6 bg-gradient-to-r from-danger/10 to-danger/5 border border-danger/20 rounded-2xl p-5 flex items-start gap-3 shadow-[var(--shadow-sm)] backdrop-blur-sm">
          <div className="h-10 w-10 rounded-full bg-danger/20 flex items-center justify-center shrink-0">
            <AlertTriangle className="h-5 w-5 text-danger" />
          </div>
          <div className="flex-1">
            <div className="flex justify-between items-start">
              <h4 className="font-semibold text-[15px] text-danger-dark">{t("steel.projects.spot.marked" as never)}</h4>
              <Button onClick={() => setSpotNegotiationState("pending")} variant="ghost" size="icon" className="h-6 w-6 text-danger hover:bg-danger/10 rounded-full -mt-1 -mr-1">
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
            <p className="text-[13px] text-danger/80 mt-1.5 leading-relaxed">
              {t("steel.projects.spot.desc" as never)}
            </p>
          </div>
        </div>
      )}

      {project.spotRequired && spotNegotiationState === "yes" && project.status !== "pre_approved" && project.status !== "approved" && (
        <div className="mb-6 bg-gradient-to-r from-primary/5 to-transparent border border-primary/20 rounded-2xl p-5 shadow-[var(--shadow-sm)] backdrop-blur-sm">
          <div className="flex justify-between items-start mb-4">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <FileText className="h-4 w-4 text-primary" />
              </div>
              <h4 className="font-semibold text-[15px] text-foreground">{t("steel.projects.spot.title")}</h4>
            </div>
            <Button onClick={() => setSpotNegotiationState("pending")} variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:bg-muted rounded-full">
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-5">
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-muted-foreground ml-1">{t("steel.projects.spot.supplier")}</label>
              <select value={spotForm.proveedor} onChange={e => setSpotForm({...spotForm, proveedor: e.target.value})} className="h-9 w-full text-[13px] bg-white border border-input rounded-md px-3">
                <option value="">{t("steel.projects.spot.supplier.placeholder")}</option>
                {uniqueSuppliers.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-muted-foreground ml-1">{t("steel.projects.spot.tonnage")}</label>
              <div className="relative">
                <Input 
                  type="number" 
                  value={spotForm.tonnage} 
                  onChange={e => setSpotForm({...spotForm, tonnage: e.target.value})} 
                  placeholder={fmt(remainingRequired)} 
                  className={`h-9 pr-7 text-[13px] bg-white ${isTonnageExceeding ? "border-danger focus-visible:ring-danger" : ""}`} 
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-[12px]">t</span>
              </div>
              {isTonnageExceeding && (
                <p className="text-[11px] text-danger mt-1">{t("steel.projects.spot.tonnage.error")} ({fmt(remainingRequired)}t)</p>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-muted-foreground ml-1">{t("steel.projects.spot.incoterm")}</label>
              <select 
                value={spotForm.incoterm} 
                onChange={e => {
                  const newIncoterm = e.target.value;
                  const isNoLogisticsCost = ["CPT", "CIP", "CFR", "CIF", "DAP", "DPU", "DDP"].includes(newIncoterm);
                  setSpotForm({
                    ...spotForm, 
                    incoterm: newIncoterm, 
                    logistica: isNoLogisticsCost ? "0" : spotForm.logistica
                  });
                }} 
                className="h-9 w-full text-[13px] bg-white border border-input rounded-md px-3"
              >
                <option value="">{t("steel.projects.spot.incoterm.placeholder")}</option>
                {["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"].map(i => <option key={i} value={i}>{i}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-muted-foreground ml-1">{t("steel.projects.spot.logistics")}</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-[13px]">€</span>
                <Input 
                  type="number" 
                  value={spotForm.logistica} 
                  onChange={e => setSpotForm({...spotForm, logistica: e.target.value})} 
                  placeholder={t("steel.projects.spot.logistics.placeholder")} 
                  className={`h-9 pl-7 text-[13px] bg-white ${["CPT", "CIP", "CFR", "CIF", "DAP", "DPU", "DDP"].includes(spotForm.incoterm) ? "opacity-60 cursor-not-allowed bg-muted/20" : ""}`}
                  disabled={["CPT", "CIP", "CFR", "CIF", "DAP", "DPU", "DDP"].includes(spotForm.incoterm)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-muted-foreground ml-1">{t("steel.projects.spot.paymentTerms")}</label>
              <select value={spotForm.paymentTerms} onChange={e => setSpotForm({...spotForm, paymentTerms: e.target.value})} className="h-9 w-full text-[13px] bg-white border border-input rounded-md px-3">
                <option value="">{t("steel.projects.spot.paymentTerms.placeholder")}</option>
                <option value="Net 30 days">Net 30 days</option>
                <option value="Net 45 days">Net 45 days</option>
                <option value="Net 60 days">Net 60 days</option>
                <option value="EOM + 30 days">EOM + 30 days</option>
                <option value="EOM + 45 days">EOM + 45 days</option>
                <option value="EOM + 60 days">EOM + 60 days</option>
                <option value="Advance payment">Advance payment</option>
                <option value="LC at sight">LC at sight</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-muted-foreground ml-1">{t("steel.projects.spot.productionTime")}</label>
              <Input type="number" value={spotForm.productionTime} onChange={e => setSpotForm({...spotForm, productionTime: e.target.value})} placeholder={t("steel.projects.spot.productionTime.placeholder")} className="h-9 text-[13px] bg-white" />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-muted-foreground ml-1">{t("steel.projects.spot.leadTime")}</label>
              <Input type="number" value={spotForm.leadTime} onChange={e => setSpotForm({...spotForm, leadTime: e.target.value})} placeholder={t("steel.projects.spot.leadTime.placeholder")} className="h-9 text-[13px] bg-white" />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-muted-foreground ml-1">{t("steel.projects.spot.totalPrice")}</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-[13px]">€</span>
                <Input type="number" value={spotForm.totalPrice} onChange={e => setSpotForm({...spotForm, totalPrice: e.target.value})} placeholder={t("steel.projects.spot.totalPrice.placeholder")} className={`h-9 pl-7 text-[13px] bg-white ${isPriceInvalid ? "border-danger focus-visible:ring-danger" : ""}`} />
              </div>
              {isPriceInvalid && (
                <p className="text-[11px] text-danger mt-1">{t("steel.projects.spot.totalPrice.error")}</p>
              )}
            </div>
          </div>
          
          <div className="flex justify-end pt-2 border-t border-border/50 mt-2">
            <Button onClick={handleSaveSpot} disabled={!spotForm.proveedor || !spotForm.totalPrice || isTonnageExceeding || isPriceInvalid} className="h-9 gap-1.5 bg-primary hover:bg-primary/90 text-[13px]">
              <Save className="h-4 w-4" /> {t("steel.projects.spot.save")}
            </Button>
          </div>
        </div>
      )}

      {compatibleContracts.length === 0 && !project.spotRequired && !isFullyAssigned && (
        <div className="mb-6 bg-gradient-to-r from-warning/10 to-warning/5 border border-warning/20 rounded-2xl p-5 flex items-center justify-between gap-4 shadow-[var(--shadow-sm)] backdrop-blur-sm">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-full bg-warning/20 flex items-center justify-center shrink-0">
              <AlertCircle className="h-5 w-5 text-warning-dark" />
            </div>
            <div>
              <h4 className="font-semibold text-[15px] text-warning-dark">{t("steel.projects.alert.compatibility.title" as never)}</h4>
              <p className="text-[13px] text-warning-dark/80 mt-1.5 leading-relaxed">
                {t("steel.projects.alert.compatibility.desc" as never)}
              </p>
            </div>
          </div>
          <Button onClick={markAsSpot} variant="outline" className="shrink-0 h-9 text-[13px] font-medium border-warning/30 text-warning-dark hover:bg-warning/20 bg-white/50 rounded-xl">
            {t("steel.projects.spot.mark" as never)}
          </Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* LEFT COLUMN: SPECS & SCHEDULE */}
        <div className="space-y-6">
          <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
            <h3 className="text-[14.5px] font-semibold mb-5 text-muted-foreground uppercase tracking-wider flex items-center gap-2">
              <Info className="h-4 w-4" /> {t("steel.projects.tech.title")}
            </h3>
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[12px] text-muted-foreground font-medium">{t("steel.projects.tech.status")}</p>
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide border mt-1 uppercase ${PROJECT_STATUS_COLORS[project.status]}`}>
                    {PROJECT_STATUS_LABELS[project.status]}
                  </span>
                </div>
                <div>
                  <p className="text-[12px] text-muted-foreground font-medium">{t("steel.projects.tech.destination")}</p>
                  <p className="font-semibold text-[13.5px] mt-1.5 text-foreground">{COUNTRY_NAMES[project.destination] || project.destination} <span className="text-muted-foreground font-normal">({project.region})</span></p>
                </div>
              </div>

              <div className="pt-5 border-t border-muted/30">
                <p className="text-[12.5px] text-foreground font-medium mb-3 flex items-center gap-2"><Anchor className="h-4 w-4 text-primary" /> {t("steel.projects.tech.specs")}</p>
                <div className="grid grid-cols-3 gap-2 bg-muted/10 p-4 rounded-xl border border-muted/20">
                  <div><p className="text-[11px] text-muted-foreground">{t("steel.projects.tech.thickness")}</p><p className="font-mono text-[14px] font-medium mt-0.5">{project.plateSpecs?.thickness ? `${project.plateSpecs.thickness}mm` : "-"}</p></div>
                  <div><p className="text-[11px] text-muted-foreground">{t("steel.projects.tech.maxWeight")}</p><p className="font-mono text-[14px] font-medium mt-0.5">{project.plateSpecs?.weight ? `${fmt(project.plateSpecs.weight / 1000)}t` : "-"}</p></div>
                  <div><p className="text-[11px] text-muted-foreground">{t("steel.projects.tech.length")}</p><p className="font-mono text-[14px] font-medium mt-0.5">{project.plateSpecs?.length ? `${fmt(project.plateSpecs.length)}mm` : "-"}</p></div>
                </div>
              </div>

              <div className="pt-5 border-t border-muted/30">
                <p className="text-[12.5px] text-foreground font-medium mb-3 flex items-center gap-2"><Factory className="h-4 w-4 text-primary" /> {t("steel.projects.tech.manufacturer")}</p>
                {project.supplier1Name !== "-" ? (
                  <div className="bg-gradient-to-r from-primary/5 to-primary/10 border border-primary/10 p-4 rounded-xl">
                    <p className="font-semibold text-[14px] text-primary">{project.supplier1Name}</p>
                    {project.supplier2Name !== "-" && (
                      <p className="text-[12px] text-primary/70 mt-1">Secundario: {project.supplier2Name}</p>
                    )}
                  </div>
                ) : (
                  <p className="text-[13px] text-muted-foreground italic">{t("steel.projects.tech.manufacturer.unassigned")}</p>
                )}
              </div>
            </div>
          </Card>

          <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
            <h3 className="text-[14.5px] font-semibold mb-5 text-muted-foreground uppercase tracking-wider flex items-center gap-2">
              <CalendarDays className="h-4 w-4" /> {t("steel.projects.schedule.title")}
            </h3>
            <div className="flex justify-between items-end mb-4 bg-muted/10 p-3 rounded-xl">
              <span className="text-[12.5px] font-medium text-muted-foreground">{t("steel.projects.schedule.totalRequired")}</span>
              <span className="text-[20px] font-mono font-bold text-primary">{fmt(totalRequired)} <span className="text-sm font-normal">t</span></span>
            </div>
            <div className="space-y-1.5">
              {project.exworksSchedule.map(ex => (
                <div key={ex.month} className="flex justify-between items-center px-3 py-2 rounded-lg hover:bg-muted/10 text-[13.5px] transition-colors border border-transparent hover:border-muted/30">
                  <span className="font-medium">{ex.month}</span>
                  <span className="font-mono text-muted-foreground">{fmt(ex.tonnage)} t</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* RIGHT COLUMN: CONTRACT ASSIGNMENTS & CONVERSION */}
        <div className="lg:col-span-2 space-y-6">
          
          <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h3 className="text-[16px] font-semibold flex items-center gap-2 text-foreground">
                  <FileText className="h-5 w-5 text-primary" /> {t("steel.projects.assignments.title")}
                </h3>
                <p className="text-[13px] text-muted-foreground mt-1.5">
                  {t("steel.projects.assignments.desc")}
                </p>
              </div>
              <div className="text-right bg-muted/10 p-3 rounded-xl border border-muted/20">
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-semibold mb-1">{t("steel.projects.assignments.balance")}</p>
                <p className={`text-2xl font-mono font-bold ${isFullyAssigned ? "text-success" : "text-warning"}`}>
                  {fmt(totalAssigned)} <span className="text-[14px] font-normal text-muted-foreground">/ {fmt(totalRequired)}t</span>
                </p>
              </div>
            </div>

            {/* Current Assignments */}
            <div className="space-y-3 mb-6">
              {(project.contractAssignments ?? []).length > 0 ? (project.contractAssignments ?? []).map(a => {
                const isSpot = a.contractId.startsWith("SPOT-");
                const c = contracts.find(x => x.id === a.contractId);
                
                return (
                  <div key={a.contractId} className="flex items-center justify-between p-4 rounded-xl border border-muted/30 bg-muted/5 transition-all hover:shadow-[var(--shadow-sm)]">
                    <div className="flex items-center gap-3.5">
                      <div className={`h-10 w-10 rounded-xl flex items-center justify-center font-bold text-[11px] ${isSpot ? "bg-danger/10 text-danger" : "bg-primary/10 text-primary"}`}>
                        {isSpot ? "SPOT" : (c?.primaryCurrency || "EUR")}
                      </div>
                      <div>
                        <p className="font-semibold text-[14px] text-foreground">
                          {isSpot ? a.contractId.replace("SPOT-", "").replace(/-/g, " ") : (c?.supplierName || a.contractId)}
                        </p>
                        <p className="text-[12px] text-muted-foreground mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span className={`font-mono px-1.5 py-0.5 rounded text-[10px] mr-1 ${isSpot ? "bg-danger/10 text-danger" : "bg-muted/30"}`}>
                            {a.contractId}
                          </span> 
                          {isSpot ? (
                            t("steel.projects.assignments.spotCondition")
                          ) : c ? (
                            <span className="flex items-center gap-1">
                              <span>Landed Cost:</span>
                              <PlateCostBreakdownPopover contract={c} project={project} />
                            </span>
                          ) : (
                            `${t("steel.projects.assignments.basePrice")} -`
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-5">
                      <p className="font-mono font-bold text-[15px]">{fmt(a.tonnageAssigned)} t</p>
                      <button onClick={() => removeAssignment(a.contractId)} className="text-muted-foreground hover:text-danger hover:bg-danger/10 p-2 rounded-lg transition-colors">
                        <AlertTriangle className="h-4.5 w-4.5" />
                      </button>
                    </div>
                  </div>
                );
              }) : (
                <div className="p-8 border-2 border-dashed border-muted/50 rounded-xl text-center text-muted-foreground text-[13.5px]">
                  {t("steel.projects.assignments.empty")}
                </div>
              )}
            </div>

            {/* Add new assignment if needed */}
            {!isFullyAssigned && !project.spotRequired && (
              <div className="pt-6 border-t border-muted/30">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-[14px] font-semibold text-foreground">{t("steel.projects.assignments.compatible" as never, { count: compatibleContracts.length })}</h4>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const sorted = [...compatibleContracts].sort((a, b) => {
                        const pA = calculatePlateLandedCost(a, project).landedCostPerTon;
                        const pB = calculatePlateLandedCost(b, project).landedCostPerTon;
                        return pA - pB;
                      });
                      let remainingToAssign = totalRequired - totalAssigned;
                      const newAssignments = [...(project.contractAssignments ?? [])];
                      for (const c of sorted) {
                        if (remainingToAssign <= 0) break;
                        const remainingInContract = c.targetVolumeT - c.consumedVolumeT;
                        if (remainingInContract > 0) {
                          const suggested = Math.min(remainingToAssign, remainingInContract);
                          const existing = newAssignments.find(a => a.contractId === c.id);
                          if (existing) {
                            existing.tonnageAssigned += suggested;
                          } else {
                            newAssignments.push({ contractId: c.id, tonnageAssigned: suggested });
                          }
                          remainingToAssign -= suggested;
                        }
                      }
                      setProject({ ...project, contractAssignments: newAssignments });
                    }}
                    className="h-8 text-[12px] gap-1.5"
                    disabled={compatibleContracts.length === 0}
                  >
                    <Wand2 className="w-3.5 h-3.5" /> {t("steel.projects.assignments.auto" as never)}
                  </Button>
                </div>
                <div className="grid gap-3">
                  {compatibleContracts.map(c => {
                    const remainingInContract = c.targetVolumeT - c.consumedVolumeT;
                    const canFulfill = totalRequired - totalAssigned;
                    const suggestedTonnage = Math.min(canFulfill, remainingInContract);

                    return (
                      <div key={c.id} className="flex items-center justify-between p-4 rounded-xl border border-muted/30 hover:border-primary/40 hover:bg-primary/5 transition-all group">
                        <div>
                          <p className="font-semibold text-[14px] flex items-center gap-2">{c.supplierName} <span className="font-mono bg-muted/50 px-1.5 py-0.5 rounded text-[10px] font-normal text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary">{c.id}</span></p>
                          <div className="flex flex-col gap-0.5 mt-1">
                            <p className="text-[12px] text-muted-foreground flex items-center gap-2">
                              <span>{t("steel.projects.assignments.disp" as never)} <span className="font-mono font-medium">{fmt(remainingInContract)}t</span> / {fmt(c.targetVolumeT)}t</span>
                              <span>·</span>
                              <span>{COUNTRY_NAMES[c.supplierCountry] || c.supplierCountry}</span>
                            </p>
                            <p className="text-[11px] text-muted-foreground/80 flex items-center gap-2">
                              <span className="cursor-help" title={lang === "es" ? "Ventana de emisión de órdenes de compra (PO). El envío o entrega puede realizarse después." : "PO placement window. Shipments or delivery can occur later."}>
                                {t("steel.projects.assignments.validity" as never)} <span className="font-medium text-muted-foreground">{c.validUntil}</span>
                              </span>
                              <span>·</span>
                              <span className="flex items-center gap-1">
                                <span>{t("steel.projects.assignments.landed" as never)}</span>
                                <PlateCostBreakdownPopover contract={c} project={project} />
                              </span>
                            </p>
                          </div>
                        </div>
                        <Button 
                          onClick={() => assignContract(c.id, suggestedTonnage)} 
                          size="sm" variant="secondary" className="h-8 text-[12px] rounded-lg font-medium shadow-none group-hover:bg-primary group-hover:text-white"
                          disabled={remainingInContract <= 0}
                        >
                          {t("steel.projects.assignments.assign" as never, { tons: fmt(suggestedTonnage) })}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>

          {/* CONVERSION SECTION (FOREX VALIDATION) */}
          {project.conversionPrice && (
            <Card className="p-6 border-0 bg-gradient-to-br from-warning/10 to-warning/5 shadow-[var(--shadow-card)] rounded-2xl">
              <h3 className="text-[16px] font-semibold mb-4 flex items-center gap-2 text-warning-dark">
                <GitMerge className="h-5 w-5" /> Validación Conversión (FOREX)
              </h3>
              <p className="text-[13.5px] text-warning-dark/80 mb-5 leading-relaxed">
                El torrero ha devuelto una cotización. Valida si el precio ofrecido entra dentro de las condiciones de nuestro contrato considerando el tipo de cambio.
              </p>
              
              <div className="grid grid-cols-2 gap-6 bg-white/60 dark:bg-card/60 p-5 rounded-2xl border border-warning/20 backdrop-blur-md">
                <div>
                  <p className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">Precio Contrato <span className="font-normal normal-case">(Estimado)</span></p>
                  <p className="text-3xl font-light mt-2 text-foreground">
                    ~52.50 <span className="text-[15px] font-normal text-muted-foreground ml-1">EUR/t</span>
                  </p>
                  <p className="text-[12px] text-muted-foreground mt-1.5 font-medium">Con recargos aplicados</p>
                </div>
                <div>
                  <p className="text-[11.5px] font-semibold text-warning-dark uppercase tracking-wider">Cotización Torrero</p>
                  <p className="text-3xl font-light mt-2 text-warning-dark">
                    {project.conversionPrice} <span className="text-[15px] font-normal opacity-70 ml-1">{project.conversionCurrency}/t</span>
                  </p>
                  <p className="text-[12px] text-warning-dark/70 mt-1.5 font-medium">Aprox. ~{(project.conversionPrice / 1.10).toFixed(2)} EUR/t (FOREX 1.10)</p>
                </div>
              </div>

              <div className="mt-5 pt-5 border-t border-warning/20 flex items-center justify-between">
                <span className="text-[13px] font-semibold">
                  {((project.conversionPrice / 1.10) > 52.50) 
                    ? <span className="text-danger flex items-center gap-1.5"><AlertTriangle className="h-4.5 w-4.5"/> Desviación negativa detectada</span> 
                    : <span className="text-success flex items-center gap-1.5"><CheckCircle className="h-4.5 w-4.5"/> Cotización dentro de márgenes</span>}
                </span>
                <Button size="sm" variant="outline" className="h-9 text-[12px] border-warning/30 text-warning-dark hover:bg-warning/20 bg-white/50 rounded-xl">
                  Revisar Detalles en Conversión
                </Button>
              </div>
            </Card>
          )}

        </div>
      </div>
    </PageShell>
  );
}
