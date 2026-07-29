import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { getInternalsDemandProjects } from "@/functions/internals-contracts";
import { getTowersCatalog } from "@/functions/internals-catalog";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, MapPin, Factory, CalendarDays, Package, Box, AlertTriangle } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export const Route = createFileRoute("/internals/projects/$id")({
  loader: async ({ params }) => {
    const projects = await getInternalsDemandProjects();
    const project = projects.find((p: any) => p.id === params.id || p.projectId === params.id || p.projectKey === params.id);
    if (!project) throw new Error("Project not found");
    const towersCatalog = await getTowersCatalog();
    return { project, towersCatalog };
  },
  component: InternalsProjectDetail,
});

function InternalsProjectDetail() {
  const { project, towersCatalog } = Route.useLoaderData();

  const bom = useMemo(() => {
    const towersToProcess = project.towers && project.towers.length > 0 
      ? project.towers 
      : [{ model: project.towerType || project.wtgType || "Generic", count: project.numTowers || project.wtgTotal || 1 }];

    const aggregatedComponents = new Map<string, any>();
    const matchedModels: string[] = [];
    const unmatchedModels: string[] = [];

    towersToProcess.forEach((tw: any) => {
      // Find matching catalog tower
      const towerMatch = towersCatalog.find(t => tw.model && tw.model.includes(t.model));
      
      if (towerMatch) {
        matchedModels.push(`${towerMatch.platform} / ${towerMatch.model}`);

        // Add components to the aggregate map
        towerMatch.components.forEach(c => {
          const existing = aggregatedComponents.get(c.name);
          const addedQty = c.qty * tw.count;
          if (existing) {
            existing.totalQty += addedQty;
          } else {
            aggregatedComponents.set(c.name, {
              ...c,
              totalQty: addedQty
            });
          }
        });
      } else {
        unmatchedModels.push(tw.model);
      }
    });

    return {
      matchedModels: Array.from(new Set(matchedModels)).join(", "),
      unmatchedModels: Array.from(new Set(unmatchedModels)),
      components: Array.from(aggregatedComponents.values())
    };
  }, [project.towers, project.towerType, project.wtgType, project.numTowers, project.wtgTotal]);

  return (
    <PageShell breadcrumbs={[
      { label: "Internals", href: "/internals" },
      { label: "Projects", href: "/internals/projects" },
      { label: project.name || project.projectName || project.id || project.projectId }
    ]}>
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col gap-4">
          <Link to="/internals/projects" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 w-fit">
            <ArrowLeft className="h-4 w-4" /> Back to projects
          </Link>
          
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-3">
                {project.name || project.projectName || project.id || project.projectId}
              </h1>
              <p className="text-muted-foreground mt-1 flex items-center gap-2">
                <Badge variant="outline">{project.id || project.projectKey || project.projectId}</Badge>
              </p>
            </div>
          </div>
        </div>

        {/* Info Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          <Card className="p-4 flex flex-col gap-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1"><MapPin className="h-3 w-3"/> Location</p>
            <p className="font-semibold">{project.country || "Unknown"} {project.region ? `(${project.region})` : ""}</p>
          </Card>
          <Card className="p-4 flex flex-col gap-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1"><CalendarDays className="h-3 w-3"/> Ex-Works</p>
            <p className="font-semibold">{project.deliveryDate ? new Date(project.deliveryDate).toLocaleDateString() : "TBD"}</p>
          </Card>
          <Card className="p-4 flex flex-col gap-1 h-full">
            <p className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1"><Factory className="h-3 w-3"/> Tower Model</p>
            <p className="font-semibold text-sm">
              {project.towers && project.towers.length > 0 
                ? project.towers.map((t: any) => `${t.model} (${t.count}x)`).join(", ")
                : (project.towerType || project.wtgType || "Unknown")}
            </p>
          </Card>
          <Card className="p-4 flex flex-col gap-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1"><Package className="h-3 w-3"/> Total Qty</p>
            <p className="font-semibold">{project.numTowers || project.wtgTotal} Towers</p>
          </Card>
          <Card className="p-4 flex flex-col gap-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1"><Factory className="h-3 w-3"/> Torrero 1</p>
            <p className="font-semibold">{project.supplier1Name && project.supplier1Name !== "-" ? project.supplier1Name : "Unassigned"}</p>
            {project.supplier1Name && project.supplier1Name !== "-" && (
              <p className="text-[11px] text-muted-foreground">{project.supplier1Count} Towers</p>
            )}
          </Card>
          <Card className="p-4 flex flex-col gap-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1"><Factory className="h-3 w-3"/> Torrero 2</p>
            <p className="font-semibold">{project.supplier2Name && project.supplier2Name !== "-" ? project.supplier2Name : "Unassigned"}</p>
            {project.supplier2Name && project.supplier2Name !== "-" && (
              <p className="text-[11px] text-muted-foreground">{project.supplier2Count} Towers</p>
            )}
          </Card>
        </div>

        {/* BOM Section */}
        <div className="mt-4">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <Box className="h-5 w-5 text-primary" />
            Estimated Bill of Materials (BOM)
          </h2>
          <div className="flex flex-col gap-4">
            {bom.unmatchedModels.length > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Warning</AlertTitle>
                <AlertDescription>
                  The following tower models from this project did not match any generic models in the base catalog: 
                  <strong> {bom.unmatchedModels.join(", ")}</strong>. 
                  Therefore, no BOM was calculated for them.
                </AlertDescription>
              </Alert>
            )}

            {bom.components.length > 0 && (
              <Card className="border shadow-sm overflow-hidden">
                <div className="bg-muted/30 p-4 border-b flex flex-col gap-3">
                  <p className="text-sm text-muted-foreground">
                    Based on matched catalog models: <strong className="text-foreground">{bom.matchedModels || "None"}</strong> 
                    <span className="mx-2">•</span> 
                    Total Towers: <strong className="text-foreground">{project.numTowers || project.wtgTotal}x</strong>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Assigned Internals:</span>
                    {project.contractAssignments && project.contractAssignments.length > 0 ? (
                      project.contractAssignments.map((a: any, i: number) => (
                        <Badge key={i} variant="outline" className="bg-primary/5 text-primary border-primary/20 font-medium">
                          {a.contractName} ({a.setsAssigned} sets)
                        </Badge>
                      ))
                    ) : (
                      <Badge variant="outline" className="bg-muted/20 text-muted-foreground font-medium">Unassigned</Badge>
                    )}
                  </div>
                </div>
                <Table>
                  <TableHeader className="bg-muted/10">
                    <TableRow>
                      <TableHead>Component Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Qty Per Tower</TableHead>
                      <TableHead className="text-right font-bold text-primary">Total Project Demand</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bom.components.map((c, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{c.name}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="font-normal">{c.category}</Badge>
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">{c.qty}</TableCell>
                        <TableCell className="text-right font-bold">{c.totalQty.toLocaleString()}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            )}
          </div>
        </div>

      </div>
    </PageShell>
  );
}
