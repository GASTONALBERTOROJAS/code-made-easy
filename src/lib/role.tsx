import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type RoleId =
  | "director"
  | "steel"
  | "internals"
  | "conversion"
  | "awarding"
  | "logistics"
  | "suppliers"
  | "admin"
  | "financial"
  | "flanges"
  | "doorframes";

export type RoleDef = {
  id: RoleId;
  /** routes this role is allowed to see in the sidebar */
  routes: string[];
  /** landing route after role selection */
  defaultRoute: string;
  /** accent color token */
  accent: string;
};

export const ROLES: RoleDef[] = [
  {
    id: "director",
    routes: ["/dashboard", "/projects", "/steel", "/flanges", "/doorframes", "/internals", "/conversion", "/awarding", "/suppliers", "/logistics", "/financial"],
    defaultRoute: "/dashboard",
    accent: "var(--color-primary)",
  },
  { id: "steel",      routes: ["/dashboard", "/steel", "/suppliers", "/projects"],      defaultRoute: "/steel",      accent: "var(--color-chart-1)" },
  { id: "flanges",    routes: ["/dashboard", "/flanges", "/suppliers", "/projects"],    defaultRoute: "/flanges",    accent: "var(--color-chart-4)" },
  { id: "doorframes", routes: ["/dashboard", "/doorframes", "/suppliers", "/projects"], defaultRoute: "/doorframes", accent: "var(--color-chart-2)" },
  { id: "internals",  routes: ["/dashboard", "/internals", "/suppliers", "/projects"],  defaultRoute: "/internals",  accent: "var(--color-chart-5)" },
  { id: "conversion", routes: ["/dashboard", "/conversion", "/projects"],               defaultRoute: "/conversion", accent: "var(--color-warning)" },
  { id: "awarding",   routes: ["/dashboard", "/awarding", "/projects"],                 defaultRoute: "/awarding",   accent: "var(--color-success)" },
  { id: "logistics",  routes: ["/dashboard", "/logistics", "/suppliers", "/projects"],  defaultRoute: "/logistics",  accent: "var(--color-info)" },
  { id: "suppliers",  routes: ["/dashboard", "/suppliers", "/projects"],                defaultRoute: "/suppliers",  accent: "var(--color-chart-2)" },
  { id: "admin",      routes: ["/dashboard", "/users", "/settings"],                    defaultRoute: "/users",      accent: "var(--color-muted-foreground)" },
  { id: "financial",  routes: ["/dashboard", "/financial", "/projects"],                defaultRoute: "/financial",  accent: "var(--color-chart-3)" },
];

const Ctx = createContext<{ role: RoleId | null; setRole: (r: RoleId | null) => void; def: RoleDef | null }>({
  role: null, setRole: () => {}, def: null,
});

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<RoleId | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem("vega.role") as RoleId | null;
    if (saved && ROLES.some((r) => r.id === saved)) setRoleState(saved);
  }, []);

  const setRole = (r: RoleId | null) => {
    setRoleState(r);
    if (typeof window === "undefined") return;
    if (r) window.localStorage.setItem("vega.role", r);
    else window.localStorage.removeItem("vega.role");
  };

  const def = useMemo(() => ROLES.find((r) => r.id === role) ?? null, [role]);

  return <Ctx.Provider value={{ role, setRole, def }}>{children}</Ctx.Provider>;
}

export const useRole = () => useContext(Ctx);
