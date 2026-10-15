import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { PageShell } from "@/components/page-shell";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { 
  Trophy, 
  ShieldCheck, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  TrendingUp, 
  Layers, 
  Building2, 
  Coins, 
  FileText, 
  Download, 
  Search, 
  RefreshCw, 
  ArrowRight,
  Factory,
  RotateCcw,
  Sparkles,
  Award,
  Check,
  Scale
} from "lucide-react";
import { getAwardingProjects, saveAwardingDecision, type AwardingProject } from "@/functions/awarding";

export const Route = createFileRoute("/awarding")({
  loader: async () => {
    const projects = await getAwardingProjects();
    return { projects };
  },
  component: AwardingPage,
});

function AwardingPage() {
  const { projects: initialProjects } = Route.useLoaderData();
  const [projects, setProjects] = useState<AwardingProject[]>(initialProjects);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjects[0]?.id || "");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "revision_requested">("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Dialog state
  const [isSignOffModalOpen, setIsSignOffModalOpen] = useState(false);
  const [isRevisionModalOpen, setIsRevisionModalOpen] = useState(false);
  const [approverTitle, setApproverTitle] = useState("Vice President, Steel Towers");
  const [executiveNotes, setExecutiveNotes] = useState("Award authorized under FY2026 Procurement CapEx ceiling. Production slot signed.");
  const [revisionNotes, setRevisionNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedProject = useMemo(() => {
    return projects.find((p) => p.id === selectedProjectId) || projects[0];
  }, [projects, selectedProjectId]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchesStatus = statusFilter === "all" || p.status === statusFilter;
      const matchesSearch = 
        p.projectName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.country.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.recommendedManufacturer.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.towerModel.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesStatus && matchesSearch;
    });
  }, [projects, statusFilter, searchQuery]);

  // Executive KPI summary calculations
  const totalWtgScope = useMemo(() => projects.reduce((sum, p) => sum + p.wtgCount, 0), [projects]);
  const totalValueCommitted = useMemo(() => projects.reduce((sum, p) => sum + p.totalProjectCost, 0), [projects]);
  const totalSavings = useMemo(() => projects.reduce((sum, p) => sum + p.savingsTotal, 0), [projects]);
  const avgSavingsPercent = useMemo(() => {
    const totalBudget = projects.reduce((sum, p) => sum + p.targetBudgetTotal, 0);
    return totalBudget > 0 ? Number(((totalSavings / totalBudget) * 100).toFixed(1)) : 0;
  }, [projects, totalSavings]);
  const pendingCount = useMemo(() => projects.filter((p) => p.status === "pending").length, [projects]);

  const handleApproveSignOff = async () => {
    if (!selectedProject) return;
    setIsSubmitting(true);
    try {
      await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: "approved",
          approvedBy: approverTitle,
          targetBudgetEur: selectedProject.targetBudgetTotal,
          finalAwardedEur: selectedProject.totalProjectCost,
          awardedManufacturer: selectedProject.recommendedManufacturer,
          rationale: selectedProject.rationale || undefined,
          executiveNotes: executiveNotes || "Executive OK granted.",
        }
      });

      // Update local state
      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                status: "approved",
                approvedBy: approverTitle,
                approvedAt: new Date().toISOString().split("T")[0],
                executiveNotes: executiveNotes,
              }
            : p
        )
      );
      setIsSignOffModalOpen(false);
    } catch (e: any) {
      alert("Error: " + e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestRevision = async () => {
    if (!selectedProject) return;
    setIsSubmitting(true);
    try {
      await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: "revision_requested",
          approvedBy: approverTitle,
          targetBudgetEur: selectedProject.targetBudgetTotal,
          finalAwardedEur: selectedProject.totalProjectCost,
          awardedManufacturer: selectedProject.recommendedManufacturer,
          rationale: selectedProject.rationale || undefined,
          executiveNotes: revisionNotes || "Re-negotiation requested by presidency.",
        }
      });

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                status: "revision_requested",
                executiveNotes: revisionNotes,
              }
            : p
        )
      );
      setIsRevisionModalOpen(false);
    } catch (e: any) {
      alert("Error: " + e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageShell
      title="Awarding Committee — Executive Decision Room"
      subtitle="Executive sign-off, consolidated decision matrix & final project approval for Steel Towers Presidency and Vice Presidency."
    >
      <div className="space-y-6">
        {/* Top Executive KPI Control Tower */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card className="bg-card border-border/80 shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Projects In Scope</p>
                <p className="text-2xl font-bold mt-1 text-foreground">{projects.length}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Decision ready</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                <Layers className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border/80 shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total WTG Volume</p>
                <p className="text-2xl font-bold mt-1 text-foreground">{totalWtgScope} <span className="text-sm font-normal text-muted-foreground">WTG</span></p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Across all markets</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-chart-1/10 flex items-center justify-center text-chart-1">
                <Factory className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border/80 shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Committed Value</p>
                <p className="text-2xl font-bold mt-1 text-foreground">
                  € {(totalValueCommitted / 1_000_000).toFixed(1)}M
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Total tower package</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-chart-3/10 flex items-center justify-center text-chart-3">
                <Coins className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border/80 shadow-xs border-success/30 bg-success/5">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-success">Negotiated Savings</p>
                <p className="text-2xl font-bold mt-1 text-success">
                  +€ {(totalSavings / 1_000_000).toFixed(2)}M
                </p>
                <p className="text-[11px] font-medium text-success/80 mt-0.5">
                  +{avgSavingsPercent}% vs target budget
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-success/20 flex items-center justify-center text-success">
                <TrendingUp className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card className={`bg-card border-border/80 shadow-xs ${pendingCount > 0 ? "border-amber-500/40 bg-amber-500/5" : ""}`}>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Action Required</p>
                <p className={`text-2xl font-bold mt-1 ${pendingCount > 0 ? "text-amber-500" : "text-foreground"}`}>
                  {pendingCount}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Pending VP sign-off</p>
              </div>
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${pendingCount > 0 ? "bg-amber-500/20 text-amber-500" : "bg-muted text-muted-foreground"}`}>
                <Clock className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <Button
              size="sm"
              variant={statusFilter === "all" ? "default" : "outline"}
              onClick={() => setStatusFilter("all")}
              className="text-xs h-8"
            >
              All Projects ({projects.length})
            </Button>
            <Button
              size="sm"
              variant={statusFilter === "pending" ? "default" : "outline"}
              onClick={() => setStatusFilter("pending")}
              className={`text-xs h-8 ${statusFilter !== "pending" && pendingCount > 0 ? "text-amber-500 border-amber-500/40 hover:bg-amber-500/10" : ""}`}
            >
              <Clock className="w-3.5 h-3.5 mr-1" />
              Pending Sign-Off ({pendingCount})
            </Button>
            <Button
              size="sm"
              variant={statusFilter === "approved" ? "default" : "outline"}
              onClick={() => setStatusFilter("approved")}
              className="text-xs h-8"
            >
              <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-success" />
              Approved ({projects.filter((p) => p.status === "approved").length})
            </Button>
            <Button
              size="sm"
              variant={statusFilter === "revision_requested" ? "default" : "outline"}
              onClick={() => setStatusFilter("revision_requested")}
              className="text-xs h-8"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1 text-destructive" />
              Revision ({projects.filter((p) => p.status === "revision_requested").length})
            </Button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search project, model, country..."
              className="h-8 pl-8 text-xs bg-background"
            />
          </div>
        </div>

        {/* Main Decision Matrix Workstation */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Projects Candidate List (4 Cols) */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
              <span className="font-semibold uppercase tracking-wider">Candidate Projects ({filteredProjects.length})</span>
              <span>Sorted by committee priority</span>
            </div>

            <div className="space-y-2.5 max-h-[750px] overflow-y-auto pr-1">
              {filteredProjects.map((p) => {
                const isSelected = p.id === selectedProject?.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedProjectId(p.id)}
                    className={`cursor-pointer rounded-xl border p-4 transition-all ${
                      isSelected
                        ? "border-primary bg-primary/5 shadow-md ring-1 ring-primary/30"
                        : "border-border bg-card hover:border-primary/40 hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-foreground">{p.projectName}</span>
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">
                            {p.country}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {p.wtgCount} WTG · {p.towerModel}
                        </p>
                      </div>

                      {p.status === "approved" ? (
                        <Badge className="bg-success/15 text-success border-success/30 text-[10px] uppercase font-semibold">
                          <CheckCircle2 className="w-3 h-3 mr-1" /> Awarded
                        </Badge>
                      ) : p.status === "revision_requested" ? (
                        <Badge className="bg-destructive/15 text-destructive border-destructive/30 text-[10px] uppercase font-semibold">
                          <RotateCcw className="w-3 h-3 mr-1" /> Revision
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-500/15 text-amber-500 border-amber-500/30 text-[10px] uppercase font-semibold animate-pulse">
                          <Clock className="w-3 h-3 mr-1" /> Pending OK
                        </Badge>
                      )}
                    </div>

                    <div className="mt-3 pt-3 border-t border-border/50 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">Proposed Mfr</span>
                        <span className="font-semibold text-foreground truncate block">{p.recommendedManufacturer}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">Cost / Tower</span>
                        <span className="font-bold text-foreground">€ {p.costPerTower.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">ExWorks: {p.deliveryDate}</span>
                      <span className="text-success font-medium flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" />
                        Saving: +{p.savingsPercent}% (€{(p.savingsTotal / 1000).toFixed(0)}k)
                      </span>
                    </div>
                  </div>
                );
              })}

              {filteredProjects.length === 0 && (
                <div className="p-8 text-center text-muted-foreground border border-dashed rounded-xl bg-muted/20">
                  <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm font-medium">No projects found matching the filter</p>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Executive Decision Deck / One-Pager (7 Cols) */}
          <div className="lg:col-span-7">
            {selectedProject ? (
              <Card className="border-border shadow-md bg-card overflow-hidden">
                {/* Header Banner */}
                <div className="bg-muted/40 p-5 border-b border-border">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-primary">Executive Committee Pitch</span>
                        <span className="text-muted-foreground">•</span>
                        <span className="text-xs text-muted-foreground font-mono">{selectedProject.projectKey}</span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground mt-1">
                        {selectedProject.projectName}
                      </h2>
                      <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                        {selectedProject.wtgCount} WTG · {selectedProject.towerModel} · Destination: {selectedProject.country} ({selectedProject.region})
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      {selectedProject.status === "approved" ? (
                        <div className="inline-flex flex-col items-start sm:items-end">
                          <Badge className="bg-success text-success-foreground px-3 py-1 text-xs font-bold shadow-xs flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4" /> OFFICIALLY AWARDED
                          </Badge>
                          <span className="text-[10px] text-muted-foreground mt-1">
                            Approved by {selectedProject.approvedBy || "VP"} on {selectedProject.approvedAt}
                          </span>
                        </div>
                      ) : selectedProject.status === "revision_requested" ? (
                        <div className="inline-flex flex-col items-start sm:items-end">
                          <Badge className="bg-destructive text-destructive-foreground px-3 py-1 text-xs font-bold shadow-xs flex items-center gap-1.5">
                            <RotateCcw className="w-4 h-4" /> REVISION REQUESTED
                          </Badge>
                          <span className="text-[10px] text-muted-foreground mt-1">
                            Awaiting supplier re-negotiation
                          </span>
                        </div>
                      ) : (
                        <div className="inline-flex flex-col items-start sm:items-end">
                          <Badge className="bg-amber-500 text-amber-950 px-3 py-1 text-xs font-bold shadow-xs flex items-center gap-1.5 animate-pulse">
                            <Clock className="w-4 h-4" /> PENDING VP SIGN-OFF
                          </Badge>
                          <span className="text-[10px] text-muted-foreground mt-1">
                            Defense ready for decision
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <CardContent className="p-6 space-y-6">
                  {/* Financial KPI Highlight Deck */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 text-left">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-primary block">Cost / Tower</span>
                      <span className="text-lg sm:text-xl font-bold text-foreground block mt-1">
                        € {selectedProject.costPerTower.toLocaleString()}
                      </span>
                      <span className="text-[10px] text-muted-foreground">All-in component landed</span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-muted/40 border border-border text-left">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground block">Target Budget</span>
                      <span className="text-lg sm:text-xl font-bold text-foreground block mt-1">
                        € {selectedProject.targetBudgetPerTower.toLocaleString()}
                      </span>
                      <span className="text-[10px] text-muted-foreground">Target / tower ceiling</span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-muted/40 border border-border text-left">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground block">Project Total</span>
                      <span className="text-lg sm:text-xl font-bold text-foreground block mt-1">
                        € {(selectedProject.totalProjectCost / 1_000_000).toFixed(2)}M
                      </span>
                      <span className="text-[10px] text-muted-foreground">{selectedProject.wtgCount} towers package</span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-success/10 border border-success/30 text-left">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-success block">Net Savings</span>
                      <span className="text-lg sm:text-xl font-bold text-success block mt-1">
                        +€ {(selectedProject.savingsTotal / 1000).toFixed(0)}k
                      </span>
                      <span className="text-[10px] font-semibold text-success/80">+{selectedProject.savingsPercent}% under budget</span>
                    </div>
                  </div>

                  {/* Proposed Manufacturer & Execution Profile */}
                  <div className="p-4 rounded-xl border border-border bg-muted/20">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-primary" />
                        <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">Award Proposal: Tower Manufacturer</h4>
                      </div>
                      <Badge variant="outline" className="text-[11px] font-mono">
                        Lead time: {selectedProject.transitTimeWeeks} wks transit
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <span className="text-[10px] text-muted-foreground uppercase block">Selected Manufacturer</span>
                        <span className="font-semibold text-foreground text-sm">{selectedProject.recommendedManufacturer}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground uppercase block">Facility Location</span>
                        <span className="font-medium text-foreground">{selectedProject.plantLocation}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground uppercase block">ExWorks Delivery</span>
                        <span className="font-medium text-foreground">{selectedProject.deliveryDate}</span>
                      </div>
                    </div>
                  </div>

                  {/* 4 Pillars Engineering & Cost Breakdown Table */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                        <Scale className="w-3.5 h-3.5 text-primary" />
                        4-Pillar Engineering & Cost Breakdown
                      </h4>
                      <span className="text-[11px] text-muted-foreground font-mono">100% Sourced</span>
                    </div>

                    <div className="border border-border rounded-xl overflow-hidden shadow-xs">
                      <Table>
                        <TableHeader className="bg-muted/50">
                          <TableRow className="text-[11px]">
                            <TableHead className="py-2">Pillar / Commodity</TableHead>
                            <TableHead className="py-2">Assigned Sourcing Partner & Spec</TableHead>
                            <TableHead className="py-2 text-right">Cost / Tower</TableHead>
                            <TableHead className="py-2 text-right">Project Total</TableHead>
                            <TableHead className="py-2 text-right w-20">Share</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody className="text-xs">
                          {selectedProject.pillars.map((pillar) => (
                            <TableRow key={pillar.pillar} className="hover:bg-muted/20">
                              <TableCell className="font-semibold text-foreground py-2.5">
                                {pillar.name}
                              </TableCell>
                              <TableCell className="py-2.5">
                                <div className="font-medium text-foreground">{pillar.provider}</div>
                                <div className="text-[10.5px] text-muted-foreground truncate max-w-xs">{pillar.spec}</div>
                              </TableCell>
                              <TableCell className="text-right font-medium text-foreground py-2.5">
                                € {pillar.costPerTower.toLocaleString()}
                              </TableCell>
                              <TableCell className="text-right font-mono text-muted-foreground py-2.5">
                                € {(pillar.totalCost / 1000).toFixed(0)}k
                              </TableCell>
                              <TableCell className="text-right py-2.5">
                                <div className="flex items-center justify-end gap-1.5">
                                  <span className="font-mono text-[11px] text-muted-foreground">{pillar.percentage}%</span>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                          <TableRow className="bg-muted/40 font-bold border-t border-border">
                            <TableCell colSpan={2} className="py-2.5 text-foreground">
                              TOTAL LANDED TOWER PACKAGE
                            </TableCell>
                            <TableCell className="text-right text-primary py-2.5 text-sm">
                              € {selectedProject.costPerTower.toLocaleString()}
                            </TableCell>
                            <TableCell className="text-right text-primary py-2.5 text-sm">
                              € {(selectedProject.totalProjectCost / 1000).toFixed(0)}k
                            </TableCell>
                            <TableCell className="text-right py-2.5">100%</TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </div>
                  </div>

                  {/* Defense & Rationale Section */}
                  <div className="p-4 rounded-xl border border-border/80 bg-muted/10 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-chart-1" />
                      Executive Business Case & Rationale
                    </h4>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {selectedProject.rationale || "Technical committee evaluation completed. Supplier possesses proven serial track record for this tower model with verified weld NDT pass rates."}
                    </p>
                  </div>

                  {/* Official Signed Stamp / Executive Notes (if already approved) */}
                  {selectedProject.status === "approved" && (
                    <div className="p-4 rounded-xl border border-success/40 bg-success/5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-success flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-success" />
                          Executive Sign-off Certificate
                        </span>
                        <span className="text-[11px] text-success/80 font-mono">PO RELEASE AUTHORIZED</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        <strong className="text-foreground">Signed by:</strong> {selectedProject.approvedBy} ({selectedProject.approvedAt})
                      </p>
                      {selectedProject.executiveNotes && (
                        <p className="text-xs italic text-muted-foreground border-l-2 border-success pl-2 mt-1">
                          "{selectedProject.executiveNotes}"
                        </p>
                      )}
                    </div>
                  )}

                  {/* Revision notes (if rejected/in revision) */}
                  {selectedProject.status === "revision_requested" && selectedProject.executiveNotes && (
                    <div className="p-4 rounded-xl border border-destructive/40 bg-destructive/5 space-y-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-destructive flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5 text-destructive" />
                        Presidency Instructions for Re-negotiation
                      </span>
                      <p className="text-xs text-destructive/90 mt-1">
                        "{selectedProject.executiveNotes}"
                      </p>
                    </div>
                  )}
                </CardContent>

                {/* Footer Action Bar for VP / Presidency */}
                <CardFooter className="bg-muted/40 p-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-muted-foreground flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary" />
                    <span>Decision room secured · Audit log active</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => window.print()}
                      className="text-xs h-9"
                    >
                      <Download className="w-3.5 h-3.5 mr-1.5" />
                      Export Pitch Deck
                    </Button>

                    {selectedProject.status === "pending" && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setIsRevisionModalOpen(true)}
                          className="text-xs h-9 text-destructive hover:bg-destructive/10 border-destructive/30"
                        >
                          <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                          Request Revision
                        </Button>

                        <Button
                          size="sm"
                          onClick={() => setIsSignOffModalOpen(true)}
                          className="text-xs h-9 bg-success hover:bg-success/90 text-success-foreground font-semibold px-4 shadow-sm"
                        >
                          <CheckCircle2 className="w-4 h-4 mr-1.5" />
                          Approve & Sign-Off Award
                        </Button>
                      </>
                    )}

                    {selectedProject.status === "approved" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsSignOffModalOpen(true)}
                        className="text-xs h-9 text-muted-foreground"
                      >
                        Modify Sign-off Notes
                      </Button>
                    )}

                    {selectedProject.status === "revision_requested" && (
                      <Button
                        size="sm"
                        onClick={() => setIsSignOffModalOpen(true)}
                        className="text-xs h-9 bg-primary text-primary-foreground font-semibold px-4 shadow-sm"
                      >
                        <CheckCircle2 className="w-4 h-4 mr-1.5" />
                        Re-evaluate & Approve
                      </Button>
                    )}
                  </div>
                </CardFooter>
              </Card>
            ) : (
              <div className="p-12 text-center border border-dashed rounded-xl bg-card">
                <Trophy className="w-12 h-12 text-muted-foreground/40 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-foreground">Select a candidate project</h3>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                  Choose a project from the left candidate list to review its complete 4-pillar cost breakdown and submit executive sign-off.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Executive Approval & Sign-Off */}
      <Dialog open={isSignOffModalOpen} onOpenChange={setIsSignOffModalOpen}>
        <DialogContent className="max-w-md bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
              <ShieldCheck className="w-5 h-5 text-success" />
              Executive Awarding Sign-Off
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Official approval for {selectedProject?.projectName} ({selectedProject?.wtgCount} WTG).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="p-3 bg-success/10 border border-success/30 rounded-lg">
              <div className="flex justify-between items-center text-xs font-semibold text-success">
                <span>Award Value:</span>
                <span>€ {selectedProject?.totalProjectCost.toLocaleString()}</span>
              </div>
              <div className="flex justify-between items-center text-[11px] text-muted-foreground mt-1">
                <span>Recommended Manufacturer:</span>
                <span className="font-medium text-foreground">{selectedProject?.recommendedManufacturer}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase">Signing Authority Title</label>
              <Input
                value={approverTitle}
                onChange={(e) => setApproverTitle(e.target.value)}
                placeholder="e.g. Vice President, Steel Towers"
                className="h-8 text-xs bg-background"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase">Executive Approval Notes</label>
              <Textarea
                rows={3}
                value={executiveNotes}
                onChange={(e) => setExecutiveNotes(e.target.value)}
                placeholder="Add formal PO release authorization or committee comments..."
                className="text-xs bg-background resize-none"
              />
            </div>
          </div>

          <DialogFooter className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsSignOffModalOpen(false)}
              className="text-xs h-8"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={isSubmitting}
              onClick={handleApproveSignOff}
              className="text-xs h-8 bg-success hover:bg-success/90 text-success-foreground font-semibold px-4"
            >
              {isSubmitting ? "Signing..." : "Confirm & Sign-Off Award"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Request Revision */}
      <Dialog open={isRevisionModalOpen} onOpenChange={setIsRevisionModalOpen}>
        <DialogContent className="max-w-md bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2 text-destructive">
              <RotateCcw className="w-5 h-5 text-destructive" />
              Request Negotiation & Revision
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Return {selectedProject?.projectName} to the procurement team with executive instructions.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase">Revision Instructions & Targets</label>
              <Textarea
                rows={4}
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
                placeholder="Specify required adjustments (e.g., target conversion cost below €60k/tower, explore alternative mill CIF pricing, or re-check transport permits)..."
                className="text-xs bg-background resize-none"
              />
            </div>
          </div>

          <DialogFooter className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsRevisionModalOpen(false)}
              className="text-xs h-8"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={isSubmitting || !revisionNotes.trim()}
              onClick={handleRequestRevision}
              className="text-xs h-8 bg-destructive hover:bg-destructive/90 text-destructive-foreground font-semibold px-4"
            >
              {isSubmitting ? "Submitting..." : "Send Revision Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
