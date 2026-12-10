import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getAuthStatus, logoutSession, type AuthenticatedUser } from "@/functions/auth";

export type RoleId =
  | "director"
  | "steel"
  | "internals"
  | "conversion"
  | "awarding"
  | "financial"
  | "flanges";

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
    routes: ["/dashboard", "/projects", "/towers", "/steel", "/flanges", "/internals", "/conversion", "/awarding", "/financial"],
    defaultRoute: "/dashboard",
    accent: "var(--color-primary)",
  },
  { id: "steel",      routes: ["/dashboard", "/projects", "/towers", "/steel", "/awarding"],      defaultRoute: "/steel",      accent: "var(--color-chart-1)" },
  { id: "flanges",    routes: ["/dashboard", "/projects", "/towers", "/flanges", "/awarding"],    defaultRoute: "/flanges",    accent: "var(--color-chart-4)" },
  { id: "internals",  routes: ["/dashboard", "/projects", "/towers", "/internals", "/awarding"],  defaultRoute: "/internals",  accent: "var(--color-chart-5)" },
  { id: "conversion", routes: ["/dashboard", "/projects", "/towers", "/conversion", "/awarding"], defaultRoute: "/conversion", accent: "var(--color-warning)" },
  { id: "awarding",   routes: ["/dashboard", "/projects", "/towers", "/awarding"],                defaultRoute: "/awarding",   accent: "var(--color-success)" },
  { id: "financial",  routes: ["/dashboard", "/projects", "/towers", "/financial", "/awarding"],  defaultRoute: "/financial",  accent: "var(--color-chart-3)" },
];

export function isPathAllowedForUser(
  pathname: string,
  def: RoleDef | null,
  user: UserProfile | null,
  ssoConfigured: boolean
): boolean {
  if (!def) return false;
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  if (cleanPath === "/users") {
    return Boolean(user?.isAdmin);
  }
  if (cleanPath === "/settings") {
    return Boolean(user?.isAdmin);
  }
  if (cleanPath === "/role-switch") {
    return !ssoConfigured;
  }
  return def.routes.some(
    (allowed) => cleanPath === allowed || cleanPath.startsWith(`${allowed}/`)
  );
}

export interface UserProfile {
  id: string;
  name: string;
  email?: string;
  roleId: RoleId;
  roleTitle: string;
  initials: string;
  department: string;
  isLead?: boolean;
  isVp?: boolean;
  isAdmin?: boolean;
}

export const REAL_USERS: UserProfile[] = [
  // 1. Conversion Team
  {
    id: "oriol-arana",
    name: "Oriol Arana",
    email: "oarana@nordex-online.com",
    roleId: "conversion",
    roleTitle: "Tower Conversion Lead",
    initials: "OA",
    department: "Tower Conversion & Fabrication",
    isLead: true,
    isAdmin: true,
  },
  {
    id: "alisherov-mahmudjon",
    name: "Alisherov Mahmudjon",
    roleId: "conversion",
    roleTitle: "Conversion Sourcing Specialist",
    initials: "AM",
    department: "Tower Conversion & Fabrication",
  },
  {
    id: "khor-ai-ling",
    name: "Khor Ai Ling",
    roleId: "conversion",
    roleTitle: "Tower Conversion Procurement Specialist",
    initials: "KL",
    department: "Tower Conversion & Fabrication",
  },
  {
    id: "torunergil-kuscan-betuel",
    name: "Torunergil Kuscan Betuel",
    roleId: "conversion",
    roleTitle: "Tower Conversion Commodity Manager",
    initials: "TB",
    department: "Tower Conversion & Fabrication",
  },
  {
    id: "kim-yeha",
    name: "Kim Yeha",
    roleId: "conversion",
    roleTitle: "Tower Conversion Procurement Engineer",
    initials: "KY",
    department: "Tower Conversion & Fabrication",
  },

  // 2. Steel & Plates Team
  {
    id: "pasquin-rosillo-pablo",
    name: "Pasquin Rosillo Pablo",
    roleId: "steel",
    roleTitle: "Global Commodity Lead, Steel Plates",
    initials: "PP",
    department: "Raw Materials Procurement",
    isLead: true,
  },

  // 3. Flanges & Door Frames Team
  {
    id: "zhao-yaru",
    name: "Zhao Yaru",
    roleId: "flanges",
    roleTitle: "Flanges & Door Frames Lead",
    initials: "ZY",
    department: "Forgings & Door Frames",
    isLead: true,
  },
  {
    id: "zhang-xueting",
    name: "Zhang Xueting",
    roleId: "flanges",
    roleTitle: "Flanges Sourcing Specialist",
    initials: "ZX",
    department: "Forgings & Door Frames",
  },

  // 4. Internals Team
  {
    id: "jonas-woehl",
    name: "Jonas Woehl",
    roleId: "internals",
    roleTitle: "Tower Internals Lead",
    initials: "JW",
    department: "Internal Systems & Tower Kits",
    isLead: true,
  },
  {
    id: "ogunleye-azeez",
    name: "Ogunleye Azeez",
    roleId: "internals",
    roleTitle: "Internals Procurement Specialist",
    initials: "OA",
    department: "Internal Systems & Tower Kits",
  },
  {
    id: "qian-xun",
    name: "Qian Xun",
    roleId: "internals",
    roleTitle: "Internals Technical Buyer",
    initials: "QX",
    department: "Internal Systems & Tower Kits",
  },
  {
    id: "petersen-henning",
    name: "Petersen Henning",
    roleId: "internals",
    roleTitle: "Internals Sourcing Manager",
    initials: "HP",
    department: "Internal Systems & Tower Kits",
  },
  {
    id: "a-raveendran",
    name: "A. Raveendran",
    email: "araveendran@nordex-online.com",
    roleId: "internals",
    roleTitle: "Internals Procurement Specialist",
    initials: "AR",
    department: "Internal Systems & Tower Kits",
  },

  // 5. Financial Department & CBAM
  {
    id: "senosiain-rodriguez-beatriz",
    name: "Senosiain Rodriguez Beatriz",
    email: "bsenosiain@nordex-online.com",
    roleId: "financial",
    roleTitle: "Head of Project Finance & CapEx",
    initials: "BS",
    department: "Financial Controlling & CapEx",
    isLead: true,
  },
  {
    id: "r-yap-cotas",
    name: "R. Yap Cotas",
    email: "ryapcotas@nordex-online.com",
    roleId: "financial",
    roleTitle: "CBAM Analyst",
    initials: "RY",
    department: "Financial Controlling & CBAM",
  },
  {
    id: "m-ansoain",
    name: "M. Ansoain",
    email: "mansoain@nordex-online.com",
    roleId: "financial",
    roleTitle: "CBAM Analyst",
    initials: "MA",
    department: "Financial Controlling & CBAM",
  },

  // 6. VP / Executive Awarding Committee, Director & Project Management
  {
    id: "roberto-de-castro-awarding",
    name: "Roberto De Castro",
    email: "rdecastro@nordex-online.com",
    roleId: "awarding",
    roleTitle: "Vice President, Steel Towers",
    initials: "RC",
    department: "Executive Procurement Board",
    isLead: true,
    isVp: true,
    isAdmin: true,
  },
  {
    id: "roberto-de-castro-director",
    name: "Roberto De Castro",
    email: "rdecastro@nordex-online.com",
    roleId: "director",
    roleTitle: "Vice President, Steel Towers",
    initials: "RC",
    department: "Executive Procurement Board",
    isLead: true,
    isVp: true,
    isAdmin: true,
  },
  {
    id: "vishnu-sunderdas",
    name: "Vishnu Sunderdas",
    email: "vsunderdas@nordex-online.com",
    roleId: "director",
    roleTitle: "Project Manager",
    initials: "VS",
    department: "Tower Project Management",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
];

export const DEFAULT_USER: UserProfile = REAL_USERS[0]; // Oriol Arana by default

export const getUsersByRole = (role: RoleId | null): UserProfile[] => {
  if (!role) return REAL_USERS;
  return REAL_USERS.filter((u) => u.roleId === role);
};

export const getDefaultUserForRole = (role: RoleId | null): UserProfile => {
  if (!role) return DEFAULT_USER;
  const match = REAL_USERS.find((u) => u.roleId === role && u.isLead) || REAL_USERS.find((u) => u.roleId === role);
  return match || DEFAULT_USER;
};

const Ctx = createContext<{
  role: RoleId | null;
  setRole: (r: RoleId | null) => void;
  def: RoleDef | null;
  currentUser: UserProfile;
  setCurrentUser: (u: UserProfile) => void;
  teamMembers: UserProfile[];
  allUsers: UserProfile[];
  authUser: AuthenticatedUser | null;
  authMode: "entra_id" | "local_dev";
  ssoConfigured: boolean;
  authLoading: boolean;
  refreshAuth: () => Promise<AuthenticatedUser | null>;
  signOut: () => Promise<void>;
}>({
  role: null,
  setRole: () => {},
  def: null,
  currentUser: DEFAULT_USER,
  setCurrentUser: () => {},
  teamMembers: [DEFAULT_USER],
  allUsers: REAL_USERS,
  authUser: null,
  authMode: "local_dev",
  ssoConfigured: false,
  authLoading: true,
  refreshAuth: async () => null,
  signOut: async () => {},
});

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<RoleId | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthenticatedUser | null>(null);
  const [ssoConfigured, setSsoConfigured] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<"entra_id" | "local_dev">("local_dev");
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  const refreshAuth = useCallback(async (): Promise<AuthenticatedUser | null> => {
    try {
      const status = await getAuthStatus();
      setSsoConfigured(status.ssoConfigured);
      setAuthMode(status.authMode);
      setAuthUser(status.user);
      if (status.user) {
        setRoleState(status.user.roleId);
        setSelectedUserId(status.user.id);
      } else if (status.ssoConfigured) {
        setRoleState(null);
        setSelectedUserId(null);
      }
      return status.user;
    } catch {
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedRole = window.localStorage.getItem("vega.role") as RoleId | null;
    const savedUserId = window.localStorage.getItem("vega.userId");
    if (savedRole && ROLES.some((r) => r.id === savedRole)) {
      setRoleState(savedRole);
    }
    if (savedUserId && REAL_USERS.some((u) => u.id === savedUserId)) {
      setSelectedUserId(savedUserId);
    }
    void refreshAuth();
  }, [refreshAuth]);

  const setRole = useCallback(
    (r: RoleId | null) => {
      if (ssoConfigured) return; // Locked to verified Entra ID user in production
      setRoleState(r);
      if (typeof window === "undefined") return;
      if (r) {
        window.localStorage.setItem("vega.role", r);
        const defaultUser = getDefaultUserForRole(r);
        setSelectedUserId(defaultUser.id);
        window.localStorage.setItem("vega.userId", defaultUser.id);
      } else {
        window.localStorage.removeItem("vega.role");
        window.localStorage.removeItem("vega.userId");
        setSelectedUserId(null);
      }
    },
    [ssoConfigured]
  );

  const setCurrentUser = useCallback(
    (u: UserProfile) => {
      if (ssoConfigured) return; // Locked to verified Entra ID user in production
      setSelectedUserId(u.id);
      if (typeof window !== "undefined") {
        window.localStorage.setItem("vega.userId", u.id);
      }
    },
    [ssoConfigured]
  );

  const signOut = useCallback(async () => {
    try {
      const res = await logoutSession();
      setAuthUser(null);
      setRoleState(null);
      setSelectedUserId(null);
      if (typeof window !== "undefined") {
        window.localStorage.removeItem("vega.role");
        window.localStorage.removeItem("vega.userId");
        if (res.microsoftLogoutUrl) {
          window.location.href = res.microsoftLogoutUrl;
          return;
        }
        window.location.href = "/login";
      }
    } catch {
      if (typeof window !== "undefined") {
        window.location.href = "/login";
      }
    }
  }, []);

  const effectiveRole: RoleId | null = authUser ? authUser.roleId : role;

  const def = useMemo(() => ROLES.find((r) => r.id === effectiveRole) ?? null, [effectiveRole]);

  const teamMembers = useMemo(() => {
    return getUsersByRole(effectiveRole);
  }, [effectiveRole]);

  const currentUser = useMemo<UserProfile>(() => {
    if (authUser) {
      return {
        id: authUser.id,
        name: authUser.name,
        email: authUser.email,
        roleId: authUser.roleId,
        roleTitle: authUser.roleTitle,
        initials: authUser.initials,
        department: authUser.department,
        isLead: authUser.isLead,
        isVp: authUser.isVp,
        isAdmin: authUser.isAdmin,
      };
    }
    if (selectedUserId) {
      const found = REAL_USERS.find((u) => u.id === selectedUserId);
      if (found && (!effectiveRole || found.roleId === effectiveRole)) return found;
    }
    return getDefaultUserForRole(effectiveRole);
  }, [authUser, selectedUserId, effectiveRole]);

  return (
    <Ctx.Provider
      value={{
        role: effectiveRole,
        setRole,
        def,
        currentUser,
        setCurrentUser,
        teamMembers,
        allUsers: REAL_USERS,
        authUser,
        authMode,
        ssoConfigured,
        authLoading,
        refreshAuth,
        signOut,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export const useRole = () => useContext(Ctx);
