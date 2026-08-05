import { useState, useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, FolderKanban, MapPin, Factory, CalendarDays } from "lucide-react";
import { getInternalsDemandProjects } from "@/functions/internals-contracts";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/internals/projects/")({
  loader: async () => {
    const res = await getInternalsDemandProjects();
    return res.projects;
  },
  component: InternalsProjectsDashboard,
});

function InternalsProjectsDashboard() {
  const projects = Route.useLoaderData();
  const [q, setQ] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState<"all" | "assigned" | "unassigned">("all");

  const filtered = useMemo(() => {
    let result = projects;
    
    if (assignmentFilter === "assigned") {
      result = result.filter((p: any) => p.contractAssignments && p.contractAssignments.length > 0);
    } else if (assignmentFilter === "unassigned") {
      result = result.filter((p: any) => !p.contractAssignments || p.contractAssignments.length === 0);
    }

    if (q) {
      const lowerQ = q.toLowerCase();
      result = result.filter((p: any) => 
        p.name?.toLowerCase().includes(lowerQ) ||
        p.projectName?.toLowerCase().includes(lowerQ) ||
        p.id?.toLowerCase().includes(lowerQ) ||
        p.name?.toLowerCase().includes(lowerQ) ||
        p.country?.toLowerCase().includes(lowerQ)
      );
    }
    
    return result;
  }, [projects, q, assignmentFilter]);

  return (
    <PageShell 
      title="Projects Demand" 
      subtitle="View project delivery schedules and calculate BOM for internal components."
    >
      <div className="flex flex-col gap-6">

        {/* Search */}
        <div className="flex items-center justify-between bg-card p-3 rounded-lg border shadow-sm">
          <div className="flex items-center gap-3">
            <div className="relative w-[300px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search projects..." 
                value={q} 
                onChange={e => setQ(e.target.value)} 
                className="pl-9 h-9" 
              />
            </div>
            <select 
              value={assignmentFilter} 
              onChange={e => setAssignmentFilter(e.target.value as any)} 
              className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="all">Todos los proyectos</option>
              <option value="assigned">Con contrato asignado</option>
              <option value="unassigned">Sin contrato</option>
            </select>
          </div>
          <div className="text-sm text-muted-foreground">
            {filtered.length} project{filtered.length === 1 ? "" : "s"} found
          </div>
        </div>

        {/* Projects Table */}
        <Card className="p-0 border-0 shadow-sm rounded-2xl bg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead className="bg-muted/10 border-b border-muted/30">
                <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-6 py-4 font-semibold">Project</th>
                  <th className="px-4 py-4 font-semibold">Destination</th>
                  <th className="px-4 py-4 font-semibold">Towers</th>
                  <th className="px-4 py-4 font-semibold">Prov. 1</th>
                  <th className="px-4 py-4 font-semibold">Cant. 1</th>
                  <th className="px-4 py-4 font-semibold">Prov. 2</th>
                  <th className="px-4 py-4 font-semibold">Cant. 2</th>
                  <th className="px-4 py-4 font-semibold text-right">Internals Req.</th>
                  <th className="px-4 py-4 font-semibold">Status</th>
                  <th className="px-4 py-4 font-semibold">Contracts</th>
                  <th className="px-6 py-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-muted/20">
                {filtered.map((p: any) => (
                  <tr key={p.id || p.projectId} className="hover:bg-muted/5 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-[14px] text-foreground flex items-center gap-2">
                        {p.name || p.projectName || p.id || p.projectId}
                      </div>
                      <div className="text-[12px] text-muted-foreground mt-1">
                        <span className="font-mono bg-muted/30 px-1.5 py-0.5 rounded text-[11px]">{p.projectKey || p.id || p.projectId}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <MapPin className="h-4 w-4" />
                        <span className="font-medium text-foreground">{p.country || "Unknown"} {p.region ? `(${p.region})` : ""}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      {p.towers && p.towers.length > 0 ? (
                        <div className="flex flex-col gap-1">
                          {p.towers.map((t: any, idx: number) => (
                            <div key={idx}>
                              <div className="font-medium">{t.count}x</div>
                              <div className="text-[11px] text-muted-foreground">{t.model}</div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <>
                          <div className="font-medium">{p.numTowers || p.wtgTotal}x</div>
                          <div className="text-[11px] text-muted-foreground">{p.towerType || p.wtgType || "Unknown"}</div>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-[12.5px] text-foreground font-semibold">{p.supplier1Name && p.supplier1Name !== "-" ? p.supplier1Name : "-"}</div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-foreground font-bold">{p.supplier1Name && p.supplier1Name !== "-" ? p.supplier1Count : "-"}</span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-[12.5px] text-foreground font-semibold">
                        <span className="text-foreground font-bold">{p.supplier2Name && p.supplier2Name !== "-" ? p.supplier2Name : "-"}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-foreground font-bold">{p.supplier2Name && p.supplier2Name !== "-" ? p.supplier2Count : "-"}</span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="font-mono font-medium text-[13px]">{p.internalsRequiredSets > 0 ? p.internalsRequiredSets : "-"}</div>
                    </td>
                    <td className="px-4 py-4">
                      <span className={cn("inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide border", 
                        p.status === "approved" ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" :
                        p.status === "in_progress" ? "bg-blue-500/10 text-blue-600 border-blue-500/20" :
                        "bg-muted/20 text-muted-foreground border-border/50"
                      )}>
                        {p.status ? p.status.charAt(0).toUpperCase() + p.status.slice(1).replace("_", " ") : "Pending"}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      {p.contractAssignments && p.contractAssignments.length > 0 ? (
                        <div className="flex flex-col gap-1">
                          {p.contractAssignments.map((a: any, i: number) => (
                            <Badge key={i} variant="outline" className="text-[10px] bg-primary/5 text-primary border-primary/20 px-1.5 py-0">
                              {a.contractName} ({a.setsAssigned})
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11.5px] text-muted-foreground italic bg-muted/20 px-2 py-1 rounded">Unassigned</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link to={`/internals/projects/${p.id}` as any}>
                        <Button variant="ghost" size="sm" className="h-8 px-3 text-[12px] font-medium rounded-lg transition-colors bg-primary/5 text-primary hover:bg-primary/10">
                          Manage
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={11} className="px-6 py-12 text-center text-muted-foreground bg-muted/5">
                      <FolderKanban className="h-8 w-8 mx-auto mb-3 opacity-20" />
                      <p>No projects match your search.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
