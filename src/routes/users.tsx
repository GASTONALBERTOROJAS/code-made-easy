import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Users,
  UserPlus,
  ShieldCheck,
  Search,
  Edit3,
  CheckCircle2,
  XCircle,
  KeyRound,
  LogOut,
  Copy,
  Check,
  Building2,
  Crown,
  Lock,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getAuthStatus,
  listErpUsers,
  revokeUserSessions,
  toggleErpUserActive,
  upsertErpUser,
  type AuthStatusResponse,
  type ErpUserRecord,
} from "@/functions/auth";
import type { RoleId } from "@/lib/role";
import { toast } from "sonner";

export const Route = createFileRoute("/users")({
  component: UsersManagementPage,
  head: () => ({
    meta: [
      { title: "Users & Access — VEGA ERP" },
      { name: "description", content: "Manage Nordex Microsoft Entra ID users, ERP roles, and VP approval authorities." },
    ],
  }),
});

const ROLE_OPTIONS: Array<{ value: RoleId; label: string; defaultDept: string }> = [
  { value: "director", label: "Director / Full Access", defaultDept: "Executive Procurement Board" },
  { value: "awarding", label: "Awarding Board / VP", defaultDept: "Executive Procurement Board" },
  { value: "conversion", label: "Conversion (Tower Mfr)", defaultDept: "Tower Conversion & Fabrication" },
  { value: "steel", label: "Steel & Plates", defaultDept: "Raw Materials Procurement" },
  { value: "flanges", label: "Flanges & Door Frames", defaultDept: "Forgings & Door Frames" },
  { value: "internals", label: "Tower Internals", defaultDept: "Internal Systems & Tower Kits" },
  { value: "financial", label: "Financial Dept", defaultDept: "Financial Controlling & CapEx" },
];

function roleBadgeClass(roleId: RoleId): string {
  switch (roleId) {
    case "director":
      return "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30";
    case "awarding":
      return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "conversion":
      return "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30";
    case "steel":
      return "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30";
    case "flanges":
      return "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30";
    case "internals":
      return "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30";
    case "financial":
      return "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/30";
  }
}

interface UserFormState {
  id?: string;
  name: string;
  email: string;
  roleId: RoleId;
  roleTitle: string;
  department: string;
  isLead: boolean;
  isVp: boolean;
  isAdmin: boolean;
  isActive: boolean;
}

const EMPTY_FORM: UserFormState = {
  name: "",
  email: "",
  roleId: "conversion",
  roleTitle: "Procurement Specialist",
  department: "Tower Conversion & Fabrication",
  isLead: false,
  isVp: false,
  isAdmin: false,
  isActive: true,
};

function UsersManagementPage() {
  const [users, setUsers] = useState<ErpUserRecord[]>([]);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [userRows, status] = await Promise.all([listErpUsers(), getAuthStatus()]);
      setUsers(userRows);
      setAuthStatus(status);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && u.roleId !== roleFilter) return false;
      if (statusFilter === "active" && !u.isActive) return false;
      if (statusFilter === "inactive" && u.isActive) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.roleTitle.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, statusFilter]);

  const stats = useMemo(() => {
    return {
      total: users.length,
      active: users.filter((u) => u.isActive).length,
      linkedEntra: users.filter((u) => Boolean(u.azureOid)).length,
      vpCount: users.filter((u) => u.isVp && u.isActive).length,
      adminCount: users.filter((u) => u.isAdmin && u.isActive).length,
    };
  }, [users]);

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEditModal = (u: ErpUserRecord) => {
    setForm({
      id: u.id,
      name: u.name,
      email: u.email,
      roleId: u.roleId,
      roleTitle: u.roleTitle,
      department: u.department,
      isLead: u.isLead,
      isVp: u.isVp,
      isAdmin: u.isAdmin,
      isActive: u.isActive,
    });
    setIsModalOpen(true);
  };

  const handleSaveUser = async () => {
    setIsSaving(true);
    try {
      const saved = await upsertErpUser({ data: form });
      setUsers((prev) => {
        const exists = prev.some((u) => u.id === saved.id);
        const next = exists ? prev.map((u) => (u.id === saved.id ? saved : u)) : [...prev, saved];
        return next.sort((a, b) => a.name.localeCompare(b.name));
      });
      toast.success(form.id ? `Updated ${saved.name}` : `Authorized ${saved.name} (${saved.email})`);
      setIsModalOpen(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save user.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (u: ErpUserRecord) => {
    try {
      await toggleErpUserActive({ data: { userId: u.id, isActive: !u.isActive } });
      setUsers((prev) => prev.map((row) => (row.id === u.id ? { ...row, isActive: !u.isActive } : row)));
      toast.success(!u.isActive ? `Re-activated ${u.name}` : `Deactivated ${u.name} and revoked active sessions`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update user status.");
    }
  };

  const handleRevokeSessions = async (u: ErpUserRecord) => {
    try {
      await revokeUserSessions({ data: { userId: u.id } });
      toast.success(`All active ERP sessions revoked for ${u.name}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not revoke sessions.");
    }
  };

  const handleCopyRedirectUri = async () => {
    const uri = authStatus?.redirectUri || `${window.location.origin}/auth/callback`;
    try {
      await navigator.clipboard.writeText(uri);
      setCopiedUri(true);
      toast.success("Redirect URI copied to clipboard");
      window.setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      toast.info(uri);
    }
  };

  return (
    <PageShell
      title="Users & Access Control"
      subtitle="Microsoft Entra ID (Azure AD) corporate user directory, ERP role assignments, and VP approval authorities."
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={openCreateModal} className="bg-[#0D3A6B] hover:bg-[#0a2f57] text-white">
            <UserPlus className="w-3.5 h-3.5 mr-1.5" />
            Add Nordex User
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Registered Users
                </div>
                <div className="text-2xl font-bold font-mono mt-1">{stats.total}</div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  {stats.active} active accounts
                </div>
              </div>
              <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Microsoft Entra ID
                </div>
                <div className="text-lg font-bold mt-1">
                  {authStatus?.ssoConfigured ? "Active (SSO)" : "Ready for Azure"}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {stats.linkedEntra}/{stats.total} linked via Azure OID
                </div>
              </div>
              <div
                className={`h-10 w-10 rounded-lg flex items-center justify-center ${
                  authStatus?.ssoConfigured
                    ? "bg-emerald-500/10 text-emerald-600"
                    : "bg-amber-500/10 text-amber-600"
                }`}
              >
                <ShieldCheck className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  VP Sign-Off Authority
                </div>
                <div className="text-2xl font-bold font-mono mt-1">{stats.vpCount}</div>
                <div className="text-[11px] text-muted-foreground">
                  Can approve/reject awards only
                </div>
              </div>
              <div className="h-10 w-10 rounded-lg bg-violet-500/10 text-violet-600 flex items-center justify-center">
                <Crown className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Password Recovery
                </div>
                <div className="text-sm font-bold mt-1">Microsoft SSPR</div>
                <a
                  href={authStatus?.passwordResetUrl || "https://passwordreset.microsoftonline.com/"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-primary hover:underline inline-flex items-center gap-1 mt-0.5"
                >
                  Open reset portal <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="h-10 w-10 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Azure Entra ID Configuration Info Banner */}
        <Card className="border-primary/20 bg-primary/[0.02]">
          <CardHeader className="py-3.5 px-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-primary" />
                <CardTitle className="text-sm font-bold">
                  Azure Microsoft Entra ID (App Registration) Checklist
                </CardTitle>
              </div>
              <Badge
                variant="outline"
                className={
                  authStatus?.ssoConfigured
                    ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30"
                    : "bg-amber-500/10 text-amber-800 border-amber-500/30"
                }
              >
                {authStatus?.ssoConfigured ? "Connected to Entra ID" : "Waiting for Azure Env Variables"}
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Users sign in with their corporate Nordex Microsoft 365 credentials. Only emails listed as <strong>Active</strong> below are granted access to VEGA ERP.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5 pb-4 pt-0">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-border bg-card p-3 space-y-1.5">
                <div className="font-semibold text-[11px] uppercase tracking-wider text-muted-foreground">
                  1. Azure Portal Redirect URI (Web Platform)
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-[11px] font-mono bg-muted px-2 py-1 rounded truncate">
                    {authStatus?.redirectUri || "https://<your-azure-domain>/auth/callback"}
                  </code>
                  <Button variant="outline" size="sm" className="h-7 px-2" onClick={handleCopyRedirectUri}>
                    {copiedUri ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </Button>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Delegated API permissions: <code className="font-mono">openid</code>,{" "}
                  <code className="font-mono">profile</code>, <code className="font-mono">email</code>,{" "}
                  <code className="font-mono">User.Read</code>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-card p-3 space-y-1.5">
                <div className="font-semibold text-[11px] uppercase tracking-wider text-muted-foreground">
                  2. Azure App Service Environment Variables
                </div>
                <div className="font-mono text-[11px] text-foreground space-y-0.5">
                  <div>AZURE_AD_TENANT_ID=&lt;nordex-tenant-guid&gt;</div>
                  <div>AZURE_AD_CLIENT_ID=&lt;app-client-id&gt;</div>
                  <div>AZURE_AD_CLIENT_SECRET=&lt;client-secret&gt;</div>
                  <div>AZURE_AD_ALLOWED_DOMAINS=nordex-online.com</div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Directory Table */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold">Authorized ERP Users ({filteredUsers.length})</CardTitle>
                <CardDescription className="text-xs">
                  Map each corporate Microsoft email to its workspace role, VP sign-off privilege, and admin access.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name or email..."
                    className="h-8 pl-8 w-[220px] text-xs"
                  />
                </div>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="h-8 rounded-md border border-border bg-background px-2.5 text-xs"
                >
                  <option value="all">All Roles</option>
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
                  className="h-8 rounded-md border border-border bg-background px-2.5 text-xs"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active Only</option>
                  <option value="inactive">Deactivated</option>
                </select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-[11px]">
                    <TableHead>User</TableHead>
                    <TableHead>Corporate Email</TableHead>
                    <TableHead>Role &amp; Department</TableHead>
                    <TableHead>Governance Flags</TableHead>
                    <TableHead>Entra ID / Last Login</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs">
                  {filteredUsers.map((u) => (
                    <TableRow key={u.id} className={!u.isActive ? "opacity-60 bg-muted/20" : undefined}>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-full bg-primary/10 text-primary font-bold text-[11px] flex items-center justify-center shrink-0">
                            {u.initials}
                          </div>
                          <div>
                            <div className="font-semibold text-foreground">{u.name}</div>
                            <div className="text-[11px] text-muted-foreground">{u.roleTitle}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-[11.5px]">{u.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-[10px] uppercase ${roleBadgeClass(u.roleId)}`}>
                          {u.roleId}
                        </Badge>
                        <div className="text-[11px] text-muted-foreground mt-0.5">{u.department}</div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {u.isVp && (
                            <Badge className="bg-violet-600 text-white text-[10px] px-1.5 py-0">
                              <Crown className="w-2.5 h-2.5 mr-1" />
                              VP Approver
                            </Badge>
                          )}
                          {u.isAdmin && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary/40 text-primary">
                              <Lock className="w-2.5 h-2.5 mr-1" />
                              Admin
                            </Badge>
                          )}
                          {u.isLead && (
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                              Team Lead
                            </Badge>
                          )}
                          {!u.isVp && !u.isAdmin && !u.isLead && (
                            <span className="text-[11px] text-muted-foreground">Standard Buyer</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {u.azureOid ? (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Linked to Entra ID
                          </div>
                        ) : (
                          <div className="text-[11px] text-muted-foreground">Pending 1st SSO sign-in</div>
                        )}
                        <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                          {u.lastLoginAt ? u.lastLoginAt.substring(0, 16).replace("T", " ") : "Never signed in"}
                        </div>
                      </TableCell>
                      <TableCell>
                        {u.isActive ? (
                          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 border-emerald-500/30 text-[10px]">
                            Active
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="bg-rose-500/10 text-rose-700 border-rose-500/30 text-[10px]">
                            Inactive
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => openEditModal(u)}>
                            <Edit3 className="w-3.5 h-3.5 mr-1" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                            title="Revoke all active sessions"
                            onClick={() => void handleRevokeSessions(u)}
                          >
                            <LogOut className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className={`h-7 px-2 text-xs ${
                              u.isActive ? "text-rose-600 hover:text-rose-700" : "text-emerald-600 hover:text-emerald-700"
                            }`}
                            onClick={() => void handleToggleActive(u)}
                          >
                            {u.isActive ? (
                              <>
                                <XCircle className="w-3.5 h-3.5 mr-1" />
                                Disable
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                Enable
                              </>
                            )}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!loading && filteredUsers.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                        No users match the current filter.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Add / Edit User Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-lg bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-primary" />
              {form.id ? "Edit Authorized Nordex User" : "Authorize New Nordex User"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Enter the user&apos;s exact corporate Microsoft 365 email. When they click &ldquo;Sign in with Microsoft&rdquo;, Entra ID will match this email and grant the assigned role.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Full Name *</label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Maria Garcia"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Corporate Email *</label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="mgarcia@nordex-online.com"
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-foreground">ERP Workspace Role *</label>
                <select
                  value={form.roleId}
                  onChange={(e) => {
                    const nextRole = e.target.value as RoleId;
                    const roleMeta = ROLE_OPTIONS.find((r) => r.value === nextRole);
                    setForm((f) => ({
                      ...f,
                      roleId: nextRole,
                      department: roleMeta?.defaultDept || f.department,
                    }));
                  }}
                  className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Job Title *</label>
                <Input
                  value={form.roleTitle}
                  onChange={(e) => setForm((f) => ({ ...f, roleTitle: e.target.value }))}
                  placeholder="e.g. Senior Tower Buyer"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-foreground">Department *</label>
              <Input
                value={form.department}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                placeholder="e.g. Tower Conversion & Fabrication"
                className="h-8 text-xs"
              />
            </div>

            <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
              <div className="font-semibold text-[11px] uppercase tracking-wider text-muted-foreground">
                Governance &amp; Segregation of Duties Permissions
              </div>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isVp}
                  onChange={(e) => setForm((f) => ({ ...f, isVp: e.target.checked }))}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-foreground">Vice President Approver (VP)</strong> — Can approve or reject
                  submitted awards. Cannot select or modify Tower Manufacturer allocations.
                </span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isAdmin}
                  onChange={(e) => setForm((f) => ({ ...f, isAdmin: e.target.checked }))}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-foreground">ERP Administrator</strong> — Can manage users, roles, and revoke
                  sessions in Users &amp; Access.
                </span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isLead}
                  onChange={(e) => setForm((f) => ({ ...f, isLead: e.target.checked }))}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-foreground">Department Lead</strong>
                </span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-foreground">Active Account</strong> — Uncheck to block sign-in immediately
                  while keeping audit logs intact.
                </span>
              </label>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="ghost" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={isSaving || !form.name.trim() || !form.email.trim()}
              onClick={() => void handleSaveUser()}
              className="bg-[#0D3A6B] hover:bg-[#0a2f57] text-white"
            >
              {isSaving ? "Saving..." : form.id ? "Save Changes" : "Create & Authorize User"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
