import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageShell } from "@/components/page-shell";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Search, MapPin, Building2, Wrench, CircleOff, GitMerge, Clock } from "lucide-react";
import { getConversionProjects } from "@/functions/conversion-projects";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { SupplyStatusBadge } from "@/components/conversion/SupplyStatusBadge";

export const Route = createFileRoute("/conversion/projects/")({
  component: ConversionProjectsPage,
  loader: async () => {
    return await getConversionProjects();
  },
  errorComponent: ({ error }) => {
    return (
      <div className="p-10 bg-red-900 text-white w-full h-full min-h-screen">
        <h1 className="text-2xl font-bold mb-4">Detailed Error Captured</h1>
        <pre className="bg-black/50 p-4 rounded whitespace-pre-wrap font-mono text-sm">{error.message}</pre>
        <pre className="bg-black/50 p-4 rounded whitespace-pre-wrap font-mono text-xs mt-4">{error.stack}</pre>
      </div>
    );
  }
});

const formatDate = (dateString?: string) => {
  if (!dateString) return '-';
  const parts = dateString.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateString;
};

function ConversionProjectsPage() {
  const { t } = useI18n();
  const projects = Route.useLoaderData();
  const [searchFilter, setSearchFilter] = useState("");
  const [selectedProject, setSelectedProject] = useState<any | null>(null);

  const filteredProjects = projects.filter(p => 
    p.projectName?.toLowerCase().includes(searchFilter.toLowerCase()) || 
    p.towerModel?.toLowerCase().includes(searchFilter.toLowerCase())
  );

  return (
    <PageShell title="Consolidado de Proyectos" subtitle="Visión 360º del suministro: Acero, Bridas e Internos.">
      <div className="space-y-4">
        <div className="flex items-center space-x-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre o modelo..."
              className="pl-8 bg-background"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
            />
          </div>
        </div>

        <div className="rounded-md border bg-card text-card-foreground shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>Proyecto (Master Schedule)</TableHead>
                <TableHead className="text-center">Torres</TableHead>
                <TableHead className="text-center border-l bg-blue-500/5">Acero</TableHead>
                <TableHead className="text-center border-l bg-emerald-500/5">Bridas</TableHead>
                <TableHead className="text-center border-l bg-amber-500/5">Internos</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProjects.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                    No se encontraron proyectos.
                  </TableCell>
                </TableRow>
              ) : (
                filteredProjects.map((project, idx) => (
                  <TableRow 
                    key={idx} 
                    className="cursor-pointer hover:bg-muted/50 transition-colors"
                    onClick={() => setSelectedProject(project)}
                  >
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium text-[14px]">{project.projectName}</span>
                        <div className="flex items-center text-[11px] text-muted-foreground mt-0.5 gap-2">
                          <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {project.location || 'N/A'}</span>
                          <span className="px-1.5 py-0.5 bg-muted rounded-sm font-medium">{project.towerModel}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="font-medium">{project.qtyTowers}</span>
                    </TableCell>
                    
                    {/* Steel Status */}
                    <TableCell className="text-center border-l bg-blue-500/5">
                      <div className="flex flex-col items-center gap-2">
                        <SupplyStatusBadge status={project.steelStatus} />
                        <span className="text-[10px] text-muted-foreground">{project.steelRequiredT?.toLocaleString()} tons</span>
                      </div>
                    </TableCell>

                    {/* Flanges Status */}
                    <TableCell className="text-center border-l bg-emerald-500/5">
                      <div className="flex flex-col items-center gap-2">
                        <SupplyStatusBadge status={project.flangesStatus} />
                        <span className="text-[10px] text-muted-foreground">{project.flangesRequiredSets?.toLocaleString()} sets</span>
                      </div>
                    </TableCell>

                    {/* Internals Status */}
                    <TableCell className="text-center border-l bg-amber-500/5">
                      <div className="flex flex-col items-center gap-2">
                        <SupplyStatusBadge status={project.internalsStatus} />
                        <span className="text-[10px] text-muted-foreground">{project.internalsRequiredSets?.toLocaleString()} sets</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Full View 360 Modal */}
        <Sheet open={!!selectedProject} onOpenChange={(open) => !open && setSelectedProject(null)}>
          <SheetContent className="w-[90vw] sm:max-w-[1200px] overflow-y-auto p-0 border-l">
            {selectedProject && (
              <div className="flex flex-col h-full">
                <div className="p-6 bg-muted/30 border-b">
                  <SheetHeader>
                    <div className="flex justify-between items-start">
                      <div>
                        <SheetTitle className="text-2xl flex items-center gap-2">
                          {selectedProject.projectName}
                        </SheetTitle>
                        <SheetDescription className="flex items-center gap-4 mt-2">
                          <span className="flex items-center gap-1"><MapPin className="w-4 h-4" /> {selectedProject.location || 'Localización TBD'}</span>
                          <span className="flex items-center gap-1"><Wrench className="w-4 h-4" /> Modelo {selectedProject.towerModel}</span>
                          <Badge variant="outline" className="bg-background text-foreground">
                            {selectedProject.qtyTowers} Torres
                          </Badge>
                        </SheetDescription>
                      </div>
                      <div className="flex flex-col items-end text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Última sinc:</span>
                        <span>{selectedProject.lastSyncAt ? new Date(selectedProject.lastSyncAt).toLocaleString() : 'N/A'}</span>
                      </div>
                    </div>
                  </SheetHeader>
                  
                  {/* MASTER SCHEDULE DETAILED INFO */}
                  {selectedProject.masterScheduleData && (
                    <div className="mt-6 p-4 bg-background border rounded-lg">
                      <h4 className="text-sm font-semibold mb-4 text-primary flex items-center gap-2">
                        <Building2 className="w-4 h-4" />
                        Datos del Master Schedule
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-8 text-sm">
                        {/* Group 1: General */}
                        <div className="flex flex-col">
                          <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 border-b pb-2">Datos Generales</h5>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Project ID</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.projectId || '-'}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Estatus</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.projectStatus || '-'}</span>
                          </div>
                        </div>

                        {/* Group 2: Fechas */}
                        <div className="flex flex-col">
                          <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 border-b pb-2">Cronograma</h5>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Order Intake</span>
                            <span className="font-semibold text-foreground text-sm">{formatDate(selectedProject.masterScheduleData.orderIntakeDate)}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">AC Install Start</span>
                            <span className="font-semibold text-foreground text-sm">{formatDate(selectedProject.masterScheduleData.acInstallationStart)}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Install Start</span>
                            <span className="font-semibold text-foreground text-sm">{formatDate(selectedProject.masterScheduleData.installationStartDate)}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Inst Hybrid Twr</span>
                            <span className="font-semibold text-foreground text-sm">{formatDate(selectedProject.masterScheduleData.instHybridTower)}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Milestone</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.milestone || '-'}</span>
                          </div>
                        </div>

                        {/* Group 3: Fabricación */}
                        <div className="flex flex-col">
                          <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 border-b pb-2">Fabricación de Torre</h5>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Manufacturer</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.towerManufacturer || '-'}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Country</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.towerManufacturerCountry || '-'}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Region</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.towerManufacturerRegion || '-'}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Full Tower</span>
                            <span className="font-semibold text-foreground text-sm break-words">{selectedProject.masterScheduleData.fullTower || '-'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6 flex-1 bg-background">
                  
                  {/* Steel Module Panel */}
                  <Card className="border-blue-500/20 shadow-sm">
                    <CardHeader className="pb-3 border-b bg-blue-500/5">
                      <CardTitle className="text-sm font-semibold text-blue-600 dark:text-blue-400 flex items-center justify-between">
                        Steel & Plates
                        <SupplyStatusBadge status={selectedProject.steelStatus} />
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-1">Requerido: {selectedProject.steelRequiredT?.toLocaleString()} tons</p>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-3">
                      {selectedProject.steelAssignments?.length > 0 ? (
                        selectedProject.steelAssignments.map((a: any, i: number) => (
                          <div key={i} className="flex flex-col gap-1 p-3 rounded-md bg-muted/50 border">
                            <div className="flex justify-between items-center">
                              <span className="text-sm font-medium flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                                {a.supplierName}
                              </span>
                              <span className="text-xs text-blue-700 bg-blue-100 dark:text-blue-300 dark:bg-blue-900/50 px-2 py-0.5 rounded-full">
                                {a.assignedQty?.toLocaleString()} t
                              </span>
                            </div>
                            <span className="text-[10px] text-muted-foreground font-mono">Contrato: {a.contractId}</span>
                          </div>
                        ))
                      ) : (
                        <div className="flex flex-col items-center justify-center p-6 text-muted-foreground gap-2 bg-muted/20 rounded-md border border-dashed">
                          <CircleOff className="w-6 h-6" />
                          <span className="text-xs">No hay asignaciones de acero</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Flanges Module Panel */}
                  <Card className="border-emerald-500/20 shadow-sm">
                    <CardHeader className="pb-3 border-b bg-emerald-500/5">
                      <CardTitle className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-between">
                        Flanges (Bridas)
                        <SupplyStatusBadge status={selectedProject.flangesStatus} />
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-1">Requerido: {selectedProject.flangesRequiredSets?.toLocaleString()} sets</p>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-3">
                      {selectedProject.flangesAssignments?.length > 0 ? (
                        selectedProject.flangesAssignments.map((a: any, i: number) => (
                          <div key={i} className="flex flex-col gap-1 p-3 rounded-md bg-muted/50 border">
                            <div className="flex justify-between items-center">
                              <span className="text-sm font-medium flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                                {a.supplierName}
                              </span>
                              <span className="text-xs text-emerald-700 bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-900/50 px-2 py-0.5 rounded-full">
                                {a.assignedQty?.toLocaleString()} sets
                              </span>
                            </div>
                            <span className="text-[10px] text-muted-foreground font-mono">Contrato: {a.contractId}</span>
                          </div>
                        ))
                      ) : (
                        <div className="flex flex-col items-center justify-center p-6 text-muted-foreground gap-2 bg-muted/20 rounded-md border border-dashed">
                          <CircleOff className="w-6 h-6" />
                          <span className="text-xs">No hay asignaciones de bridas</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Internals Module Panel */}
                  <Card className="border-amber-500/20 shadow-sm">
                    <CardHeader className="pb-3 border-b bg-amber-500/5">
                      <CardTitle className="text-sm font-semibold text-amber-600 dark:text-amber-400 flex items-center justify-between">
                        Internals
                        <SupplyStatusBadge status={selectedProject.internalsStatus} />
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-1">Requerido: {selectedProject.internalsRequiredSets?.toLocaleString()} sets</p>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-3">
                      {selectedProject.internalsAssignments?.length > 0 ? (
                        selectedProject.internalsAssignments.map((a: any, i: number) => (
                          <div key={i} className="flex flex-col gap-1 p-3 rounded-md bg-muted/50 border">
                            <div className="flex justify-between items-center">
                              <span className="text-sm font-medium flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                                {a.supplierName}
                              </span>
                              <span className="text-xs text-amber-700 bg-amber-100 dark:text-amber-300 dark:bg-amber-900/50 px-2 py-0.5 rounded-full">
                                {a.assignedQty?.toLocaleString()} sets
                              </span>
                            </div>
                            <span className="text-[10px] text-muted-foreground font-mono">Contrato: {a.contractId}</span>
                          </div>
                        ))
                      ) : (
                        <div className="flex flex-col items-center justify-center p-6 text-muted-foreground gap-2 bg-muted/20 rounded-md border border-dashed">
                          <CircleOff className="w-6 h-6" />
                          <span className="text-xs">No hay asignaciones de internos</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                </div>
              </div>
            )}
          </SheetContent>
        </Sheet>
      </div>
    </PageShell>
  );
}
