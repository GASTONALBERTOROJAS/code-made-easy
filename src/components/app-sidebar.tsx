import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  FolderKanban,
  Factory,
  Wrench,
  GitMerge,
  Trophy,
  Users,
  Truck,
  UserCog,
  Settings,
  Wind,
  Coins,
  DoorClosed,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useI18n } from "@/lib/i18n";
import { useRole } from "@/lib/role";

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const { t } = useI18n();
  const { def } = useRole();
  const path = useRouterState({ select: (r) => r.location.pathname });
  const isActive = (p: string) => (p === "/" ? path === "/" : path.startsWith(p));

  const groups = [
    {
      label: t("nav.main"),
      items: [
        { url: "/dashboard", icon: LayoutDashboard, label: t("nav.dashboard") },
        { url: "/projects", icon: FolderKanban, label: t("nav.projects") },
      ],
    },
    {
      label: t("nav.operations"),
      items: [
        { 
          url: "/steel", 
          icon: Factory, 
          label: t("nav.steel"),
          subItems: [
            { url: "/steel", search: {}, label: t("nav.steel.dashboard" as never) },
            { url: "/steel/contracts", search: {}, label: t("nav.steel.contracts" as never) },
            { url: "/steel/projects", search: {}, label: t("nav.steel.projects" as never) },
            { url: "/steel/rules", search: {}, label: t("nav.steel.rules" as never) },
            { url: "/steel/suppliers", search: {}, label: t("nav.steel.suppliers" as never) },
            { url: "/steel/analysis", search: {}, label: t("nav.steel.analysis" as never) }
          ]
        },
        { 
          url: "/flanges", 
          icon: Factory, 
          label: t("nav.flanges" as never),
          subItems: [
            { url: "/flanges", search: {}, label: t("nav.flanges.dashboard" as never) },
            { url: "/flanges/contracts", search: {}, label: t("nav.flanges.contracts" as never) },
            { url: "/flanges/projects", search: {}, label: t("nav.flanges.projects" as never) },
            { url: "/flanges/rules", search: {}, label: t("nav.flanges.rules" as never) },
            { url: "/flanges/suppliers", search: {}, label: t("nav.flanges.suppliers" as never) },
            { url: "/flanges/analysis", search: {}, label: t("nav.flanges.analysis" as never) },
            { url: "/flanges/catalog", search: {}, label: t("nav.flanges.catalog" as never) },
          ]
        },
        { 
          url: "/doorframes", 
          icon: DoorClosed, 
          label: t("nav.doorframes" as never) || "Door Frames",
          subItems: [
            { url: "/doorframes", search: {}, label: t("nav.doorframes.dashboard" as never) || "Dashboard" },
            { url: "/doorframes/contracts", search: {}, label: t("nav.doorframes.contracts" as never) || "Contracts" },
            { url: "/doorframes/projects", search: {}, label: t("nav.doorframes.projects" as never) || "Projects" },
            { url: "/doorframes/rules", search: {}, label: t("nav.doorframes.rules" as never) || "Rules" },
            { url: "/doorframes/suppliers", search: {}, label: t("nav.doorframes.suppliers" as never) || "Suppliers" },
            { url: "/doorframes/analysis", search: {}, label: t("nav.doorframes.analysis" as never) || "Analysis" }
          ]
        },
        { 
          url: "/internals", 
          icon: Wrench, 
          label: t("nav.internals"),
          subItems: [
            { url: "/internals", search: { tab: "overview" }, label: t("nav.internals.dashboard" as never) },
            { url: "/internals", search: { tab: "towers" }, label: t("nav.internals.towers" as never) },
            { url: "/internals/pricelists", label: t("nav.internals.pricelists" as never) || "Price List" },
            { url: "/internals/projects", label: t("nav.internals.projects" as never) },
            { url: "/internals/contracts", label: t("nav.internals.contracts" as never) },
            { url: "/internals/rules", label: t("nav.internals.rules" as never) },
            { url: "/internals/suppliers", label: t("nav.internals.suppliers" as never) }
          ]
        },
        { 
          url: "/conversion", 
          icon: GitMerge, 
          label: t("nav.conversion"),
          subItems: [
            { url: "/conversion", search: { tab: "dashboard" }, label: t("nav.conversion.dashboard" as never) },
            { url: "/conversion/projects", label: t("nav.conversion.projects" as never) },
            { url: "/conversion", search: { tab: "rfqs" }, label: t("nav.conversion.rfqs" as never) },
            { url: "/conversion", search: { tab: "tco" }, label: "TCO Towers" },
            { url: "/conversion", search: { tab: "manufacturers" }, label: t("nav.conversion.manufacturers" as never) },
            { url: "/conversion", search: { tab: "history" }, label: t("nav.conversion.history" as never) },
            { url: "/conversion/rules", label: t("nav.conversion.rules" as never) }
          ]
        },
        { url: "/awarding", icon: Trophy, label: t("nav.awarding") },
        { url: "/logistics", icon: Truck, label: t("nav.logistics") }
      ],
    },
    {
      label: t("nav.admin"),
      items: [
        { url: "/users", icon: Users, label: t("nav.users") },
        { url: "/settings", icon: Settings, label: t("nav.settings") },
        { url: "/role-switch", icon: UserCog, label: "Switch Role" }
      ],
    },
  ];

  const allowed = new Set(def?.routes ?? []);
  // Always allow admin items for admin role; settings is implicitly in admin role routes
  const filteredGroups = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => allowed.has(i.url)) }))
    .filter((g) => g.items.length > 0);

  return (
    <Sidebar collapsible="icon" className="border-r-0">
      <SidebarHeader className="border-b border-sidebar-border px-3 py-4">
        <Link to="/" className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/10 ring-1 ring-white/20">
            <Wind className="h-5 w-5 text-sidebar-foreground" strokeWidth={1.75} />
          </div>
          {!collapsed && (
            <div className="flex flex-col leading-tight">
              <span className="text-[15px] font-semibold tracking-tight text-sidebar-foreground">
                {t("app.name")}
              </span>
              <span className="text-[11px] text-sidebar-foreground/70">{t("app.tagline")}</span>
            </div>
          )}
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-2 py-3">
        {filteredGroups.map((g) => (
          <SidebarGroup key={g.label}>
            {!collapsed && (
              <SidebarGroupLabel className="px-2 text-[11px] font-medium uppercase tracking-wider text-sidebar-foreground/60">
                {g.label}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {g.items.map((item) => {
                  const active = isActive(item.url);
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        className="data-[active=true]:bg-white/15 data-[active=true]:text-sidebar-foreground data-[active=true]:font-medium hover:bg-white/10 text-sidebar-foreground/85"
                      >
                        <Link to={item.url} {...(item.url === '/conversion' ? { search: { tab: 'dashboard' } } : item.url === '/internals' ? { search: { tab: 'overview' } } : {})} className="flex items-center gap-3">
                          <item.icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                          {!collapsed && <span className="text-[13.5px]">{item.label}</span>}
                        </Link>
                      </SidebarMenuButton>
                      
                      {(item as any).subItems && !collapsed && active && (
                        <div className="flex flex-col ml-9 mt-1 gap-1 border-l border-white/10 pl-2">
                          {(item as any).subItems.map((sub: any) => (
                            <Link 
                              key={sub.label} 
                              to={sub.url} 
                              search={sub.search}
                              activeProps={{ className: "text-sidebar-foreground font-medium bg-white/10" }}
                              className="text-[12.5px] text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-white/5 px-2 py-1.5 rounded-md transition-colors"
                            >
                              {sub.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-3">
        {!collapsed ? (
          <div className="flex items-center gap-3 rounded-md bg-white/5 p-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-light text-[12px] font-semibold text-white">
              OA
            </div>
            <div className="flex flex-col leading-tight">
              <span className="text-[12.5px] font-medium text-sidebar-foreground">Oriol A.</span>
              <span className="text-[11px] text-sidebar-foreground/60">Conversion Lead</span>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-primary-light text-[12px] font-semibold text-white">
            OA
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}