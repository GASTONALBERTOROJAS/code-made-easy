import { Search, ArrowLeftRight, LogOut, LogIn, ShieldCheck } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { useRole } from "@/lib/role";
import { Link, useNavigate } from "@tanstack/react-router";
import { NotificationBell } from "@/components/notifications/notification-bell";

export function Topbar() {
  const { t } = useI18n();
  const { def, setRole, currentUser, authUser, ssoConfigured, signOut } = useRole();
  const navigate = useNavigate();

  return (
    <header className="flex h-14 items-center gap-3 border-b border-border bg-card px-4">
      <SidebarTrigger className="-ml-1 text-muted-foreground hover:text-foreground" />
      <div className="hidden md:flex items-center gap-2 text-[12px] text-muted-foreground">
        <span className="text-foreground font-medium">Steel Towers</span>
        <span className="opacity-40">/</span>
        <span>{def ? t(`role.${def.id}.title` as never) : t("nav.dashboard")}</span>
      </div>

      {def && !ssoConfigured && (
        <button
          onClick={() => { setRole(null); void navigate({ to: "/" }); }}
          className="ml-2 inline-flex items-center gap-1.5 h-8 rounded-md border border-border bg-background px-2.5 text-[12px] text-foreground hover:bg-muted"
          title={t("topbar.changeRole")}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: def.accent }}
          />
          <span className="font-medium">{t(`role.${def.id}.title` as never)}</span>
          <ArrowLeftRight className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.75} />
        </button>
      )}

      <div className="ml-auto flex items-center gap-2">
        <div className="relative hidden lg:block">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("topbar.search")}
            className="h-9 w-[240px] rounded-md border-border bg-background pl-9 text-[13px] focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary"
          />
        </div>

        <NotificationBell />

        {/* Authenticated Identity Pill */}
        <div
          className="hidden sm:flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-md border border-border bg-muted/30"
          title={authUser ? `${authUser.email} · Authenticated via ${ssoConfigured ? "Microsoft Entra ID" : "Session"}` : currentUser.roleTitle}
        >
          <div className="h-6 w-6 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
            {currentUser.initials}
          </div>
          <div className="leading-tight">
            <div className="text-[11.5px] font-semibold text-foreground flex items-center gap-1">
              <span>{currentUser.name}</span>
              {authUser && <ShieldCheck className="w-3 h-3 text-emerald-600" />}
            </div>
            <div className="text-[10px] text-muted-foreground truncate max-w-[160px]">
              {authUser?.email || currentUser.roleTitle}
            </div>
          </div>
        </div>

        {authUser ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void signOut()}
            className="h-8 px-2.5 text-xs text-muted-foreground hover:text-destructive"
            title="Sign out"
          >
            <LogOut className="w-3.5 h-3.5 sm:mr-1" />
            <span className="hidden sm:inline">Sign Out</span>
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            asChild
            className="h-8 px-2.5 text-xs"
            title="Sign in with Microsoft Entra ID"
          >
            <Link to="/login">
              <LogIn className="w-3.5 h-3.5 sm:mr-1" />
              <span className="hidden sm:inline">SSO Login</span>
            </Link>
          </Button>
        )}
      </div>
    </header>
  );
}