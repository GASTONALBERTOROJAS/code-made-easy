import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Wind,
  ShieldCheck,
  ExternalLink,
  AlertCircle,
  Loader2,
  KeyRound,
  CheckCircle2,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  devSignInByEmail,
  getAuthStatus,
  listErpUsers,
  startMicrosoftLogin,
  type AuthStatusResponse,
  type ErpUserRecord,
} from "@/functions/auth";
import { useRole } from "@/lib/role";
import { toast } from "sonner";

export const Route = createFileRoute("/login")({
  component: LoginPage,
  head: () => ({
    meta: [
      { title: "Sign In — VEGA ERP (Nordex SSO)" },
      { name: "description", content: "Sign in to VEGA Steel Towers ERP with your Nordex Microsoft Entra ID account." },
    ],
  }),
});

function MicrosoftLogo() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

function LoginPage() {
  const navigate = useNavigate();
  const { refreshAuth } = useRole();
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [devUsers, setDevUsers] = useState<ErpUserRecord[]>([]);
  const [selectedDevEmail, setSelectedDevEmail] = useState("");
  const [isDevSigningIn, setIsDevSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const status = await getAuthStatus();
        if (!active) return;
        setAuthStatus(status);
        if (status.user) {
          await refreshAuth();
          void navigate({ to: "/dashboard" });
          return;
        }
        if (!status.ssoConfigured) {
          const users = await listErpUsers().catch(() => []);
          if (!active) return;
          const activeUsers = users.filter((u) => u.isActive);
          setDevUsers(activeUsers);
          if (activeUsers.length > 0) {
            setSelectedDevEmail(activeUsers[0].email);
          }
        }
      } catch (err: unknown) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : "Could not load authentication status.");
        }
      } finally {
        if (active) setLoadingStatus(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [navigate, refreshAuth]);

  const handleMicrosoftSignIn = async () => {
    setErrorMsg(null);
    setIsRedirecting(true);
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const redirectTo = searchParams.get("redirect") || "/dashboard";
      const { authorizeUrl } = await startMicrosoftLogin({ data: { redirectTo } });
      window.location.href = authorizeUrl;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not start Microsoft sign-in.";
      setErrorMsg(msg);
      toast.error(msg);
      setIsRedirecting(false);
    }
  };

  const handleDevSignIn = async () => {
    if (!selectedDevEmail) return;
    setErrorMsg(null);
    setIsDevSigningIn(true);
    try {
      const { user, redirectTo } = await devSignInByEmail({ data: { email: selectedDevEmail } });
      await refreshAuth();
      toast.success(`Signed in as ${user.name} (${user.roleTitle})`);
      void navigate({ to: redirectTo as "/dashboard" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Dev sign-in failed.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsDevSigningIn(false);
    }
  };

  const ssoConfigured = authStatus?.ssoConfigured ?? false;

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-background via-background to-muted/40 flex flex-col">
      {/* Top Brand Bar */}
      <header className="flex items-center justify-between px-6 lg:px-12 py-5 border-b border-border/50 bg-card/50">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-xs">
            <Wind className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold tracking-tight text-foreground">VEGA ERP</div>
            <div className="text-[11.5px] text-muted-foreground">Nordex Steel Towers Procurement</div>
          </div>
        </div>
        <Badge
          variant="outline"
          className={
            ssoConfigured
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
              : "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30"
          }
        >
          {ssoConfigured ? "Microsoft Entra ID SSO Active" : "Local Dev Mode · Entra ID Ready"}
        </Badge>
      </header>

      {/* Main Centered Login Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <Card className="border-border shadow-md">
            <CardHeader className="space-y-2 pb-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <CardTitle className="text-xl font-bold tracking-tight">
                Corporate Sign In
              </CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Access VEGA ERP using your corporate Nordex Microsoft 365 account (Entra ID Single Sign-On & MFA).
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {errorMsg && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {loadingStatus ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  Checking authentication configuration...
                </div>
              ) : (
                <>
                  {/* Primary Microsoft Entra ID SSO Button */}
                  <Button
                    type="button"
                    size="lg"
                    disabled={!ssoConfigured || isRedirecting}
                    onClick={handleMicrosoftSignIn}
                    className="w-full h-11 font-semibold text-sm bg-[#0D3A6B] hover:bg-[#0a2f57] text-white shadow-sm flex items-center justify-center gap-2.5"
                  >
                    {isRedirecting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <MicrosoftLogo />
                    )}
                    {isRedirecting ? "Redirecting to Microsoft..." : "Sign in with Microsoft (Nordex)"}
                  </Button>

                  {/* Password Recovery via Microsoft Entra ID SSPR */}
                  <div className="pt-1 text-center">
                    <a
                      href={authStatus?.passwordResetUrl || "https://passwordreset.microsoftonline.com/"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Forgot your password? Reset via Microsoft Entra ID
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Password recovery and MFA verification are sent directly to your registered Nordex email by Microsoft.
                    </p>
                  </div>

                  {/* When Entra ID is NOT yet configured on Azure, offer local dev session sign-in */}
                  {!ssoConfigured && (
                    <div className="mt-4 pt-4 border-t border-border space-y-3">
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-3 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
                        <div className="font-semibold flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          Entra ID credentials not configured in this environment
                        </div>
                        <p className="opacity-90">
                          When deployed to Azure, set <code className="font-mono">AZURE_AD_TENANT_ID</code>,{" "}
                          <code className="font-mono">AZURE_AD_CLIENT_ID</code>, and{" "}
                          <code className="font-mono">AZURE_AD_CLIENT_SECRET</code> to activate Microsoft SSO automatically.
                        </p>
                      </div>

                      {devUsers.length > 0 && (
                        <div className="space-y-2">
                          <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                            Local Dev Session Sign-In (Database User)
                          </label>
                          <select
                            value={selectedDevEmail}
                            onChange={(e) => setSelectedDevEmail(e.target.value)}
                            className="w-full h-9 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground"
                          >
                            {devUsers.map((u) => (
                              <option key={u.id} value={u.email}>
                                {u.name} ({u.roleId.toUpperCase()}{u.isVp ? " · VP" : ""}) — {u.email}
                              </option>
                            ))}
                          </select>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={isDevSigningIn || !selectedDevEmail}
                            onClick={handleDevSignIn}
                            className="w-full h-9 text-xs font-semibold"
                          >
                            {isDevSigningIn ? (
                              <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5 mr-1.5" />
                            )}
                            Sign in with Local Dev Session Cookie
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {ssoConfigured && (
                    <div className="pt-3 border-t border-border/60 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Protected by Nordex Azure Entra ID · Role-Based Access Control
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          <p className="text-center text-[11px] text-muted-foreground">
            Need access to VEGA ERP? Ask an ERP Administrator to register your corporate email under{" "}
            <strong>Users &amp; Access</strong>.
          </p>
        </div>
      </main>
    </div>
  );
}
