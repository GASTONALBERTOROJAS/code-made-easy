import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "es" | "en";

const dict = {
  es: {
    "app.name": "VEGA ERP",
    "app.tagline": "Steel Towers — Nordex",
    "nav.main": "Principal",
    "nav.dashboard": "Panel",
    "nav.projects": "Proyectos",
    "nav.operations": "Operaciones",
    "nav.steel": "Acero & Chapas",
    "nav.internals": "Internos",
    "nav.conversion": "Conversion",
    "nav.awarding": "Awarding",
    "nav.suppliers": "Proveedores",
    "nav.logistics": "Logística",
    "nav.admin": "Administración",
    "nav.users": "Usuarios",
    "nav.settings": "Configuración",
    "topbar.search": "Buscar proyectos, proveedores, RFQs...",
    "topbar.new": "Nuevo proyecto",
    "dash.title": "Panel de control",
    "dash.subtitle": "Vista general de operaciones de Steel Towers",
    "dash.kpi.activeProjects": "Proyectos activos",
    "dash.kpi.openRfqs": "RFQs abiertas",
    "dash.kpi.pendingAward": "Pendientes de awarding",
    "dash.kpi.savings": "Ahorro vs. baseline",
    "dash.pipeline": "Pipeline de proyectos",
    "dash.pipeline.sub": "Estado por fase del flujo de Steel Towers",
    "dash.activity": "Actividad reciente",
    "dash.alerts": "Alertas y desviaciones",
    "dash.upcoming": "Próximos hitos",
    "dash.spend": "Gasto por categoría (M€)",
    "dash.spend.sub": "Distribución acero, internos y logística — últimos 6 meses",
    "phase.analysis": "Análisis",
    "phase.steel": "Acero",
    "phase.internals": "Internos",
    "phase.conversion": "Conversion",
    "phase.awarded": "Awarded",
    "status.onTrack": "En curso",
    "status.atRisk": "En riesgo",
    "status.delayed": "Retrasado",
    "status.approved": "Aprobado",
    "status.pending": "Pendiente",
    "common.viewAll": "Ver todo",
    "common.export": "Exportar",
    "page.placeholder.sub": "Módulo en construcción. Forma parte del flujo Steel Towers.",
    "internals.title": "Internos — Dashboard",
    "internals.subtitle": "BOM, precios y logística de componentes internos",
    "internals.kpi.platforms": "Plataformas",
    "internals.kpi.towers": "Modelos de torre",
    "internals.kpi.commodities": "Commodities",
    "internals.kpi.suppliers": "Proveedores activos",
    "internals.kpi.prices": "Precios vigentes",
    "internals.kpi.coverage": "Cobertura BOM",
    "internals.spendByCategory": "Gasto por categoría de commodity",
    "internals.spendByCategory.sub": "Distribución del coste objetivo por familia",
    "internals.priceMatrix": "Matriz de precios",
    "internals.priceMatrix.sub": "Tower × Commodity × Supplier × Region",
    "internals.logistics": "Costes logísticos por región",
    "internals.logistics.sub": "Flete medio EUR / unidad-vehículo",
    "internals.suppliersByCountry": "Proveedores por país",
    "internals.bomCoverage": "Cobertura BOM por torre",
    "internals.bomCoverage.sub": "Componentes con precio vigente vs. requeridos",
    "internals.recentPrices": "Últimos precios cargados",
    "internals.directToSite": "Directo a obra",
    "internals.warehouse": "A almacén",
  },
  en: {
    /* placeholder, real values below */
  } as Record<string, string>,
  __ext_en: {
    "internals.title": "Internals — Dashboard",
    "internals.subtitle": "BOM, prices and logistics for internal components",
    "internals.kpi.platforms": "Platforms",
    "internals.kpi.towers": "Tower models",
    "internals.kpi.commodities": "Commodities",
    "internals.kpi.suppliers": "Active suppliers",
    "internals.kpi.prices": "Current prices",
    "internals.kpi.coverage": "BOM coverage",
    "internals.spendByCategory": "Spend by commodity category",
    "internals.spendByCategory.sub": "Target cost distribution by family",
    "internals.priceMatrix": "Price matrix",
    "internals.priceMatrix.sub": "Tower × Commodity × Supplier × Region",
    "internals.logistics": "Logistics costs by region",
    "internals.logistics.sub": "Avg. freight EUR / unit-vehicle",
    "internals.suppliersByCountry": "Suppliers by country",
    "internals.bomCoverage": "BOM coverage by tower",
    "internals.bomCoverage.sub": "Components with current price vs. required",
    "internals.recentPrices": "Recently loaded prices",
    "internals.directToSite": "Direct to site",
    "internals.warehouse": "To warehouse",
  },
  en: {
    "app.name": "VEGA ERP",
    "app.tagline": "Steel Towers — Nordex",
    "nav.main": "Main",
    "nav.dashboard": "Dashboard",
    "nav.projects": "Projects",
    "nav.operations": "Operations",
    "nav.steel": "Steel & Plates",
    "nav.internals": "Internals",
    "nav.conversion": "Conversion",
    "nav.awarding": "Awarding",
    "nav.suppliers": "Suppliers",
    "nav.logistics": "Logistics",
    "nav.admin": "Administration",
    "nav.users": "Users",
    "nav.settings": "Settings",
    "topbar.search": "Search projects, suppliers, RFQs...",
    "topbar.new": "New project",
    "dash.title": "Control panel",
    "dash.subtitle": "Steel Towers operations overview",
    "dash.kpi.activeProjects": "Active projects",
    "dash.kpi.openRfqs": "Open RFQs",
    "dash.kpi.pendingAward": "Pending awarding",
    "dash.kpi.savings": "Savings vs. baseline",
    "dash.pipeline": "Project pipeline",
    "dash.pipeline.sub": "Status by Steel Towers flow phase",
    "dash.activity": "Recent activity",
    "dash.alerts": "Alerts & deviations",
    "dash.upcoming": "Upcoming milestones",
    "dash.spend": "Spend by category (M€)",
    "dash.spend.sub": "Steel, internals and logistics distribution — last 6 months",
    "phase.analysis": "Analysis",
    "phase.steel": "Steel",
    "phase.internals": "Internals",
    "phase.conversion": "Conversion",
    "phase.awarded": "Awarded",
    "status.onTrack": "On track",
    "status.atRisk": "At risk",
    "status.delayed": "Delayed",
    "status.approved": "Approved",
    "status.pending": "Pending",
    "common.viewAll": "View all",
    "common.export": "Export",
    "page.placeholder.sub": "Module under construction. Part of the Steel Towers flow.",
  },
} as const;

type Key = keyof (typeof dict)["es"];

const I18nContext = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (k: Key) => string }>({
  lang: "es",
  setLang: () => {},
  t: (k) => k,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("es");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem("vega.lang") as Lang | null;
    if (saved === "es" || saved === "en") setLangState(saved);
  }, []);

  const setLang = (l: Lang) => {
    setLangState(l);
    if (typeof window !== "undefined") window.localStorage.setItem("vega.lang", l);
  };

  const t = (k: Key) => dict[lang][k] ?? k;

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);