import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo, useRef, useEffect, type ReactNode } from "react";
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
  X,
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
  List,
  Columns3,
  Info,
  AtSign,
  Truck,
  ExternalLink,
  FileSpreadsheet
} from "lucide-react";
import type { AwardingComment, AwardingHistoryEvent, AwardingDecisionBidder, AwardingStatus, AwardingAllocation } from "@/functions/awarding";
import { getAwardingProjects, saveAwardingDecision, saveAwardingAllocations, type AwardingProject } from "@/functions/awarding";
import { useRole, REAL_USERS, type UserProfile } from "@/lib/role";
import { useNotifications } from "@/lib/hooks/use-notifications";
import { toast } from "sonner";

export type AwardingFilterType = 
  | "all" 
  | "pending" 
  | "ready_for_sb" 
  | "sb_done" 
  | "awarded" 
  | "awarded_conditional" 
  | "rejected";

export function getAwardingStatusLabel(status: AwardingStatus | string): string {
  switch (status) {
    case "ready_for_sb":
      return "Ready for SB";
    case "awarded":
    case "approved":
      return "Awarded";
    case "awarded_conditional":
      return "Conditional";
    case "rejected":
    case "revision_requested":
      return "Rejected";
    case "pending":
    default:
      return "Pending";
  }
}

// Professional status badges: strictly NO emojis, NO icons
export function renderAwardingStatusBadge(
  status: AwardingStatus | string, 
  options?: { 
    conditionalConditions?: string | null; 
    rejectionReason?: string | null; 
    className?: string;
  }
) {
  if (status === "awarded" || status === "approved") {
    return (
      <Badge className={`bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 ${options?.className || ""}`}>
        Awarded
      </Badge>
    );
  }
  if (status === "awarded_conditional") {
    return (
      <Badge 
        title={options?.conditionalConditions || "Awarded subject to Sourcing Board conditions"}
        className={`bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 cursor-help ${options?.className || ""}`}
      >
        Conditional
      </Badge>
    );
  }
  if (status === "ready_for_sb") {
    return (
      <Badge
        title="Ready for Sourcing Board"
        className={`bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 ${options?.className || ""}`}
      >
        Ready for SB
      </Badge>
    );
  }
  if (status === "rejected" || status === "revision_requested") {
    return (
      <Badge 
        title={options?.rejectionReason || "Rejected by Sourcing Board"}
        className={`bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 cursor-help ${options?.className || ""}`}
      >
        Rejected
      </Badge>
    );
  }
  return (
    <Badge
      title="Planned · Not ready for Sourcing Board"
      className={`bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/30 text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 ${options?.className || ""}`}
    >
      Pending
    </Badge>
  );
}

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
  const [statusFilter, setStatusFilter] = useState<AwardingFilterType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"kanban" | "table">("kanban");
  const [kanbanSbSubFilter, setKanbanSbSubFilter] = useState<"all" | "awarded" | "awarded_conditional" | "rejected">("all");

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

  // Sourcing Board Decision Dialog & Logistics states
  const [isSbModalOpen, setIsSbModalOpen] = useState(false);
  const [sbDecisionType, setSbDecisionType] = useState<AwardingStatus>("awarded");
  const [sbApproverTitle, setSbApproverTitle] = useState("Sourcing Board Committee");
  const [sbConditions, setSbConditions] = useState("");
  const [sbRejectionReason, setSbRejectionReason] = useState("");
  const [sbNotes, setSbNotes] = useState("");
  const [isFulfillModalOpen, setIsFulfillModalOpen] = useState(false);
  const [fulfillNotes, setFulfillNotes] = useState("");
  const [isReopenModalOpen, setIsReopenModalOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [isLogisticsModalOpen, setIsLogisticsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Status Counts for top pills and KPI overview
  const counts = useMemo(() => {
    let pending = 0;
    let ready_for_sb = 0;
    let awarded = 0;
    let awarded_conditional = 0;
    let rejected = 0;

    projects.forEach((p) => {
      const s = p.status;
      if (s === "ready_for_sb") {
        ready_for_sb++;
      } else if (s === "awarded" || s === "approved") {
        awarded++;
      } else if (s === "awarded_conditional") {
        awarded_conditional++;
      } else if (s === "rejected" || s === "revision_requested") {
        rejected++;
      } else {
        pending++;
      }
    });

    const sb_done = awarded + awarded_conditional + rejected;

    return {
      all: projects.length,
      pending,
      ready_for_sb,
      sb_done,
      awarded,
      awarded_conditional,
      rejected,
    };
  }, [projects]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      let matchesStatus = true;
      if (statusFilter === "all") {
        matchesStatus = true;
      } else if (statusFilter === "pending") {
        matchesStatus = p.status === "pending";
      } else if (statusFilter === "ready_for_sb") {
        matchesStatus = p.status === "ready_for_sb";
      } else if (statusFilter === "sb_done") {
        matchesStatus = 
          p.status === "awarded" || 
          p.status === "approved" || 
          p.status === "awarded_conditional" || 
          p.status === "rejected" || 
          p.status === "revision_requested";
      } else if (statusFilter === "awarded") {
        matchesStatus = p.status === "awarded" || p.status === "approved";
      } else if (statusFilter === "awarded_conditional") {
        matchesStatus = p.status === "awarded_conditional";
      } else if (statusFilter === "rejected") {
        matchesStatus = p.status === "rejected" || p.status === "revision_requested";
      }

      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        p.projectName.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        p.recommendedManufacturer.toLowerCase().includes(q) ||
        p.projectKey.toLowerCase().includes(q) ||
        p.towerModel.toLowerCase().includes(q);

      return matchesStatus && matchesSearch;
    });
  }, [projects, statusFilter, searchQuery]);

  const selectedProject = useMemo(() => {
    if (!selectedProjectId) return null;
    return projects.find((p) => p.id === selectedProjectId) || null;
  }, [projects, selectedProjectId]);

  // Multi-supplier split & tower allocation state
  const [splitMode, setSplitMode] = useState<"total" | "model">("total");
  const [draftAllocations, setDraftAllocations] = useState<Record<string, number>>({});
  const [isSavingAllocations, setIsSavingAllocations] = useState(false);
  const [allocationsSavedMsg, setAllocationsSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setAllocationsSavedMsg(null);
    if (!selectedProject) {
      setDraftAllocations({});
      return;
    }
    const existing = selectedProject.allocations || [];
    const hasModelSplit = existing.some((a) => a.towerModel !== "All");
    setSplitMode(hasModelSplit ? "model" : "total");
    const next: Record<string, number> = {};
    for (const alloc of existing) {
      next[`${alloc.supplierName}::${alloc.towerModel}`] = alloc.wtgCount;
    }
    setDraftAllocations(next);
  }, [selectedProject?.id]);

  const handleSetSingleSupplier100 = (supplierName: string) => {
    if (!selectedProject) return;
    setSplitMode("total");
    setDraftAllocations({
      [`${supplierName}::All`]: selectedProject.wtgCount,
    });
    setAllocationsSavedMsg(null);
  };

  const handleSaveProjectAllocations = async () => {
    if (!selectedProject || !selectedProject.costBreakdownMatrix) return;
    setIsSavingAllocations(true);
    setAllocationsSavedMsg(null);
    try {
      const payloadAllocations: Array<{
        supplierName: string;
        towerModel: string;
        wtgCount: number;
        unitCostEur: number;
      }> = [];

      const models = splitMode === "total"
        ? ["All"]
        : (selectedProject.towerModels && selectedProject.towerModels.length > 0
            ? selectedProject.towerModels
            : [selectedProject.towerModel]);

      for (const bidder of selectedProject.costBreakdownMatrix) {
        const cleanName = bidder.supplierName.replace(/\s*\(Awarded\)\s*$/i, "").trim();
        for (const model of models) {
          const qty = draftAllocations[`${cleanName}::${model}`] || 0;
          if (qty > 0) {
            payloadAllocations.push({
              supplierName: cleanName,
              towerModel: model,
              wtgCount: qty,
              unitCostEur: bidder.total,
            });
          }
        }
      }

      await saveAwardingAllocations({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          totalProjectWtgs: selectedProject.wtgCount,
          allocations: payloadAllocations,
        },
      });

      const savedList: AwardingAllocation[] = payloadAllocations.map((a) => ({
        projectKey: selectedProject.projectKey,
        supplierName: a.supplierName,
        towerModel: a.towerModel,
        wtgCount: a.wtgCount,
        unitCostEur: a.unitCostEur,
        totalCostEur: a.wtgCount * a.unitCostEur,
        sharePercent: Number(((a.wtgCount / selectedProject.wtgCount) * 100).toFixed(1)),
      }));

      const uniqueSuppliers = Array.from(new Set(savedList.map((a) => a.supplierName)));
      const newSupplierLabel =
        uniqueSuppliers.length === 0
          ? selectedProject.recommendedManufacturer
          : uniqueSuppliers.length === 1
            ? uniqueSuppliers[0]
            : `Split Award (${uniqueSuppliers.join(" + ")})`;

      const totalAllocatedWtgs = savedList.reduce((s, a) => s + a.wtgCount, 0);
      const totalAllocatedCost = savedList.reduce((s, a) => s + a.totalCostEur, 0);
      const weightedCostPerTower = totalAllocatedWtgs > 0 ? Math.round(totalAllocatedCost / totalAllocatedWtgs) : selectedProject.costPerTower;

      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== selectedProject.id) return p;
          return {
            ...p,
            allocations: savedList,
            recommendedManufacturer: newSupplierLabel,
            costPerTower: weightedCostPerTower,
            totalProjectCost: totalAllocatedWtgs > 0 ? totalAllocatedCost : p.totalProjectCost,
            awardProposal: p.awardProposal
              ? { ...p.awardProposal, supplier: newSupplierLabel }
              : p.awardProposal,
          };
        })
      );

      setAllocationsSavedMsg("Allocation saved");
    } finally {
      setIsSavingAllocations(false);
    }
  };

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

  const handleOpenSbModal = (initialType?: AwardingStatus) => {
    if (!selectedProject) return;
    const current = selectedProject.status;
    const defaultType = initialType || (current === "pending" ? "ready_for_sb" : current);
    setSbDecisionType(defaultType);
    setSbApproverTitle(currentUser?.name ? `${currentUser.name} (${currentUser.roleTitle})` : "Sourcing Board Committee");
    setSbConditions(selectedProject.conditionalConditions || "");
    setSbRejectionReason(selectedProject.rejectionReason || "");
    setSbNotes(selectedProject.executiveNotes || "");
    setIsSbModalOpen(true);
  };

  const handleMarkReadyForSb = async () => {
    if (!selectedProject) return;
    setIsSubmitting(true);
    try {
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const authority = currentUser?.name ? `${currentUser.name} (${currentUser.roleTitle})` : "Lead Buyer";

      await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: "ready_for_sb",
          approvedBy: authority,
          targetBudgetEur: selectedProject.targetBudgetTotal,
          finalAwardedEur: selectedProject.totalProjectCost,
          awardedManufacturer: selectedProject.recommendedManufacturer,
          rationale: selectedProject.rationale || undefined,
          executiveNotes: "Docket finalized and verified. Submitted for Sourcing Board review.",
        }
      });

      const auditEvent: AwardingHistoryEvent = {
        id: `hist-${Date.now()}`,
        timestamp: nowStr,
        user: authority,
        action: "Docket Finalized: Ready for Sourcing Board",
        details: "All cost breakdowns and technical validations completed. Marked ready for Sourcing Board defense.",
        type: "status"
      };

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                status: "ready_for_sb",
                history: [...(p.history || []), auditEvent]
              }
            : p
        )
      );

      toast.success(`Project ${selectedProject.projectName} marked as Ready for Sourcing Board`);
    } catch (e: any) {
      toast.error("Error: " + (e?.message || "Could not mark as Ready for Sourcing Board"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveSbDecision = async () => {
    if (!selectedProject) return;
    setIsSubmitting(true);
    try {
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const todayDate = new Date().toISOString().split("T")[0];
      const authority = sbApproverTitle.trim() || "Sourcing Board";

      const effectiveNotes = 
        sbDecisionType === "awarded_conditional"
          ? sbConditions.trim() || sbNotes.trim() || "Conditional award approved by Sourcing Board."
          : sbDecisionType === "rejected"
          ? sbRejectionReason.trim() || sbNotes.trim() || "Rejected by Sourcing Board."
          : sbNotes.trim() || "Official award authorized by Sourcing Board.";

      await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: sbDecisionType,
          approvedBy: authority,
          targetBudgetEur: selectedProject.targetBudgetTotal,
          finalAwardedEur: selectedProject.totalProjectCost,
          awardedManufacturer: selectedProject.recommendedManufacturer,
          rationale: selectedProject.rationale || undefined,
          executiveNotes: effectiveNotes,
        }
      });

      const actionTitle = 
        sbDecisionType === "awarded"
          ? "Sourcing Board Decision: Awarded"
          : sbDecisionType === "awarded_conditional"
          ? "Sourcing Board Decision: Awarded (Conditional)"
          : sbDecisionType === "rejected"
          ? "Sourcing Board Decision: Rejected"
          : sbDecisionType === "ready_for_sb"
          ? "Status Updated: Ready for Sourcing Board"
          : "Status Updated: Planned · Not ready for Sourcing Board";

      const decisionHistory: AwardingHistoryEvent = {
        id: `hist-${Date.now()}`,
        timestamp: nowStr,
        user: authority,
        action: actionTitle,
        details: effectiveNotes,
        type: sbDecisionType === "awarded" || sbDecisionType === "awarded_conditional" ? "approval" : sbDecisionType === "rejected" ? "revision" : "status"
      };

      const decisionComment: AwardingComment = {
        id: `cmt-${Date.now()}`,
        author: authority,
        role: "Sourcing Board Authority",
        timestamp: nowStr,
        content: `[Resolution: ${getAwardingStatusLabel(sbDecisionType)}] ${effectiveNotes}`,
        type: sbDecisionType === "awarded" || sbDecisionType === "awarded_conditional" ? "approval" : "revision"
      };

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                status: sbDecisionType,
                approvedBy: authority,
                approvedAt: (sbDecisionType === "awarded" || sbDecisionType === "awarded_conditional") ? todayDate : p.approvedAt,
                executiveNotes: effectiveNotes,
                conditionalConditions: sbDecisionType === "awarded_conditional" ? sbConditions.trim() : null,
                rejectionReason: sbDecisionType === "rejected" ? sbRejectionReason.trim() : null,
                comments: [...(p.comments || []), decisionComment],
                history: [...(p.history || []), decisionHistory]
              }
            : p
        )
      );

      toast.success(`Project ${selectedProject.projectName} resolution: ${getAwardingStatusLabel(sbDecisionType)}`);
      setIsSbModalOpen(false);
    } catch (e: any) {
      toast.error("Error saving Sourcing Board resolution: " + (e?.message || "Unknown error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFulfillConditions = async () => {
    if (!selectedProject) return;
    setIsSubmitting(true);
    try {
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const todayDate = new Date().toISOString().split("T")[0];
      const authority = currentUser?.name ? `${currentUser.name} (${currentUser.roleTitle})` : "Sourcing Board";
      const fullNote = fulfillNotes.trim() || "All preliminary conditions fulfilled and verified. PO release authorized.";

      await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: "awarded",
          approvedBy: authority,
          targetBudgetEur: selectedProject.targetBudgetTotal,
          finalAwardedEur: selectedProject.totalProjectCost,
          awardedManufacturer: selectedProject.recommendedManufacturer,
          rationale: selectedProject.rationale || undefined,
          executiveNotes: fullNote,
        }
      });

      const auditEvent: AwardingHistoryEvent = {
        id: `hist-${Date.now()}`,
        timestamp: nowStr,
        user: authority,
        action: "Conditions Fulfilled: Award Finalized",
        details: fullNote,
        type: "approval"
      };

      const auditComment: AwardingComment = {
        id: `cmt-${Date.now()}`,
        author: authority,
        role: "Approving Authority",
        timestamp: nowStr,
        content: `[Conditions Cleared] ${fullNote}`,
        type: "approval"
      };

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                status: "awarded",
                approvedBy: authority,
                approvedAt: todayDate,
                executiveNotes: fullNote,
                conditionalConditions: null,
                comments: [...(p.comments || []), auditComment],
                history: [...(p.history || []), auditEvent]
              }
            : p
        )
      );

      toast.success(`Conditions fulfilled! ${selectedProject.projectName} is now officially Awarded.`);
      setIsFulfillModalOpen(false);
    } catch (e: any) {
      toast.error("Error fulfilling conditions: " + (e?.message || "Unknown error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReopenForRenegotiation = async () => {
    if (!selectedProject) return;
    setIsSubmitting(true);
    try {
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const authority = currentUser?.name ? `${currentUser.name} (${currentUser.roleTitle})` : "Lead Buyer";
      const fullNote = reopenReason.trim() || "Project reopened to initiate supplier re-negotiation.";

      await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: "pending",
          approvedBy: authority,
          targetBudgetEur: selectedProject.targetBudgetTotal,
          finalAwardedEur: selectedProject.totalProjectCost,
          awardedManufacturer: selectedProject.recommendedManufacturer,
          rationale: selectedProject.rationale || undefined,
          executiveNotes: fullNote,
        }
      });

      const auditEvent: AwardingHistoryEvent = {
        id: `hist-${Date.now()}`,
        timestamp: nowStr,
        user: authority,
        action: "Project Reopened for Re-negotiation",
        details: fullNote,
        type: "revision"
      };

      const auditComment: AwardingComment = {
        id: `cmt-${Date.now()}`,
        author: authority,
        role: "Procurement / Lead Buyer",
        timestamp: nowStr,
        content: `[Reopened for Re-negotiation] ${fullNote}`,
        type: "revision"
      };

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                status: "pending",
                executiveNotes: fullNote,
                rejectionReason: null,
                comments: [...(p.comments || []), auditComment],
                history: [...(p.history || []), auditEvent]
              }
            : p
        )
      );

      toast.success(`Project ${selectedProject.projectName} reopened to Pending for re-negotiation.`);
      setIsReopenModalOpen(false);
    } catch (e: any) {
      toast.error("Error reopening project: " + (e?.message || "Unknown error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReturnToPlanning = async () => {
    if (!selectedProject) return;
    setIsSubmitting(true);
    try {
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const authority = currentUser?.name ? `${currentUser.name} (${currentUser.roleTitle})` : "Lead Buyer";
      const note = "Withdrawn from Sourcing Board agenda for procurement adjustments.";

      await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: "pending",
          approvedBy: authority,
          targetBudgetEur: selectedProject.targetBudgetTotal,
          finalAwardedEur: selectedProject.totalProjectCost,
          awardedManufacturer: selectedProject.recommendedManufacturer,
          rationale: selectedProject.rationale || undefined,
          executiveNotes: note,
        }
      });

      const auditEvent: AwardingHistoryEvent = {
        id: `hist-${Date.now()}`,
        timestamp: nowStr,
        user: authority,
        action: "Returned to Planning",
        details: note,
        type: "status"
      };

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                status: "pending",
                history: [...(p.history || []), auditEvent]
              }
            : p
        )
      );

      toast.success(`Project ${selectedProject.projectName} returned to Planning`);
    } catch (e: any) {
      toast.error("Error: " + (e?.message || "Could not return to planning"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageShell
      title={selectedProject ? `Awarding — ${selectedProject.projectName}` : "Awarding Committee — Executive Decision Room"}
      subtitle={selectedProject ? `Expediente y Matriz de Decisión para Sourcing Board (${selectedProject.wtgCount} WTG · ${selectedProject.towerModel})` : "Executive sign-off, consolidated decision matrix & final project approval for Steel Towers Sourcing & Procurement Committee."}
    >
      <div className="space-y-6">
        {/* CANDIDATE PROJECTS CATALOG & SOURCING BOARD MENU (ONLY VISIBLE IN MAIN AWARDING VIEW) */}
        {!selectedProject && (
          <div className="space-y-6">
            {/* Filter Bar with Sourcing Board Workflow (Executive Segmented Pipeline) */}
        <div className="bg-card p-2.5 sm:p-3 rounded-2xl border border-border shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            {/* Segmented Pipeline Control */}
            <div className="inline-flex p-1 bg-muted/60 rounded-xl border border-border/60 gap-1 overflow-x-auto select-none">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("all");
                  setViewMode("kanban");
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all duration-150 whitespace-nowrap ${
                  statusFilter === "all"
                    ? "bg-background text-foreground shadow-xs font-semibold border border-border/50"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                }`}
              >
                <span>All</span>
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full transition-colors ${
                    statusFilter === "all"
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {counts.all}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter("pending");
                  setViewMode("table");
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all duration-150 whitespace-nowrap ${
                  statusFilter === "pending"
                    ? "bg-background text-foreground shadow-xs font-semibold border border-border/50"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                }`}
              >
                <span>Pending</span>
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full transition-colors ${
                    statusFilter === "pending"
                      ? "bg-slate-500/20 text-slate-800 dark:text-slate-200"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {counts.pending}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter("ready_for_sb");
                  setViewMode("table");
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all duration-150 whitespace-nowrap ${
                  statusFilter === "ready_for_sb"
                    ? "bg-background text-blue-700 dark:text-blue-300 shadow-xs font-semibold border border-blue-500/30"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                }`}
              >
                <span>Ready for SB</span>
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full transition-colors ${
                    statusFilter === "ready_for_sb"
                      ? "bg-blue-600 text-white"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {counts.ready_for_sb}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (statusFilter === "sb_done") {
                    setStatusFilter("all");
                    setViewMode("kanban");
                  } else {
                    setStatusFilter("sb_done");
                    setViewMode("table");
                  }
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all duration-150 whitespace-nowrap ${
                  statusFilter === "sb_done" || statusFilter === "awarded" || statusFilter === "awarded_conditional" || statusFilter === "rejected"
                    ? "bg-background text-emerald-700 dark:text-emerald-300 shadow-xs font-semibold border border-emerald-500/30"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                }`}
              >
                <span>SB Completed</span>
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full transition-colors ${
                    statusFilter === "sb_done" || statusFilter === "awarded" || statusFilter === "awarded_conditional" || statusFilter === "rejected"
                      ? "bg-emerald-600 text-white"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {counts.sb_done}
                </span>
              </button>
            </div>

            {/* Search & View Toggle */}
            <div className="flex items-center gap-2 w-full lg:w-auto">
              <div className="relative flex-1 lg:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search project, WTG model or country..."
                  className="h-9 pl-9 pr-8 text-xs bg-background rounded-xl border-border/80 shadow-2xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-full hover:bg-muted"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="inline-flex p-1 bg-muted/60 rounded-xl border border-border/60 gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode("kanban");
                    setStatusFilter("all");
                  }}
                  title="Kanban Board View"
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    viewMode === "kanban"
                      ? "bg-background text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Columns3 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Kanban</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  title="Table View"
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    viewMode === "table"
                      ? "bg-background text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Table</span>
                </button>
              </div>
            </div>
          </div>

          {/* Sub-filter for Sourcing Board Completed (Table mode) */}
          {viewMode === "table" && (statusFilter === "sb_done" || statusFilter === "awarded" || statusFilter === "awarded_conditional" || statusFilter === "rejected") && (
            <div className="flex items-center gap-2 pt-2.5 px-1 border-t border-border/60 text-xs flex-wrap">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Decision:
              </span>
              <div className="inline-flex items-center gap-1 p-1 bg-muted/40 rounded-lg border border-border/60">
                <button
                  type="button"
                  onClick={() => setStatusFilter("sb_done")}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors ${
                    statusFilter === "sb_done"
                      ? "bg-background text-foreground shadow-2xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span>All Decisions</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-muted font-bold">
                    {counts.sb_done}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("awarded")}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors ${
                    statusFilter === "awarded"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/30 shadow-2xs"
                      : "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 font-medium"
                  }`}
                >
                  <span>Awarded</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-emerald-500/20 font-bold">
                    {counts.awarded}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("awarded_conditional")}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors ${
                    statusFilter === "awarded_conditional"
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold border border-amber-500/30 shadow-2xs"
                      : "text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 font-medium"
                  }`}
                >
                  <span>Awarded Conditional</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-amber-500/20 font-bold">
                    {counts.awarded_conditional}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("rejected")}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors ${
                    statusFilter === "rejected"
                      ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 font-bold border border-rose-500/30 shadow-2xs"
                      : "text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-medium"
                  }`}
                >
                  <span>Rejected</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-rose-500/20 font-bold">
                    {counts.rejected}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* CANDIDATE PROJECTS: KANBAN BOARD VIEW OR GRID VIEW */}
        {viewMode === "kanban" ? (
          (() => {
            const q = searchQuery.trim().toLowerCase();
            const searchFiltered = q
              ? projects.filter(
                  (p) =>
                    p.projectName.toLowerCase().includes(q) ||
                    p.projectKey.toLowerCase().includes(q) ||
                    p.towerModel.toLowerCase().includes(q) ||
                    p.country.toLowerCase().includes(q) ||
                    p.recommendedManufacturer.toLowerCase().includes(q),
                )
              : projects;

            const colPending = searchFiltered.filter((p) => p.status === "pending");
            const colReady = searchFiltered.filter((p) => p.status === "ready_for_sb");
            const colSbAll = searchFiltered.filter(
              (p) =>
                p.status === "awarded" ||
                p.status === "approved" ||
                p.status === "awarded_conditional" ||
                p.status === "rejected",
            );
            const colSbCompleted = colSbAll.filter((p) => {
              if (kanbanSbSubFilter === "all") return true;
              if (kanbanSbSubFilter === "awarded") return p.status === "awarded" || p.status === "approved";
              return p.status === kanbanSbSubFilter;
            });

            const renderKanbanCard = (p: AwardingProject) => (
              <div
                key={p.id}
                onClick={() => setSelectedProjectId(p.id)}
                className="group cursor-pointer rounded-xl border border-border bg-card hover:border-primary/60 hover:shadow-md transition-all duration-150 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors truncate">
                      {p.projectName}
                    </h4>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-semibold">
                        {p.projectKey}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium">
                        {p.country}
                      </span>
                    </div>
                  </div>
                  {renderAwardingStatusBadge(p.status, {
                    conditionalConditions: p.conditionalConditions || p.executiveNotes,
                    rejectionReason: p.rejectionReason || p.executiveNotes,
                  })}
                </div>

                <div className="text-[11px] text-muted-foreground space-y-1 pt-1 border-t border-border/50">
                  <div className="flex items-center justify-between">
                    <span>Scope:</span>
                    <span className="font-semibold text-foreground">{p.wtgCount} WTG · {p.towerModel}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="shrink-0">Rec. Mfr:</span>
                    <span className="font-semibold text-foreground truncate">{p.recommendedManufacturer}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>ExWorks:</span>
                    <span className="font-medium text-foreground">{p.deliveryDate}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border/50 text-xs">
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Cost / Tower</span>
                    <span className="font-mono font-bold text-foreground">
                      € {p.costPerTower.toLocaleString()}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-muted-foreground block">Project Total</span>
                    <span className="font-mono font-bold text-primary">
                      € {(p.totalProjectCost / 1_000_000).toFixed(2)}M
                    </span>
                  </div>
                </div>
              </div>
            );

            return (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                {/* COLUMN 1: PENDING (PLANNED) */}
                <div className="rounded-2xl border border-border bg-muted/20 flex flex-col max-h-[75vh]">
                  <div className="p-3.5 border-b border-border/70 bg-slate-500/5 rounded-t-2xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                      <h3 className="font-bold text-xs uppercase tracking-wider text-foreground">
                        Pending
                      </h3>
                    </div>
                    <Badge variant="secondary" className="font-mono text-[11px] font-bold">
                      {colPending.length}
                    </Badge>
                  </div>
                  <div className="p-3 space-y-2.5 overflow-y-auto flex-1">
                    {colPending.length === 0 ? (
                      <div className="text-center py-8 text-xs text-muted-foreground border border-dashed rounded-xl bg-background/40">
                        No pending projects
                      </div>
                    ) : (
                      colPending.map(renderKanbanCard)
                    )}
                  </div>
                </div>

                {/* COLUMN 2: READY FOR SOURCING BOARD */}
                <div className="rounded-2xl border border-blue-500/30 bg-blue-500/[0.03] flex flex-col max-h-[75vh]">
                  <div className="p-3.5 border-b border-blue-500/20 bg-blue-500/10 rounded-t-2xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                      <h3 className="font-bold text-xs uppercase tracking-wider text-blue-700 dark:text-blue-300">
                        Ready for SB
                      </h3>
                    </div>
                    <Badge className="bg-blue-600 text-white font-mono text-[11px] font-bold">
                      {colReady.length}
                    </Badge>
                  </div>
                  <div className="p-3 space-y-2.5 overflow-y-auto flex-1">
                    {colReady.length === 0 ? (
                      <div className="text-center py-8 text-xs text-muted-foreground border border-dashed rounded-xl bg-background/40">
                        No projects ready for Sourcing Board
                      </div>
                    ) : (
                      colReady.map(renderKanbanCard)
                    )}
                  </div>
                </div>

                {/* COLUMN 3: SOURCING BOARD COMPLETED (WITH INTEGRATED SUB-FILTERS) */}
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.03] flex flex-col max-h-[75vh]">
                  <div className="p-3.5 border-b border-emerald-500/20 bg-emerald-500/10 rounded-t-2xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        <h3 className="font-bold text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          SB Completed
                        </h3>
                      </div>
                      <Badge className="bg-emerald-600 text-white font-mono text-[11px] font-bold">
                        {colSbAll.length}
                      </Badge>
                    </div>

                    {/* Sub-status quick filters inside Column 3 */}
                    <div className="flex items-center gap-1 flex-wrap">
                      {[
                        { val: "all" as const, label: "All", count: colSbAll.length },
                        {
                          val: "awarded" as const,
                          label: "Awarded",
                          count: colSbAll.filter((p) => p.status === "awarded" || p.status === "approved").length,
                        },
                        {
                          val: "awarded_conditional" as const,
                          label: "Conditional",
                          count: colSbAll.filter((p) => p.status === "awarded_conditional").length,
                        },
                        {
                          val: "rejected" as const,
                          label: "Rejected",
                          count: colSbAll.filter((p) => p.status === "rejected").length,
                        },
                      ].map((sf) => (
                        <button
                          key={sf.val}
                          type="button"
                          onClick={() => setKanbanSbSubFilter(sf.val)}
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                            kanbanSbSubFilter === sf.val
                              ? "bg-background text-foreground shadow-2xs border border-border/60"
                              : "text-muted-foreground hover:text-foreground hover:bg-background/50"
                          }`}
                        >
                          <span>{sf.label}</span>
                          <span className="font-mono text-[10px] opacity-80">({sf.count})</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="p-3 space-y-2.5 overflow-y-auto flex-1">
                    {colSbCompleted.length === 0 ? (
                      <div className="text-center py-8 text-xs text-muted-foreground border border-dashed rounded-xl bg-background/40">
                        No decisions match this sub-filter
                      </div>
                    ) : (
                      colSbCompleted.map(renderKanbanCard)
                    )}
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
        <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
              <span className="font-semibold uppercase tracking-wider text-foreground">
                Candidate Projects ({filteredProjects.length})
              </span>
              <span>Click any project to open its Decision Matrix and full dossier</span>
            </div>

            {filteredProjects.length > 0 && (
              <div className="border border-border rounded-xl overflow-hidden bg-card shadow-xs">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow className="border-b border-border hover:bg-transparent">
                      <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Project</TableHead>
                      <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Country &amp; Model</TableHead>
                      <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Recommended Manufacturer</TableHead>
                      <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">ExWorks Date</TableHead>
                      <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Cost / Tower</TableHead>
                      <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Project Total</TableHead>
                      <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredProjects.map((p) => (
                      <TableRow
                        key={p.id}
                        onClick={() => setSelectedProjectId(p.id)}
                        className="cursor-pointer hover:bg-muted/40 transition-colors border-b border-border/50 text-xs"
                      >
                        <TableCell className="py-3">
                          <div className="font-bold text-foreground">{p.projectName}</div>
                          <div className="text-[10.5px] font-mono text-muted-foreground">{p.projectKey}</div>
                        </TableCell>
                        <TableCell className="py-3">
                          <div className="font-medium text-foreground">{p.country} <span className="text-muted-foreground text-[11px]">({p.region})</span></div>
                          <div className="text-[11px] text-muted-foreground">{p.wtgCount} WTG · {p.towerModel}</div>
                        </TableCell>
                        <TableCell className="py-3">
                          <div className="font-semibold text-foreground">{p.recommendedManufacturer}</div>
                          <div className="text-[11px] text-muted-foreground">{p.plantLocation}</div>
                        </TableCell>
                        <TableCell className="py-3 font-mono text-xs text-foreground">
                          {p.deliveryDate}
                        </TableCell>
                        <TableCell className="py-3 text-right font-mono font-bold text-foreground">
                          € {p.costPerTower.toLocaleString()}
                        </TableCell>
                        <TableCell className="py-3 text-right font-mono font-bold text-primary">
                          € {(p.totalProjectCost / 1_000_000).toFixed(2)}M
                        </TableCell>
                        <TableCell className="py-3 text-right">
                          <div className="flex justify-end">
                            {renderAwardingStatusBadge(p.status, {
                              conditionalConditions: p.conditionalConditions || p.executiveNotes,
                              rejectionReason: p.rejectionReason || p.executiveNotes,
                            })}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {filteredProjects.length === 0 && (
              <div className="p-12 text-center text-muted-foreground border border-dashed rounded-2xl bg-card">
                <FileText className="w-10 h-10 mx-auto mb-3 opacity-50" />
                <p className="text-sm font-semibold text-foreground">No projects found with this filter</p>
                <p className="text-xs text-muted-foreground mt-1">Try selecting &quot;All Projects&quot; or clearing the search box.</p>
              </div>
            )}
          </div>
        )}
        </div>
      )}

        {/* FULL SCREEN PROJECT DECISION WORKSTATION */}
        {selectedProject && (
          <div className="space-y-4">
            {/* Top Back Bar */}
            <div className="flex items-center justify-between bg-card p-3 rounded-xl border border-border">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedProjectId(null)}
                className="h-8 text-xs font-medium text-foreground hover:bg-muted"
              >
                <ArrowLeft className="w-4 h-4 mr-1.5" />
                Back to Projects
              </Button>
            </div>

            {/* Decision Deck Card in Full Width */}
            <Card className="border-border shadow-md bg-card overflow-hidden w-full">
              {/* Header Banner */}
              <div className="bg-muted/40 p-5 border-b border-border">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground font-mono">{selectedProject.projectKey}</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground mt-1">
                      {selectedProject.projectName}
                    </h2>
                    <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                      {selectedProject.wtgCount} WTG · {selectedProject.towerModel} · Destination: {selectedProject.country} ({selectedProject.region})
                    </p>
                  </div>

                  <div className="text-left sm:text-right space-y-1">
                    <div>
                      {renderAwardingStatusBadge(selectedProject.status, {
                        conditionalConditions: selectedProject.conditionalConditions || selectedProject.executiveNotes,
                        rejectionReason: selectedProject.rejectionReason || selectedProject.executiveNotes,
                        className: "text-xs px-3 py-1 font-bold"
                      })}
                    </div>
                    {selectedProject.status === "awarded_conditional" && (
                      <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium max-w-xs truncate" title={selectedProject.conditionalConditions || selectedProject.executiveNotes || ""}>
                        Condition: {selectedProject.conditionalConditions || selectedProject.executiveNotes || "Pending permit / route check"}
                      </p>
                    )}
                    {(selectedProject.status === "rejected" || selectedProject.status === "revision_requested") && (
                      <p className="text-[10px] text-rose-600 dark:text-rose-400 font-medium max-w-xs truncate" title={selectedProject.rejectionReason || selectedProject.executiveNotes || ""}>
                        Reason: {selectedProject.rejectionReason || selectedProject.executiveNotes || "Budget cap / commercial gap"}
                      </p>
                    )}
                    {selectedProject.status === "pending" && (
                      <p className="text-[10px] text-muted-foreground">
                        Planned · Sourcing & RFQ pricing in progress
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Sourcing Board Governance Action Strip */}
              <div className="px-5 py-3 border-b border-border bg-card/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px]">
                    Workflow Stage:
                  </span>
                  {renderAwardingStatusBadge(selectedProject.status, {
                    conditionalConditions: selectedProject.conditionalConditions || selectedProject.executiveNotes,
                    rejectionReason: selectedProject.rejectionReason || selectedProject.executiveNotes
                  })}
                  
                  {selectedProject.status === "pending" && (
                    <span className="text-muted-foreground hidden lg:inline-block">
                      Preparación de oferta en curso · Aún no presentado ante el Sourcing Board
                    </span>
                  )}
                  {selectedProject.status === "ready_for_sb" && (
                    <span className="text-blue-700 dark:text-blue-300 font-medium hidden lg:inline-block">
                      Expediente finalizado · En agenda para dictamen del Sourcing Board
                    </span>
                  )}
                  {selectedProject.status === "awarded_conditional" && (
                    <span className="text-amber-800 dark:text-amber-200 font-medium hidden lg:inline-block truncate max-w-md" title={selectedProject.conditionalConditions || selectedProject.executiveNotes || ""}>
                      Condición pendiente: {selectedProject.conditionalConditions || selectedProject.executiveNotes || "Validación de ruta y flete"}
                    </span>
                  )}
                  {selectedProject.status === "rejected" && (
                    <span className="text-rose-800 dark:text-rose-200 font-medium hidden lg:inline-block truncate max-w-md" title={selectedProject.rejectionReason || selectedProject.executiveNotes || ""}>
                      Motivo: {selectedProject.rejectionReason || selectedProject.executiveNotes || "Desvío presupuestario"}
                    </span>
                  )}
                  {(selectedProject.status === "awarded" || selectedProject.status === "approved") && (
                    <span className="text-emerald-700 dark:text-emerald-300 font-medium hidden lg:inline-block">
                      Adjudicado formalmente · PO Release autorizado
                    </span>
                  )}
                </div>

                {/* Contextual quick action buttons */}
                <div className="flex items-center gap-2 flex-wrap">
                  {selectedProject.status === "pending" && (
                    <Button
                      size="sm"
                      disabled={isSubmitting}
                      onClick={handleMarkReadyForSb}
                      className="text-xs h-7 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-3"
                    >
                      Mark Ready for Sourcing Board
                    </Button>
                  )}

                  {selectedProject.status === "ready_for_sb" && (
                    <>
                      <Button
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => handleOpenSbModal("awarded")}
                        className="text-xs h-7 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-3"
                      >
                        Record Sourcing Board Decision
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={handleReturnToPlanning}
                        className="text-xs h-7 text-muted-foreground hover:text-foreground"
                      >
                        Return to Planning
                      </Button>
                    </>
                  )}

                  {selectedProject.status === "awarded_conditional" && (
                    <>
                      <Button
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => {
                          setFulfillNotes(`Conditions verified: ${selectedProject.conditionalConditions || selectedProject.executiveNotes || "All prerequisites verified."}`);
                          setIsFulfillModalOpen(true);
                        }}
                        className="text-xs h-7 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-3"
                      >
                        Fulfill Conditions & Finalize Award
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => handleOpenSbModal("awarded_conditional")}
                        className="text-xs h-7 text-amber-700 dark:text-amber-300 border-amber-500/30"
                      >
                        Edit Conditions
                      </Button>
                    </>
                  )}

                  {selectedProject.status === "rejected" && (
                    <>
                      <Button
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => {
                          setReopenReason(`Reopening to address SB feedback: ${selectedProject.rejectionReason || selectedProject.executiveNotes || "Initiating supplier renegotiation."}`);
                          setIsReopenModalOpen(true);
                        }}
                        className="text-xs h-7 bg-primary text-primary-foreground font-semibold px-3"
                      >
                        Reopen for Re-negotiation
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => handleOpenSbModal("rejected")}
                        className="text-xs h-7 text-rose-700 dark:text-rose-300 border-rose-500/30"
                      >
                        Update Resolution
                      </Button>
                    </>
                  )}

                  {(selectedProject.status === "awarded" || selectedProject.status === "approved") && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSubmitting}
                      onClick={() => handleOpenSbModal("awarded")}
                      className="text-xs h-7 font-medium"
                    >
                      Review Award Resolution
                    </Button>
                  )}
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

                      {/* Sourcing Board Decision Banners in Overview Tab */}
                      {(selectedProject.status === "awarded" || selectedProject.status === "approved") && (
                        <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                              Official Sourcing Board Decision: Awarded
                            </span>
                            <span className="text-[11px] text-emerald-600/80 font-mono">PO RELEASE AUTHORIZED</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            <strong className="text-foreground">Signed by:</strong> {selectedProject.approvedBy || "Sourcing Board"} ({selectedProject.approvedAt || "2026-11-10"})
                          </p>
                          {selectedProject.executiveNotes && (
                            <p className="text-xs italic text-muted-foreground border-l-2 border-emerald-500 pl-2 mt-1">
                              "{selectedProject.executiveNotes}"
                            </p>
                          )}
                        </div>
                      )}

                      {selectedProject.status === "awarded_conditional" && (
                        <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                              Sourcing Board Decision: Awarded (Conditional)
                            </span>
                            <span className="text-[11px] text-amber-600/80 font-mono">CONDITIONAL APPROVAL</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            <strong className="text-foreground">Decision Authority:</strong> {selectedProject.approvedBy || "Sourcing Board"}
                          </p>
                          {(selectedProject.conditionalConditions || selectedProject.executiveNotes) && (
                            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-200">
                              <strong>Conditions to fulfill:</strong> {selectedProject.conditionalConditions || selectedProject.executiveNotes}
                            </div>
                          )}
                        </div>
                      )}

                      {selectedProject.status === "ready_for_sb" && (
                        <div className="p-4 rounded-xl border border-blue-500/40 bg-blue-500/5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                              Docket Status: Ready for Sourcing Board
                            </span>
                            <span className="text-[11px] text-blue-600/80 font-mono">READY FOR DEFENSE</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Cost breakdown matrix, recommended manufacturer ({selectedProject.recommendedManufacturer}) and logistics rates verified and ready for Sourcing Board presentation.
                          </p>
                        </div>
                      )}

                      {(selectedProject.status === "rejected" || selectedProject.status === "revision_requested") && (
                        <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                              Sourcing Board Decision: Rejected
                            </span>
                            <span className="text-[11px] text-rose-600/80 font-mono">RE-NEGOTIATION REQUIRED</span>
                          </div>
                          {(selectedProject.rejectionReason || selectedProject.executiveNotes) && (
                            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs text-rose-800 dark:text-rose-200">
                              <strong>Rejection reason:</strong> {selectedProject.rejectionReason || selectedProject.executiveNotes}
                            </div>
                          )}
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
                                  {selectedProject.costBreakdownMatrix.map((b, idx) => {
                                    const cleanName = b.supplierName.replace(/\s*\(Awarded\)\s*$/i, "").trim();
                                    const activeModels = splitMode === "total"
                                      ? ["All"]
                                      : (selectedProject.towerModels && selectedProject.towerModels.length > 0
                                          ? selectedProject.towerModels
                                          : [selectedProject.towerModel]);
                                    const assignedForSupplier = activeModels.reduce(
                                      (sum, m) => sum + (draftAllocations[`${cleanName}::${m}`] || 0),
                                      0
                                    );
                                    const sharePct = selectedProject.wtgCount > 0
                                      ? Math.round((assignedForSupplier / selectedProject.wtgCount) * 100)
                                      : 0;

                                    return (
                                      <th
                                        key={idx}
                                        className={`py-2.5 px-3 text-center min-w-[140px] border-r border-border ${
                                          assignedForSupplier > 0 || b.isRecommended
                                            ? "bg-emerald-100/70 text-emerald-950 font-extrabold dark:bg-emerald-950/50 dark:text-emerald-200 border-x-2 border-emerald-400"
                                            : "font-semibold text-foreground"
                                        }`}
                                      >
                                        <div className="truncate font-bold" title={b.supplierName}>
                                          {b.supplierName}
                                        </div>
                                        <div className="flex items-center justify-center gap-1 mt-1">
                                          {assignedForSupplier > 0 ? (
                                            <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0">
                                              {assignedForSupplier} WTG ({sharePct}%)
                                            </Badge>
                                          ) : b.isRecommended ? (
                                            <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0">
                                              Awarded
                                            </Badge>
                                          ) : null}
                                          <button
                                            type="button"
                                            onClick={() => handleSetSingleSupplier100(cleanName)}
                                            className="text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border bg-background/80 hover:bg-primary hover:text-primary-foreground transition-colors"
                                            title={`Assign all ${selectedProject.wtgCount} WTG to ${cleanName}`}
                                          >
                                            100%
                                          </button>
                                        </div>
                                      </th>
                                    );
                                  })}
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

                          {/* Multi-Supplier Split & Tower Model Allocation Panel */}
                          {(() => {
                            const models = splitMode === "total"
                              ? ["All"]
                              : (selectedProject.towerModels && selectedProject.towerModels.length > 0
                                  ? selectedProject.towerModels
                                  : [selectedProject.towerModel]);

                            const supplierColumns = selectedProject.costBreakdownMatrix.map((b) => ({
                              cleanName: b.supplierName.replace(/\s*\(Awarded\)\s*$/i, "").trim(),
                              displayName: b.supplierName,
                              unitTotal: b.total,
                            }));

                            let totalAssigned = 0;
                            let totalAllocatedValue = 0;
                            for (const col of supplierColumns) {
                              for (const m of models) {
                                const qty = draftAllocations[`${col.cleanName}::${m}`] || 0;
                                totalAssigned += qty;
                                totalAllocatedValue += qty * col.unitTotal;
                              }
                            }

                            const remainingWtgs = selectedProject.wtgCount - totalAssigned;
                            const weightedUnitCost = totalAssigned > 0 ? Math.round(totalAllocatedValue / totalAssigned) : 0;
                            const isExactMatch = totalAssigned === selectedProject.wtgCount;
                            const isOver = totalAssigned > selectedProject.wtgCount;

                            return (
                              <div className="mt-4 p-4 rounded-xl border border-border bg-card shadow-xs space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <Scale className="w-4 h-4 text-primary" />
                                      <h5 className="text-xs font-bold uppercase tracking-wider text-foreground">
                                        Project Split & Tower Allocation
                                      </h5>
                                      <Badge
                                        variant="outline"
                                        className={`text-[10px] font-mono font-bold ${
                                          isExactMatch
                                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                                            : isOver
                                              ? "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30"
                                              : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30"
                                        }`}
                                      >
                                        Assigned: {totalAssigned} / {selectedProject.wtgCount} WTG
                                        {remainingWtgs > 0 ? ` (${remainingWtgs} remaining)` : isOver ? ` (+${Math.abs(remainingWtgs)} over)` : " · Complete"}
                                      </Badge>
                                      {allocationsSavedMsg && (
                                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                          {allocationsSavedMsg}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">
                                      Assign all towers to a single supplier or split quantities across multiple suppliers and tower models.
                                    </p>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-[11px]">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSplitMode("total");
                                          setAllocationsSavedMsg(null);
                                        }}
                                        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                                          splitMode === "total"
                                            ? "bg-background text-foreground shadow-xs"
                                            : "text-muted-foreground hover:text-foreground"
                                        }`}
                                      >
                                        By Total WTG
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSplitMode("model");
                                          setAllocationsSavedMsg(null);
                                        }}
                                        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                                          splitMode === "model"
                                            ? "bg-background text-foreground shadow-xs"
                                            : "text-muted-foreground hover:text-foreground"
                                        }`}
                                      >
                                        By Tower Model ({selectedProject.towerModels?.length || 1})
                                      </button>
                                    </div>

                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => {
                                        setDraftAllocations({});
                                        setAllocationsSavedMsg(null);
                                      }}
                                      className="h-7 text-[11px] px-2 text-muted-foreground"
                                    >
                                      <RotateCcw className="w-3 h-3 mr-1" />
                                      Clear
                                    </Button>

                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={isSavingAllocations || isOver}
                                      onClick={handleSaveProjectAllocations}
                                      className="h-7 text-[11px] px-3 bg-primary text-primary-foreground font-semibold"
                                    >
                                      {isSavingAllocations ? "Saving..." : "Save Allocation"}
                                    </Button>
                                  </div>
                                </div>

                                {splitMode === "total" ? (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                    {supplierColumns.map((col) => {
                                      const key = `${col.cleanName}::All`;
                                      const qty = draftAllocations[key] || 0;
                                      const pct = selectedProject.wtgCount > 0
                                        ? ((qty / selectedProject.wtgCount) * 100).toFixed(1)
                                        : "0.0";
                                      const subtotal = qty * col.unitTotal;
                                      const halfCount = Math.floor(selectedProject.wtgCount / 2);

                                      return (
                                        <div
                                          key={col.cleanName}
                                          className={`p-3 rounded-lg border transition-colors ${
                                            qty > 0
                                              ? "border-emerald-500/50 bg-emerald-500/5"
                                              : "border-border bg-muted/20"
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-foreground truncate" title={col.cleanName}>
                                              {col.cleanName}
                                            </span>
                                            <span className="text-[10px] font-mono text-muted-foreground">
                                              {col.unitTotal.toLocaleString()} €/WTG
                                            </span>
                                          </div>

                                          <div className="flex items-center gap-1.5 mt-2">
                                            <Input
                                              type="number"
                                              min={0}
                                              max={selectedProject.wtgCount}
                                              value={qty}
                                              onChange={(e) => {
                                                const val = Math.max(0, parseInt(e.target.value || "0", 10) || 0);
                                                setDraftAllocations((prev) => ({ ...prev, [key]: val }));
                                                setAllocationsSavedMsg(null);
                                              }}
                                              className="h-7 text-xs font-mono font-bold w-20 bg-background"
                                            />
                                            <span className="text-[11px] text-muted-foreground">WTG</span>
                                            <div className="ml-auto flex items-center gap-1">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setDraftAllocations((prev) => ({ ...prev, [key]: halfCount }));
                                                  setAllocationsSavedMsg(null);
                                                }}
                                                className="text-[10px] px-1.5 py-0.5 rounded border border-border bg-background hover:bg-muted font-medium"
                                              >
                                                50%
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleSetSingleSupplier100(col.cleanName)}
                                                className="text-[10px] px-1.5 py-0.5 rounded border border-border bg-background hover:bg-muted font-medium"
                                              >
                                                100%
                                              </button>
                                            </div>
                                          </div>

                                          <div className="flex items-center justify-between text-[10px] text-muted-foreground mt-2 pt-1.5 border-t border-border/60 font-mono">
                                            <span>Share: {pct}%</span>
                                            <span className="font-bold text-foreground">{subtotal.toLocaleString()} €</span>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <div className="border border-border rounded-lg overflow-x-auto">
                                    <table className="w-full text-xs border-collapse">
                                      <thead>
                                        <tr className="bg-muted/50 border-b border-border text-[11px]">
                                          <th className="py-2 px-3 text-left font-bold text-foreground">Tower Model</th>
                                          {supplierColumns.map((col) => (
                                            <th key={col.cleanName} className="py-2 px-3 text-center font-bold text-foreground">
                                              <div>{col.cleanName}</div>
                                              <div className="text-[10px] font-mono font-normal text-muted-foreground">
                                                {col.unitTotal.toLocaleString()} €/WTG
                                              </div>
                                            </th>
                                          ))}
                                          <th className="py-2 px-3 text-right font-bold text-foreground">Model Total</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {models.map((model) => {
                                          const rowTotal = supplierColumns.reduce(
                                            (s, col) => s + (draftAllocations[`${col.cleanName}::${model}`] || 0),
                                            0
                                          );
                                          return (
                                            <tr key={model} className="border-b border-border last:border-b-0">
                                              <td className="py-2 px-3 font-medium text-foreground">{model}</td>
                                              {supplierColumns.map((col) => {
                                                const key = `${col.cleanName}::${model}`;
                                                const qty = draftAllocations[key] || 0;
                                                return (
                                                  <td key={col.cleanName} className="py-1.5 px-3 text-center">
                                                    <Input
                                                      type="number"
                                                      min={0}
                                                      max={selectedProject.wtgCount}
                                                      value={qty}
                                                      onChange={(e) => {
                                                        const val = Math.max(0, parseInt(e.target.value || "0", 10) || 0);
                                                        setDraftAllocations((prev) => ({ ...prev, [key]: val }));
                                                        setAllocationsSavedMsg(null);
                                                      }}
                                                      className="h-7 text-xs font-mono font-bold w-20 mx-auto text-center bg-background"
                                                    />
                                                  </td>
                                                );
                                              })}
                                              <td className="py-2 px-3 text-right font-mono font-bold text-foreground">
                                                {rowTotal} WTG
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                )}

                                {totalAssigned > 0 && (
                                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border text-xs">
                                    <div className="flex items-center gap-4 font-mono">
                                      <span className="text-muted-foreground">
                                        Weighted Avg / WTG:{" "}
                                        <strong className="text-foreground">{weightedUnitCost.toLocaleString()} €</strong>
                                      </span>
                                      <span className="text-muted-foreground">
                                        Total Allocated:{" "}
                                        <strong className="text-emerald-700 dark:text-emerald-400">
                                          {totalAllocatedValue.toLocaleString()} €
                                        </strong>
                                      </span>
                                    </div>
                                    {isOver && (
                                      <span className="text-[11px] font-semibold text-rose-600">
                                        Assigned WTGs cannot exceed total project scope ({selectedProject.wtgCount} WTG).
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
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
                <CardFooter className="bg-muted/40 p-4 border-t border-border flex flex-wrap items-center justify-end gap-3">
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
                      <Button
                        size="sm"
                        disabled={isSubmitting}
                        onClick={handleMarkReadyForSb}
                        className="text-xs h-9 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 shadow-sm"
                      >
                        Mark Ready for Sourcing Board
                      </Button>
                    )}

                    {selectedProject.status === "ready_for_sb" && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isSubmitting}
                          onClick={handleReturnToPlanning}
                          className="text-xs h-9 text-muted-foreground hover:text-foreground"
                        >
                          Return to Planning
                        </Button>
                        <Button
                          size="sm"
                          disabled={isSubmitting}
                          onClick={() => handleOpenSbModal("awarded")}
                          className="text-xs h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 shadow-sm"
                        >
                          Record Sourcing Board Decision
                        </Button>
                      </>
                    )}

                    {selectedProject.status === "awarded_conditional" && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isSubmitting}
                          onClick={() => handleOpenSbModal("awarded_conditional")}
                          className="text-xs h-9 text-amber-700 dark:text-amber-300 border-amber-500/30"
                        >
                          Edit Conditions
                        </Button>
                        <Button
                          size="sm"
                          disabled={isSubmitting}
                          onClick={() => {
                            setFulfillNotes(`Conditions verified: ${selectedProject.conditionalConditions || selectedProject.executiveNotes || "All prerequisites verified."}`);
                            setIsFulfillModalOpen(true);
                          }}
                          className="text-xs h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 shadow-sm"
                        >
                          Fulfill Conditions & Finalize Award
                        </Button>
                      </>
                    )}

                    {selectedProject.status === "rejected" && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isSubmitting}
                          onClick={() => handleOpenSbModal("rejected")}
                          className="text-xs h-9 text-rose-700 dark:text-rose-300 border-rose-500/30"
                        >
                          Update Resolution
                        </Button>
                        <Button
                          size="sm"
                          disabled={isSubmitting}
                          onClick={() => {
                            setReopenReason(`Reopening to address SB feedback: ${selectedProject.rejectionReason || selectedProject.executiveNotes || "Initiating supplier renegotiation."}`);
                            setIsReopenModalOpen(true);
                          }}
                          className="text-xs h-9 bg-primary text-primary-foreground font-semibold px-4 shadow-sm"
                        >
                          Reopen for Re-negotiation
                        </Button>
                      </>
                    )}

                    {(selectedProject.status === "awarded" || selectedProject.status === "approved") && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => handleOpenSbModal("awarded")}
                        className="text-xs h-9 font-medium"
                      >
                        Review Award Resolution
                      </Button>
                    )}
                  </div>
                </CardFooter>
              </Card>
            </div>
          )}
      </div>

      {/* Modal: Sourcing Board Decision & Resolution */}
      <Dialog open={isSbModalOpen} onOpenChange={setIsSbModalOpen}>
        <DialogContent className="max-w-lg bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
              <ShieldCheck className="w-5 h-5 text-primary" />
              Sourcing Board Decision & Resolution
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Official Sourcing Board sign-off and milestone resolution for {selectedProject?.projectName} ({selectedProject?.wtgCount} WTG).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* Award context summary */}
            <div className="p-3 bg-muted/40 border border-border rounded-lg space-y-1">
              <div className="flex justify-between items-center text-xs font-semibold text-foreground">
                <span>Award Value:</span>
                <span className="font-mono text-primary font-bold">€ {selectedProject?.totalProjectCost.toLocaleString()}</span>
              </div>
              <div className="flex justify-between items-center text-[11px] text-muted-foreground">
                <span>Recommended Manufacturer:</span>
                <span className="font-medium text-foreground">{selectedProject?.recommendedManufacturer}</span>
              </div>
              <div className="flex justify-between items-center text-[11px] text-muted-foreground">
                <span>Delivery / Target Slot:</span>
                <span className="font-medium text-foreground">ExWorks {selectedProject?.deliveryDate}</span>
              </div>
            </div>

            {/* Sourcing Board Decision Selector */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                Sourcing Board Resolution Status
              </label>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={sbDecisionType === "awarded" ? "default" : "outline"}
                  onClick={() => setSbDecisionType("awarded")}
                  className={`text-xs h-8 font-semibold ${sbDecisionType === "awarded" ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "text-emerald-700 dark:text-emerald-300 border-emerald-500/30"}`}
                >
                  Awarded
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={sbDecisionType === "awarded_conditional" ? "default" : "outline"}
                  onClick={() => setSbDecisionType("awarded_conditional")}
                  className={`text-xs h-8 font-semibold ${sbDecisionType === "awarded_conditional" ? "bg-amber-600 hover:bg-amber-700 text-white" : "text-amber-700 dark:text-amber-300 border-amber-500/30"}`}
                >
                  Conditional
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={sbDecisionType === "rejected" ? "default" : "outline"}
                  onClick={() => setSbDecisionType("rejected")}
                  className={`text-xs h-8 font-semibold ${sbDecisionType === "rejected" ? "bg-rose-600 hover:bg-rose-700 text-white" : "text-rose-700 dark:text-rose-300 border-rose-500/30"}`}
                >
                  Rejected
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant={sbDecisionType === "ready_for_sb" ? "default" : "outline"}
                  onClick={() => setSbDecisionType("ready_for_sb")}
                  className={`text-xs h-7 ${sbDecisionType === "ready_for_sb" ? "bg-blue-600 hover:bg-blue-700 text-white" : "text-blue-700 dark:text-blue-300 border-blue-500/30"}`}
                >
                  Ready for Sourcing Board
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={sbDecisionType === "pending" ? "default" : "outline"}
                  onClick={() => setSbDecisionType("pending")}
                  className="text-xs h-7 text-muted-foreground"
                >
                  Pending (Not ready)
                </Button>
              </div>
            </div>

            {/* Conditional Notes Input */}
            {sbDecisionType === "awarded_conditional" && (
              <div className="space-y-1.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
                <label className="text-[11px] font-semibold text-amber-800 dark:text-amber-200 uppercase tracking-wider block">
                  Mandatory Conditions Prior to PO Release
                </label>
                <Textarea
                  rows={3}
                  value={sbConditions}
                  onChange={(e) => setSbConditions(e.target.value)}
                  placeholder="e.g. Conditional on supplier securing transport permit for 75m corridor, or price concession on flange scrap..."
                  className="text-xs bg-background resize-none border-amber-500/40"
                />
              </div>
            )}

            {/* Rejection Notes Input */}
            {sbDecisionType === "rejected" && (
              <div className="space-y-1.5 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30">
                <label className="text-[11px] font-semibold text-rose-800 dark:text-rose-200 uppercase tracking-wider block">
                  Reason for Sourcing Board Rejection & Renegotiation Directives
                </label>
                <Textarea
                  rows={3}
                  value={sbRejectionReason}
                  onChange={(e) => setSbRejectionReason(e.target.value)}
                  placeholder="e.g. Proposed landed cost exceeds regional benchmark cap by €20k/tower. Instruct buyer to counter-negotiate..."
                  className="text-xs bg-background resize-none border-rose-500/40"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                Signing Authority / Board Representative
              </label>
              <Input
                value={sbApproverTitle}
                onChange={(e) => setSbApproverTitle(e.target.value)}
                placeholder="e.g. Sourcing Board Chairman / VP Steel Towers"
                className="h-8 text-xs bg-background"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                Official Resolution Minutes & Notes
              </label>
              <Textarea
                rows={3}
                value={sbNotes}
                onChange={(e) => setSbNotes(e.target.value)}
                placeholder="Add formal board sign-off minutes or guidance..."
                className="text-xs bg-background resize-none"
              />
            </div>
          </div>

          <DialogFooter className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsSbModalOpen(false)}
              className="text-xs h-8"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={isSubmitting}
              onClick={handleSaveSbDecision}
              className="text-xs h-8 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-4"
            >
              {isSubmitting ? "Recording..." : "Save Resolution"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Fulfill Conditions and Finalize Award */}
      <Dialog open={isFulfillModalOpen} onOpenChange={setIsFulfillModalOpen}>
        <DialogContent className="max-w-lg bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-foreground">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Fulfill Sourcing Board Conditions & Finalize Award
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Confirm that all prerequisite conditions have been met to authorize the release of Purchase Orders for {selectedProject?.projectName}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* Condition preview */}
            {selectedProject?.conditionalConditions && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg space-y-1">
                <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-200 uppercase tracking-wider block">
                  Outstanding Conditions Imposed by Sourcing Board:
                </span>
                <p className="text-xs text-foreground font-medium">
                  {selectedProject.conditionalConditions}
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                Fulfillment Notes & Supporting Verification Evidence
              </label>
              <Textarea
                rows={4}
                value={fulfillNotes}
                onChange={(e) => setFulfillNotes(e.target.value)}
                placeholder="e.g. Transport permit secured on 2026-11-12. Concession of €15k agreed in addendum signed by supplier..."
                className="text-xs bg-background resize-none"
              />
              <span className="text-[11px] text-muted-foreground block">
                Once confirmed, the project status will transition to Awarded and the conditions will be cleared in the audit log.
              </span>
            </div>
          </div>

          <DialogFooter className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsFulfillModalOpen(false)}
              className="text-xs h-8"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={isSubmitting}
              onClick={handleFulfillConditions}
              className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4"
            >
              {isSubmitting ? "Finalizing..." : "Confirm & Finalize Award"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Reopen for Renegotiation */}
      <Dialog open={isReopenModalOpen} onOpenChange={setIsReopenModalOpen}>
        <DialogContent className="max-w-lg bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-foreground">
              <RefreshCw className="w-5 h-5 text-primary" />
              Reopen Project for Re-negotiation
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Move this project back to the Planning & Sourcing phase to conduct renegotiations with suppliers based on Sourcing Board directives.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* Rejection reason preview */}
            {selectedProject?.rejectionReason && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg space-y-1">
                <span className="text-[11px] font-semibold text-rose-800 dark:text-rose-200 uppercase tracking-wider block">
                  Original Rejection Directive:
                </span>
                <p className="text-xs text-foreground font-medium">
                  {selectedProject.rejectionReason}
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                Renegotiation Strategy & Procurement Directives
              </label>
              <Textarea
                rows={4}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="e.g. Instructing Lead Buyer to re-tender secondary steel lot or negotiate volume discount with runner-up fabricator..."
                className="text-xs bg-background resize-none"
              />
              <span className="text-[11px] text-muted-foreground block">
                The project status will be reset to Pending (planned but not ready for Sourcing Board) so the team can revise bids and metrics.
              </span>
            </div>
          </div>

          <DialogFooter className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsReopenModalOpen(false)}
              className="text-xs h-8"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={isSubmitting}
              onClick={handleReopenForRenegotiation}
              className="text-xs h-8 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-4"
            >
              {isSubmitting ? "Reopening..." : "Reopen for Sourcing"}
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
