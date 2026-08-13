import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Factory, Wrench, GitMerge, Trophy, Truck, Users, FolderKanban, UserCog, Wind, ArrowRight, ShieldCheck, Coins, DoorClosed,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useRole, type RoleId, ROLES } from "@/lib/role";

export const Route = createFileRoute("/")({
  component: RolePicker,
  head: () => ({
    meta: [
      { title: "VEGA ERP — Selecciona tu área" },
      { name: "description", content: "Elige tu área de trabajo para acceder al ERP de Steel Towers." },
    ],
  }),
});

const ICONS: Record<RoleId, typeof Factory> = {
  director: ShieldCheck,
  steel: Factory,
  internals: Wrench,
  conversion: GitMerge,
  awarding: Trophy,
  logistics: Truck,
  suppliers: Users,
  admin: UserCog,
  financial: Coins,
  flanges: Factory,
  doorframes: DoorClosed,
};

function RolePicker() {
  const { t, lang, setLang } = useI18n();
  const { setRole } = useRole();
  const navigate = useNavigate();

  const pick = (id: RoleId) => {
    const def = ROLES.find((r) => r.id === id)!;
    setRole(id);
    navigate({ to: def.defaultRoute });
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-background via-background to-muted/40 flex flex-col">
      {/* top brand bar */}
      <header className="flex items-center justify-between px-6 lg:px-12 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Wind className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold tracking-tight">{t("app.name")}</div>
            <div className="text-[11.5px] text-muted-foreground">{t("app.tagline")}</div>
          </div>
        </div>
        <div className="flex h-9 items-center rounded-md border border-border bg-card p-0.5 text-[12px] font-medium">
          <button onClick={() => setLang("es")} className={`px-2.5 h-8 rounded transition-colors ${lang === "es" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>ES</button>
          <button onClick={() => setLang("en")} className={`px-2.5 h-8 rounded transition-colors ${lang === "en" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>EN</button>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 lg:px-12 py-10">
        <div className="max-w-[1180px] w-full">
          <div className="text-center mb-10">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-primary bg-primary-tint px-3 py-1 rounded-full">
              {t("landing.kicker")}
            </span>
            <h1 className="mt-4 text-[34px] lg:text-[42px] font-semibold tracking-tight leading-tight">
              {t("landing.title")}
            </h1>
            <p className="mt-3 text-[14.5px] text-muted-foreground max-w-[640px] mx-auto">
              {t("landing.subtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ROLES.map((r) => {
              const Icon = ICONS[r.id];
              return (
                <button
                  key={r.id}
                  onClick={() => pick(r.id)}
                  className="group text-left rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] hover:border-primary/40 hover:-translate-y-0.5 transition-all"
                >
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-lg mb-4"
                    style={{ background: `color-mix(in oklab, ${r.accent} 14%, transparent)`, color: r.accent }}
                  >
                    <Icon className="h-[22px] w-[22px]" strokeWidth={1.75} />
                  </div>
                  <div className="text-[15px] font-semibold text-foreground">
                    {t(`role.${r.id}.title` as never)}
                  </div>
                  <p className="mt-1 text-[12.5px] text-muted-foreground leading-relaxed line-clamp-3">
                    {t(`role.${r.id}.desc` as never)}
                  </p>
                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-[11px] text-muted-foreground font-mono">
                      {r.routes.length} {t("landing.modules")}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                      {t("landing.enter")} <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <p className="mt-10 text-center text-[11.5px] text-muted-foreground">
            {t("landing.footer")}
          </p>
        </div>
      </main>
    </div>
  );
}
