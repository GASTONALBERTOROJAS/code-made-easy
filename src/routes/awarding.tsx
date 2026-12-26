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
  getCostDeviationsForContext,
  type CostDeviationRecord,
} from "@/functions/cost-deviations";
import { CostDeviationWorkflowCard } from "@/components/conversion/cost-deviation-panel";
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
  XCircle,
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
  FileSpreadsheet,
  Lock,
  Leaf,
  Mail
} from "lucide-react";
import type {
  AwardingComment,
  AwardingHistoryEvent,
  AwardingDecisionBidder,
  AwardingStatus,
  AwardingAllocation,
  AwardingCostBreakdownBidder,
  AwardNotificationDispatchSummary,
} from "@/functions/awarding";
import {
  getAwardingProjects,
  getCbamMasterConfig,
  saveAwardingDecision,
  saveAwardingAllocations,
  saveAwardingComment,
  sendAwardNotificationToSupplier,
  type AwardingProject,
} from "@/functions/awarding";
import {
  DEFAULT_CBAM_ETS_PRICES,
  DEFAULT_CBAM_PARAMETERS,
  evaluateBidderCbam,
  getOfficialCbamFactor,
} from "@/lib/cbam-engine";
import { useRole, REAL_USERS, type UserProfile } from "@/lib/role";
import { useNotifications } from "@/lib/hooks/use-notifications";
import { toast } from "sonner";
import {
  buildSteelMoqBundles,
  type AwardingProjectSteelMoqEntry,
  type SteelMoqBundleStatus,
} from "@/lib/awarding-steel-moq";

export type AwardingFilterType =
  | "all"
  | "pending"
  | "ready_for_sb"
  | "pending_vp_approval"
  | "sb_done"
  | "awarded"
  | "awarded_conditional"
  | "rejected";

export function getAwardingStatusLabel(status: AwardingStatus | string): string {
  switch (status) {
    case "ready_for_sb":
      return "Ready for SB";
    case "pending_vp_approval":
      return "Pending VP";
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
  if (status === "pending_vp_approval") {
    return (
      <Badge
        title="Award proposed · Awaiting Vice President (VP) sign-off"
        className={`bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30 text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 ${options?.className || ""}`}
      >
        Pending VP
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

function SearchableFilter({
  label,
  allLabel,
  placeholder,
  value,
  options,
  onChange,
  widthClass = "w-[190px]",
}: {
  label: string;
  allLabel: string;
  placeholder: string;
  value: string;
  options: string[];
  onChange: (next: string) => void;
  widthClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return options;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, query]);

  return (
    <div className="flex items-center gap-1.5 relative" ref={containerRef}>
      <span className="text-[11px] font-semibold text-muted-foreground whitespace-nowrap">{label}:</span>
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setOpen((prev) => !prev);
            setQuery("");
          }}
          className={`h-8 ${widthClass} rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground flex items-center justify-between gap-1.5 hover:border-primary/40 focus:outline-none focus:ring-1 focus:ring-primary`}
        >
          <span className="truncate">{value === "all" ? allLabel : value}</span>
          {value !== "all" ? (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onChange("all");
                setOpen(false);
              }}
              className="text-muted-foreground hover:text-foreground shrink-0"
              title="Clear"
            >
              <X className="w-3 h-3" />
            </span>
          ) : (
            <Search className="w-3 h-3 text-muted-foreground shrink-0" />
          )}
        </button>

        {open && (
          <div className="absolute left-0 top-9 z-50 w-64 rounded-xl border border-border bg-popover shadow-lg p-1.5 space-y-1.5">
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
              }}
              placeholder={placeholder}
              className="h-7 text-xs bg-background"
            />
            <div className="max-h-56 overflow-y-auto space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  onChange("all");
                  setOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors flex items-center justify-between ${
                  value === "all"
                    ? "bg-primary/10 text-primary font-semibold"
                    : "hover:bg-muted text-foreground"
                }`}
              >
                <span>{allLabel}</span>
                {value === "all" && <Check className="w-3 h-3" />}
              </button>
              {filtered.length === 0 ? (
                <div className="px-2.5 py-2 text-[11px] text-muted-foreground text-center">
                  No matches found
                </div>
              ) : (
                filtered.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      onChange(opt);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                      value === opt
                        ? "bg-primary/10 text-primary font-semibold"
                        : "hover:bg-muted text-foreground"
                    }`}
                  >
                    <span className="truncate" title={opt}>{opt}</span>
                    {value === opt && <Check className="w-3 h-3 shrink-0" />}
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export const Route = createFileRoute("/awarding")({
  loader: async () => {
    const [projects, cbamMaster] = await Promise.all([
      getAwardingProjects(),
      getCbamMasterConfig().catch(() => ({
        parameters: DEFAULT_CBAM_PARAMETERS,
        etsPrices: DEFAULT_CBAM_ETS_PRICES,
      })),
    ]);
    return { projects, cbamMaster };
  },
  component: AwardingPage,
});

function AwardingPage() {
  const { projects: initialProjects, cbamMaster } = Route.useLoaderData();
  const { currentUser, setCurrentUser, teamMembers } = useRole();
  const [projects, setProjects] = useState<AwardingProject[]>(initialProjects);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<AwardingFilterType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [countryFilter, setCountryFilter] = useState("all");
  const [manufacturerFilter, setManufacturerFilter] = useState("all");
  const [towerModelFilter, setTowerModelFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"kanban" | "table" | "moq_bundles">("kanban");
  const [kanbanSbSubFilter, setKanbanSbSubFilter] = useState<"all" | "awarded" | "awarded_conditional" | "rejected">("all");
  const [excludedMoqEntryIds, setExcludedMoqEntryIds] = useState<Set<string>>(() => new Set());
  const [moqStatusFilter, setMoqStatusFilter] = useState<"all" | SteelMoqBundleStatus>("all");

  const allSteelMoqEntries = useMemo<AwardingProjectSteelMoqEntry[]>(() => {
    const collected: AwardingProjectSteelMoqEntry[] = [];
    for (const p of projects) {
      if (Array.isArray(p.steelMoqEntries) && p.steelMoqEntries.length > 0) {
        for (const e of p.steelMoqEntries) {
          collected.push({
            ...e,
            awardingStatus: p.status,
          });
        }
      }
    }
    return collected;
  }, [projects]);

  const steelMoqPortfolio = useMemo(
    () => buildSteelMoqBundles(allSteelMoqEntries, excludedMoqEntryIds),
    [allSteelMoqEntries, excludedMoqEntryIds]
  );

  const filteredSteelMoqBundles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return steelMoqPortfolio.bundles.filter((b) => {
      if (moqStatusFilter !== "all" && b.status !== moqStatusFilter) return false;
      if (manufacturerFilter !== "all") {
        const mNorm = manufacturerFilter.trim().toLowerCase();
        if (!b.entries.some((e) => e.towerManufacturer.toLowerCase().includes(mNorm))) {
          return false;
        }
      }
      if (towerModelFilter !== "all") {
        const tmNorm = towerModelFilter.trim().toLowerCase();
        if (!b.entries.some((e) => e.towerModel.toLowerCase().includes(tmNorm))) {
          return false;
        }
      }
      if (q) {
        const matchesHeader =
          b.steelMill.toLowerCase().includes(q) ||
          b.steelContractName.toLowerCase().includes(q) ||
          b.destinationRegion.toLowerCase().includes(q);
        const matchesProject = b.entries.some(
          (e) =>
            e.projectName.toLowerCase().includes(q) ||
            e.projectKey.toLowerCase().includes(q) ||
            e.towerManufacturer.toLowerCase().includes(q)
        );
        if (!matchesHeader && !matchesProject) return false;
      }
      return true;
    });
  }, [steelMoqPortfolio.bundles, moqStatusFilter, manufacturerFilter, towerModelFilter, searchQuery]);

  const toggleMoqEntryIncluded = (entryId: string) => {
    setExcludedMoqEntryIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      return next;
    });
  };

  // Active approval view tab: default to decision_matrix
  const [activeDetailTab, setActiveDetailTab] = useState<"decision_matrix" | "comments">("decision_matrix");

  // Comments feed state
  const [newCommentText, setNewCommentText] = useState("");
  const { addNotification, refreshNotifications } = useNotifications();

  // Deep-link from notification alerts: /awarding?project=<projectKey>&tab=comments
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const targetProject = params.get("project");
    const targetTab = params.get("tab");
    if (targetProject) {
      const match = projects.find(
        (p) =>
          p.projectKey.toLowerCase() === targetProject.toLowerCase() ||
          p.id.toLowerCase() === targetProject.toLowerCase() ||
          p.projectName.toLowerCase() === targetProject.toLowerCase()
      );
      if (match) {
        setSelectedProjectId(match.id);
        if (targetTab === "comments" || targetTab === "history") {
          setActiveDetailTab("comments");
        } else if (targetTab === "decision_matrix") {
          setActiveDetailTab("decision_matrix");
        }
      }
    }
  }, [projects]);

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

  // Sourcing Board Decision Dialog & VP Governance states
  const [isSbModalOpen, setIsSbModalOpen] = useState(false);
  const [sbDecisionType, setSbDecisionType] = useState<AwardingStatus>("awarded");
  const [sbApproverTitle, setSbApproverTitle] = useState("Sourcing Board Committee");
  const [benchmarkViewMode, setBenchmarkViewMode] = useState<"total" | "perWtg">("total");
  const [isVpModalOpen, setIsVpModalOpen] = useState(false);
  const [vpModalAction, setVpModalAction] = useState<"vp_approve" | "vp_reject">("vp_approve");
  const [vpApproveConditional, setVpApproveConditional] = useState(false);
  const [vpModalNotes, setVpModalNotes] = useState("");

  const isVpUser = useMemo(() => {
    if (!currentUser) return false;
    return (
      Boolean(currentUser.isVp) ||
      currentUser.id === "roberto-de-castro-awarding" ||
      currentUser.id === "roberto-de-castro-director" ||
      (currentUser.roleTitle || "").toLowerCase().includes("vice president")
    );
  }, [currentUser]);
  const [sbConditions, setSbConditions] = useState("");
  const [sbRejectionReason, setSbRejectionReason] = useState("");
  const [sbNotes, setSbNotes] = useState("");
  const [isFulfillModalOpen, setIsFulfillModalOpen] = useState(false);
  const [fulfillNotes, setFulfillNotes] = useState("");
  const [isReopenModalOpen, setIsReopenModalOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [isLogisticsModalOpen, setIsLogisticsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Supplier Award Notification Preview / Resend modal state
  const [isAwardNotifyOpen, setIsAwardNotifyOpen] = useState(false);
  const [awardNotifyLoading, setAwardNotifyLoading] = useState(false);
  const [awardNotifySending, setAwardNotifySending] = useState(false);
  const [awardNotifyPreview, setAwardNotifyPreview] = useState<AwardNotificationDispatchSummary | null>(null);
  const [awardNotifyEmails, setAwardNotifyEmails] = useState("");
  const [awardNotifyMessage, setAwardNotifyMessage] = useState("");
  const [projectDeviations, setProjectDeviations] = useState<CostDeviationRecord[]>([]);

  useEffect(() => {
    const activeProj = projects.find((p) => p.projectKey === selectedProjectId);
    if (!activeProj) {
      setProjectDeviations([]);
      return;
    }
    getCostDeviationsForContext({
      data: { projectName: activeProj.projectName },
    })
      .then((rows) => setProjectDeviations(rows))
      .catch(() => setProjectDeviations([]));
  }, [selectedProjectId, projects]);

  const attributeFilteredProjects = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return projects.filter((p) => {
      const matchesSearch = !q ||
        p.projectName.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        p.recommendedManufacturer.toLowerCase().includes(q) ||
        p.projectKey.toLowerCase().includes(q) ||
        p.towerModel.toLowerCase().includes(q);

      const matchesCountry = countryFilter === "all" || p.country === countryFilter;
      const matchesManufacturer =
        manufacturerFilter === "all" ||
        p.recommendedManufacturer === manufacturerFilter ||
        (p.allocations || []).some((a) => a.supplierName === manufacturerFilter);
      const matchesTowerModel =
        towerModelFilter === "all" ||
        p.towerModel === towerModelFilter ||
        (p.towerModels || []).includes(towerModelFilter);

      return matchesSearch && matchesCountry && matchesManufacturer && matchesTowerModel;
    });
  }, [projects, searchQuery, countryFilter, manufacturerFilter, towerModelFilter]);

  // Status Counts for top pills and KPI overview
  const counts = useMemo(() => {
    let pending = 0;
    let ready_for_sb = 0;
    let pending_vp_approval = 0;
    let awarded = 0;
    let awarded_conditional = 0;
    let rejected = 0;

    attributeFilteredProjects.forEach((p) => {
      const s = p.status;
      if (s === "ready_for_sb") {
        ready_for_sb++;
      } else if (s === "pending_vp_approval") {
        pending_vp_approval++;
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
      all: attributeFilteredProjects.length,
      pending,
      ready_for_sb,
      pending_vp_approval,
      sb_done,
      awarded,
      awarded_conditional,
      rejected,
    };
  }, [attributeFilteredProjects]);

  const countryOptions = useMemo(() => {
    return Array.from(new Set(projects.map((p) => p.country).filter(Boolean))).sort();
  }, [projects]);

  const manufacturerOptions = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.recommendedManufacturer) set.add(p.recommendedManufacturer);
      (p.allocations || []).forEach((a) => {
        if (a.supplierName) set.add(a.supplierName);
      });
    });
    return Array.from(set).sort();
  }, [projects]);

  const towerModelOptions = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.towerModel) set.add(p.towerModel);
      (p.towerModels || []).forEach((m) => {
        if (m) set.add(m);
      });
    });
    return Array.from(set).sort();
  }, [projects]);

  const filteredProjects = useMemo(() => {
    return attributeFilteredProjects.filter((p) => {
      if (statusFilter === "all") return true;
      if (statusFilter === "pending") return p.status === "pending";
      if (statusFilter === "ready_for_sb") return p.status === "ready_for_sb";
      if (statusFilter === "pending_vp_approval") return p.status === "pending_vp_approval";
      if (statusFilter === "sb_done") {
        return (
          p.status === "awarded" ||
          p.status === "approved" ||
          p.status === "awarded_conditional" ||
          p.status === "rejected" ||
          p.status === "revision_requested"
        );
      }
      if (statusFilter === "awarded") return p.status === "awarded" || p.status === "approved";
      if (statusFilter === "awarded_conditional") return p.status === "awarded_conditional";
      if (statusFilter === "rejected") return p.status === "rejected" || p.status === "revision_requested";
      return true;
    });
  }, [attributeFilteredProjects, statusFilter]);

  const selectedProject = useMemo(() => {
    if (!selectedProjectId) return null;
    return projects.find((p) => p.id === selectedProjectId) || null;
  }, [projects, selectedProjectId]);

  const isProjectLocked = useMemo(() => {
    if (!selectedProject) return false;
    return (
      selectedProject.status === "pending_vp_approval" ||
      selectedProject.status === "awarded" ||
      selectedProject.status === "approved" ||
      selectedProject.status === "awarded_conditional"
    );
  }, [selectedProject]);

  // Segregation of Duties + Immutability:
  // Only non-VP Buyers can select/modify Tower Manufacturers, and only while not pending VP or awarded.
  const canEditAllocations = Boolean(selectedProject && !isVpUser && !isProjectLocked);

  // Official EU CBAM Forecast Scenario State (synced per selected project)
  const [cbamPeriodKey, setCbamPeriodKey] = useState<string>("2026-Q3");
  const [cbamYear, setCbamYear] = useState<number>(2026);
  const [cbamEtsPriceEur, setCbamEtsPriceEur] = useState<number>(82.32);

  useEffect(() => {
    if (!selectedProject) return;
    const cfg = selectedProject.cbamConfig;
    const nextYear = selectedProject.cbamForecastYear || cfg?.year || 2026;
    const nextPrice = selectedProject.cbamForecastEtsPriceEur ?? cfg?.etsPriceEur ?? 82.32;
    const nextPeriod = cfg?.periodKey || (nextYear === 2026 ? "2026-Q3" : `${nextYear}-FORECAST`);
    setCbamYear(nextYear);
    setCbamEtsPriceEur(nextPrice);
    setCbamPeriodKey(nextPeriod);
  }, [selectedProject?.id]);

  const activeCbamFactor = useMemo(() => {
    if (selectedProject?.cbamForecastFactor !== null && selectedProject?.cbamForecastFactor !== undefined && isProjectLocked) {
      return selectedProject.cbamForecastFactor;
    }
    return getOfficialCbamFactor(cbamYear);
  }, [cbamYear, isProjectLocked, selectedProject?.cbamForecastFactor]);

  const effectiveCostBreakdownMatrix = useMemo<AwardingCostBreakdownBidder[]>(() => {
    if (!selectedProject?.costBreakdownMatrix || selectedProject.costBreakdownMatrix.length === 0) {
      return [];
    }
    const params = cbamMaster?.parameters?.length ? cbamMaster.parameters : DEFAULT_CBAM_PARAMETERS;
    return selectedProject.costBreakdownMatrix
      .map((b) => {
        const flangeWeightTonnes =
          b.flangeWeightTonnes ??
          (b.flange > 0 && b.flangeRate > 0
            ? Number((b.flange / b.flangeRate / 1000).toFixed(2))
            : Number((b.steelGrossWeight * 0.085).toFixed(2)));

        const evalRes = evaluateBidderCbam({
          projectCountry: selectedProject.country,
          supplierName: b.supplierName,
          steelMill: b.steelMill,
          flangeSource: selectedProject.awardProposal?.flangeCra,
          steelGrossWeightTonnes: b.steelGrossWeight,
          flangeWeightTonnes,
          year: cbamYear,
          etsPriceEur: cbamEtsPriceEur,
          cbamFactorOverride: activeCbamFactor,
          parameters: params,
        });

        const cbamSteel = evalRes.steel.costEur;
        const cbamFlange = evalRes.flange.costEur;
        const cbamTower = evalRes.tower.costEur;
        const total = Math.round(b.landedCost + cbamSteel + cbamFlange + cbamTower);

        return {
          ...b,
          flangeWeightTonnes,
          cbamSteel,
          cbamFlange,
          cbamTower,
          cbamSteelTco2: evalRes.steel.chargeableTco2,
          cbamFlangeTco2: evalRes.flange.chargeableTco2,
          cbamTowerTco2: evalRes.tower.chargeableTco2,
          cbamTotalTco2: evalRes.totalTco2,
          cbamBorderCase: evalRes.borderCase,
          cbamManufacturerCountry: evalRes.manufacturerCountry,
          cbamSteelOrigin: evalRes.steelOriginCountry,
          cbamFlangeOrigin: evalRes.flangeOriginCountry,
          total,
        };
      })
      .sort((a, b) => a.total - b.total);
  }, [selectedProject, cbamMaster, cbamYear, cbamEtsPriceEur, activeCbamFactor]);

  // Per-column supplier allocation & lock state
  const [allocationsList, setAllocationsList] = useState<
    Array<{ supplierName: string; towerModel: string; wtgCount: number; unitCostEur: number }>
  >([]);
  const [editingSupplier, setEditingSupplier] = useState<string | null>(null);
  const [formTowerModel, setFormTowerModel] = useState<string>("");
  const [formWtgCount, setFormWtgCount] = useState<number>(0);
  const [isSavingAllocations, setIsSavingAllocations] = useState(false);

  useEffect(() => {
    setEditingSupplier(null);
    if (!selectedProject) {
      setAllocationsList([]);
      return;
    }
    const existing = selectedProject.allocations || [];
    setAllocationsList(
      existing.map((a) => ({
        supplierName: a.supplierName,
        towerModel: a.towerModel,
        wtgCount: a.wtgCount,
        unitCostEur: a.unitCostEur,
      }))
    );
  }, [selectedProject?.id]);

  const totalAssignedWtgs = useMemo(
    () => allocationsList.reduce((sum, a) => sum + a.wtgCount, 0),
    [allocationsList]
  );

  const remainingProjectWtgs = selectedProject
    ? Math.max(0, selectedProject.wtgCount - totalAssignedWtgs)
    : 0;

  // Compute total project-level CBAM Forecast across allocated suppliers (or best bidder if none allocated yet)
  const allocatedCbamSummary = useMemo(() => {
    if (!selectedProject || effectiveCostBreakdownMatrix.length === 0) {
      return {
        year: cbamYear,
        etsPriceEur: cbamEtsPriceEur,
        cbamFactor: activeCbamFactor,
        totalTco2: 0,
        totalEur: 0,
        steelEur: 0,
        flangeEur: 0,
        towerEur: 0,
      };
    }

    const matchBidder = (supplierName: string) => {
      const norm = supplierName.replace(/\s*\(Awarded\)\s*$/i, "").trim().toLowerCase();
      return (
        effectiveCostBreakdownMatrix.find(
          (b) => b.supplierName.replace(/\s*\(Awarded\)\s*$/i, "").trim().toLowerCase() === norm
        ) || effectiveCostBreakdownMatrix[0]
      );
    };

    if (allocationsList.length > 0) {
      let totalTco2 = 0;
      let steelEur = 0;
      let flangeEur = 0;
      let towerEur = 0;
      for (const a of allocationsList) {
        const b = matchBidder(a.supplierName);
        totalTco2 += (b.cbamTotalTco2 || 0) * a.wtgCount;
        steelEur += (b.cbamSteel || 0) * a.wtgCount;
        flangeEur += (b.cbamFlange || 0) * a.wtgCount;
        towerEur += (b.cbamTower || 0) * a.wtgCount;
      }
      return {
        year: cbamYear,
        etsPriceEur: cbamEtsPriceEur,
        cbamFactor: activeCbamFactor,
        totalTco2: Number(totalTco2.toFixed(2)),
        totalEur: Math.round(steelEur + flangeEur + towerEur),
        steelEur: Math.round(steelEur),
        flangeEur: Math.round(flangeEur),
        towerEur: Math.round(towerEur),
      };
    }

    const best = effectiveCostBreakdownMatrix[0];
    const wtg = Math.max(1, selectedProject.wtgCount);
    return {
      year: cbamYear,
      etsPriceEur: cbamEtsPriceEur,
      cbamFactor: activeCbamFactor,
      totalTco2: Number(((best.cbamTotalTco2 || 0) * wtg).toFixed(2)),
      totalEur: Math.round(((best.cbamSteel || 0) + (best.cbamFlange || 0) + (best.cbamTower || 0)) * wtg),
      steelEur: Math.round((best.cbamSteel || 0) * wtg),
      flangeEur: Math.round((best.cbamFlange || 0) * wtg),
      towerEur: Math.round((best.cbamTower || 0) * wtg),
    };
  }, [selectedProject, effectiveCostBreakdownMatrix, allocationsList, cbamYear, cbamEtsPriceEur, activeCbamFactor]);

  const persistAllocations = async (
    nextList: Array<{ supplierName: string; towerModel: string; wtgCount: number; unitCostEur: number }>
  ): Promise<boolean> => {
    if (!selectedProject) return false;
    if (isVpUser) {
      toast.error("Vice President cannot select or modify tower manufacturer allocations. Only Buyers can assign suppliers.");
      return false;
    }
    if (isProjectLocked) {
      toast.error("Tower manufacturer selection is locked until the VP rejects / requests revision.");
      return false;
    }
    setIsSavingAllocations(true);
    try {
      const actorName = currentUser?.name || "Lead Buyer";
      const actorRole = currentUser?.roleTitle || "Procurement";
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);

      await saveAwardingAllocations({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          totalProjectWtgs: selectedProject.wtgCount,
          actorUserId: currentUser?.id || "unknown-user",
          actorName,
          actorRole,
          allocations: nextList,
        },
      });

      const savedList: AwardingAllocation[] = nextList.map((a) => ({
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

      const totalWtgs = savedList.reduce((s, a) => s + a.wtgCount, 0);
      const totalCost = savedList.reduce((s, a) => s + a.totalCostEur, 0);
      const weightedCost = totalWtgs > 0 ? Math.round(totalCost / totalWtgs) : selectedProject.costPerTower;

      const allocHistEvent: AwardingHistoryEvent = {
        id: `hist-alloc-${Date.now()}`,
        timestamp: nowStr,
        user: `${actorName} (${actorRole})`,
        action: savedList.length > 0 ? "SUPPLIER_ALLOCATED" : "ALLOCATIONS_CLEARED",
        details:
          savedList.length > 0
            ? `Allocated ${totalWtgs}/${selectedProject.wtgCount} WTGs to ${newSupplierLabel} (Total: €${Math.round(totalCost).toLocaleString("en-US")})`
            : "Cleared supplier WTG allocations.",
        type: "status",
      };

      setAllocationsList(nextList);
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== selectedProject.id) return p;
          return {
            ...p,
            allocations: savedList,
            recommendedManufacturer: newSupplierLabel,
            costPerTower: weightedCost,
            totalProjectCost: totalWtgs > 0 ? totalCost : p.totalProjectCost,
            awardProposal: p.awardProposal
              ? { ...p.awardProposal, supplier: newSupplierLabel }
              : p.awardProposal,
            history: [...(p.history || []), allocHistEvent],
          };
        })
      );

      if (savedList.length > 0 && totalWtgs >= selectedProject.wtgCount) {
        toast.success(`100% allocated to ${newSupplierLabel}. Ready to submit for VP Approval.`);
      } else if (savedList.length > 0) {
        toast.info(`Allocated ${totalWtgs}/${selectedProject.wtgCount} WTGs to ${newSupplierLabel}.`);
      } else {
        toast.info("Supplier allocations cleared.");
      }
      return true;
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update supplier allocations.");
      return false;
    } finally {
      setIsSavingAllocations(false);
    }
  };

  const handleOpenSupplierAssign = (supplierName: string) => {
    if (!selectedProject || !canEditAllocations || remainingProjectWtgs <= 0) return;
    const defaultModel =
      selectedProject.towerModels && selectedProject.towerModels.length > 0
        ? selectedProject.towerModels[0]
        : selectedProject.towerModel;
    setEditingSupplier(supplierName);
    setFormTowerModel(defaultModel);
    setFormWtgCount(remainingProjectWtgs);
  };

  const handleConfirmSupplierAssign = async (supplierName: string, unitCostEur: number) => {
    if (!selectedProject || !canEditAllocations || formWtgCount <= 0) return;
    const clampedQty = Math.min(formWtgCount, remainingProjectWtgs);
    if (clampedQty <= 0) return;

    const nextList = [
      ...allocationsList.filter((a) => a.supplierName !== supplierName),
      {
        supplierName,
        towerModel: formTowerModel || selectedProject.towerModel,
        wtgCount: clampedQty,
        unitCostEur,
      },
    ];
    setEditingSupplier(null);
    await persistAllocations(nextList);
  };

  const handleUnlockSupplier = async (supplierName: string) => {
    if (!canEditAllocations) return;
    const nextList = allocationsList.filter((a) => a.supplierName !== supplierName);
    if (editingSupplier === supplierName) setEditingSupplier(null);
    await persistAllocations(nextList);
  };

  const handleClearAllAllocations = async () => {
    if (!canEditAllocations) return;
    setEditingSupplier(null);
    await persistAllocations([]);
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

  const handleAddComment = async () => {
    if (!selectedProject || !newCommentText.trim()) return;
    const trimmedContent = newCommentText.trim();
    const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
    const newCmt: AwardingComment = {
      id: `cmt-${Date.now()}`,
      author: currentUser.name,
      role: currentUser.roleTitle,
      timestamp: nowStr,
      content: trimmedContent,
      type: "general"
    };

    const newHist: AwardingHistoryEvent = {
      id: `hist-${Date.now()}`,
      timestamp: nowStr,
      user: `${currentUser.name} (${currentUser.roleTitle})`,
      action: "Comment Added",
      details: trimmedContent.substring(0, 100) + (trimmedContent.length > 100 ? "..." : ""),
      type: "status"
    };

    // Scan for @mentions and resolve matching REAL_USERS (with their module/roleId)
    const mentionRegex = /@([A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)*)/g;
    const mentionedMatches = trimmedContent.match(mentionRegex) || [];
    const mentionedNames = [...new Set(mentionedMatches.map((m) => m.slice(1).trim()))];

    const matchedUsers: UserProfile[] = [];
    for (const rawName of mentionedNames) {
      const lower = rawName.toLowerCase();
      const found = REAL_USERS.find(
        (u) =>
          u.name.toLowerCase() === lower ||
          u.name.toLowerCase().startsWith(lower) ||
          lower.startsWith(u.name.toLowerCase())
      );
      if (found && !matchedUsers.some((m) => m.id === found.id)) {
        matchedUsers.push(found);
      }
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

    try {
      await saveAwardingComment({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          authorId: currentUser.id,
          authorName: currentUser.name,
          authorRole: currentUser.roleTitle,
          content: trimmedContent,
          mentions: matchedUsers.map((u) => ({ userId: u.id, roleId: u.roleId })),
        },
      });
      await refreshNotifications();
    } catch {
      // Fallback local notification if DB call fails
      matchedUsers.forEach((u) => {
        addNotification({
          type: "mention",
          severity: "INFO",
          message: `${currentUser.name} mentioned you in ${selectedProject.projectName}`,
          context: [
            `Project: ${selectedProject.projectName}`,
            `Note: "${trimmedContent.substring(0, 100)}${trimmedContent.length > 100 ? "..." : ""}"`,
            `Author: ${currentUser.name} (${currentUser.roleTitle})`,
          ],
          relatedProjectId: selectedProject.projectKey,
        });
      });
    }

    if (matchedUsers.length > 0) {
      toast.success(`Tagged ${matchedUsers.map((u) => `@${u.name}`).join(", ")}`, {
        description: `Alert sent to ${matchedUsers.map((u) => u.department).join(", ")}.`,
      });
    }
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

      const res = await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status:
            (sbDecisionType === "awarded" || sbDecisionType === "awarded_conditional") && !isVpUser
              ? "pending_vp_approval"
              : sbDecisionType,
          approvedBy: authority,
          actorUserId: currentUser?.id || "unknown-user",
          actorName: currentUser?.name || authority,
          actorRole: currentUser?.roleTitle || "Procurement",
          isVpUser,
          vpAction:
            (sbDecisionType === "awarded" || sbDecisionType === "awarded_conditional") && !isVpUser
              ? "submit_for_vp"
              : isVpUser && (sbDecisionType === "awarded" || sbDecisionType === "awarded_conditional")
                ? "vp_approve"
                : undefined,
          targetBudgetEur: selectedProject.targetBudgetTotal,
          finalAwardedEur: selectedProject.totalProjectCost,
          awardedManufacturer: selectedProject.recommendedManufacturer,
          rationale: selectedProject.rationale || undefined,
          executiveNotes: effectiveNotes,
        }
      });

      const effectiveStatus: AwardingStatus =
        (sbDecisionType === "awarded" || sbDecisionType === "awarded_conditional") && !isVpUser
          ? "pending_vp_approval"
          : sbDecisionType;

      const actionTitle =
        effectiveStatus === "pending_vp_approval"
          ? "Award Proposed — Sent for VP Approval"
          : effectiveStatus === "awarded"
            ? "VP / Sourcing Board Decision: Awarded"
            : effectiveStatus === "awarded_conditional"
              ? "VP / Sourcing Board Decision: Awarded (Conditional)"
              : effectiveStatus === "rejected"
                ? "Sourcing Board Decision: Rejected"
                : effectiveStatus === "ready_for_sb"
                  ? "Status Updated: Ready for Sourcing Board"
                  : "Status Updated: Planned · Not ready for Sourcing Board";

      const decisionHistory: AwardingHistoryEvent = {
        id: `hist-${Date.now()}`,
        timestamp: nowStr,
        user: `${currentUser?.name || authority} (${currentUser?.roleTitle || "Procurement"})`,
        action: actionTitle,
        details: effectiveNotes,
        type: effectiveStatus === "awarded" || effectiveStatus === "awarded_conditional" ? "approval" : effectiveStatus === "rejected" ? "revision" : "status"
      };

      const decisionComment: AwardingComment = {
        id: `cmt-${Date.now()}`,
        author: currentUser?.name || authority,
        role: currentUser?.roleTitle || "Sourcing Board Authority",
        timestamp: nowStr,
        content: `[Resolution: ${getAwardingStatusLabel(effectiveStatus)}] ${effectiveNotes}`,
        type: effectiveStatus === "awarded" || effectiveStatus === "awarded_conditional" ? "approval" : "revision"
      };

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
              ...p,
              status: effectiveStatus,
              approvedBy: authority,
              approvedAt: (effectiveStatus === "awarded" || effectiveStatus === "awarded_conditional") ? todayDate : p.approvedAt,
              awardedByName: res.awardedByName ?? p.awardedByName,
              awardedByRole: res.awardedByRole ?? p.awardedByRole,
              awardedAt: res.awardedAt ?? p.awardedAt,
              vpStatus: res.vpStatus ?? p.vpStatus,
              vpApprovedByName: res.vpApprovedByName ?? p.vpApprovedByName,
              vpApprovedAt: res.vpApprovedAt ?? p.vpApprovedAt,
              vpNotes: res.vpNotes ?? p.vpNotes,
              executiveNotes: effectiveNotes,
              conditionalConditions: effectiveStatus === "awarded_conditional" ? sbConditions.trim() : null,
              rejectionReason: effectiveStatus === "rejected" ? sbRejectionReason.trim() : null,
              comments: [...(p.comments || []), decisionComment],
              history: [...(p.history || []), decisionHistory]
            }
            : p
        )
      );

      toast.success(
        effectiveStatus === "pending_vp_approval"
          ? `${selectedProject.projectName} submitted for VP Approval (Roberto De Castro notified)`
          : `Project ${selectedProject.projectName} resolution: ${getAwardingStatusLabel(effectiveStatus)}`
      );
      setIsSbModalOpen(false);
    } catch (e: any) {
      toast.error("Error saving Sourcing Board resolution: " + (e?.message || "Unknown error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitForVpApproval = async () => {
    if (!selectedProject) return;
    if (isVpUser) {
      toast.error("Vice President cannot submit supplier proposals. Only Buyers can submit projects for VP approval.");
      return;
    }
    if (isProjectLocked) {
      toast.error("This project is already locked pending VP approval or awarded.");
      return;
    }
    if (totalAssignedWtgs < selectedProject.wtgCount || totalAssignedWtgs <= 0) {
      toast.warning(`Please allocate 100% of WTGs (${totalAssignedWtgs}/${selectedProject.wtgCount}) before submitting for VP approval.`);
      return;
    }
    setIsSubmitting(true);
    try {
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const actorName = currentUser?.name || "Lead Buyer";
      const actorRole = currentUser?.roleTitle || "Procurement";
      const note = `Awarding proposal finalized for ${selectedProject.recommendedManufacturer}. Submitted for VP final approval.`;

      const res = await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: "pending_vp_approval",
          approvedBy: `${actorName} (${actorRole})`,
          actorUserId: currentUser?.id || "unknown-user",
          actorName,
          actorRole,
          isVpUser,
          vpAction: "submit_for_vp",
          targetBudgetEur: selectedProject.targetBudgetTotal,
          finalAwardedEur: selectedProject.totalProjectCost,
          awardedManufacturer: selectedProject.recommendedManufacturer,
          cbamForecastYear: allocatedCbamSummary.year,
          cbamForecastEtsPriceEur: allocatedCbamSummary.etsPriceEur,
          cbamForecastFactor: allocatedCbamSummary.cbamFactor,
          cbamForecastTco2: allocatedCbamSummary.totalTco2,
          cbamForecastEur: allocatedCbamSummary.totalEur,
          cbamForecastSteelEur: allocatedCbamSummary.steelEur,
          cbamForecastFlangeEur: allocatedCbamSummary.flangeEur,
          cbamForecastTowerEur: allocatedCbamSummary.towerEur,
          rationale: selectedProject.rationale || undefined,
          executiveNotes: note,
        },
      });

      const histEvent: AwardingHistoryEvent = {
        id: `hist-${Date.now()}`,
        timestamp: nowStr,
        user: `${actorName} (${actorRole})`,
        action: "AWARD_SUBMITTED_FOR_VP",
        details: `${note} [CBAM Forecast frozen: €${allocatedCbamSummary.totalEur.toLocaleString("en-US")} · ${allocatedCbamSummary.totalTco2} tCO₂ · ${allocatedCbamSummary.year} @ ${allocatedCbamSummary.etsPriceEur} €/tCO₂]`,
        type: "status",
      };

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                status: "pending_vp_approval",
                awardedByUserId: currentUser?.id || null,
                awardedByName: res.awardedByName ?? actorName,
                awardedByRole: res.awardedByRole ?? actorRole,
                awardedAt: res.awardedAt ?? nowStr,
                vpStatus: "pending_vp",
                vpApprovedByName: null,
                vpApprovedAt: null,
                vpNotes: null,
                cbamForecastYear: allocatedCbamSummary.year,
                cbamForecastEtsPriceEur: allocatedCbamSummary.etsPriceEur,
                cbamForecastFactor: allocatedCbamSummary.cbamFactor,
                cbamForecastTco2: allocatedCbamSummary.totalTco2,
                cbamForecastEur: allocatedCbamSummary.totalEur,
                cbamForecastSteelEur: allocatedCbamSummary.steelEur,
                cbamForecastFlangeEur: allocatedCbamSummary.flangeEur,
                cbamForecastTowerEur: allocatedCbamSummary.towerEur,
                executiveNotes: note,
                history: [...(p.history || []), histEvent],
              }
            : p
        )
      );
      toast.success(`${selectedProject.projectName} submitted for VP Approval. Notification sent to Roberto De Castro.`);
    } catch (err: unknown) {
      toast.error("Error submitting for VP approval: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVpDecision = async () => {
    if (!selectedProject || !isVpUser) return;
    if (vpModalAction === "vp_reject" && !vpModalNotes.trim()) {
      toast.warning("Please enter the reason for rejection / revision.");
      return;
    }
    setIsSubmitting(true);
    try {
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const todayDate = new Date().toISOString().split("T")[0];
      const actorName = currentUser?.name || "Roberto De Castro";
      const actorRole = currentUser?.roleTitle || "Vice President, Steel Towers";
      const nextStatus: AwardingStatus =
        vpModalAction === "vp_reject"
          ? "rejected"
          : vpApproveConditional
            ? "awarded_conditional"
            : "awarded";
      const notes =
        vpModalNotes.trim() ||
        (vpModalAction === "vp_approve"
          ? "Final award officially approved by Vice President. PO release authorized."
          : "Returned for commercial revision by Vice President.");

      const res = await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: nextStatus,
          approvedBy: `${actorName} (${actorRole})`,
          actorUserId: currentUser?.id || "roberto-de-castro-awarding",
          actorName,
          actorRole,
          isVpUser: true,
          vpAction: vpModalAction,
          vpNotes: notes,
          targetBudgetEur: selectedProject.targetBudgetTotal,
          finalAwardedEur: selectedProject.totalProjectCost,
          awardedManufacturer: selectedProject.recommendedManufacturer,
          cbamForecastYear: selectedProject.cbamForecastYear ?? allocatedCbamSummary.year,
          cbamForecastEtsPriceEur: selectedProject.cbamForecastEtsPriceEur ?? allocatedCbamSummary.etsPriceEur,
          cbamForecastFactor: selectedProject.cbamForecastFactor ?? allocatedCbamSummary.cbamFactor,
          cbamForecastTco2: selectedProject.cbamForecastTco2 ?? allocatedCbamSummary.totalTco2,
          cbamForecastEur: selectedProject.cbamForecastEur ?? allocatedCbamSummary.totalEur,
          cbamForecastSteelEur: selectedProject.cbamForecastSteelEur ?? allocatedCbamSummary.steelEur,
          cbamForecastFlangeEur: selectedProject.cbamForecastFlangeEur ?? allocatedCbamSummary.flangeEur,
          cbamForecastTowerEur: selectedProject.cbamForecastTowerEur ?? allocatedCbamSummary.towerEur,
          rationale: selectedProject.rationale || undefined,
          executiveNotes: notes,
        },
      });

      const histEvent: AwardingHistoryEvent = {
        id: `hist-${Date.now()}`,
        timestamp: nowStr,
        user: `${actorName} (${actorRole})`,
        action: vpModalAction === "vp_approve" ? "VP_APPROVED_FINAL_AWARD" : "VP_REJECTED_REVISION",
        details: notes,
        type: vpModalAction === "vp_approve" ? "approval" : "revision",
      };

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                status: nextStatus,
                approvedBy: `${actorName} (${actorRole})`,
                approvedAt: vpModalAction === "vp_approve" ? todayDate : p.approvedAt,
                awardedByName: res.awardedByName ?? p.awardedByName,
                awardedByRole: res.awardedByRole ?? p.awardedByRole,
                awardedAt: res.awardedAt ?? p.awardedAt,
                vpStatus: res.vpStatus ?? (vpModalAction === "vp_approve" ? "vp_approved" : "vp_rejected"),
                vpApprovedByName: res.vpApprovedByName ?? actorName,
                vpApprovedAt: res.vpApprovedAt ?? nowStr,
                vpNotes: notes,
                executiveNotes: notes,
                conditionalConditions: nextStatus === "awarded_conditional" ? notes : null,
                rejectionReason: nextStatus === "rejected" ? notes : null,
                supplierNotifiedAt: res.supplierNotification?.notifiedAt ?? p.supplierNotifiedAt,
                supplierNotifiedBy: res.supplierNotification?.notifiedBy ?? p.supplierNotifiedBy,
                supplierNotifiedEmails:
                  res.supplierNotification && res.supplierNotification.allRecipients.length > 0
                    ? res.supplierNotification.allRecipients.join(", ")
                    : p.supplierNotifiedEmails,
                supplierNotificationStatus: res.supplierNotification?.status ?? p.supplierNotificationStatus,
                supplierNotificationPreviewUrl:
                  res.supplierNotification?.previewUrl ?? p.supplierNotificationPreviewUrl,
                history: [...(p.history || []), histEvent],
              }
            : p
        )
      );

      if (vpModalAction === "vp_approve") {
        const notif = res.supplierNotification;
        if (notif?.status === "sent" && notif.allRecipients.length > 0) {
          toast.success(
            `VP Approval signed by ${actorName}. Award package + PDF emailed to ${notif.allRecipients.join(", ")}.`
          );
        } else if (notif?.status === "no_recipients") {
          toast.warning(
            `VP Approval signed by ${actorName}. No supplier email configured — click "Notify Supplier" to send manually.`
          );
        } else {
          toast.success(`VP Approval signed by ${actorName} for ${selectedProject.projectName}`);
        }
      } else {
        toast.success(`${selectedProject.projectName} returned by VP for revision`);
      }
      setIsVpModalOpen(false);
      setVpModalNotes("");
      setVpApproveConditional(false);
    } catch (err: unknown) {
      toast.error("Error recording VP decision: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFulfillConditions = async () => {
    if (!selectedProject || !isVpUser) return;
    setIsSubmitting(true);
    try {
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const todayDate = new Date().toISOString().split("T")[0];
      const actorName = currentUser?.name || "Roberto De Castro";
      const actorRole = currentUser?.roleTitle || "Vice President, Steel Towers";
      const authority = `${actorName} (${actorRole})`;
      const fullNote = fulfillNotes.trim() || "All preliminary conditions fulfilled and verified. PO release authorized.";

      const res = await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: "awarded",
          approvedBy: authority,
          actorUserId: currentUser?.id || "roberto-de-castro-awarding",
          actorName,
          actorRole,
          isVpUser: true,
          vpAction: "vp_approve",
          vpNotes: fullNote,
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
              supplierNotifiedAt: res.supplierNotification?.notifiedAt ?? p.supplierNotifiedAt,
              supplierNotifiedBy: res.supplierNotification?.notifiedBy ?? p.supplierNotifiedBy,
              supplierNotifiedEmails:
                res.supplierNotification && res.supplierNotification.allRecipients.length > 0
                  ? res.supplierNotification.allRecipients.join(", ")
                  : p.supplierNotifiedEmails,
              supplierNotificationStatus: res.supplierNotification?.status ?? p.supplierNotificationStatus,
              supplierNotificationPreviewUrl:
                res.supplierNotification?.previewUrl ?? p.supplierNotificationPreviewUrl,
              comments: [...(p.comments || []), auditComment],
              history: [...(p.history || []), auditEvent]
            }
            : p
        )
      );

      if (res.supplierNotification?.status === "sent") {
        toast.success(
          `Conditions fulfilled! Updated Award Confirmation PDF emailed to ${res.supplierNotification.allRecipients.join(", ")}.`
        );
      } else {
        toast.success(`Conditions fulfilled! ${selectedProject.projectName} is now officially Awarded.`);
      }
      setIsFulfillModalOpen(false);
    } catch (e: unknown) {
      toast.error("Error fulfilling conditions: " + (e instanceof Error ? e.message : "Unknown error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenAwardNotifyModal = async () => {
    if (!selectedProject) return;
    setIsAwardNotifyOpen(true);
    setAwardNotifyLoading(true);
    setAwardNotifyMessage("");
    setAwardNotifyPreview(null);
    try {
      const previewRes = await sendAwardNotificationToSupplier({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          mode: "preview",
          actorUserId: currentUser?.id,
          actorName: currentUser?.name,
          actorRole: currentUser?.roleTitle,
        },
      });
      setAwardNotifyPreview(previewRes);
      const defaultEmails = Array.from(
        new Set(previewRes.deliveries.flatMap((d) => d.recipients))
      );
      setAwardNotifyEmails(
        defaultEmails.length > 0
          ? defaultEmails.join(", ")
          : (selectedProject.supplierNotifiedEmails || "")
      );
    } catch (err: unknown) {
      toast.error("Could not load award notification preview: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setAwardNotifyLoading(false);
    }
  };

  const handleDownloadAwardPdf = (pdfBase64: string, filename: string) => {
    const byteCharacters = atob(pdfBase64);
    const byteNumbers = new Array<number>(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNumbers)], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSendAwardNotification = async () => {
    if (!selectedProject) return;
    setAwardNotifySending(true);
    try {
      const res = await sendAwardNotificationToSupplier({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          mode: "send",
          overrideEmails: awardNotifyEmails.trim() || undefined,
          customMessage: awardNotifyMessage.trim() || undefined,
          actorUserId: currentUser?.id,
          actorName: currentUser?.name,
          actorRole: currentUser?.roleTitle,
        },
      });
      setAwardNotifyPreview(res);

      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const histEvent: AwardingHistoryEvent = {
        id: `hist-${Date.now()}`,
        timestamp: nowStr,
        user: `${currentUser?.name || "Nordex Procurement"} (${currentUser?.roleTitle || "Procurement"})`,
        action: res.status === "sent" ? "SUPPLIER_AWARD_RESENT" : "SUPPLIER_AWARD_RESEND_FAILED",
        details:
          res.status === "sent"
            ? `Award confirmation PDF sent to ${res.allRecipients.join(", ")}`
            : "Award notification could not be delivered (no valid recipient email).",
        type: "approval",
      };

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                supplierNotifiedAt: res.notifiedAt ?? p.supplierNotifiedAt,
                supplierNotifiedBy: res.notifiedBy ?? p.supplierNotifiedBy,
                supplierNotifiedEmails:
                  res.allRecipients.length > 0 ? res.allRecipients.join(", ") : p.supplierNotifiedEmails,
                supplierNotificationStatus: res.status,
                supplierNotificationPreviewUrl: res.previewUrl ?? p.supplierNotificationPreviewUrl,
                history: [...(p.history || []), histEvent],
              }
            : p
        )
      );

      if (res.status === "sent") {
        toast.success(`Award Confirmation PDF sent to ${res.allRecipients.join(", ")}`);
      } else if (res.status === "no_recipients") {
        toast.warning("Please enter at least one valid supplier email address before sending.");
      } else {
        toast.error("Failed to send award notification email. You can still download the PDF below.");
      }
    } catch (err: unknown) {
      toast.error("Error sending award notification: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setAwardNotifySending(false);
    }
  };

  const handleReopenForRenegotiation = async () => {
    if (!selectedProject || isVpUser) return;
    setIsSubmitting(true);
    try {
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const actorName = currentUser?.name || "Lead Buyer";
      const actorRole = currentUser?.roleTitle || "Procurement";
      const authority = `${actorName} (${actorRole})`;
      const fullNote = reopenReason.trim() || "Project reopened to initiate supplier re-negotiation.";

      await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: "pending",
          approvedBy: authority,
          actorUserId: currentUser?.id || "unknown-user",
          actorName,
          actorRole,
          isVpUser: false,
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
    if (!selectedProject || isVpUser || isProjectLocked) return;
    setIsSubmitting(true);
    try {
      const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
      const actorName = currentUser?.name || "Lead Buyer";
      const actorRole = currentUser?.roleTitle || "Procurement";
      const authority = `${actorName} (${actorRole})`;
      const note = "Withdrawn from Sourcing Board agenda for procurement adjustments.";

      await saveAwardingDecision({
        data: {
          projectKey: selectedProject.projectKey,
          projectName: selectedProject.projectName,
          status: "pending",
          approvedBy: authority,
          actorUserId: currentUser?.id || "unknown-user",
          actorName,
          actorRole,
          isVpUser: false,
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
      title={selectedProject ? "" : "Awarding Committee — Executive Decision Room"}
      subtitle={selectedProject ? "" : "Executive sign-off, consolidated decision matrix & final project approval for Steel Towers Sourcing & Procurement Committee."}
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
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all duration-150 whitespace-nowrap ${statusFilter === "all"
                      ? "bg-background text-foreground shadow-xs font-semibold border border-border/50"
                      : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                      }`}
                  >
                    <span>All</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full transition-colors ${statusFilter === "all"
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
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all duration-150 whitespace-nowrap ${statusFilter === "pending"
                      ? "bg-background text-foreground shadow-xs font-semibold border border-border/50"
                      : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                      }`}
                  >
                    <span>Pending</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full transition-colors ${statusFilter === "pending"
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
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all duration-150 whitespace-nowrap ${statusFilter === "ready_for_sb"
                      ? "bg-background text-blue-700 dark:text-blue-300 shadow-xs font-semibold border border-blue-500/30"
                      : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                      }`}
                  >
                    <span>Ready for SB</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full transition-colors ${statusFilter === "ready_for_sb"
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
                      setStatusFilter("pending_vp_approval");
                      setViewMode("table");
                    }}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all duration-150 whitespace-nowrap ${statusFilter === "pending_vp_approval"
                      ? "bg-background text-violet-700 dark:text-violet-300 shadow-xs font-semibold border border-violet-500/30"
                      : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                      }`}
                  >
                    <span>Pending VP</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full transition-colors ${statusFilter === "pending_vp_approval"
                        ? "bg-violet-600 text-white"
                        : counts.pending_vp_approval > 0
                          ? "bg-violet-500/20 text-violet-700 dark:text-violet-300"
                          : "bg-muted text-muted-foreground"
                        }`}
                    >
                      {counts.pending_vp_approval}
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
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all duration-150 whitespace-nowrap ${statusFilter === "sb_done" || statusFilter === "awarded" || statusFilter === "awarded_conditional" || statusFilter === "rejected"
                      ? "bg-background text-emerald-700 dark:text-emerald-300 shadow-xs font-semibold border border-emerald-500/30"
                      : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                      }`}
                  >
                    <span>SB Completed</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full transition-colors ${statusFilter === "sb_done" || statusFilter === "awarded" || statusFilter === "awarded_conditional" || statusFilter === "rejected"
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
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${viewMode === "kanban"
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
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${viewMode === "table"
                        ? "bg-background text-foreground shadow-xs font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      <List className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Table</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("moq_bundles")}
                      title="Steel Mill MOQ Bundles (Combined Gross Steel Weight)"
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${viewMode === "moq_bundles"
                        ? "bg-[#0D3A6B] text-white shadow-xs font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      <Scale className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Steel MOQ</span>
                      {steelMoqPortfolio.summary.shortfallCount > 0 && (
                        <span
                          className={`text-[9.5px] font-mono font-bold px-1.5 py-0.2 rounded-full ${
                            viewMode === "moq_bundles"
                              ? "bg-amber-400 text-slate-950"
                              : "bg-amber-500/20 text-amber-800 dark:text-amber-300"
                          }`}
                        >
                          {steelMoqPortfolio.summary.shortfallCount}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Attribute Filters: Demand Country, Tower Manufacturer, Tower Model */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2.5 px-1 border-t border-border/60 text-xs">
                <SearchableFilter
                  label="Demand Country"
                  allLabel="All Countries"
                  placeholder="Type to search country..."
                  value={countryFilter}
                  options={countryOptions}
                  onChange={setCountryFilter}
                  widthClass="w-[165px]"
                />

                <SearchableFilter
                  label="Tower Manufacturer"
                  allLabel="All Manufacturers"
                  placeholder="Type to search manufacturer..."
                  value={manufacturerFilter}
                  options={manufacturerOptions}
                  onChange={setManufacturerFilter}
                  widthClass="w-[195px]"
                />

                <SearchableFilter
                  label="Tower Model"
                  allLabel="All Tower Models"
                  placeholder="Type to search tower model..."
                  value={towerModelFilter}
                  options={towerModelOptions}
                  onChange={setTowerModelFilter}
                  widthClass="w-[225px]"
                />

                {(countryFilter !== "all" || manufacturerFilter !== "all" || towerModelFilter !== "all" || searchQuery.trim() !== "") && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCountryFilter("all");
                      setManufacturerFilter("all");
                      setTowerModelFilter("all");
                      setSearchQuery("");
                    }}
                    className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground ml-auto"
                  >
                    <X className="w-3.5 h-3.5 mr-1" />
                    Clear filters
                  </Button>
                )}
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
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors ${statusFilter === "sb_done"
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
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors ${statusFilter === "awarded"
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
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors ${statusFilter === "awarded_conditional"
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
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors ${statusFilter === "rejected"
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

            {/* CANDIDATE PROJECTS: KANBAN BOARD VIEW, MOQ BUNDLES VIEW, OR TABLE VIEW */}
            {viewMode === "moq_bundles" ? (
              <div className="space-y-4">
                {/* Executive Summary Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <Card className="bg-card/80 border-border shadow-xs">
                    <CardContent className="p-3.5">
                      <span className="text-[10.5px] uppercase tracking-wider font-semibold text-muted-foreground block">
                        Active Steel Bundles
                      </span>
                      <div className="text-xl font-bold font-mono text-foreground mt-1">
                        {steelMoqPortfolio.summary.totalBundles}
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        Grouped by Mill · Contract · Region
                      </span>
                    </CardContent>
                  </Card>
                  <Card className="bg-emerald-500/5 border-emerald-500/30 shadow-xs">
                    <CardContent className="p-3.5">
                      <span className="text-[10.5px] uppercase tracking-wider font-semibold text-emerald-700 dark:text-emerald-300 block">
                        MOQ Reached
                      </span>
                      <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-300 mt-1">
                        {steelMoqPortfolio.summary.reachedCount}
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        Gross volume &ge; Steel Mill MOQ
                      </span>
                    </CardContent>
                  </Card>
                  <Card className="bg-amber-500/5 border-amber-500/35 shadow-xs">
                    <CardContent className="p-3.5">
                      <span className="text-[10.5px] uppercase tracking-wider font-semibold text-amber-800 dark:text-amber-300 block">
                        Below MOQ (Shortfall)
                      </span>
                      <div className="text-xl font-bold font-mono text-amber-800 dark:text-amber-300 mt-1">
                        {steelMoqPortfolio.summary.shortfallCount}
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        Additional projects needed to meet MOQ
                      </span>
                    </CardContent>
                  </Card>
                  <Card className="bg-[#0D3A6B]/5 border-[#0D3A6B]/25 shadow-xs">
                    <CardContent className="p-3.5">
                      <span className="text-[10.5px] uppercase tracking-wider font-semibold text-[#0D3A6B] dark:text-blue-300 block">
                        Combined Steel Gross Weight
                      </span>
                      <div className="text-xl font-bold font-mono text-[#0D3A6B] dark:text-blue-300 mt-1">
                        {steelMoqPortfolio.summary.totalCombinedGrossTonnes.toLocaleString()} t
                      </div>
                      <span className="text-[11px] text-muted-foreground font-mono">
                        Net MTF: {steelMoqPortfolio.summary.totalCombinedNetTonnes.toLocaleString()} t
                      </span>
                    </CardContent>
                  </Card>
                </div>

                {/* Bundle Status Filter Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-card/60 border border-border rounded-xl px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-semibold text-muted-foreground mr-1">
                      MOQ Status:
                    </span>
                    {(
                      [
                        { id: "all", label: `All (${steelMoqPortfolio.summary.totalBundles})` },
                        { id: "shortfall", label: `Below MOQ (${steelMoqPortfolio.summary.shortfallCount})` },
                        { id: "reached", label: `MOQ Reached (${steelMoqPortfolio.summary.reachedCount})` },
                        { id: "no_moq", label: `No MOQ (${steelMoqPortfolio.summary.noMoqCount})` },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMoqStatusFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                          moqStatusFilter === opt.id
                            ? "bg-[#0D3A6B] text-white font-semibold"
                            : "bg-muted/60 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {excludedMoqEntryIds.size > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setExcludedMoqEntryIds(new Set())}
                      className="h-7 px-2.5 text-[11px] gap-1"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset Bundle Selection ({excludedMoqEntryIds.size} excluded)
                    </Button>
                  )}
                </div>

                {/* Bundle Cards */}
                {filteredSteelMoqBundles.length === 0 ? (
                  <Card className="border-dashed border-border">
                    <CardContent className="p-10 text-center space-y-2">
                      <Scale className="h-8 w-8 mx-auto text-muted-foreground/40" />
                      <div className="text-sm font-semibold text-foreground">
                        No Steel Mill MOQ bundles match the current filters
                      </div>
                      <p className="text-xs text-muted-foreground max-w-md mx-auto">
                        Bundles combine all non-rejected Awarding projects linked to a Steel Mill contract and destination region using their Gross Steel weight.
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {filteredSteelMoqBundles.map((bundle) => {
                      const isReached = bundle.status === "reached";
                      const isShortfall = bundle.status === "shortfall";
                      return (
                        <Card
                          key={bundle.bundleKey}
                          className={`overflow-hidden border shadow-xs ${
                            isShortfall
                              ? "border-amber-500/40"
                              : isReached
                                ? "border-emerald-500/35"
                                : "border-border"
                          }`}
                        >
                          <CardHeader className="py-3.5 px-4 bg-muted/20 border-b border-border/70">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Factory className="h-4 w-4 text-[#0D3A6B] dark:text-blue-400 shrink-0" />
                                  <CardTitle className="text-sm font-bold text-foreground">
                                    {bundle.steelMill}
                                  </CardTitle>
                                  <Badge variant="outline" className="text-[10px] font-mono">
                                    {bundle.steelContractName}
                                  </Badge>
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] font-semibold bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/25"
                                  >
                                    {bundle.destinationRegion}
                                  </Badge>
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {bundle.selectedProjectCount} of {bundle.totalProjectCount}{" "}
                                  {bundle.totalProjectCount === 1 ? "project" : "projects"} selected ·{" "}
                                  <span className="font-mono font-semibold text-foreground">
                                    {bundle.totalWtg} WTG
                                  </span>{" "}
                                  · Net Steel:{" "}
                                  <span className="font-mono">
                                    {bundle.combinedNetTonnes.toLocaleString()} t
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 flex-wrap">
                                <div className="text-right">
                                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                                    Combined Gross / Mill MOQ
                                  </div>
                                  <div className="font-mono text-sm font-bold text-foreground">
                                    {bundle.combinedGrossTonnes.toLocaleString()} t Gross
                                    <span className="text-muted-foreground font-normal">
                                      {" "}
                                      /{" "}
                                      {bundle.moqTonnes !== null
                                        ? `${bundle.moqTonnes.toLocaleString()} t MOQ`
                                        : "No MOQ"}
                                    </span>
                                  </div>
                                </div>

                                {isReached ? (
                                  <Badge className="bg-emerald-600 text-white border-transparent text-[11px] font-mono font-semibold gap-1 py-1 px-2.5">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    MOQ Reached (+{bundle.deltaTonnes.toLocaleString()} t)
                                  </Badge>
                                ) : isShortfall ? (
                                  <Badge
                                    variant="outline"
                                    className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/45 text-[11px] font-mono font-bold gap-1 py-1 px-2.5"
                                  >
                                    <AlertCircle className="h-3.5 w-3.5" />
                                    Shortfall: {Math.abs(bundle.deltaTonnes).toLocaleString()} t needed
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="bg-muted text-muted-foreground border-border text-[11px] font-mono py-1 px-2.5"
                                  >
                                    No MOQ Required
                                  </Badge>
                                )}
                              </div>
                            </div>

                            {bundle.moqTonnes !== null && bundle.moqTonnes > 0 && (
                              <div className="mt-3 flex items-center gap-3">
                                <Progress
                                  value={bundle.progressPct}
                                  className={`h-2 flex-1 ${
                                    isReached
                                      ? "[&>div]:bg-emerald-600"
                                      : "[&>div]:bg-amber-500"
                                  }`}
                                />
                                <span className="text-[11px] font-mono font-bold text-foreground w-11 text-right">
                                  {bundle.progressPct}%
                                </span>
                              </div>
                            )}
                          </CardHeader>

                          <CardContent className="p-0">
                            <Table>
                              <TableHeader className="bg-muted/30">
                                <TableRow className="text-[11px]">
                                  <TableHead className="w-10 text-center">Inc.</TableHead>
                                  <TableHead>Project</TableHead>
                                  <TableHead>Status</TableHead>
                                  <TableHead>Tower Manufacturer</TableHead>
                                  <TableHead>Tower Model</TableHead>
                                  <TableHead className="text-right">WTG</TableHead>
                                  <TableHead className="text-right">Net Steel</TableHead>
                                  <TableHead className="text-right font-bold text-foreground">
                                    Gross Steel
                                  </TableHead>
                                  {bundle.moqTonnes !== null && bundle.moqTonnes > 0 && (
                                    <TableHead className="text-right">% of MOQ</TableHead>
                                  )}
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {bundle.entries.map((entry) => {
                                  const isIncluded = !excludedMoqEntryIds.has(entry.entryId);
                                  const moqSharePct =
                                    bundle.moqTonnes && bundle.moqTonnes > 0
                                      ? Math.round((entry.grossSteelTonnes / bundle.moqTonnes) * 100)
                                      : null;
                                  const linkedProject = projects.find(
                                    (p) =>
                                      p.projectKey === entry.projectKey ||
                                      p.projectName.toLowerCase() === entry.projectName.toLowerCase()
                                  );
                                  return (
                                    <TableRow
                                      key={entry.entryId}
                                      className={`text-xs ${!isIncluded ? "opacity-45" : ""}`}
                                    >
                                      <TableCell className="text-center">
                                        <input
                                          type="checkbox"
                                          checked={isIncluded}
                                          onChange={() => toggleMoqEntryIncluded(entry.entryId)}
                                          className="h-3.5 w-3.5 accent-[#0D3A6B] cursor-pointer"
                                          title="Include or exclude this project from the MOQ bundle simulation"
                                        />
                                      </TableCell>
                                      <TableCell>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (linkedProject) setSelectedProjectId(linkedProject.id);
                                          }}
                                          className="text-left hover:underline font-semibold text-foreground cursor-pointer flex items-center gap-1.5"
                                        >
                                          <span>{entry.projectName}</span>
                                          {entry.rfqId && (
                                            <span className="text-[10px] font-mono text-muted-foreground font-normal">
                                              ({entry.rfqId})
                                            </span>
                                          )}
                                        </button>
                                      </TableCell>
                                      <TableCell>
                                        <Badge variant="outline" className="text-[10px] font-medium">
                                          {getAwardingStatusLabel(entry.awardingStatus)}
                                        </Badge>
                                      </TableCell>
                                      <TableCell className="text-[11px] font-medium text-foreground">
                                        {entry.towerManufacturer}
                                      </TableCell>
                                      <TableCell className="text-[11px] font-mono text-muted-foreground max-w-[220px] truncate" title={entry.towerModel}>
                                        {entry.towerModel}
                                      </TableCell>
                                      <TableCell className="text-right font-mono">
                                        {entry.wtgCount}
                                      </TableCell>
                                      <TableCell className="text-right font-mono text-muted-foreground">
                                        {entry.netSteelTonnes > 0
                                          ? `${entry.netSteelTonnes.toLocaleString()} t`
                                          : "0 t (No MTF)"}
                                      </TableCell>
                                      <TableCell className="text-right font-mono font-bold text-[#0D3A6B] dark:text-blue-300">
                                        {entry.grossSteelTonnes > 0
                                          ? `${entry.grossSteelTonnes.toLocaleString()} t`
                                          : "0 t"}
                                      </TableCell>
                                      {bundle.moqTonnes !== null && bundle.moqTonnes > 0 && (
                                        <TableCell className="text-right font-mono text-[11px]">
                                          {moqSharePct !== null ? `${moqSharePct}%` : "—"}
                                        </TableCell>
                                      )}
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : viewMode === "kanban" ? (
              (() => {
                const colPending = attributeFilteredProjects.filter((p) => p.status === "pending");
                const colReady = attributeFilteredProjects.filter((p) => p.status === "ready_for_sb");
                const colPendingVp = attributeFilteredProjects.filter((p) => p.status === "pending_vp_approval");
                const colSbAll = attributeFilteredProjects.filter(
                  (p) =>
                    p.status === "awarded" ||
                    p.status === "approved" ||
                    p.status === "awarded_conditional" ||
                    p.status === "rejected" ||
                    p.status === "revision_requested",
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
                  <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-start">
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

                    {/* COLUMN 3: PENDING VP APPROVAL */}
                    <div className="rounded-2xl border border-violet-500/30 bg-violet-500/[0.03] flex flex-col max-h-[75vh]">
                      <div className="p-3.5 border-b border-violet-500/20 bg-violet-500/10 rounded-t-2xl flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-violet-500" />
                          <h3 className="font-bold text-xs uppercase tracking-wider text-violet-700 dark:text-violet-300">
                            Pending VP Approval
                          </h3>
                        </div>
                        <Badge className="bg-violet-600 text-white font-mono text-[11px] font-bold">
                          {colPendingVp.length}
                        </Badge>
                      </div>
                      <div className="p-3 space-y-2.5 overflow-y-auto flex-1">
                        {colPendingVp.length === 0 ? (
                          <div className="text-center py-8 text-xs text-muted-foreground border border-dashed rounded-xl bg-background/40">
                            No awards awaiting VP sign-off
                          </div>
                        ) : (
                          colPendingVp.map(renderKanbanCard)
                        )}
                      </div>
                    </div>

                    {/* COLUMN 4: SOURCING BOARD COMPLETED (WITH INTEGRATED SUB-FILTERS) */}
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
                              className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold transition-all cursor-pointer flex items-center gap-1 ${kanbanSbSubFilter === sf.val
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

                  {selectedProject.status === "ready_for_sb" && (
                    <span className="text-blue-700 dark:text-blue-300 font-medium hidden lg:inline-block">
                      Dossier finalized · Ready to submit for VP Approval
                    </span>
                  )}
                  {selectedProject.status === "pending_vp_approval" && (
                    <span className="text-violet-700 dark:text-violet-300 font-medium hidden lg:inline-block">
                      Award proposed by <strong>{selectedProject.awardedByName || "Lead Buyer"}</strong> · Awaiting VP sign-off (Roberto De Castro)
                    </span>
                  )}
                  {selectedProject.status === "awarded_conditional" && (
                    <span className="text-amber-800 dark:text-amber-200 font-medium hidden lg:inline-block truncate max-w-md" title={selectedProject.conditionalConditions || selectedProject.executiveNotes || ""}>
                      Pending condition: {selectedProject.conditionalConditions || selectedProject.executiveNotes || "Route & freight validation"}
                    </span>
                  )}
                  {selectedProject.status === "rejected" && (
                    <span className="text-rose-800 dark:text-rose-200 font-medium hidden lg:inline-block truncate max-w-md" title={selectedProject.rejectionReason || selectedProject.executiveNotes || ""}>
                      Reason: {selectedProject.rejectionReason || selectedProject.executiveNotes || "Budget variance"}
                    </span>
                  )}
                  {(selectedProject.status === "awarded" || selectedProject.status === "approved") && (
                    <span className="text-emerald-700 dark:text-emerald-300 font-medium hidden lg:inline-block">
                      Formally awarded{selectedProject.vpApprovedByName ? ` · VP Approved by ${selectedProject.vpApprovedByName}` : " · PO Release authorized"}
                    </span>
                  )}
                </div>

                {/* Contextual quick action buttons */}
                <div className="flex items-center gap-2 flex-wrap">
                  {selectedProject.status === "pending" && (
                    isVpUser ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[11px] font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        VP Read-Only · Awaiting Buyer supplier allocation & submission
                      </span>
                    ) : totalAssignedWtgs >= selectedProject.wtgCount && totalAssignedWtgs > 0 ? (
                      <Button
                        size="sm"
                        disabled={isSubmitting}
                        onClick={handleSubmitForVpApproval}
                        className="text-xs h-7 bg-violet-600 hover:bg-violet-700 text-white font-semibold px-3"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                        Submit Award for VP Approval
                      </Button>
                    ) : null
                  )}

                  {selectedProject.status === "ready_for_sb" && (
                    isVpUser ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[11px] font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        VP Read-Only · Awaiting Buyer submission for VP Approval
                      </span>
                    ) : (
                      <>
                        <Button
                          size="sm"
                          disabled={isSubmitting || totalAssignedWtgs < selectedProject.wtgCount || totalAssignedWtgs <= 0}
                          onClick={handleSubmitForVpApproval}
                          title={
                            totalAssignedWtgs < selectedProject.wtgCount
                              ? "Allocate 100% of WTGs before submitting for VP Approval"
                              : "Submit selected Tower Manufacturer for VP Approval"
                          }
                          className="text-xs h-7 bg-violet-600 hover:bg-violet-700 text-white font-semibold px-3"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                          Submit Award for VP Approval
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
                    )
                  )}

                  {selectedProject.status === "pending_vp_approval" && (
                    <>
                      {isVpUser ? (
                        <>
                          <Button
                            size="sm"
                            disabled={isSubmitting}
                            onClick={() => {
                              setVpModalAction("vp_approve");
                              setVpApproveConditional(false);
                              setVpModalNotes("");
                              setIsVpModalOpen(true);
                            }}
                            className="text-xs h-7 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-3"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                            Approve as VP (Final Award)
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isSubmitting}
                            onClick={() => {
                              setVpModalAction("vp_reject");
                              setVpModalNotes("");
                              setIsVpModalOpen(true);
                            }}
                            className="text-xs h-7 text-rose-700 dark:text-rose-300 border-rose-500/40 hover:bg-rose-500/10"
                          >
                            <XCircle className="w-3.5 h-3.5 mr-1.5" />
                            Reject / Request Revision
                          </Button>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/30 text-[11px] font-semibold">
                          <Lock className="w-3.5 h-3.5" />
                          Locked · Awaiting VP Sign-off (Roberto De Castro)
                        </span>
                      )}
                    </>
                  )}

                  {selectedProject.status === "awarded_conditional" && (
                    isVpUser ? (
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
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[11px] font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        Locked · Conditional Award (Pending VP Finalization)
                      </span>
                    )
                  )}

                  {selectedProject.status === "rejected" && (
                    isVpUser ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-[11px] font-semibold">
                        <Clock className="w-3.5 h-3.5" />
                        Returned to Buyer · Awaiting revised allocation
                      </span>
                    ) : (
                      <>
                        {totalAssignedWtgs >= selectedProject.wtgCount && totalAssignedWtgs > 0 && (
                          <Button
                            size="sm"
                            disabled={isSubmitting}
                            onClick={handleSubmitForVpApproval}
                            className="text-xs h-7 bg-violet-600 hover:bg-violet-700 text-white font-semibold px-3"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                            Re-submit Award for VP Approval
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isSubmitting}
                          onClick={() => {
                            setReopenReason(`Reopening to address VP feedback: ${selectedProject.rejectionReason || selectedProject.executiveNotes || "Initiating supplier renegotiation."}`);
                            setIsReopenModalOpen(true);
                          }}
                          className="text-xs h-7 font-semibold px-3"
                        >
                          Reopen to Pending
                        </Button>
                      </>
                    )
                  )}

                  {(selectedProject.status === "awarded" || selectedProject.status === "approved") && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold">
                      <Lock className="w-3.5 h-3.5" />
                      Locked · Final VP Award Approved
                    </span>
                  )}
                </div>
              </div>

              {/* Governed Cost Deviations (VP Unlock #1, Direct Buy GSM Review, VP Final Before-vs-After #2) */}
              {projectDeviations.length > 0 && (
                <div className="px-5 py-4 border-b border-border bg-amber-500/5 space-y-3">
                  {projectDeviations.map((dev) => (
                    <CostDeviationWorkflowCard
                      key={dev.id}
                      deviation={dev}
                      isVpUser={isVpUser}
                      currentUserRoleId={currentUser?.roleId}
                      currentUserName={currentUser?.name || "Nordex User"}
                      currentUserId={currentUser?.id}
                      isAdmin={Boolean(currentUser?.isAdmin)}
                      onUpdated={(updated) => {
                        setProjectDeviations((prev) =>
                          prev.map((d) => (d.id === updated.id ? updated : d))
                        );
                        void refreshNotifications();
                      }}
                    />
                  ))}
                </div>
              )}

              {/* Governance Traceability Ribbon (Who performed Awarding + VP Sign-off Status) */}
              {(selectedProject.awardedByName || selectedProject.vpApprovedByName || selectedProject.status === "pending_vp_approval") && (
                <div className="px-5 py-2.5 border-b border-border bg-muted/20 flex flex-wrap items-center justify-between gap-3 text-[11px]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Awarding Traceability:
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-background border border-border text-foreground font-medium">
                      <span className="text-muted-foreground">Awarded / Proposed by:</span>
                      <strong>{selectedProject.awardedByName || selectedProject.approvedBy || "—"}</strong>
                      {selectedProject.awardedByRole && (
                        <span className="text-muted-foreground">({selectedProject.awardedByRole})</span>
                      )}
                      {selectedProject.awardedAt && (
                        <span className="font-mono text-[10px] text-muted-foreground">
                          · {String(selectedProject.awardedAt).substring(0, 16).replace("T", " ")}
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      VP Approval:
                    </span>
                    {selectedProject.vpStatus === "vp_approved" && selectedProject.vpApprovedByName ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Approved by {selectedProject.vpApprovedByName}</span>
                        {selectedProject.vpApprovedAt && (
                          <span className="font-mono text-[10px] opacity-85">
                            · {String(selectedProject.vpApprovedAt).substring(0, 16).replace("T", " ")}
                          </span>
                        )}
                      </span>
                    ) : selectedProject.status === "pending_vp_approval" || selectedProject.vpStatus === "pending_vp" ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-violet-500/10 border border-violet-500/30 text-violet-700 dark:text-violet-300 font-semibold">
                        <Clock className="w-3 h-3" />
                        Pending VP Sign-off (Roberto De Castro)
                      </span>
                    ) : selectedProject.vpStatus === "vp_rejected" && selectedProject.vpApprovedByName ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-semibold">
                        <XCircle className="w-3 h-3" />
                        Returned by {selectedProject.vpApprovedByName}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Not submitted yet</span>
                    )}
                    {selectedProject.cbamForecastEur !== null && selectedProject.cbamForecastEur !== undefined && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-teal-500/10 border border-teal-500/30 text-teal-800 dark:text-teal-300 font-semibold">
                        <Leaf className="w-3 h-3" />
                        <span>
                          CBAM Forecast: € {Math.round(selectedProject.cbamForecastEur).toLocaleString("en-US")}
                        </span>
                        {selectedProject.cbamForecastTco2 !== null && selectedProject.cbamForecastTco2 !== undefined && (
                          <span className="font-mono text-[10px] opacity-85">
                            · {selectedProject.cbamForecastTco2.toLocaleString("en-US")} tCO₂ ({selectedProject.cbamForecastYear || cbamYear} @ {selectedProject.cbamForecastEtsPriceEur ?? cbamEtsPriceEur} €)
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* EXECUTIVE APPROVAL NAVIGATION TABS */}
              <div className="flex border-b border-border bg-muted/20 px-4 pt-2 gap-2 overflow-x-auto select-none">
                <button
                  type="button"
                  onClick={() => setActiveDetailTab("decision_matrix")}
                  className={`pb-2.5 px-3 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${activeDetailTab === "decision_matrix"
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
                  onClick={() => setActiveDetailTab("comments")}
                  className={`pb-2.5 px-3 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${activeDetailTab === "comments"
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 text-primary" />
                  Comments Section
                  <Badge variant="secondary" className="text-[9px] px-1.5 py-0 font-mono">
                    {(selectedProject.comments?.length || 0) + (selectedProject.history?.length || 0)}
                  </Badge>
                </button>
              </div>

              <CardContent className="p-6 space-y-6">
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

                    {/* Commercial Benchmark Comparison: Gate 3 / Gate 4 / Sales Calculation vs Awarded/Recommended Offer */}
                    {(() => {
                      const bm = selectedProject.commercialBenchmark;
                      const g3 = bm?.gate3 ?? null;
                      const g4 = bm?.gate4 ?? null;
                      const sc = bm?.salesCalculation ?? null;
                      const wtg = Math.max(1, selectedProject.wtgCount || 1);
                      const isPerWtg = benchmarkViewMode === "perWtg";
                      const div = (v: number | null | undefined): number | null =>
                        v === null || v === undefined || v <= 0 ? null : Math.round(isPerWtg ? v / wtg : v);
                      const fmtEur = (v: number | null | undefined): string =>
                        v === null || v === undefined || v <= 0 ? "—" : `€ ${Math.round(v).toLocaleString("en-US")}`;

                      const renderBenchmarkDelta = (
                        actual: number | null,
                        g3Val: number | null,
                        g4Val: number | null,
                        scVal: number | null
                      ) => {
                        if (actual === null || actual <= 0) return null;
                        let baseline: number | null = null;
                        let label = "";
                        if (g3Val && g3Val > 0) {
                          baseline = g3Val;
                          label = "G3";
                        } else if (g4Val && g4Val > 0) {
                          baseline = g4Val;
                          label = "G4";
                        } else if (scVal && scVal > 0) {
                          baseline = scVal;
                          label = "SC";
                        }
                        if (!baseline) return null;
                        const diff = actual - baseline;
                        const pct = (diff / baseline) * 100;
                        const sign = diff > 0 ? "+" : diff < 0 ? "-" : "";
                        const isOver = diff > 0;
                        return (
                          <span
                            className={`inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold whitespace-nowrap ${
                              isOver
                                ? "bg-rose-500/10 text-rose-700 dark:text-rose-400"
                                : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            }`}
                          >
                            {sign}€ {Math.round(Math.abs(diff)).toLocaleString("en-US")} ({sign}
                            {Math.abs(pct).toFixed(1)}%) vs {label}
                          </span>
                        );
                      };

                      const steelPillar = selectedProject.pillars.find((p) => p.pillar === "steel");
                      const flangesPillar = selectedProject.pillars.find((p) => p.pillar === "flanges");
                      const convPillar = selectedProject.pillars.find((p) => p.pillar === "conversion");
                      const internalsPillar = selectedProject.pillars.find((p) => p.pillar === "internals");

                      // If supplier(s) are explicitly allocated in the matrix, reflect their live numbers here
                      const hasActiveAllocation = allocationsList.length > 0 && totalAssignedWtgs > 0;
                      let allocShellTotal = 0;
                      let allocInternalsTotal = 0;
                      let allocGrandTotal = 0;

                      if (hasActiveAllocation && selectedProject.costBreakdownMatrix) {
                        for (const alloc of allocationsList) {
                          const bidder = selectedProject.costBreakdownMatrix.find(
                            (b) => b.supplierName.replace(/\s*\(Awarded\)\s*$/i, "").trim() === alloc.supplierName
                          );
                          const qty = alloc.wtgCount;
                          if (bidder) {
                            allocShellTotal += (bidder.whiteTower || 0) * qty;
                            allocInternalsTotal += (bidder.internals || 0) * qty;
                          }
                          allocGrandTotal += alloc.unitCostEur * qty;
                        }
                      }

                      const fallbackShellRaw =
                        (steelPillar?.totalCost || 0) + (flangesPillar?.totalCost || 0) + (convPillar?.totalCost || 0);
                      const fallbackInternalsRaw = internalsPillar?.totalCost || 0;

                      const erpShellRaw =
                        hasActiveAllocation && allocShellTotal > 0 ? allocShellTotal : fallbackShellRaw;
                      const erpInternalsRaw =
                        hasActiveAllocation && allocInternalsTotal > 0 ? allocInternalsTotal : fallbackInternalsRaw;
                      const erpTotalRaw =
                        hasActiveAllocation && allocGrandTotal > 0
                          ? allocGrandTotal
                          : erpShellRaw + erpInternalsRaw > 0
                            ? erpShellRaw + erpInternalsRaw
                            : selectedProject.totalProjectCost;

                      const allocatedSuppliersLabel = hasActiveAllocation
                        ? Array.from(new Set(allocationsList.map((a) => a.supplierName))).join(" + ")
                        : null;

                      const g3Shell = div(g3?.towerShellTotal);
                      const g4Shell = div(g4?.towerShellTotal);
                      const scShell = div(sc?.towerShellTotal);
                      const erpShell = div(erpShellRaw);

                      const g3Int = div(g3?.towerInternalsTotal);
                      const g4Int = div(g4?.towerInternalsTotal);
                      const scInt = div(sc?.towerInternalsTotal);
                      const erpInt = div(erpInternalsRaw);

                      const g3Tot = div(g3?.comparableTotal);
                      const g4Tot = div(g4?.comparableTotal);
                      const scTot = div(sc?.comparableTotal);
                      const erpTot = div(erpTotalRaw);

                      const isAwardedFinal =
                        selectedProject.status === "awarded" ||
                        selectedProject.status === "approved" ||
                        selectedProject.status === "awarded_conditional";

                      return (
                        <div className="border border-border rounded-xl overflow-hidden bg-card shadow-xs">
                          <div className="bg-[#0D3A6B] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Scale className="w-4 h-4 text-blue-200" />
                              <span className="font-bold text-xs uppercase tracking-wider">
                                Commercial Baseline Comparison (Gate 3 / Gate 4 / Sales Calc)
                              </span>
                            </div>
                            <div className="inline-flex rounded-md bg-white/10 p-0.5 text-[10px] font-semibold">
                              <button
                                type="button"
                                onClick={() => setBenchmarkViewMode("total")}
                                className={`px-2 py-0.5 rounded transition-colors ${
                                  !isPerWtg ? "bg-white text-[#0D3A6B]" : "text-blue-100 hover:text-white"
                                }`}
                              >
                                Project Total
                              </button>
                              <button
                                type="button"
                                onClick={() => setBenchmarkViewMode("perWtg")}
                                className={`px-2 py-0.5 rounded transition-colors ${
                                  isPerWtg ? "bg-white text-[#0D3A6B]" : "text-blue-100 hover:text-white"
                                }`}
                              >
                                Per WTG ({wtg})
                              </button>
                            </div>
                          </div>

                          {!g3 && !g4 && !sc ? (
                            <div className="p-4 text-xs text-muted-foreground text-center">
                              No Gate 3, Gate 4, or Sales Calculation baseline data found for{" "}
                              <strong>{selectedProject.projectName}</strong> ({selectedProject.towerModel}).
                            </div>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs border-collapse tabular-nums">
                                <thead>
                                  <tr className="bg-muted/50 border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
                                    <th className="py-2.5 px-4 text-left font-bold">Component</th>
                                    <th className="py-2.5 px-3 text-right font-bold">Gate 3</th>
                                    <th className="py-2.5 px-3 text-right font-bold">Gate 4</th>
                                    <th className="py-2.5 px-3 text-right font-bold">Sales Calculation</th>
                                    <th className="py-2.5 px-4 text-right font-bold text-[#0D3A6B] dark:text-blue-300">
                                      {isAwardedFinal
                                        ? "Awarded Cost"
                                        : allocatedSuppliersLabel
                                          ? `Allocated (${allocatedSuppliersLabel})`
                                          : "Recommended Offer"}
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  <tr>
                                    <td className="py-2.5 px-4 font-semibold text-foreground">Tower Shell</td>
                                    <td className="py-2.5 px-3 text-right font-mono">{fmtEur(g3Shell)}</td>
                                    <td className="py-2.5 px-3 text-right font-mono">{fmtEur(g4Shell)}</td>
                                    <td className="py-2.5 px-3 text-right font-mono">{fmtEur(scShell)}</td>
                                    <td className="py-2.5 px-4 text-right">
                                      <div className="font-mono font-bold text-foreground">{fmtEur(erpShell)}</div>
                                      <div>{renderBenchmarkDelta(erpShell, g3Shell, g4Shell, scShell)}</div>
                                    </td>
                                  </tr>
                                  <tr>
                                    <td className="py-2.5 px-4 font-semibold text-foreground">Tower Internals</td>
                                    <td className="py-2.5 px-3 text-right font-mono">{fmtEur(g3Int)}</td>
                                    <td className="py-2.5 px-3 text-right font-mono">{fmtEur(g4Int)}</td>
                                    <td className="py-2.5 px-3 text-right font-mono">{fmtEur(scInt)}</td>
                                    <td className="py-2.5 px-4 text-right">
                                      <div className="font-mono font-bold text-foreground">{fmtEur(erpInt)}</div>
                                      <div>{renderBenchmarkDelta(erpInt, g3Int, g4Int, scInt)}</div>
                                    </td>
                                  </tr>
                                  <tr className="bg-muted/30 font-bold">
                                    <td className="py-3 px-4 text-foreground">Total Cost</td>
                                    <td className="py-3 px-3 text-right font-mono text-foreground">{fmtEur(g3Tot)}</td>
                                    <td className="py-3 px-3 text-right font-mono text-foreground">{fmtEur(g4Tot)}</td>
                                    <td className="py-3 px-3 text-right font-mono text-foreground">{fmtEur(scTot)}</td>
                                    <td className="py-3 px-4 text-right">
                                      <div className="font-mono font-extrabold text-sm text-[#0D3A6B] dark:text-blue-300">
                                        {fmtEur(erpTot)}
                                      </div>
                                      <div>{renderBenchmarkDelta(erpTot, g3Tot, g4Tot, scTot)}</div>
                                    </td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Main Excel-Style Multi-Supplier Cost Breakdown Matrix */}
                    {effectiveCostBreakdownMatrix.length > 0 && (
                      <div className="space-y-2.5">
                        {/* Official EU CBAM Forecast Formula & Scenario Bar */}
                        <div className="rounded-xl border border-teal-500/25 bg-teal-500/[0.04] px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 font-bold text-teal-800 dark:text-teal-300">
                              <Leaf className="w-3.5 h-3.5" />
                              EU CBAM Forecast Engine
                            </span>
                            <Badge
                              variant="outline"
                              className={
                                selectedProject.cbamApplicable
                                  ? "bg-teal-500/10 text-teal-800 dark:text-teal-200 border-teal-500/30 text-[10px]"
                                  : "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-400/30 text-[10px]"
                              }
                            >
                              {selectedProject.cbamApplicable
                                ? `${selectedProject.country} (EU Customs · CBAM Active)`
                                : `${selectedProject.country} (Non-EU · CBAM Exempt 0 €)`}
                            </Badge>
                            <span className="text-[11px] text-muted-foreground font-mono">
                              Factor {cbamYear}: <strong>{(activeCbamFactor * 100).toFixed(1)}%</strong> FAA
                            </span>
                            <span className="text-[11px] text-muted-foreground hidden xl:inline">
                              · Formula: Mass × (EE − Benchmark × {(activeCbamFactor * 100).toFixed(1)}%) × ETS Price
                            </span>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Period / Year:
                            </label>
                            <select
                              value={cbamPeriodKey}
                              disabled={isProjectLocked}
                              onChange={(e) => {
                                const key = e.target.value;
                                setCbamPeriodKey(key);
                                const etsList = cbamMaster?.etsPrices?.length ? cbamMaster.etsPrices : DEFAULT_CBAM_ETS_PRICES;
                                const found = etsList.find((p) => p.periodKey === key);
                                if (found) {
                                  setCbamYear(found.year);
                                  setCbamEtsPriceEur(found.priceEurPerTco2);
                                }
                              }}
                              className="h-7 rounded-md border border-border bg-background px-2 text-[11px] font-medium disabled:opacity-60"
                            >
                              {(cbamMaster?.etsPrices?.length ? cbamMaster.etsPrices : DEFAULT_CBAM_ETS_PRICES).map((ep) => (
                                <option key={ep.periodKey} value={ep.periodKey}>
                                  {ep.periodKey} ({(ep.cbamFactor * 100).toFixed(1)}% · {ep.priceEurPerTco2.toFixed(2)} €)
                                </option>
                              ))}
                            </select>

                            <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground ml-1">
                              EU ETS (€/tCO₂):
                            </label>
                            <Input
                              type="number"
                              step="0.5"
                              min={0}
                              max={300}
                              disabled={isProjectLocked}
                              value={cbamEtsPriceEur}
                              onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                setCbamEtsPriceEur(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
                              }}
                              className="h-7 w-20 text-[11px] font-mono font-bold bg-background disabled:opacity-60"
                            />

                            {!isProjectLocked &&
                              (cbamYear !== (selectedProject.cbamConfig?.year || 2026) ||
                                Math.abs(cbamEtsPriceEur - (selectedProject.cbamConfig?.etsPriceEur ?? 82.32)) > 0.001) && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    const cfg = selectedProject.cbamConfig;
                                    setCbamYear(cfg?.year || 2026);
                                    setCbamEtsPriceEur(cfg?.etsPriceEur ?? 82.32);
                                    setCbamPeriodKey(cfg?.periodKey || "2026-Q3");
                                  }}
                                  className="h-7 px-2 text-[10px] text-muted-foreground hover:text-foreground"
                                >
                                  <RotateCcw className="w-3 h-3 mr-1" />
                                  Default
                                </Button>
                              )}

                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-background border border-border text-[11px] font-mono font-semibold text-foreground">
                              Proj. CBAM: € {allocatedCbamSummary.totalEur.toLocaleString("en-US")}
                              <span className="text-[10px] font-normal text-muted-foreground">
                                ({allocatedCbamSummary.totalTco2.toLocaleString("en-US")} tCO₂)
                              </span>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            {selectedProject.status === "pending_vp_approval" ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300 bg-violet-500/10 border border-violet-500/30 rounded-md px-2.5 py-1">
                                <Lock className="w-3 h-3" />
                                Selection locked · Pending VP decision (only unlocks if VP rejects)
                              </span>
                            ) : isProjectLocked ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-md px-2.5 py-1">
                                <Lock className="w-3 h-3" />
                                Selection permanently locked · Final VP Award approved
                              </span>
                            ) : isVpUser ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-md px-2.5 py-1">
                                <Lock className="w-3 h-3" />
                                VP Read-Only · Only Buyers can select Tower Manufacturers
                              </span>
                            ) : null}
                          </div>
                          {totalAssignedWtgs > 0 && canEditAllocations && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isSavingAllocations}
                              onClick={handleClearAllAllocations}
                              className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground"
                            >
                              <RotateCcw className="w-3 h-3 mr-1" />
                              Reset
                            </Button>
                          )}
                        </div>

                        <div className="border border-border rounded-xl overflow-x-auto shadow-sm bg-card">
                          {(() => {
                            const matrix = effectiveCostBreakdownMatrix;
                            const totals = matrix.map((b) => b.total);
                            const minTotal = Math.min(...totals);
                            const maxTotal = Math.max(...totals);
                            const minExw = Math.min(...matrix.map((b) => b.totalTowerPrice));
                            const minLanded = Math.min(...matrix.map((b) => b.landedCost));
                            const colStripe = (idx: number) =>
                              idx % 2 === 1 ? "bg-slate-50/70 dark:bg-slate-900/25" : "";

                            return (
                              <table className="w-full text-xs border-collapse tabular-nums">
                                <thead>
                                  {/* Supplier Name */}
                                  <tr className="border-b-2 border-border bg-muted/60 text-[11px]">
                                    <th className="py-3 px-3 text-left font-bold text-foreground sticky left-0 bg-muted/95 min-w-[195px] border-r-2 border-border z-10">
                                      Supplier name
                                    </th>
                                    {matrix.map((b, idx) => {
                                      const cleanName = b.supplierName.replace(/\s*\(Awarded\)\s*$/i, "").trim();
                                      const assignedAlloc = allocationsList.find((a) => a.supplierName === cleanName);
                                      const sharePct = assignedAlloc && selectedProject.wtgCount > 0
                                        ? Math.round((assignedAlloc.wtgCount / selectedProject.wtgCount) * 100)
                                        : 0;
                                      const isActuallyAwarded =
                                        selectedProject.status === "awarded" ||
                                        selectedProject.status === "approved" ||
                                        selectedProject.status === "awarded_conditional";
                                      const showAwardedHighlight = Boolean(assignedAlloc) || (b.isRecommended && isActuallyAwarded);
                                      const delta = b.total - minTotal;
                                      const deltaPct = minTotal > 0 ? ((delta / minTotal) * 100).toFixed(1) : "0.0";

                                      return (
                                        <th
                                          key={idx}
                                          className={`py-3 px-3 text-center min-w-[165px] border-r border-slate-200 dark:border-slate-800 ${showAwardedHighlight
                                            ? "bg-emerald-100/70 text-emerald-950 font-extrabold dark:bg-emerald-950/50 dark:text-emerald-200 border-x-2 border-emerald-400"
                                            : `${colStripe(idx)} font-semibold text-foreground`
                                            }`}
                                        >
                                          <div className="truncate font-bold text-xs" title={b.supplierName}>
                                            {b.supplierName}
                                          </div>
                                          <div className={`text-[10px] font-mono mt-0.5 ${delta === 0
                                            ? "text-emerald-700 dark:text-emerald-400 font-bold"
                                            : "text-muted-foreground font-medium"
                                            }`}>
                                            {delta === 0
                                              ? `#${idx + 1} · Lowest Total`
                                              : `#${idx + 1} · +${delta.toLocaleString()} € (+${deltaPct}%)`}
                                          </div>
                                          {assignedAlloc ? (
                                            <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0 mt-1">
                                              Locked: {assignedAlloc.wtgCount} WTG ({sharePct}%)
                                            </Badge>
                                          ) : b.isRecommended && isActuallyAwarded ? (
                                            <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0 mt-1">
                                              Awarded
                                            </Badge>
                                          ) : null}
                                        </th>
                                      );
                                    })}
                                  </tr>

                                  {/* Quote Validity */}
                                  <tr className="border-b border-border/70 text-[11px] hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors">
                                    <td className="py-1.5 px-3 font-medium text-muted-foreground sticky left-0 bg-card border-r-2 border-border z-10">
                                      Quote Validity
                                    </td>
                                    {matrix.map((b, idx) => {
                                      const isInvalidDate = !b.quoteValidity || b.quoteValidity === "00/01/1900";
                                      return (
                                        <td
                                          key={idx}
                                          className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono text-[11px] ${b.isRecommended
                                            ? "bg-emerald-50/50 dark:bg-emerald-950/20 font-semibold"
                                            : isInvalidDate
                                              ? "bg-amber-50/70 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400 font-semibold"
                                              : colStripe(idx)
                                            }`}
                                        >
                                          {b.quoteValidity}
                                        </td>
                                      );
                                    })}
                                  </tr>

                                  {/* Steel price basis [€/T] */}
                                  <tr className="border-b border-border/70 text-[11px] hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors">
                                    <td className="py-1.5 px-3 font-medium text-muted-foreground sticky left-0 bg-card border-r-2 border-border z-10">
                                      Steel price basis [€/T]
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono font-medium ${b.isRecommended ? "bg-emerald-50/50 dark:bg-emerald-950/20 font-bold" : colStripe(idx)
                                          }`}
                                      >
                                        {b.steelPriceBasis ? `${b.steelPriceBasis} €` : "—"}
                                      </td>
                                    ))}
                                  </tr>

                                  {/* Steel mill */}
                                  <tr className="border-b-2 border-border text-[11px] hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors">
                                    <td className="py-1.5 px-3 font-medium text-muted-foreground sticky left-0 bg-card border-r-2 border-border z-10">
                                      Steel mill
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono text-[10px] truncate max-w-[150px] ${b.isRecommended ? "bg-emerald-50/50 dark:bg-emerald-950/20 font-semibold" : colStripe(idx)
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
                                  <tr className="border-b border-border bg-slate-100/80 dark:bg-slate-900/60 font-bold text-foreground">
                                    <td className="py-2 px-3 text-left sticky left-0 bg-slate-100/95 dark:bg-slate-900/95 border-r-2 border-border z-10 font-bold">
                                      White tower
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-2 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono ${b.isRecommended ? "bg-emerald-50/70 dark:bg-emerald-950/30 font-bold text-emerald-950 dark:text-emerald-200" : ""
                                          }`}
                                      >
                                        {b.whiteTower.toLocaleString()} €
                                      </td>
                                    ))}
                                  </tr>

                                  {/* steel plate */}
                                  <tr className="border-b border-border/60 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors text-muted-foreground">
                                    <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r-2 border-border z-10 text-[11px]">
                                      steel plate
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono ${b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-medium text-foreground" : colStripe(idx)
                                          }`}
                                      >
                                        {b.steelPlate.toLocaleString()} €
                                      </td>
                                    ))}
                                  </tr>

                                  {/* steel gross weight */}
                                  <tr className="border-b border-border/60 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors text-muted-foreground">
                                    <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r-2 border-border z-10 text-[11px]">
                                      steel gross weight
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono font-medium ${b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-bold text-foreground" : colStripe(idx)
                                          }`}
                                      >
                                        {b.steelGrossWeight} t
                                      </td>
                                    ))}
                                  </tr>

                                  {/* Steel Mill MOQ & Combined Bundle Status */}
                                  {selectedProject.steelMoqEntries && selectedProject.steelMoqEntries.length > 0 && (
                                    <tr className="border-b border-border/60 bg-[#0D3A6B]/[0.03] text-muted-foreground">
                                      <td className="py-2 px-3 pl-6 text-left sticky left-0 bg-card border-r-2 border-border z-10 text-[11px] font-semibold text-[#0D3A6B] dark:text-blue-300">
                                        Steel Mill MOQ (Bundle)
                                      </td>
                                      <td colSpan={matrix.length} className="py-2 px-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex flex-wrap items-center gap-2">
                                            {Array.from(
                                              new Map(
                                                selectedProject.steelMoqEntries.map((e) => [
                                                  `${e.steelContractId.toLowerCase()}::${e.destinationRegion.toLowerCase()}`,
                                                  e,
                                                ])
                                              ).values()
                                            ).map((entry) => {
                                              const bKey = `${entry.steelContractId.toLowerCase()}::${entry.destinationRegion.toLowerCase()}`;
                                              const matchedBundle = steelMoqPortfolio.bundles.find(
                                                (bn) => bn.bundleKey === bKey
                                              );
                                              const bundleGross =
                                                matchedBundle?.combinedGrossTonnes ?? entry.grossSteelTonnes;
                                              const moq = matchedBundle?.moqTonnes ?? entry.moqTonnes;
                                              const isReached = matchedBundle
                                                ? matchedBundle.status === "reached"
                                                : moq !== null && bundleGross >= moq;
                                              const isNoMoq = moq === null || moq <= 0;
                                              return (
                                                <div
                                                  key={bKey}
                                                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-border bg-background text-[10.5px]"
                                                >
                                                  <span className="font-semibold text-foreground">
                                                    {entry.steelMill}
                                                  </span>
                                                  <span className="text-muted-foreground">
                                                    ({entry.destinationRegion})
                                                  </span>
                                                  <span className="font-mono font-bold text-[#0D3A6B] dark:text-blue-300">
                                                    {bundleGross.toLocaleString()} t Gross
                                                  </span>
                                                  <span className="font-mono text-muted-foreground">
                                                    / {isNoMoq ? "No MOQ" : `${moq.toLocaleString()} t MOQ`}
                                                  </span>
                                                  {!isNoMoq && (
                                                    <Badge
                                                      variant="outline"
                                                      className={`text-[9.5px] py-0 px-1.5 h-4 font-mono font-bold ${
                                                        isReached
                                                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35"
                                                          : "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40"
                                                      }`}
                                                    >
                                                      {isReached
                                                        ? "MOQ Reached"
                                                        : `Shortfall -${Math.max(0, moq - bundleGross).toLocaleString()} t`}
                                                    </Badge>
                                                  )}
                                                </div>
                                              );
                                            })}
                                          </div>
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                              setSelectedProjectId(null);
                                              setViewMode("moq_bundles");
                                            }}
                                            className="h-6 px-2 text-[10.5px] gap-1 border-[#0D3A6B]/30 text-[#0D3A6B] dark:text-blue-300"
                                          >
                                            <Scale className="h-3 w-3" />
                                            Open Steel MOQ Bundles
                                          </Button>
                                        </div>
                                      </td>
                                    </tr>
                                  )}

                                  {/* flange */}
                                  <tr className="border-b border-border/60 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors text-muted-foreground">
                                    <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r-2 border-border z-10 text-[11px]">
                                      flange
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono ${b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-medium text-foreground" : colStripe(idx)
                                          }`}
                                      >
                                        {b.flange.toLocaleString()} €
                                      </td>
                                    ))}
                                  </tr>

                                  {/* flange rate[€/kg] */}
                                  <tr className="border-b border-border/60 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors text-muted-foreground">
                                    <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r-2 border-border z-10 text-[11px]">
                                      flange rate[€/kg]
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono ${b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-medium text-foreground" : colStripe(idx)
                                          }`}
                                      >
                                        {b.flangeRate ? `${b.flangeRate.toFixed(2)} €` : "—"}
                                      </td>
                                    ))}
                                  </tr>

                                  {/* production cost */}
                                  <tr className="border-b-2 border-border hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors text-muted-foreground">
                                    <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r-2 border-border z-10 text-[11px]">
                                      production cost
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono ${b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-medium text-foreground" : colStripe(idx)
                                          }`}
                                      >
                                        {b.productionCost.toLocaleString()} €
                                      </td>
                                    ))}
                                  </tr>

                                  {/* Internals */}
                                  <tr className="border-b border-border bg-slate-50/70 dark:bg-slate-900/35 font-semibold text-foreground">
                                    <td className="py-2 px-3 text-left sticky left-0 bg-slate-50/95 dark:bg-slate-900/95 border-r-2 border-border z-10 font-semibold">
                                      Internals
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-2 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono ${b.isRecommended ? "bg-emerald-50/50 dark:bg-emerald-950/20 font-semibold" : ""
                                          }`}
                                      >
                                        {b.internals.toLocaleString()} €
                                      </td>
                                    ))}
                                  </tr>

                                  {/* Total tower price */}
                                  <tr className="border-b-2 border-border bg-slate-100/90 dark:bg-slate-800/50 font-extrabold text-foreground">
                                    <td className="py-2.5 px-3 text-left sticky left-0 bg-slate-100 dark:bg-slate-800/90 border-r-2 border-border z-10 font-bold text-[12px]">
                                      Total tower price (ExW)
                                    </td>
                                    {matrix.map((b, idx) => {
                                      const isMinExw = b.totalTowerPrice === minExw;
                                      return (
                                        <td
                                          key={idx}
                                          className={`py-2.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono text-sm ${b.isRecommended
                                            ? "bg-emerald-100/70 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200 font-extrabold"
                                            : isMinExw
                                              ? "text-emerald-700 dark:text-emerald-400 font-extrabold"
                                              : "font-bold"
                                            }`}
                                        >
                                          {b.totalTowerPrice.toLocaleString()} €
                                        </td>
                                      );
                                    })}
                                  </tr>

                                  {/* Capacity ( Y / N ) */}
                                  <tr className="border-b border-border/60 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors text-muted-foreground text-[11px]">
                                    <td className="py-1.5 px-3 text-left sticky left-0 bg-card border-r-2 border-border z-10">
                                      Capacity ( Y / N )
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-medium ${b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-semibold text-foreground" : colStripe(idx)
                                          }`}
                                      >
                                        {b.capacity || "—"}
                                      </td>
                                    ))}
                                  </tr>

                                  {/* Volume */}
                                  <tr className="border-b border-border/60 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors text-muted-foreground text-[11px]">
                                    <td className="py-1.5 px-3 text-left sticky left-0 bg-card border-r-2 border-border z-10">
                                      Volume
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-medium ${b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 text-foreground" : colStripe(idx)
                                          }`}
                                      >
                                        {b.volume || "—"}
                                      </td>
                                    ))}
                                  </tr>

                                  {/* LOG cost */}
                                  <tr className="border-b-2 border-border bg-orange-50/70 dark:bg-orange-950/25 font-semibold text-foreground">
                                    <td className="py-2 px-3 text-left sticky left-0 bg-orange-100/75 dark:bg-orange-950/60 border-r-2 border-border z-10 font-bold text-orange-950 dark:text-orange-200">
                                      LOG cost
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-2 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono font-bold ${b.isRecommended
                                          ? "bg-emerald-100/40 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-200"
                                          : "text-orange-950 dark:text-orange-200"
                                          }`}
                                      >
                                        {b.logCost.toLocaleString()} €
                                      </td>
                                    ))}
                                  </tr>

                                  {/* Landed cost */}
                                  <tr className="border-b-2 border-border bg-slate-100/90 dark:bg-slate-800/50 font-extrabold text-foreground">
                                    <td className="py-2.5 px-3 text-left sticky left-0 bg-slate-100 dark:bg-slate-800/90 border-r-2 border-border z-10 font-bold text-[12px]">
                                      Landed cost
                                    </td>
                                    {matrix.map((b, idx) => {
                                      const isMinLanded = b.landedCost === minLanded;
                                      return (
                                        <td
                                          key={idx}
                                          className={`py-2.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono text-sm ${b.isRecommended
                                            ? "bg-emerald-100/70 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200 font-extrabold"
                                            : isMinLanded
                                              ? "text-emerald-700 dark:text-emerald-400 font-extrabold"
                                              : "font-bold"
                                            }`}
                                        >
                                          {b.landedCost.toLocaleString()} €
                                        </td>
                                      );
                                    })}
                                  </tr>

                                  {/* CBAM steel */}
                                  <tr className="border-b border-border/60 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors text-muted-foreground text-[11px]">
                                    <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r-2 border-border z-10">
                                      <div className="font-medium text-foreground">CBAM Steel (HS 7208)</div>
                                      <div className="text-[9.5px] text-muted-foreground font-mono">
                                        {cbamYear} · {(activeCbamFactor * 100).toFixed(1)}% · {cbamEtsPriceEur.toFixed(2)} €/tCO₂
                                      </div>
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono ${b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 text-foreground" : colStripe(idx)
                                          }`}
                                      >
                                        {b.cbamSteel > 0 ? (
                                          <div className="flex flex-col items-center leading-tight">
                                            <span className="font-semibold text-foreground">{b.cbamSteel.toLocaleString()} €</span>
                                            <span className="text-[9.5px] text-teal-700 dark:text-teal-300">
                                              {(b.cbamSteelTco2 || 0).toLocaleString()} tCO₂ · {b.cbamSteelOrigin || "Non-EU"}
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="text-[10px] text-muted-foreground">
                                            {b.cbamBorderCase === "eu_mfr_materials" ? "0 € (EU Mill)" : "—"}
                                          </span>
                                        )}
                                      </td>
                                    ))}
                                  </tr>

                                  {/* CBAM flange */}
                                  <tr className="border-b border-border/60 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors text-muted-foreground text-[11px]">
                                    <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r-2 border-border z-10">
                                      <div className="font-medium text-foreground">CBAM Flange (HS 7308)</div>
                                      <div className="text-[9.5px] text-muted-foreground font-mono">
                                        {cbamYear} · {(activeCbamFactor * 100).toFixed(1)}% · {cbamEtsPriceEur.toFixed(2)} €/tCO₂
                                      </div>
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono ${b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 text-foreground" : colStripe(idx)
                                          }`}
                                      >
                                        {b.cbamFlange > 0 ? (
                                          <div className="flex flex-col items-center leading-tight">
                                            <span className="font-semibold text-foreground">{b.cbamFlange.toLocaleString()} €</span>
                                            <span className="text-[9.5px] text-teal-700 dark:text-teal-300">
                                              {(b.cbamFlangeTco2 || 0).toLocaleString()} tCO₂ · {b.cbamFlangeOrigin || "CN"}
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="text-[10px] text-muted-foreground">
                                            {b.cbamBorderCase === "eu_mfr_materials" ? "0 € (EU Flange)" : "—"}
                                          </span>
                                        )}
                                      </td>
                                    ))}
                                  </tr>

                                  {/* CBAM Tower */}
                                  <tr className="border-b-2 border-border hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors text-muted-foreground text-[11px]">
                                    <td className="py-1.5 px-3 pl-6 text-left sticky left-0 bg-card border-r-2 border-border z-10">
                                      <div className="font-medium text-foreground">CBAM Tower (HS 730820)</div>
                                      <div className="text-[9.5px] text-muted-foreground font-mono">
                                        {cbamYear} · {(activeCbamFactor * 100).toFixed(1)}% · {cbamEtsPriceEur.toFixed(2)} €/tCO₂
                                      </div>
                                    </td>
                                    {matrix.map((b, idx) => (
                                      <td
                                        key={idx}
                                        className={`py-1.5 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono ${b.isRecommended ? "bg-emerald-50/30 dark:bg-emerald-950/10 text-foreground" : colStripe(idx)
                                          }`}
                                      >
                                        {b.cbamTower > 0 ? (
                                          <div className="flex flex-col items-center leading-tight">
                                            <span className="font-semibold text-foreground">{b.cbamTower.toLocaleString()} €</span>
                                            <span className="text-[9.5px] text-teal-700 dark:text-teal-300">
                                              {(b.cbamTowerTco2 || 0).toLocaleString()} tCO₂ · {b.cbamManufacturerCountry || "Non-EU"}
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="text-[10px] text-muted-foreground">
                                            {b.cbamBorderCase === "eu_mfr_materials" ? "0 € (EU Plant)" : "—"}
                                          </span>
                                        )}
                                      </td>
                                    ))}
                                  </tr>

                                  {/* TOTAL (Grand Total) */}
                                  <tr className="border-t-2 border-border font-black text-sm">
                                    <td className="py-3 px-3 text-left sticky left-0 bg-muted/95 border-r-2 border-border z-10 font-black text-base uppercase tracking-wider text-foreground">
                                      TOTAL
                                    </td>
                                    {matrix.map((b, idx) => {
                                      const isLowest = b.total === minTotal;
                                      const isHighest = b.total >= maxTotal - 2000;
                                      const delta = b.total - minTotal;

                                      return (
                                        <td
                                          key={idx}
                                          className={`py-3 px-3 text-center border-r border-slate-200 dark:border-slate-800 font-mono text-sm tracking-tight ${isLowest
                                            ? "bg-emerald-200 text-emerald-950 dark:bg-emerald-900 dark:text-emerald-100 font-black border-2 border-emerald-500 shadow-inner"
                                            : isHighest
                                              ? "bg-rose-100/80 text-rose-950 dark:bg-rose-950/50 dark:text-rose-200 font-bold"
                                              : "bg-amber-50/80 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200 font-bold"
                                            }`}
                                        >
                                          <div className="flex flex-col items-center">
                                            <span>{b.total.toLocaleString()} €</span>
                                            {isLowest ? (
                                              <span className="text-[9px] uppercase tracking-wider font-extrabold text-emerald-800 dark:text-emerald-200">
                                                Best Total
                                              </span>
                                            ) : (
                                              <span className="text-[10px] font-semibold opacity-75">
                                                +{delta.toLocaleString()} €
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                      );
                                    })}
                                  </tr>

                                  {/* Per-Column Supplier Allocation & Lock Row */}
                                  <tr className="border-t border-border bg-muted/30">
                                    <td className="py-3 px-3 text-left sticky left-0 bg-muted/90 border-r border-border z-10 font-bold text-xs text-foreground">
                                      <div>Allocation</div>
                                      <div className="text-[10px] font-normal text-muted-foreground">
                                        {remainingProjectWtgs > 0
                                          ? `${remainingProjectWtgs} WTG available`
                                          : "100% allocated"}
                                      </div>
                                    </td>
                                    {matrix.map((b, idx) => {
                                      const cleanName = b.supplierName.replace(/\s*\(Awarded\)\s*$/i, "").trim();
                                      const lockedAlloc = allocationsList.find((a) => a.supplierName === cleanName);
                                      const isEditingThis = editingSupplier === cleanName;
                                      const availableModels =
                                        selectedProject.towerModels && selectedProject.towerModels.length > 0
                                          ? selectedProject.towerModels
                                          : [selectedProject.towerModel];

                                      return (
                                        <td
                                          key={idx}
                                          className="py-2.5 px-2.5 text-center align-top border-r border-border"
                                        >
                                          {lockedAlloc ? (
                                            <div className="p-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 space-y-1.5 text-left">
                                              <div className="flex items-center justify-between gap-1">
                                                <span className="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-300">
                                                  Locked
                                                </span>
                                                <span className="text-[10px] font-mono font-bold text-emerald-800 dark:text-emerald-200">
                                                  {Math.round((lockedAlloc.wtgCount / selectedProject.wtgCount) * 100)}%
                                                </span>
                                              </div>
                                              <div className="text-xs font-bold text-foreground font-mono">
                                                {lockedAlloc.wtgCount} WTG
                                              </div>
                                              <div className="text-[10px] text-muted-foreground truncate" title={lockedAlloc.towerModel}>
                                                {lockedAlloc.towerModel}
                                              </div>
                                              {canEditAllocations ? (
                                                <Button
                                                  type="button"
                                                  variant="outline"
                                                  size="sm"
                                                  disabled={isSavingAllocations}
                                                  onClick={() => handleUnlockSupplier(cleanName)}
                                                  className="w-full h-6 text-[10px] border-emerald-500/30 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300"
                                                >
                                                  Unlock
                                                </Button>
                                              ) : (
                                                <div className="w-full h-6 rounded border border-emerald-500/30 bg-background/60 flex items-center justify-center gap-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200">
                                                  <Lock className="w-2.5 h-2.5" />
                                                  {selectedProject.status === "pending_vp_approval"
                                                    ? "Locked · Pending VP"
                                                    : isProjectLocked
                                                      ? "Locked · Awarded"
                                                      : "VP Read-Only"}
                                                </div>
                                              )}
                                            </div>
                                          ) : canEditAllocations && isEditingThis ? (
                                            <div className="p-2 rounded-lg border border-primary/40 bg-background shadow-xs space-y-2 text-left">
                                              <div>
                                                <label className="text-[10px] font-semibold text-muted-foreground block mb-0.5">
                                                  Tower Model
                                                </label>
                                                <select
                                                  value={formTowerModel}
                                                  onChange={(e) => setFormTowerModel(e.target.value)}
                                                  className="w-full h-7 rounded-md border border-border bg-background px-1.5 text-[11px] font-medium"
                                                >
                                                  {availableModels.map((m) => (
                                                    <option key={m} value={m}>
                                                      {m}
                                                    </option>
                                                  ))}
                                                </select>
                                              </div>

                                              <div>
                                                <div className="flex items-center justify-between mb-0.5">
                                                  <label className="text-[10px] font-semibold text-muted-foreground">
                                                    WTG Qty (max {remainingProjectWtgs})
                                                  </label>
                                                  <button
                                                    type="button"
                                                    onClick={() => setFormWtgCount(remainingProjectWtgs)}
                                                    className="text-[10px] font-bold text-primary hover:underline"
                                                  >
                                                    All ({remainingProjectWtgs})
                                                  </button>
                                                </div>
                                                <Input
                                                  type="number"
                                                  min={1}
                                                  max={remainingProjectWtgs}
                                                  value={formWtgCount}
                                                  onChange={(e) => {
                                                    const v = parseInt(e.target.value || "0", 10) || 0;
                                                    setFormWtgCount(Math.max(1, Math.min(remainingProjectWtgs, v)));
                                                  }}
                                                  className="h-7 text-xs font-mono font-bold"
                                                />
                                              </div>

                                              <div className="flex items-center gap-1 pt-0.5">
                                                <Button
                                                  type="button"
                                                  size="sm"
                                                  disabled={isSavingAllocations || formWtgCount <= 0}
                                                  onClick={() => handleConfirmSupplierAssign(cleanName, b.total)}
                                                  className="flex-1 h-7 text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                                                >
                                                  Confirm
                                                </Button>
                                                <Button
                                                  type="button"
                                                  variant="ghost"
                                                  size="sm"
                                                  onClick={() => setEditingSupplier(null)}
                                                  className="h-7 px-2 text-[10px]"
                                                >
                                                  Cancel
                                                </Button>
                                              </div>
                                            </div>
                                          ) : canEditAllocations && remainingProjectWtgs > 0 ? (
                                            <Button
                                              type="button"
                                              variant="outline"
                                              size="sm"
                                              disabled={isSavingAllocations}
                                              onClick={() => handleOpenSupplierAssign(cleanName)}
                                              className="w-full h-8 text-[11px] font-semibold border-primary/30 hover:bg-primary hover:text-primary-foreground"
                                            >
                                              Select ({remainingProjectWtgs} left)
                                            </Button>
                                          ) : (
                                            <div className="text-[10px] font-medium text-muted-foreground py-1.5 inline-flex items-center justify-center gap-1">
                                              {isProjectLocked ? (
                                                <>
                                                  <Lock className="w-2.5 h-2.5" />
                                                  Locked
                                                </>
                                              ) : isVpUser ? (
                                                "Buyer only"
                                              ) : (
                                                "0 WTG remaining"
                                              )}
                                            </div>
                                          )}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                </tbody>
                              </table>
                            );
                          })()}
                        </div>

                        {/* Immediate VP Approval Submission Banner when 100% of WTGs are allocated (Buyers only, unlocked projects) */}
                        {canEditAllocations &&
                          totalAssignedWtgs >= selectedProject.wtgCount &&
                          totalAssignedWtgs > 0 && (
                            <div className="rounded-xl border border-violet-500/35 bg-violet-500/[0.06] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-start gap-2.5 text-xs">
                                <ShieldCheck className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
                                <div>
                                  <div className="font-bold text-foreground">
                                    100% Allocated ({totalAssignedWtgs}/{selectedProject.wtgCount} WTGs) —{" "}
                                    {Array.from(new Set(allocationsList.map((a) => a.supplierName))).join(" + ")}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground mt-0.5">
                                    Allocated Total:{" "}
                                    <strong className="font-mono text-foreground">
                                      € {allocationsList.reduce((s, a) => s + a.wtgCount * a.unitCostEur, 0).toLocaleString("en-US")}
                                    </strong>{" "}
                                    · Ready to submit for Vice President (Roberto De Castro) final sign-off under{" "}
                                    <strong className="text-foreground">{currentUser?.name}</strong>. Once submitted, this selection is locked until VP decision.
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isSubmitting || isSavingAllocations}
                                  onClick={handleSubmitForVpApproval}
                                  className="h-8 px-3.5 text-xs font-semibold bg-violet-600 hover:bg-violet-700 text-white shadow-xs"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                                  {selectedProject.status === "rejected"
                                    ? "Re-submit Award for VP Approval"
                                    : "Submit Award for VP Approval"}
                                </Button>
                              </div>
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                )}

                {/* VIEW 3: COLLABORATIVE COMMENTS SECTION */}
                {activeDetailTab === "comments" && (
                  <div className="space-y-5">
                    {/* Comments Feed */}
                    <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                      {(selectedProject.comments || []).map((cmt) => {
                        const isApproval = cmt.type === "approval";
                        const isRevision = cmt.type === "revision";
                        return (
                          <div
                            key={cmt.id}
                            className={`p-3.5 rounded-xl border text-xs space-y-1.5 transition-all ${isApproval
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
                          <p className="text-xs font-semibold text-foreground">No comments recorded yet</p>
                          <p className="text-[11px] text-muted-foreground mt-1 max-w-sm mx-auto">
                            Add a comment below to flag changes, request reviews, or notify colleagues using @.
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Add Comment Input Form */}
                    <div className="p-4 rounded-xl border border-border bg-card space-y-3 shadow-xs">
                      <div className="space-y-1.5 relative">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] uppercase font-semibold text-muted-foreground block">Add Comment</label>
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
                                  className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition-colors ${idx === mentionIndex ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted text-foreground"
                                    }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <div className="h-6 w-6 rounded-full bg-primary/15 text-primary flex items-center justify-center text-[10px] font-bold shrink-0">
                                      {u.initials}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="text-xs truncate">{u.name}</div>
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
                          placeholder="Write a comment... Type @ to tag colleagues"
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
                          Post Comment
                        </Button>
                      </div>
                    </div>

                    {/* Merged History of Changes */}
                    <div className="space-y-3 pt-2 border-t border-border">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5 text-chart-1" />
                          History of Changes
                        </h4>
                        <Badge variant="outline" className="font-mono text-xs">
                          {selectedProject.history?.length || 0} Changes
                        </Badge>
                      </div>

                      <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
                        {(selectedProject.history || []).map((ev) => {
                          const isApproval = ev.type === "approval";
                          const isRevision = ev.type === "revision";
                          return (
                            <div key={ev.id} className="relative group text-xs space-y-1">
                              <div
                                className={`absolute -left-6 top-0.5 h-5 w-5 rounded-full flex items-center justify-center border transition-all ${isApproval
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

                              <div className="p-3 rounded-xl border border-border bg-card/60 hover:bg-muted/30 transition-colors space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-foreground text-xs">{ev.action}</span>
                                    <Badge
                                      variant="secondary"
                                      className={`text-[9px] px-1.5 py-0 font-medium ${isApproval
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
                                  <span>By:</span>
                                  <strong className="text-foreground font-medium">{ev.user}</strong>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>

              {/* Footer Action Bar */}
              <CardFooter className="bg-muted/40 p-4 border-t border-border flex flex-wrap items-center justify-end gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  {selectedProject.status === "pending" && (
                    isVpUser ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-xs font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        VP Read-Only · Buyers must select Tower Manufacturer & submit
                      </span>
                    ) : totalAssignedWtgs >= selectedProject.wtgCount && totalAssignedWtgs > 0 ? (
                      <Button
                        size="sm"
                        disabled={isSubmitting}
                        onClick={handleSubmitForVpApproval}
                        className="text-xs h-9 bg-violet-600 hover:bg-violet-700 text-white font-semibold px-4 shadow-sm"
                      >
                        <ShieldCheck className="w-4 h-4 mr-1.5" />
                        Submit Award for VP Approval
                      </Button>
                    ) : null
                  )}

                  {selectedProject.status === "ready_for_sb" && (
                    isVpUser ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-xs font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        VP Read-Only · Awaiting Buyer submission for VP Approval
                      </span>
                    ) : (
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
                          disabled={isSubmitting || totalAssignedWtgs < selectedProject.wtgCount || totalAssignedWtgs <= 0}
                          onClick={handleSubmitForVpApproval}
                          className="text-xs h-9 bg-violet-600 hover:bg-violet-700 text-white font-semibold px-4 shadow-sm"
                        >
                          <ShieldCheck className="w-4 h-4 mr-1.5" />
                          Submit Award for VP Approval
                        </Button>
                      </>
                    )
                  )}

                  {selectedProject.status === "pending_vp_approval" && (
                    isVpUser ? (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isSubmitting}
                          onClick={() => {
                            setVpModalAction("vp_reject");
                            setVpModalNotes("");
                            setIsVpModalOpen(true);
                          }}
                          className="text-xs h-9 text-rose-700 dark:text-rose-300 border-rose-500/40 hover:bg-rose-500/10 px-4"
                        >
                          <XCircle className="w-4 h-4 mr-1.5" />
                          Reject / Request Revision
                        </Button>
                        <Button
                          size="sm"
                          disabled={isSubmitting}
                          onClick={() => {
                            setVpModalAction("vp_approve");
                            setVpApproveConditional(false);
                            setVpModalNotes("");
                            setIsVpModalOpen(true);
                          }}
                          className="text-xs h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 shadow-sm"
                        >
                          <CheckCircle2 className="w-4 h-4 mr-1.5" />
                          Approve as VP (Final Award)
                        </Button>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/30 text-xs font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        Locked · Awaiting VP Sign-off (Roberto De Castro)
                      </span>
                    )
                  )}

                  {selectedProject.status === "awarded_conditional" && (
                    isVpUser ? (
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
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-xs font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        Locked · Conditional Award (Pending VP Finalization)
                      </span>
                    )
                  )}

                  {selectedProject.status === "rejected" && (
                    isVpUser ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-xs font-semibold">
                        <Clock className="w-3.5 h-3.5" />
                        Returned to Buyer · Awaiting revised allocation
                      </span>
                    ) : (
                      <>
                        {totalAssignedWtgs >= selectedProject.wtgCount && totalAssignedWtgs > 0 && (
                          <Button
                            size="sm"
                            disabled={isSubmitting}
                            onClick={handleSubmitForVpApproval}
                            className="text-xs h-9 bg-violet-600 hover:bg-violet-700 text-white font-semibold px-4 shadow-sm"
                          >
                            <ShieldCheck className="w-4 h-4 mr-1.5" />
                            Re-submit Award for VP Approval
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isSubmitting}
                          onClick={() => {
                            setReopenReason(`Reopening to address VP feedback: ${selectedProject.rejectionReason || selectedProject.executiveNotes || "Initiating supplier renegotiation."}`);
                            setIsReopenModalOpen(true);
                          }}
                          className="text-xs h-9 font-semibold px-4"
                        >
                          Reopen for Re-negotiation
                        </Button>
                      </>
                    )
                  )}

                  {(selectedProject.status === "awarded" ||
                    selectedProject.status === "approved" ||
                    selectedProject.status === "awarded_conditional") && (
                    <div className="flex flex-wrap items-center gap-2">
                      {(selectedProject.status === "awarded" || selectedProject.status === "approved") && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-semibold">
                          <Lock className="w-3.5 h-3.5" />
                          Locked · Final VP Award Approved
                        </span>
                      )}

                      {selectedProject.supplierNotificationStatus === "sent" && selectedProject.supplierNotifiedAt ? (
                        <span
                          title={`Notified: ${selectedProject.supplierNotifiedEmails || "Awarded supplier"}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-xs font-medium"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Supplier Notified · {selectedProject.supplierNotifiedAt.slice(0, 10)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-xs font-medium">
                          <Mail className="w-3.5 h-3.5" />
                          Supplier Email Pending
                        </span>
                      )}

                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={handleOpenAwardNotifyModal}
                        className="text-xs h-9 font-semibold px-3.5 border-[#0D3A6B]/40 text-[#0D3A6B] dark:text-blue-300 hover:bg-[#0D3A6B]/10"
                      >
                        <Send className="w-3.5 h-3.5 mr-1.5" />
                        {selectedProject.supplierNotificationStatus === "sent"
                          ? "Resend / Preview Award Email"
                          : "Notify Awarded Supplier"}
                      </Button>
                    </div>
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

      {/* VP APPROVAL / REJECTION DIALOG */}
      <Dialog open={isVpModalOpen} onOpenChange={setIsVpModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              {vpModalAction === "vp_approve" ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>VP Final Approval — {selectedProject?.projectName}</span>
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 text-rose-600" />
                  <span>VP Rejection / Revision — {selectedProject?.projectName}</span>
                </>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {vpModalAction === "vp_approve"
                ? `Signing as ${currentUser?.name} (${currentUser?.roleTitle}). Awarding proposal prepared by ${selectedProject?.awardedByName || "Lead Buyer"}.`
                : `Returning project to ${selectedProject?.awardedByName || "Lead Buyer"} for renegotiation or revision.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            {selectedProject && (
              <div className="rounded-lg border border-border bg-muted/30 p-3 grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] uppercase text-muted-foreground font-semibold block">Recommended Supplier</span>
                  <span className="font-bold text-foreground">{selectedProject.recommendedManufacturer}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase text-muted-foreground font-semibold block">Total Project Cost</span>
                  <span className="font-mono font-bold text-primary">
                    € {selectedProject.totalProjectCost.toLocaleString("en-US")}
                  </span>
                </div>
              </div>
            )}

            {vpModalAction === "vp_approve" && (
              <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={vpApproveConditional}
                  onChange={(e) => setVpApproveConditional(e.target.checked)}
                  className="rounded border-border"
                />
                <span>Approve as <strong>Conditional Award</strong> (subject to conditions below)</span>
              </label>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground block">
                {vpModalAction === "vp_approve"
                  ? vpApproveConditional
                    ? "Approval Conditions *"
                    : "VP Executive Comments (optional)"
                  : "Reason for Rejection / Required Changes *"}
              </label>
              <Textarea
                rows={3}
                value={vpModalNotes}
                onChange={(e) => setVpModalNotes(e.target.value)}
                placeholder={
                  vpModalAction === "vp_approve"
                    ? "Enter executive sign-off notes or PO release instructions..."
                    : "Specify commercial gap, budget variance, or required supplier action..."
                }
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setIsVpModalOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={isSubmitting}
              onClick={handleVpDecision}
              className={
                vpModalAction === "vp_approve"
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                  : "bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              }
            >
              {isSubmitting
                ? "Saving..."
                : vpModalAction === "vp_approve"
                  ? "Confirm VP Approval"
                  : "Confirm VP Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AWARD NOTIFICATION PREVIEW & RESEND DIALOG (AWARDED SUPPLIER ONLY — NO REGRET LETTERS) */}
      <Dialog open={isAwardNotifyOpen} onOpenChange={setIsAwardNotifyOpen}>
        <DialogContent className="max-w-xl bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-foreground">
              <Mail className="w-5 h-5 text-[#0D3A6B] dark:text-blue-400" />
              Awarded Supplier Notification Package
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Official award confirmation & PDF summary for <strong>{selectedProject?.projectName}</strong>. Only awarded supplier(s) are notified — no regret letters are sent to non-awarded bidders.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {selectedProject?.supplierNotificationStatus === "sent" && selectedProject.supplierNotifiedAt && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-start justify-between gap-3">
                <div className="space-y-0.5 text-emerald-800 dark:text-emerald-300">
                  <div className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Last sent on {selectedProject.supplierNotifiedAt.replace("T", " ").slice(0, 16)}
                  </div>
                  {selectedProject.supplierNotifiedEmails && (
                    <div className="text-[11px] opacity-90 break-all">
                      Recipients: {selectedProject.supplierNotifiedEmails}
                    </div>
                  )}
                </div>
                {selectedProject.supplierNotificationPreviewUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    asChild
                    className="h-7 text-[11px] shrink-0 border-emerald-500/40"
                  >
                    <a
                      href={selectedProject.supplierNotificationPreviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="w-3 h-3 mr-1" />
                      Preview Email
                    </a>
                  </Button>
                )}
              </div>
            )}

            {awardNotifyLoading ? (
              <div className="py-8 text-center text-muted-foreground text-xs flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin" />
                Building official Award Confirmation PDF...
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Awarded Supplier Package(s)
                  </div>
                  {(awardNotifyPreview?.deliveries || []).length > 0 ? (
                    <div className="space-y-2">
                      {awardNotifyPreview?.deliveries.map((deliv, idx) => (
                        <div
                          key={`${deliv.supplierName}-${idx}`}
                          className="rounded-lg border border-border bg-muted/30 p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground flex items-center gap-2">
                              <span>{deliv.supplierName}</span>
                              <Badge variant="outline" className="text-[10px] font-mono">
                                {deliv.totalWtgAwarded} WTG
                              </Badge>
                              <Badge variant="outline" className="text-[10px] font-mono text-primary">
                                € {Math.round(deliv.totalAwardedEur).toLocaleString("en-US")}
                              </Badge>
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                              {deliv.recipients.length > 0
                                ? `Default contact(s): ${deliv.recipients.join(", ")}`
                                : "No default contact email found on supplier profile — enter email below"}
                            </div>
                          </div>
                          {deliv.pdfBase64 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleDownloadAwardPdf(deliv.pdfBase64!, deliv.pdfFilename)}
                              className="h-8 text-[11px] shrink-0"
                            >
                              <Download className="w-3.5 h-3.5 mr-1.5" />
                              PDF
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300 text-xs">
                      No awarded supplier allocation resolved for this project yet.
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground block">
                    Recipient Email(s) <span className="text-muted-foreground font-normal">(comma-separated)</span>
                  </label>
                  <Input
                    value={awardNotifyEmails}
                    onChange={(e) => setAwardNotifyEmails(e.target.value)}
                    placeholder="supplier.sales@company.com, project.lead@company.com"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground block">
                    Additional Procurement Note <span className="text-muted-foreground font-normal">(optional, included in email & PDF)</span>
                  </label>
                  <Textarea
                    rows={3}
                    value={awardNotifyMessage}
                    onChange={(e) => setAwardNotifyMessage(e.target.value)}
                    placeholder="E.g. Please confirm production slot reservation and kick-off meeting availability..."
                    className="text-xs"
                  />
                </div>
              </>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAwardNotifyOpen(false)}
              disabled={awardNotifySending}
            >
              Close
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={awardNotifyLoading || awardNotifySending || !awardNotifyEmails.trim()}
              onClick={handleSendAwardNotification}
              className="bg-[#0D3A6B] hover:bg-[#0A2E55] text-white font-semibold"
            >
              <Send className="w-3.5 h-3.5 mr-1.5" />
              {awardNotifySending
                ? "Sending..."
                : selectedProject?.supplierNotificationStatus === "sent"
                  ? "Resend Award Notification + PDF"
                  : "Send Award Notification + PDF"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
