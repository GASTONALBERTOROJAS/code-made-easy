import { Bell, Plus, Search, ArrowLeftRight } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { useRole } from "@/lib/role";
import { Link, useNavigate } from "@tanstack/react-router";

export function Topbar() {
  const { t, lang, setLang } = useI18n();
  const { def, setRole } = useRole();
  const navigate = useNavigate();
  return (
    <header className="flex h-14 items-center gap-3 border-b border-border bg-card px-4">
      <SidebarTrigger className="-ml-1 text-muted-foreground hover:text-foreground" />
      <div className="hidden md:flex items-center gap-2 text-[12px] text-muted-foreground">
        <span className="text-foreground font-medium">Steel Towers</span>
        <span className="opacity-40">/</span>
        <span>{def ? t(`role.${def.id}.title` as never) : t("nav.dashboard")}</span>
      </div>

      {def && (
        <button
          onClick={() => { setRole(null); navigate({ to: "/" }); }}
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
        <div className="relative hidden sm:block">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("topbar.search")}
            className="h-9 w-[280px] rounded-md border-border bg-background pl-9 text-[13px] focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary"
          />
        </div>

        <div className="flex h-9 items-center rounded-md border border-border bg-background p-0.5 text-[12px] font-medium">
          <button
            onClick={() => setLang("es")}
            className={`px-2.5 h-8 rounded transition-colors ${lang === "es" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            ES
          </button>
          <button
            onClick={() => setLang("en")}
            className={`px-2.5 h-8 rounded transition-colors ${lang === "en" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            EN
          </button>
        </div>

        <Button variant="ghost" size="icon" className="h-9 w-9 relative text-muted-foreground hover:text-foreground">
          <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
          <span className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-warning" />
        </Button>

        <Button className="h-9 gap-1.5 bg-primary text-primary-foreground hover:bg-primary-dark text-[13px] font-medium">
          <Plus className="h-4 w-4" strokeWidth={2} />
          <span className="hidden sm:inline">{t("topbar.new")}</span>
        </Button>
      </div>
    </header>
  );
}