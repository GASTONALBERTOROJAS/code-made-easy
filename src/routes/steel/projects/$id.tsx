import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft, CheckCircle, Calculator, Building, Truck, AlertTriangle,
  CalendarDays, GitMerge, Settings2, FileText, Anchor, Info, AlertCircle, Factory
} from "lucide-react";
import {
  MOCK_PROJECTS,
  MOCK_CONTRACTS,
  MOCK_MANUFACTURERS,
  COUNTRY_NAMES,
  getCompatibleContracts,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_COLORS,
  type ProjectContractAssignment,
} from "@/lib/mock-data/steel-data";

export const Route = createFileRoute("/steel/projects/$id")({
  component: ProjectDetail,
});

function ProjectDetail() {
  const { id } = Route.useParams();
  const baseProject = MOCK_PROJECTS.find(p => p.id === id);
  const [project, setProject] = useState(baseProject);

  if (!project) return <div className="p-8 text-center">Proyecto no encontrado</div>;

  const compatibleContracts = getCompatibleContracts(project);
  const manufacturer = MOCK_MANUFACTURERS.find(m => m.id === project.towerManufacturerId);

  // Exworks total vs Assigned Total
  const totalRequired = project.steelRequiredT;
  const totalAssigned = project.contractAssignments.reduce((acc, a) => acc + a.tonnageAssigned, 0);
  const isFullyAssigned = totalAssigned >= totalRequired;

  // Handle assigning a contract
  const assignContract = (contractId: string, tonnage: number) => {
    const existing = project.contractAssignments.find(a => a.contractId === contractId);
    let newAssignments: ProjectContractAssignment[];
    if (existing) {
      newAssignments = project.contractAssignments.map(a => 
        a.contractId === contractId ? { ...a, tonnageAssigned: a.tonnageAssigned + tonnage } : a
      );
    } else {
      newAssignments = [...project.contractAssignments, { contractId, tonnageAssigned: tonnage }];
    }
    setProject({ ...project, contractAssignments: newAssignments });
  };

  const removeAssignment = (contractId: string) => {
    setProject({ ...project, contractAssignments: project.contractAssignments.filter(a => a.contractId !== contractId) });
  };

  const markAsSpot = () => {
    setProject({ ...project, spotRequired: true, contractAssignments: [] });
  };

  const approveConsumption = () => {
    setProject({ ...project, status: "approved" });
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
      {/* ALERTS */}
      {project.spotRequired && (
        <div className="mb-6 bg-gradient-to-r from-danger/10 to-danger/5 border border-danger/20 rounded-2xl p-5 flex items-start gap-3 shadow-[var(--shadow-sm)] backdrop-blur-sm">
          <div className="h-10 w-10 rounded-full bg-danger/20 flex items-center justify-center shrink-0">
            <AlertTriangle className="h-5 w-5 text-danger" />
          </div>
          <div>
            <h4 className="font-semibold text-[15px] text-danger-dark">Proyecto marcado como SPOT</h4>
            <p className="text-[13px] text-danger/80 mt-1.5 leading-relaxed">
              Las condiciones de chapa de este proyecto no son compatibles con ningún contrato actual. El área de Conversión deberá negociar este volumen (SPOT) directamente con el torrero.
            </p>
          </div>
        </div>
      )}

      {compatibleContracts.length === 0 && !project.spotRequired && (
        <div className="mb-6 bg-gradient-to-r from-warning/10 to-warning/5 border border-warning/20 rounded-2xl p-5 flex items-center justify-between gap-4 shadow-[var(--shadow-sm)] backdrop-blur-sm">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-full bg-warning/20 flex items-center justify-center shrink-0">
              <AlertCircle className="h-5 w-5 text-warning-dark" />
            </div>
            <div>
              <h4 className="font-semibold text-[15px] text-warning-dark">Alerta de Compatibilidad</h4>
              <p className="text-[13px] text-warning-dark/80 mt-1.5 leading-relaxed">
                No hay contratos activos que cumplan con las especificaciones técnicas o región de este proyecto.
              </p>
            </div>
          </div>
          <Button onClick={markAsSpot} variant="outline" className="shrink-0 h-9 text-[13px] font-medium border-warning/30 text-warning-dark hover:bg-warning/20 bg-white/50 rounded-xl">
            Marcar como SPOT
          </Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* LEFT COLUMN: SPECS & SCHEDULE */}
        <div className="space-y-6">
          <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
            <h3 className="text-[14.5px] font-semibold mb-5 text-muted-foreground uppercase tracking-wider flex items-center gap-2">
              <Info className="h-4 w-4" /> Resumen Técnico
            </h3>
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[12px] text-muted-foreground font-medium">Estado</p>
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide border mt-1 uppercase ${PROJECT_STATUS_COLORS[project.status]}`}>
                    {PROJECT_STATUS_LABELS[project.status]}
                  </span>
                </div>
                <div>
                  <p className="text-[12px] text-muted-foreground font-medium">Destino / Región</p>
                  <p className="font-semibold text-[13.5px] mt-1.5 text-foreground">{COUNTRY_NAMES[project.destination] || project.destination} <span className="text-muted-foreground font-normal">({project.region})</span></p>
                </div>
              </div>

              <div className="pt-5 border-t border-muted/30">
                <p className="text-[12.5px] text-foreground font-medium mb-3 flex items-center gap-2"><Anchor className="h-4 w-4 text-primary" /> Especificaciones de Chapa</p>
                <div className="grid grid-cols-3 gap-2 bg-muted/10 p-4 rounded-xl border border-muted/20">
                  <div><p className="text-[11px] text-muted-foreground">Espesor</p><p className="font-mono text-[14px] font-medium mt-0.5">{project.plateSpecs.thickness}mm</p></div>
                  <div><p className="text-[11px] text-muted-foreground">Peso Max</p><p className="font-mono text-[14px] font-medium mt-0.5">{fmt(project.plateSpecs.weight)}kg</p></div>
                  <div><p className="text-[11px] text-muted-foreground">Longitud</p><p className="font-mono text-[14px] font-medium mt-0.5">{fmt(project.plateSpecs.length)}mm</p></div>
                </div>
              </div>

              <div className="pt-5 border-t border-muted/30">
                <p className="text-[12.5px] text-foreground font-medium mb-3 flex items-center gap-2"><Factory className="h-4 w-4 text-primary" /> Torrero Asignado</p>
                {manufacturer ? (
                  <div className="bg-gradient-to-r from-primary/5 to-primary/10 border border-primary/10 p-4 rounded-xl">
                    <p className="font-semibold text-[14px] text-primary">{manufacturer.name}</p>
                    <p className="text-[12px] text-primary/70 mt-1">{COUNTRY_NAMES[manufacturer.country] || manufacturer.country} · Lead Time: {manufacturer.fabricationTimeDays}d</p>
                  </div>
                ) : (
                  <p className="text-[13px] text-muted-foreground italic">Sin asignar</p>
                )}
              </div>
            </div>
          </Card>

          <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
            <h3 className="text-[14.5px] font-semibold mb-5 text-muted-foreground uppercase tracking-wider flex items-center gap-2">
              <CalendarDays className="h-4 w-4" /> Exworks Schedule
            </h3>
            <div className="flex justify-between items-end mb-4 bg-muted/10 p-3 rounded-xl">
              <span className="text-[12.5px] font-medium text-muted-foreground">Total Requerido:</span>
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
                  <FileText className="h-5 w-5 text-primary" /> Asignación de Contratos
                </h3>
                <p className="text-[13px] text-muted-foreground mt-1.5">
                  Un proyecto puede dividirse en múltiples contratos para cubrir su demanda total.
                </p>
              </div>
              <div className="text-right bg-muted/10 p-3 rounded-xl border border-muted/20">
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-semibold mb-1">Balance</p>
                <p className={`text-2xl font-mono font-bold ${isFullyAssigned ? "text-success" : "text-warning"}`}>
                  {fmt(totalAssigned)} <span className="text-[14px] font-normal text-muted-foreground">/ {fmt(totalRequired)}t</span>
                </p>
              </div>
            </div>

            {/* Current Assignments */}
            <div className="space-y-3 mb-6">
              {project.contractAssignments.length > 0 ? project.contractAssignments.map(a => {
                const c = MOCK_CONTRACTS.find(x => x.id === a.contractId);
                return (
                  <div key={a.contractId} className="flex items-center justify-between p-4 rounded-xl border border-muted/30 bg-muted/5 transition-all hover:shadow-[var(--shadow-sm)]">
                    <div className="flex items-center gap-3.5">
                      <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold text-[11px]">
                        {c?.primaryCurrency || "EUR"}
                      </div>
                      <div>
                        <p className="font-semibold text-[14px] text-foreground">{c?.supplierName || a.contractId}</p>
                        <p className="text-[12px] text-muted-foreground mt-0.5"><span className="font-mono bg-muted/30 px-1.5 py-0.5 rounded text-[10px] mr-1">{a.contractId}</span> Precio Base: {c?.currencies[0]?.basePrice}</p>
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
                  No hay contratos asignados aún.
                </div>
              )}
            </div>

            {/* Add new assignment if needed */}
            {!isFullyAssigned && !project.spotRequired && (
              <div className="pt-6 border-t border-muted/30">
                <h4 className="text-[14px] font-semibold mb-4 text-foreground">Contratos Compatibles ({compatibleContracts.length})</h4>
                <div className="grid gap-3">
                  {compatibleContracts.map(c => {
                    const remainingInContract = c.targetVolumeT - c.consumedVolumeT;
                    const canFulfill = totalRequired - totalAssigned;
                    const suggestedTonnage = Math.min(canFulfill, remainingInContract);

                    return (
                      <div key={c.id} className="flex items-center justify-between p-4 rounded-xl border border-muted/30 hover:border-primary/40 hover:bg-primary/5 transition-all group">
                        <div>
                          <p className="font-semibold text-[14px] flex items-center gap-2">{c.supplierName} <span className="font-mono bg-muted/50 px-1.5 py-0.5 rounded text-[10px] font-normal text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary">{c.id}</span></p>
                          <p className="text-[12px] text-muted-foreground mt-1 flex items-center gap-2">
                            <span>Disp: <span className="font-mono font-medium">{fmt(remainingInContract)}t</span></span>
                            <span>·</span>
                            <span>{COUNTRY_NAMES[c.supplierCountry] || c.supplierCountry}</span>
                          </p>
                        </div>
                        <Button 
                          onClick={() => assignContract(c.id, suggestedTonnage)} 
                          size="sm" variant="secondary" className="h-8 text-[12px] rounded-lg font-medium shadow-none group-hover:bg-primary group-hover:text-white"
                          disabled={remainingInContract <= 0}
                        >
                          Asignar {fmt(suggestedTonnage)}t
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
