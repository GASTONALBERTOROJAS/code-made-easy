import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo, useRef, type ReactNode } from "react";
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
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Factory,
  RotateCcw,
  Sparkles,
  Award,
  Check,
  Scale,
  MessageSquare,
  History,
  Send,
  User,
  ThumbsUp,
  Star,
  CheckCheck,
  Info,
  AtSign,
  Truck,
  ExternalLink,
  FileSpreadsheet
} from "lucide-react";
import type { AwardingComment, AwardingHistoryEvent, AwardingDecisionBidder } from "@/functions/awarding";
import { getAwardingProjects, saveAwardingDecision, type AwardingProject } from "@/functions/awarding";
import { useRole, REAL_USERS, type UserProfile } from "@/lib/role";
import { useNotifications } from "@/lib/hooks/use-notifications";
import { toast } from "sonner";

function renderCommentWithMentions(content: string): ReactNode {
  const mentionRegex = /@([A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)*)/g;
  const parts: (string | ReactNode)[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = mentionRegex.exec(content)) !== null) {
    const rawMatch = match[0];
    const rawName = match[1];

    const matchedUser = REAL_USERS.find(
      (u) =>
        u.name.toLowerCase() === rawName.toLowerCase() ||
        u.name.toLowerCase().startsWith(rawName.toLowerCase()) ||
        rawName.toLowerCase().startsWith(u.name.toLowerCase()) ||
        u.name.toLowerCase().includes(rawName.toLowerCase())
    );

    if (matchedUser || rawName.length > 2) {
      if (match.index > lastIndex) {
        parts.push(content.substring(lastIndex, match.index));
      }
      parts.push(
        <span
          key={match.index}
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md font-semibold text-primary bg-primary/10 border border-primary/25 text-[11px] hover:bg-primary/20 transition-colors shadow-2xs align-baseline"
          title={matchedUser ? `${matchedUser.name} — ${matchedUser.roleTitle} (${matchedUser.department})` : `@${rawName}`}
        >
          <span className="text-[10px] text-primary/70">@</span>
          <span>{rawName}</span>
        </span>
      );
      lastIndex = match.index + rawMatch.length;
    }
  }

  if (lastIndex < content.length) {
    parts.push(content.substring(lastIndex));
  }

  return parts.length > 0 ? parts : content;
}

export const Route = createFileRoute("/awarding")({
  loader: async () => {
    const projects = await getAwardingProjects();
    return { projects };
  },
  component: AwardingPage,
});

function AwardingPage() {
  const { projects: initialProjects } = Route.useLoaderData();
  const { currentUser, setCurrentUser, teamMembers } = useRole();
  const [projects, setProjects] = useState<AwardingProject[]>(initialProjects);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "revision_requested">("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Active approval view tab: default to decision_matrix
  const [activeDetailTab, setActiveDetailTab] = useState<"decision_matrix" | "overview" | "comments" | "history">("decision_matrix");

  // Comments feed state
  const [newCommentText, setNewCommentText] = useState("");
  const { addNotification } = useNotifications();

  // Mention system state (@tagging)
  const [mentionSearch, setMentionSearch] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const filteredMentionUsers = useMemo(() => {
    if (mentionSearch === null) return [];
    const q = mentionSearch.toLowerCase().trim();
    if (!q) return REAL_USERS;
    return REAL_USERS.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.roleTitle.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
    );
  }, [mentionSearch]);

  const insertMention = (name: string) => {
    const textarea = textareaRef.current;
    const val = newCommentText;
    const cursorPos = textarea?.selectionStart ?? val.length;
    const textBefore = val.slice(0, cursorPos);
    const textAfter = val.slice(cursorPos);

    const atIndex = textBefore.lastIndexOf("@");
    let newBefore = textBefore;
    if (atIndex !== -1) {
      newBefore = textBefore.slice(0, atIndex) + `@${name} `;
    } else {
      newBefore = (textBefore.endsWith(" ") || textBefore === "" ? textBefore : textBefore + " ") + `@${name} `;
    }

    const nextVal = newBefore + textAfter;
    setNewCommentText(nextVal);
    setMentionSearch(null);

    setTimeout(() => {
      if (textarea) {
        textarea.focus();
        const newPos = newBefore.length;
        textarea.setSelectionRange(newPos, newPos);
      }
    }, 0);
  };

  const handleCommentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setNewCommentText(val);
    const cursorPos = e.target.selectionStart;
    const textBeforeCursor = val.slice(0, cursorPos);
    const atIndex = textBeforeCursor.lastIndexOf("@");

    if (atIndex !== -1) {
      const charBeforeAt = atIndex > 0 ? textBeforeCursor[atIndex - 1] : " ";
      if (/\s/.test(charBeforeAt) || atIndex === 0) {
        const query = textBeforeCursor.slice(atIndex + 1);
        if (!query.includes("\n") && query.length < 30) {
          setMentionSearch(query);
          setMentionIndex(0);
          return;
        }
      }
    }
    setMentionSearch(null);
  };

  const handleCommentKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionSearch !== null && filteredMentionUsers.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionIndex((prev) => (prev + 1) % filteredMentionUsers.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionIndex((prev) => (prev - 1 + filteredMentionUsers.length) % filteredMentionUsers.length);
      } else if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        insertMention(filteredMentionUsers[mentionIndex].name);
      } else if (e.key === "Escape") {
        e.preventDefault();
        setMentionSearch(null);
      }
    }
  };

  // Dialog state
  const [isSignOffModalOpen, setIsSignOffModalOpen] = useState(false);
  const [isRevisionModalOpen, setIsRevisionModalOpen] = useState(false);
  const [isLogisticsModalOpen, setIsLogisticsModalOpen] = useState(false);
  const [approverTitle, setApproverTitle] = useState("Roberto De Castro (Steel Towers Director)");
  const [executiveNotes, setExecutiveNotes] = useState("Award authorized under FY2026 Procurement CapEx ceiling. Production slot signed.");
  const [revisionNotes, setRevisionNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  const selectedProject = useMemo(() => {
    if (!selectedProjectId) return null;
    return projects.find((p) => p.id === selectedProjectId) || null;
  }, [projects, selectedProjectId]);

  const currentIndex = useMemo(() => {
    if (!selectedProject) return -1;
    return filteredProjects.findIndex((p) => p.id === selectedProject.id);
  }, [filteredProjects, selectedProject]);

  const prevProject = currentIndex > 0 ? filteredProjects[currentIndex - 1] : null;
  const nextProject = currentIndex >= 0 && currentIndex < filteredProjects.length - 1 ? filteredProjects[currentIndex + 1] : null;

  // Executive KPI summary calculations
  const totalWtgScope = useMemo(() => projects.reduce((sum, p) => sum + p.wtgCount, 0), [projects]);
  const totalValueCommitted = useMemo(() => projects.reduce((sum, p) => sum + p.totalProjectCost, 0), [projects]);
  const totalSavings = useMemo(() => projects.reduce((sum, p) => sum + p.savingsTotal, 0), [projects]);
  const avgSavingsPercent = useMemo(() => {
    const totalBudget = projects.reduce((sum, p) => sum + p.targetBudgetTotal, 0);
    return totalBudget > 0 ? Number(((totalSavings / totalBudget) * 100).toFixed(1)) : 0;
  }, [projects, totalSavings]);
  const pendingCount = useMemo(() => projects.filter((p) => p.status === "pending").length, [projects]);

  const handleAddComment = () => {
    if (!selectedProject || !newCommentText.trim()) return;
    const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
    const newCmt: AwardingComment = {
      id: `cmt-${Date.now()}`,
      author: currentUser.name,
      role: currentUser.roleTitle,
      timestamp: nowStr,
      content: newCommentText.trim(),
      type: "general"
    };

    const newHist: AwardingHistoryEvent = {
      id: `hist-${Date.now()}`,
      timestamp: nowStr,
      user: `${currentUser.name} (${currentUser.roleTitle})`,
      action: "Committee Note Recorded",
      details: newCommentText.trim().substring(0, 100) + (newCommentText.length > 100 ? "..." : ""),
      type: "status"
    };

    // Scan for mentions and notify tagged users
    const mentionRegex = /@([A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)*)/g;
    const mentionedMatches = newCommentText.match(mentionRegex) || [];
    const mentionedNames = [...new Set(mentionedMatches.map((m) => m.slice(1)))];

    if (mentionedNames.length > 0) {
      mentionedNames.forEach((name) => {
        addNotification({
          type: "mention",
          severity: "INFO",
          message: `${currentUser.name} tagged you in ${selectedProject.projectName}`,
          context: [
            `Project: ${selectedProject.projectName}`,
            `Note: "${newCommentText.trim().substring(0, 100)}${newCommentText.length > 100 ? "..." : ""}"`,
            `Author: ${currentUser.name} (${currentUser.roleTitle})`,
          ],
          relatedProjectId: selectedProject.projectKey,
        });
      });

      toast.success(`Tagged ${mentionedNames.map((n) => `@${n}`).join(", ")}`, {
        description: `Notification dispatched to ${mentionedNames.length} colleague(s) in Nordex ERP.`,
      });
    }

    setProjects((prev) =>
      prev.map((p) =>
        p.id === selectedProject.id
          ? {
              ...p,
              comments: [...(p.comments || []), newCmt],
              history: [...(p.history || []), newHist]
            }
          : p
      )
    );
    setNewCommentText("");
    setMentionSearch(null);
  };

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

      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const approvalComment: AwardingComment = {
        id: `cmt-${Date.now()}`,
        author: approverTitle,
        role: "Approving Authority",
        timestamp: nowStr,
        content: executiveNotes || "Award authorized under FY2026 Procurement CapEx ceiling. Production slot signed.",
        type: "approval"
      };
      const approvalHistory: AwardingHistoryEvent = {
        id: `hist-${Date.now()}`,
        timestamp: nowStr,
        user: approverTitle,
        action: "Official Award Sign-Off Approved",
        details: `Executive sign-off granted by ${approverTitle}. PO release authorized.`,
        type: "approval"
      };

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
                comments: [...(p.comments || []), approvalComment],
                history: [...(p.history || []), approvalHistory]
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

      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const revisionComment: AwardingComment = {
        id: `cmt-${Date.now()}`,
        author: approverTitle,
        role: "Committee Review",
        timestamp: nowStr,
        content: revisionNotes || "Re-negotiation requested by presidency.",
        type: "revision"
      };
      const revisionHistory: AwardingHistoryEvent = {
        id: `hist-${Date.now()}`,
        timestamp: nowStr,
        user: approverTitle,
        action: "Revision & Re-negotiation Requested",
        details: revisionNotes || "Re-negotiation requested by committee.",
        type: "revision"
      };

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                status: "revision_requested",
                executiveNotes: revisionNotes,
                comments: [...(p.comments || []), revisionComment],
                history: [...(p.history || []), revisionHistory]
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
      subtitle="Executive sign-off, consolidated decision matrix & final project approval for Steel Towers Sourcing & Procurement Committee."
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
                <p className="text-[11px] text-muted-foreground mt-0.5">Pending approval</p>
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
              Pending ({pendingCount})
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

        {/* CANDIDATE PROJECTS CATALOG (FULL WIDTH) */}
        {!selectedProject && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
              <span className="font-semibold uppercase tracking-wider text-foreground">
                Proyectos Candidatos ({filteredProjects.length})
              </span>
              <span>Haz clic en un proyecto para abrir su Decision Matrix y expediente completo</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredProjects.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedProjectId(p.id)}
                  className="group cursor-pointer rounded-2xl border border-border bg-card hover:border-primary/60 hover:shadow-lg transition-all duration-200 overflow-hidden flex flex-col justify-between"
                >
                  <div className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-base text-foreground group-hover:text-primary transition-colors">
                            {p.projectName}
                          </h3>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-semibold">
                            {p.projectKey}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium">
                            {p.country} ({p.region})
                          </span>
                        </div>
                      </div>

                      {p.status === "approved" ? (
                        <Badge className="bg-success/15 text-success border-success/30 text-[11px] uppercase font-bold px-2.5 py-1">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Awarded
                        </Badge>
                      ) : p.status === "revision_requested" ? (
                        <Badge className="bg-destructive/15 text-destructive border-destructive/30 text-[11px] uppercase font-bold px-2.5 py-1">
                          <RotateCcw className="w-3.5 h-3.5 mr-1" /> Revision
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-500/15 text-amber-500 border-amber-500/30 text-[11px] uppercase font-bold px-2.5 py-1">
                          <Clock className="w-3.5 h-3.5 mr-1" /> Pending
                        </Badge>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-muted/40 border border-border/60 text-xs space-y-2">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span className="text-[11px] uppercase tracking-wider font-medium">Alcance & Modelo</span>
                        <span className="font-semibold text-foreground">{p.wtgCount} WTG · {p.towerModel}</span>
                      </div>
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span className="text-[11px] uppercase tracking-wider font-medium">Mfr Recomendado</span>
                        <span className="font-bold text-foreground truncate max-w-[180px]">{p.recommendedManufacturer}</span>
                      </div>
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span className="text-[11px] uppercase tracking-wider font-medium">Planta & Entrega</span>
                        <span className="font-medium text-foreground">{p.plantLocation} · ExWorks: {p.deliveryDate}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="p-2.5 rounded-lg bg-background border border-border/80">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground block">Coste / Torre</span>
                        <span className="text-base font-extrabold text-foreground mt-0.5 block">
                          € {p.costPerTower.toLocaleString()}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-background border border-border/80">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground block">Total Proyecto</span>
                        <span className="text-base font-bold text-foreground mt-0.5 block">
                          € {(p.totalProjectCost / 1_000_000).toFixed(2)}M
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-muted-foreground">Target: €{p.targetBudgetPerTower.toLocaleString()}</span>
                      <span className="text-success font-semibold flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5" />
                        Ahorro: +{p.savingsPercent}% (+€{(p.savingsTotal / 1000).toFixed(0)}k)
                      </span>
                    </div>
                  </div>

                  <div className="px-5 py-3 bg-muted/30 border-t border-border/70 flex items-center justify-between text-xs font-semibold text-primary group-hover:bg-primary/5 transition-colors">
                    <span>Ver Detalle y Decision Matrix</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              ))}
            </div>

            {filteredProjects.length === 0 && (
              <div className="p-12 text-center text-muted-foreground border border-dashed rounded-2xl bg-card">
                <FileText className="w-10 h-10 mx-auto mb-3 opacity-50" />
                <p className="text-sm font-semibold text-foreground">No se encontraron proyectos con ese filtro</p>
                <p className="text-xs text-muted-foreground mt-1">Prueba a seleccionar "All Projects" o limpiar el buscador.</p>
              </div>
            )}
          </div>
        )}

        {/* FULL SCREEN PROJECT DECISION WORKSTATION */}
        {selectedProject && (
          <div className="space-y-4">
            {/* Top Navigation & Project Switcher Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedProjectId(null)}
                className="h-8 text-xs font-medium text-foreground hover:bg-muted"
              >
                <ArrowLeft className="w-4 h-4 mr-1.5" />
                Volver al listado de proyectos
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={!prevProject}
                  onClick={() => prevProject && setSelectedProjectId(prevProject.id)}
                  title="Proyecto anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>

                <select
                  value={selectedProject.id}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="h-8 text-xs font-semibold px-2.5 rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer max-w-[280px] sm:max-w-[340px]"
                >
                  {filteredProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.projectName} ({p.status === "approved" ? "Awarded" : p.status === "revision_requested" ? "Revision" : "Pending"})
                    </option>
                  ))}
                </select>

                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={!nextProject}
                  onClick={() => nextProject && setSelectedProjectId(nextProject.id)}
                  title="Siguiente proyecto"
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>

                {currentIndex >= 0 && (
                  <span className="text-[11px] text-muted-foreground hidden sm:inline-block ml-1">
                    {currentIndex + 1} de {filteredProjects.length}
                  </span>
                )}
              </div>
            </div>

            {/* Decision Deck Card in Full Width */}
            <Card className="border-border shadow-md bg-card overflow-hidden w-full">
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
                          Approved by {selectedProject.approvedBy || "Committee"} on {selectedProject.approvedAt}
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
                        <Badge className="bg-amber-500 text-amber-950 px-3 py-1 text-xs font-bold shadow-xs flex items-center gap-1.5">
                          <Clock className="w-4 h-4" /> PENDING
                        </Badge>
                        <span className="text-[10px] text-muted-foreground mt-1">
                          Defense ready for decision
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* EXECUTIVE APPROVAL NAVIGATION TABS */}
              <div className="flex border-b border-border bg-muted/20 px-4 pt-2 gap-2 overflow-x-auto select-none">
                <button
                  type="button"
                  onClick={() => setActiveDetailTab("decision_matrix")}
                  className={`pb-2.5 px-3 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${
                    activeDetailTab === "decision_matrix"
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-500" />
                  Decision Matrix
                  <Badge variant="secondary" className="text-[9px] px-1.5 py-0 font-mono">
                    {selectedProject.decisionMatrix?.length || 4} Bidders
                  </Badge>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveDetailTab("overview")}
                  className={`pb-2.5 px-3 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${
                    activeDetailTab === "overview"
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Scale className="w-3.5 h-3.5" />
                  4-Pillar Overview
                </button>

                  <button
                    type="button"
                    onClick={() => setActiveDetailTab("comments")}
                    className={`pb-2.5 px-3 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${
                      activeDetailTab === "comments"
                        ? "border-primary text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-primary" />
                    Comments Section
                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0 font-mono">
                      {selectedProject.comments?.length || 0}
                    </Badge>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveDetailTab("history")}
                    className={`pb-2.5 px-3 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${
                      activeDetailTab === "history"
                        ? "border-primary text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <History className="w-3.5 h-3.5 text-chart-1" />
                    History of Changes
                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0 font-mono">
                      {selectedProject.history?.length || 0}
                    </Badge>
                  </button>
                </div>

                <CardContent className="p-6 space-y-6">
                  {/* VIEW 1: 4-PILLAR COST OVERVIEW & RATIONALE */}
                  {activeDetailTab === "overview" && (
                    <div className="space-y-6">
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
                                    <div className="flex items-center gap-2">
                                      <span>{pillar.name}</span>
                                      {pillar.pillar === "logistics" && selectedProject.logisticsEvaluation && (
                                        <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20 py-0 px-1.5 h-4 font-normal">
                                          Logistics Evaluated
                                        </Badge>
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell className="py-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <div>
                                        <div className="font-medium text-foreground">{pillar.provider}</div>
                                        <div className="text-[10.5px] text-muted-foreground truncate max-w-xs">{pillar.spec}</div>
                                      </div>
                                      {pillar.pillar === "logistics" && (
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => setIsLogisticsModalOpen(true)}
                                          className="h-6 px-2 text-[11px] text-primary hover:text-primary hover:bg-primary/10 gap-1 ml-auto shrink-0"
                                        >
                                          <Truck className="w-3 h-3" />
                                          Logistics Breakdown
                                        </Button>
                                      )}
                                    </div>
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

                      {/* Official Signed Stamp (if already approved) */}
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
                    </div>
                  )}

                  {/* VIEW 2: MULTI-BIDDER DECISION MATRIX (EXCEL-STYLE COST BREAKDOWN) */}
                  {activeDetailTab === "decision_matrix" && (
                    <div className="space-y-6">
                      {/* Top Project Header Table (Excel-Style) */}
                      <div className="border border-border rounded-xl bg-card overflow-hidden shadow-xs">
                        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border text-xs">
                          <div className="divide-y divide-border">
                            <div className="flex items-center px-4 py-2.5 bg-muted/20">
                              <span className="w-36 font-semibold text-muted-foreground uppercase text-[10px] tracking-wider">Project Name</span>
                              <span className="font-bold text-foreground text-sm">{selectedProject.projectName}</span>
                            </div>
                            <div className="flex items-center px-4 py-2.5">
                              <span className="w-36 font-semibold text-muted-foreground uppercase text-[10px] tracking-wider">PSP Element</span>
                              <span className="font-mono font-medium text-foreground">{selectedProject.projectKey || "NFR-BESO-01"}</span>
                            </div>
                            <div className="flex items-center px-4 py-2.5">
                              <span className="w-36 font-semibold text-muted-foreground uppercase text-[10px] tracking-wider">Country</span>
                              <span className="font-medium text-foreground">{selectedProject.country}</span>
                            </div>
                          </div>
                          <div className="divide-y divide-border">
                            <div className="flex items-center px-4 py-2.5">
                              <span className="w-36 font-semibold text-muted-foreground uppercase text-[10px] tracking-wider">Tower Type</span>
                              <span className="font-medium text-foreground">{selectedProject.towerModel}</span>
                            </div>
                            <div className="flex items-center px-4 py-2.5">
                              <span className="w-36 font-semibold text-muted-foreground uppercase text-[10px] tracking-wider">Quantity</span>
                              <span className="font-bold text-foreground">{selectedProject.wtgCount} WTG</span>
                            </div>
                            <div className="flex items-center px-4 py-2.5 bg-muted/20">
                              <span className="w-36 font-semibold text-muted-foreground uppercase text-[10px] tracking-wider">Target ExWorks</span>
                              <span className="font-mono text-foreground">{selectedProject.deliveryDate}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Award Proposal Block (Excel-Style) */}
                      {selectedProject.awardProposal && (
                        <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
                          <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                              <Award className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-black text-sm uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Award Proposal</span>
                                <Badge className="bg-emerald-600 text-white font-bold text-[10px] px-2 py-0.5">Recommended Fabricator</Badge>
                              </div>
                              <div className="text-base font-extrabold text-foreground mt-0.5">
                                {selectedProject.awardProposal.supplier}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs w-full md:w-auto">
                            <div className="p-2.5 px-3 rounded-lg bg-background border border-border">
                              <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Steel Plate CRA</span>
                              <div className="flex items-center gap-2 font-mono font-bold text-foreground mt-0.5">
                                <span>{selectedProject.awardProposal.steelPlateCra}</span>
                                <span className="text-muted-foreground font-normal">({selectedProject.awardProposal.steelPlateVolumeMt.toLocaleString()} MT)</span>
                              </div>
                            </div>
                            <div className="p-2.5 px-3 rounded-lg bg-background border border-border">
                              <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Flange CRA</span>
                              <span className="font-mono font-bold text-foreground block mt-0.5">{selectedProject.awardProposal.flangeCra}</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Main Excel-Style Multi-Supplier Cost Breakdown Matrix */}
                      {selectedProject.costBreakdownMatrix && selectedProject.costBreakdownMatrix.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                              <FileSpreadsheet className="w-4 h-4 text-primary" />
                              Competitive Bids Evaluation Matrix (Cost Breakdown per WTG)
                            </h4>
                            <span className="text-[11px] text-muted-foreground font-mono">
                              {selectedProject.costBreakdownMatrix.length} Evaluated Scenarios
                            </span>
                          </div>

                          <div className="border border-border rounded-xl overflow-x-auto shadow-sm bg-card">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                {/* Supplier Name */}
                                <tr className="border-b border-border bg-muted/60 text-[11px]">
                                  <th className="py-2.5 px-3 text-left font-bold text-foreground sticky left-0 bg-muted/90 min-w-[190px] border-r border-border z-10">
                                    Supplier name
                                  </th>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <th
                                      key={idx}
                                      className={`py-2.5 px-3 text-center min-w-[140px] border-r border-border ${
                                        b.isRecommended
                                          ? "bg-emerald-100/70 text-emerald-950 font-extrabold dark:bg-emerald-950/50 dark:text-emerald-200 border-x-2 border-emerald-400"
                                          : "font-semibold text-foreground"
                                      }`}
                                    >
                                      <div className="truncate font-bold" title={b.supplierName}>
                                        {b.supplierName}
                                      </div>
                                      {b.isRecommended && (
                                        <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0 mt-0.5">
                                          Awarded
                                        </Badge>
                                      )}
                                    </th>
                                  ))}
                                </tr>

                                {/* Quote Validity */}
                                <tr className="border-b border-border text-[11px]">
                                  <td className="py-1.5 px-3 font-medium text-muted-foreground sticky left-0 bg-card border-r border-border z-10">
                                    Quote Validity
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-mono text-[11px] ${
                                        b.isRecommended ? "bg-emerald-50/50 dark:bg-emerald-950/20 font-semibold" : ""
                                      }`}
                                    >
                                      {b.quoteValidity}
                                    </td>
                                  ))}
                                </tr>

                                {/* Steel price basis [€/T] */}
                                <tr className="border-b border-border text-[11px]">
                                  <td className="py-1.5 px-3 font-medium text-muted-foreground sticky left-0 bg-card border-r border-border z-10">
                                    Steel price basis [€/T]
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-mono font-medium ${
                                        b.isRecommended ? "bg-emerald-50/50 dark:bg-emerald-950/20 font-bold" : ""
                                      }`}
                                    >
                                      {b.steelPriceBasis ? `${b.steelPriceBasis} €` : "—"}
                                    </td>
                                  ))}
                                </tr>

                                {/* Steel mill */}
                                <tr className="border-b-2 border-border text-[11px]">
                                  <td className="py-1.5 px-3 font-medium text-muted-foreground sticky left-0 bg-card border-r border-border z-10">
                                    Steel mill
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-2.5 text-center border-r border-border font-mono text-[10px] truncate max-w-[150px] ${
                                        b.isRecommended ? "bg-emerald-50/50 dark:bg-emerald-950/20 font-semibold" : ""
                                      }`}
                                      title={b.steelMill}
                                    >
                                      {b.steelMill}
                                    </td>
                                  ))}
                                </tr>
                              </thead>

                              <tbody>
                                {/* White tower (Parent Category Header) */}
                                <tr className="border-b border-border bg-slate-100/70 dark:bg-slate-900/50 font-bold text-foreground">
                                  <td className="py-2 px-3 text-left sticky left-0 bg-slate-100/90 dark:bg-slate-900/90 border-r border-border z-10 font-bold">
                                    White tower
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-2 px-3 text-center border-r border-border font-mono ${
                                        b.isRecommended ? "bg-emerald-50/70 dark:bg-emerald-950/30 font-bold text-emerald-950 dark:text-emerald-200" : ""
                                      }`}
                                    >
                                      {b.whiteTower.toLocaleString()} €
                                    </td>
                                  ))}
                                </tr>

                                {/* steel plate */}
                                <tr className="border-b border-border/60 hover:bg-muted/10 text-muted-foreground">
                                  <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r border-border z-10 text-[11px]">
                                    steel plate
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-mono ${
                                        b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-medium text-foreground" : ""
                                      }`}
                                    >
                                      {b.steelPlate.toLocaleString()} €
                                    </td>
                                  ))}
                                </tr>

                                {/* steel gross weight */}
                                <tr className="border-b border-border/60 hover:bg-muted/10 text-muted-foreground">
                                  <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r border-border z-10 text-[11px]">
                                    steel gross weight
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-mono font-medium ${
                                        b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-bold text-foreground" : ""
                                      }`}
                                    >
                                      {b.steelGrossWeight} t
                                    </td>
                                  ))}
                                </tr>

                                {/* flange */}
                                <tr className="border-b border-border/60 hover:bg-muted/10 text-muted-foreground">
                                  <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r border-border z-10 text-[11px]">
                                    flange
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-mono ${
                                        b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-medium text-foreground" : ""
                                      }`}
                                    >
                                      {b.flange.toLocaleString()} €
                                    </td>
                                  ))}
                                </tr>

                                {/* flange rate[€/kg] */}
                                <tr className="border-b border-border/60 hover:bg-muted/10 text-muted-foreground">
                                  <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r border-border z-10 text-[11px]">
                                    flange rate[€/kg]
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-mono ${
                                        b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-medium text-foreground" : ""
                                      }`}
                                    >
                                      {b.flangeRate ? `${b.flangeRate.toFixed(2)} €` : "—"}
                                    </td>
                                  ))}
                                </tr>

                                {/* production cost */}
                                <tr className="border-b-2 border-border hover:bg-muted/10 text-muted-foreground">
                                  <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r border-border z-10 text-[11px]">
                                    production cost
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-mono ${
                                        b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-medium text-foreground" : ""
                                      }`}
                                    >
                                      {b.productionCost.toLocaleString()} €
                                    </td>
                                  ))}
                                </tr>

                                {/* Internals */}
                                <tr className="border-b border-border bg-slate-50/60 dark:bg-slate-900/30 font-semibold text-foreground">
                                  <td className="py-2 px-3 text-left sticky left-0 bg-slate-50/90 dark:bg-slate-900/90 border-r border-border z-10 font-semibold">
                                    Internals
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-2 px-3 text-center border-r border-border font-mono ${
                                        b.isRecommended ? "bg-emerald-50/50 dark:bg-emerald-950/20 font-semibold" : ""
                                      }`}
                                    >
                                      {b.internals.toLocaleString()} €
                                    </td>
                                  ))}
                                </tr>

                                {/* Total tower price */}
                                <tr className="border-b-2 border-border bg-primary/5 font-extrabold text-foreground">
                                  <td className="py-2.5 px-3 text-left sticky left-0 bg-primary/10 border-r border-border z-10 font-bold text-[12px]">
                                    Total tower price (ExW)
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-2.5 px-3 text-center border-r border-border font-mono text-sm ${
                                        b.isRecommended ? "bg-emerald-100/70 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200 font-extrabold" : "font-bold"
                                      }`}
                                    >
                                      {b.totalTowerPrice.toLocaleString()} €
                                    </td>
                                  ))}
                                </tr>

                                {/* Capacity ( Y / N ) */}
                                <tr className="border-b border-border/60 hover:bg-muted/10 text-muted-foreground text-[11px]">
                                  <td className="py-1.5 px-3 text-left sticky left-0 bg-card border-r border-border z-10">
                                    Capacity ( Y / N )
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-medium ${
                                        b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-semibold text-foreground" : ""
                                      }`}
                                    >
                                      {b.capacity || "—"}
                                    </td>
                                  ))}
                                </tr>

                                {/* Volume */}
                                <tr className="border-b border-border/60 hover:bg-muted/10 text-muted-foreground text-[11px]">
                                  <td className="py-1.5 px-3 text-left sticky left-0 bg-card border-r border-border z-10">
                                    Volume
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-medium ${
                                        b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 text-foreground" : ""
                                      }`}
                                    >
                                      {b.volume || "—"}
                                    </td>
                                  ))}
                                </tr>

                                {/* LOG cost */}
                                <tr className="border-b-2 border-border bg-orange-50/60 dark:bg-orange-950/20 font-semibold text-foreground">
                                  <td className="py-2 px-3 text-left sticky left-0 bg-orange-100/60 dark:bg-orange-950/50 border-r border-border z-10 font-bold text-orange-950 dark:text-orange-200">
                                    LOG cost
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-2 px-3 text-center border-r border-border font-mono font-bold ${
                                        b.isRecommended
                                          ? "bg-emerald-100/40 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-200"
                                          : "text-orange-950 dark:text-orange-200"
                                      }`}
                                    >
                                      {b.logCost.toLocaleString()} €
                                    </td>
                                  ))}
                                </tr>

                                {/* Landed cost */}
                                <tr className="border-b-2 border-border bg-primary/5 font-extrabold text-foreground">
                                  <td className="py-2.5 px-3 text-left sticky left-0 bg-primary/10 border-r border-border z-10 font-bold text-[12px]">
                                    Landed cost
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-2.5 px-3 text-center border-r border-border font-mono text-sm ${
                                        b.isRecommended ? "bg-emerald-100/70 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200 font-extrabold" : "font-bold"
                                      }`}
                                    >
                                      {b.landedCost.toLocaleString()} €
                                    </td>
                                  ))}
                                </tr>

                                {/* CBAM steel */}
                                <tr className="border-b border-border/60 hover:bg-muted/10 text-muted-foreground text-[11px]">
                                  <td className="py-1.5 px-3 text-left sticky left-0 bg-card border-r border-border z-10">
                                    CBAM (85€/tCO2) steel
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-mono ${
                                        b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 text-foreground" : ""
                                      }`}
                                    >
                                      {b.cbamSteel ? `${b.cbamSteel.toLocaleString()} €` : "—"}
                                    </td>
                                  ))}
                                </tr>

                                {/* CBAM flange */}
                                <tr className="border-b border-border/60 hover:bg-muted/10 text-muted-foreground text-[11px]">
                                  <td className="py-1.5 px-3 text-left sticky left-0 bg-card border-r border-border z-10">
                                    CBAM (85€/tCO2) flange
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-mono ${
                                        b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 text-foreground" : ""
                                      }`}
                                    >
                                      {b.cbamFlange ? `${b.cbamFlange.toLocaleString()} €` : "—"}
                                    </td>
                                  ))}
                                </tr>

                                {/* CBAM Tower */}
                                <tr className="border-b-2 border-border hover:bg-muted/10 text-muted-foreground text-[11px]">
                                  <td className="py-1.5 px-3 text-left sticky left-0 bg-card border-r border-border z-10">
                                    CBAM (85€/tCO2) Tower
                                  </td>
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => (
                                    <td
                                      key={idx}
                                      className={`py-1.5 px-3 text-center border-r border-border font-mono ${
                                        b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 text-foreground" : ""
                                      }`}
                                    >
                                      {b.cbamTower ? `${b.cbamTower.toLocaleString()} €` : "—"}
                                    </td>
                                  ))}
                                </tr>

                                {/* TOTAL (Grand Total) */}
                                {(() => {
                                  const totals = selectedProject.costBreakdownMatrix.map((b) => b.total);
                                  const minTotal = Math.min(...totals);
                                  const maxTotal = Math.max(...totals);

                                  return (
                                    <tr className="border-t-2 border-border font-black text-sm">
                                      <td className="py-3 px-3 text-left sticky left-0 bg-muted/90 border-r border-border z-10 font-black text-base uppercase tracking-wider text-foreground">
                                        TOTAL
                                      </td>
                                      {selectedProject.costBreakdownMatrix.map((b, idx) => {
                                        const isLowest = b.total === minTotal;
                                        const isHighest = b.total >= maxTotal - 2000;

                                        return (
                                          <td
                                            key={idx}
                                            className={`py-3 px-3 text-center border-r border-border font-mono text-sm tracking-tight ${
                                              isLowest
                                                ? "bg-emerald-200 text-emerald-950 dark:bg-emerald-900 dark:text-emerald-100 font-black border-2 border-emerald-500 shadow-inner"
                                                : isHighest
                                                ? "bg-rose-100/80 text-rose-950 dark:bg-rose-950/50 dark:text-rose-200 font-bold"
                                                : "bg-amber-50/80 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200 font-bold"
                                            }`}
                                          >
                                            <div className="flex flex-col items-center">
                                              <span>{b.total.toLocaleString()} €</span>
                                              {isLowest && (
                                                <span className="text-[9px] uppercase tracking-wider font-extrabold text-emerald-800 dark:text-emerald-200">
                                                  Best Total
                                                </span>
                                              )}
                                            </div>
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  );
                                })()}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* VIEW 3: COLLABORATIVE COMMENTS SECTION */}
                  {activeDetailTab === "comments" && (
                    <div className="space-y-5">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                            <MessageSquare className="w-3.5 h-3.5 text-primary" />
                            Awarding Committee Discussion & Notes
                          </h4>
                          <p className="text-[11px] text-muted-foreground">
                            Multi-disciplinary commentary from Procurement, Engineering, Logistics, Finance and Presidency.
                          </p>
                        </div>
                        <Badge variant="outline" className="font-mono text-xs">
                          {selectedProject.comments?.length || 0} Entries
                        </Badge>
                      </div>

                      {/* Comments Feed */}
                      <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                        {(selectedProject.comments || []).map((cmt) => {
                          const isApproval = cmt.type === "approval";
                          const isRevision = cmt.type === "revision";
                          return (
                            <div
                              key={cmt.id}
                              className={`p-3.5 rounded-xl border text-xs space-y-1.5 transition-all ${
                                isApproval
                                  ? "bg-emerald-500/10 border-emerald-500/30"
                                  : isRevision
                                  ? "bg-destructive/10 border-destructive/30"
                                  : "bg-muted/30 border-border"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <div className="h-6 w-6 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-[10px]">
                                    <User className="w-3.5 h-3.5" />
                                  </div>
                                  <span className="font-bold text-foreground">{cmt.author}</span>
                                  <Badge variant="outline" className="text-[9px] px-1.5 py-0 font-medium bg-background text-muted-foreground">
                                    {cmt.role}
                                  </Badge>
                                </div>
                                <span className="text-[10px] text-muted-foreground font-mono">{cmt.timestamp}</span>
                              </div>
                              <p className="text-foreground/90 leading-relaxed pl-8 text-xs">
                                {renderCommentWithMentions(cmt.content)}
                              </p>
                            </div>
                          );
                        })}

                        {(!selectedProject.comments || selectedProject.comments.length === 0) && (
                          <div className="p-8 text-center text-muted-foreground border border-dashed rounded-xl bg-muted/10">
                            <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30 text-muted-foreground" />
                            <p className="text-xs font-semibold text-foreground">No committee notes recorded yet</p>
                            <p className="text-[11px] text-muted-foreground mt-1 max-w-sm mx-auto">
                              Use the form below to register the first official note, negotiation update, or technical clarification for this project.
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Add Comment Input Form */}
                      <div className="p-4 rounded-xl border border-border bg-card space-y-3 pt-3 shadow-xs">
                        <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                          <span>Post Committee Note</span>
                          <span className="text-[10px] text-muted-foreground font-mono">Authenticated Session</span>
                        </div>

                        {/* Automatic Active User Identity Badge */}
                        <div className="flex items-center justify-between p-2.5 rounded-lg bg-muted/40 border border-border/80">
                          <div className="flex items-center gap-2.5">
                            <div className="h-7 w-7 rounded-full bg-primary text-primary-foreground font-bold flex items-center justify-center text-xs shadow-xs">
                              {currentUser.initials}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                {teamMembers.length > 1 ? (
                                  <select
                                    value={currentUser.id}
                                    onChange={(e) => {
                                      const found = teamMembers.find((m) => m.id === e.target.value);
                                      if (found) setCurrentUser(found);
                                    }}
                                    className="text-xs font-bold text-foreground bg-transparent border-0 border-b border-dashed border-border/80 focus:outline-none focus:border-primary pr-2 cursor-pointer hover:text-primary transition-colors"
                                    title="Click to select team member"
                                  >
                                    {teamMembers.map((m) => (
                                      <option key={m.id} value={m.id} className="bg-popover text-popover-foreground">
                                        {m.name} {m.isLead ? "(Lead)" : ""}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className="text-xs font-bold text-foreground">{currentUser.name}</span>
                                )}
                                <Badge variant="outline" className="text-[9.5px] font-semibold bg-background text-muted-foreground py-0">
                                  {currentUser.roleTitle}
                                </Badge>
                              </div>
                              <span className="text-[10.5px] text-muted-foreground">{currentUser.department}</span>
                            </div>
                          </div>
                          <Badge variant="secondary" className="text-[10px] text-emerald-500 bg-emerald-500/10 border-emerald-500/20 font-medium">
                            Active User
                          </Badge>
                        </div>

                        <div className="space-y-1.5 relative">
                          <div className="flex items-center justify-between">
                            <label className="text-[10px] uppercase font-semibold text-muted-foreground block">Note Content *</label>
                            <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                              Type <kbd className="px-1 py-0.2 rounded bg-muted/80 font-mono text-[9px] border border-border">@</kbd> to tag colleagues
                            </span>
                          </div>

                          {/* Floating Mention Autocomplete Dropdown */}
                          {mentionSearch !== null && filteredMentionUsers.length > 0 && (
                            <div className="absolute bottom-full left-0 mb-1 w-full max-w-md bg-popover/98 backdrop-blur-md border border-border rounded-xl shadow-xl z-50 overflow-hidden divide-y divide-border/60 animate-in fade-in zoom-in-95 duration-100">
                              <div className="px-3 py-1.5 bg-muted/60 flex items-center justify-between text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
                                <span className="flex items-center gap-1.5 text-primary">
                                  <AtSign className="w-3 h-3" /> Tag Nordex Colleague
                                </span>
                                <span>↑ ↓ to navigate, ↵ to tag</span>
                              </div>
                              <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
                                {filteredMentionUsers.map((u, idx) => (
                                  <button
                                    key={u.id}
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      insertMention(u.name);
                                    }}
                                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition-colors ${
                                      idx === mentionIndex ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted text-foreground"
                                    }`}
                                  >
                                    <div className="flex items-center gap-2">
                                      <div className="h-6 w-6 rounded-full bg-primary/15 text-primary flex items-center justify-center text-[10px] font-bold shrink-0">
                                        {u.initials}
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-xs truncate">{u.name}</div>
                                        <div className="text-[10px] text-muted-foreground truncate">{u.roleTitle}</div>
                                      </div>
                                    </div>
                                    <Badge variant="outline" className="text-[9px] px-1.5 py-0 bg-background text-muted-foreground shrink-0 ml-2">
                                      {u.department.split("&")[0].trim()}
                                    </Badge>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          <Textarea
                            ref={textareaRef}
                            rows={3}
                            value={newCommentText}
                            onChange={handleCommentChange}
                            onKeyDown={handleCommentKeyDown}
                            placeholder={`Write an official evaluation note as ${currentUser.name}. Type @ to tag colleagues...`}
                            className="text-xs bg-background resize-none"
                          />

                          {/* Quick Mention Suggestions Row */}
                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            <span className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
                              <AtSign className="w-3 h-3 text-primary" /> Quick tag:
                            </span>
                            {[
                              { name: "Roberto De Castro", label: "@Roberto" },
                              { name: "Oriol Arana", label: "@Oriol" },
                              { name: "Pasquin Rosillo Pablo", label: "@Pablo" },
                              { name: "Zhao Yaru", label: "@Zhao" },
                              { name: "Jonas Woehl", label: "@Jonas" },
                              { name: "Senosiain Rodriguez Beatriz", label: "@Beatriz" },
                            ].map((q) => (
                              <button
                                key={q.name}
                                type="button"
                                onClick={() => insertMention(q.name)}
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-muted/60 hover:bg-primary/15 hover:text-primary hover:border-primary/40 border border-border/70 transition-all text-muted-foreground cursor-pointer"
                              >
                                {q.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex justify-end pt-1">
                          <Button
                            size="sm"
                            disabled={!newCommentText.trim()}
                            onClick={handleAddComment}
                            className="text-xs h-8 bg-primary text-primary-foreground font-semibold px-4 flex items-center gap-1.5"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Post Committee Note
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* VIEW 4: CHRONOLOGICAL HISTORY OF CHANGES */}
                  {activeDetailTab === "history" && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                            <History className="w-3.5 h-3.5 text-chart-1" />
                            Chronological Audit Trail & Governance History
                          </h4>
                          <p className="text-[11px] text-muted-foreground">
                            Immutable milestone log tracking demand creation, RFQ tender, committee pitch and sign-off events.
                          </p>
                        </div>
                        <Badge variant="outline" className="font-mono text-xs">
                          {selectedProject.history?.length || 0} Milestones
                        </Badge>
                      </div>

                      {/* Vertical Timeline */}
                      <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
                        {(selectedProject.history || []).map((ev) => {
                          const isApproval = ev.type === "approval";
                          const isRevision = ev.type === "revision";
                          return (
                            <div key={ev.id} className="relative group text-xs space-y-1">
                              {/* Timeline Node Dot */}
                              <div
                                className={`absolute -left-6 top-0.5 h-5 w-5 rounded-full flex items-center justify-center border transition-all ${
                                  isApproval
                                    ? "bg-emerald-600 border-emerald-500 text-white shadow-xs"
                                    : isRevision
                                    ? "bg-destructive border-destructive text-white shadow-xs"
                                    : "bg-background border-border text-primary"
                                }`}
                              >
                                {isApproval ? (
                                  <Check className="w-3 h-3" />
                                ) : isRevision ? (
                                  <RotateCcw className="w-3 h-3" />
                                ) : (
                                  <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                                )}
                              </div>

                              {/* Milestone Content */}
                              <div className="p-3 rounded-xl border border-border bg-card/60 hover:bg-muted/30 transition-colors space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-foreground text-xs">{ev.action}</span>
                                    <Badge
                                      variant="secondary"
                                      className={`text-[9px] px-1.5 py-0 font-medium ${
                                        isApproval
                                          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                          : isRevision
                                          ? "bg-destructive/10 text-destructive border border-destructive/20"
                                          : "bg-muted text-muted-foreground"
                                      }`}
                                    >
                                      {ev.type.toUpperCase()}
                                    </Badge>
                                  </div>
                                  <span className="text-[10px] font-mono text-muted-foreground">{ev.timestamp}</span>
                                </div>

                                <p className="text-muted-foreground text-[11px] leading-relaxed">
                                  {ev.details}
                                </p>

                                <div className="text-[10px] text-muted-foreground/80 pt-1 flex items-center gap-1">
                                  <span>Actor:</span>
                                  <strong className="text-foreground font-medium">{ev.user}</strong>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </CardContent>

                {/* Footer Action Bar */}
                <CardFooter className="bg-muted/40 p-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-muted-foreground flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary" />
                    <span>Decision room secured · Audit log active</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedProjectId(null)}
                      className="text-xs h-9 text-muted-foreground hover:text-foreground mr-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
                      Volver al listado
                    </Button>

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
            </div>
          )}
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
                placeholder="e.g. Steel Towers Sourcing Director"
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

      {/* Modal: Logistics Cost Breakdown */}
      <Dialog open={isLogisticsModalOpen} onOpenChange={setIsLogisticsModalOpen}>
        <DialogContent className="max-w-5xl max-h-[85vh] overflow-y-auto bg-card border-border">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-primary/10 text-primary rounded-lg">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-foreground">
                    Logistics Cost Breakdown — {selectedProject?.projectName}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground">
                    Detailed freight and port operation costs evaluated by the Logistics department.
                  </DialogDescription>
                </div>
              </div>
              {selectedProject && (
                <a
                  href={`/portal/logistics?project=${encodeURIComponent(selectedProject.projectName)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Open Logistics Portal
                  <ExternalLink className="w-3 h-3 ml-0.5" />
                </a>
              )}
            </div>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {/* Metadata summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-muted/40 p-3 rounded-lg border text-xs">
              <div>
                <span className="text-muted-foreground block text-[10.5px]">Project:</span>
                <span className="font-bold text-foreground">{selectedProject?.projectName}</span>
              </div>
              <div>
                <span className="text-muted-foreground block text-[10.5px]">WTG Turbines:</span>
                <span className="font-bold text-foreground">{selectedProject?.wtgCount} WTG</span>
              </div>
              <div>
                <span className="text-muted-foreground block text-[10.5px]">Tower Model:</span>
                <span className="font-bold text-foreground">{selectedProject?.towerModel}</span>
              </div>
              <div>
                <span className="text-muted-foreground block text-[10.5px]">Operations Quarter:</span>
                <span className="font-bold text-foreground">{selectedProject?.logisticsEvaluation?.quarter || "Q4-2026"}</span>
              </div>
            </div>

            {selectedProject?.logisticsEvaluation && selectedProject.logisticsEvaluation.items.length > 0 ? (
              <div className="border border-border rounded-lg overflow-x-auto shadow-xs">
                <Table>
                  <TableHeader className="bg-muted/60 text-[11px]">
                    <TableRow>
                      <TableHead className="font-bold">Supplier / Carrier</TableHead>
                      <TableHead>POL</TableHead>
                      <TableHead>POD</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead className="text-right">Pre-Run</TableHead>
                      <TableHead className="text-right">Port Ops</TableHead>
                      <TableHead className="text-right">Main Run</TableHead>
                      <TableHead className="text-right">CO2 Tax</TableHead>
                      <TableHead className="text-right">Bunker</TableHead>
                      <TableHead className="text-right">Demurrage</TableHead>
                      <TableHead className="text-right">Extras</TableHead>
                      <TableHead className="text-right">Discharge</TableHead>
                      <TableHead className="text-right">Final Run</TableHead>
                      <TableHead className="text-right font-bold text-primary">Price / Tower</TableHead>
                      <TableHead className="text-right font-bold text-foreground">Project Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs">
                    {selectedProject.logisticsEvaluation.items.map((item, idx) => {
                      const isAwarded = 
                        selectedProject.recommendedManufacturer.toLowerCase().includes(item.supplierName.toLowerCase()) ||
                        item.supplierName.toLowerCase().includes(selectedProject.recommendedManufacturer.toLowerCase());

                      return (
                        <TableRow 
                          key={idx} 
                          className={isAwarded ? "bg-primary/5 font-medium border-l-4 border-l-primary" : "hover:bg-muted/30"}
                        >
                          <TableCell className="font-semibold text-foreground py-2">
                            <div className="flex items-center gap-1.5">
                              {item.supplierName}
                              {isAwarded && (
                                <Badge className="text-[9px] py-0 px-1 bg-primary text-primary-foreground">
                                  Awarded
                                </Badge>
                              )}
                            </div>
                            {item.comment && (
                              <div className="text-[10px] text-muted-foreground line-clamp-1">{item.comment}</div>
                            )}
                          </TableCell>
                          <TableCell className="text-muted-foreground py-2">{item.pol || "—"}</TableCell>
                          <TableCell className="text-muted-foreground py-2">{item.pod || "—"}</TableCell>
                          <TableCell className="text-muted-foreground py-2">{item.transportMode || "Single"}</TableCell>
                          <TableCell className="text-right py-2">{item.preRun > 0 ? `€${item.preRun.toLocaleString()}` : "—"}</TableCell>
                          <TableCell className="text-right py-2">{item.portOpsOrigin > 0 ? `€${item.portOpsOrigin.toLocaleString()}` : "—"}</TableCell>
                          <TableCell className="text-right py-2">{item.mainRun > 0 ? `€${item.mainRun.toLocaleString()}` : "—"}</TableCell>
                          <TableCell className="text-right py-2">{item.co2Tax > 0 ? `€${item.co2Tax.toLocaleString()}` : "—"}</TableCell>
                          <TableCell className="text-right py-2">{item.bunkerHedging > 0 ? `€${item.bunkerHedging.toLocaleString()}` : "—"}</TableCell>
                          <TableCell className="text-right py-2">{item.demurrage > 0 ? `€${item.demurrage.toLocaleString()}` : "—"}</TableCell>
                          <TableCell className="text-right py-2">{item.extrasCogh > 0 ? `€${item.extrasCogh.toLocaleString()}` : "—"}</TableCell>
                          <TableCell className="text-right py-2">{item.vesselDischarge > 0 ? `€${item.vesselDischarge.toLocaleString()}` : "—"}</TableCell>
                          <TableCell className="text-right py-2">{item.finalRun > 0 ? `€${item.finalRun.toLocaleString()}` : "—"}</TableCell>
                          <TableCell className="text-right font-bold text-primary py-2">
                            € {item.pricePerTower.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-bold text-foreground py-2">
                            € {(item.projectTotal / 1000).toFixed(0)}k
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="p-8 text-center bg-muted/20 border border-dashed rounded-lg space-y-3">
                <Truck className="w-8 h-8 text-muted-foreground mx-auto" />
                <p className="text-xs text-muted-foreground">
                  A detailed logistics evaluation has not yet been submitted for this project.
                </p>
                {selectedProject && (
                  <a
                    href={`/portal/logistics?project=${encodeURIComponent(selectedProject.projectName)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Open Logistics Portal
                  </a>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button variant="outline" size="sm" onClick={() => setIsLogisticsModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
