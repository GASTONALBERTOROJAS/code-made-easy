import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Topbar } from "@/components/topbar";
import { I18nProvider } from "@/lib/i18n";
import { RoleProvider, useRole, isPathAllowedForUser } from "@/lib/role";
import { useRouterState, Navigate } from "@tanstack/react-router";
import { NotificationsProvider } from "@/lib/hooks/use-notifications";
import { Toaster } from "sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold">404</h1>
        <p className="mt-4 text-muted-foreground">Page not found</p>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
        <button
          onClick={() => { router.invalidate(); reset(); }}
          className="mt-6 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "VEGA ERP — Steel Towers" },
      { name: "description", content: "Nordex Steel Towers procurement & operations ERP." },
      { property: "og:title", content: "VEGA ERP — Steel Towers" },
      { name: "twitter:title", content: "VEGA ERP — Steel Towers" },
      { property: "og:description", content: "Nordex Steel Towers procurement & operations ERP." },
      { name: "twitter:description", content: "Nordex Steel Towers procurement & operations ERP." },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&family=JetBrains+Mono:wght@400;500&display=swap",
      },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><HeadContent /></head>
      <body>{children}<Scripts /></body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <RoleProvider>
          <NotificationsProvider>
            <AppChrome />
            <Toaster position="bottom-right" richColors />
          </NotificationsProvider>
        </RoleProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}

function AppChrome() {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const { role, def, currentUser, authUser, ssoConfigured, authLoading } = useRole();

  // Public auth routes (Entra ID login & OAuth callback): no sidebar/topbar
  if (path === "/login" || path.startsWith("/auth/")) {
    return (
      <main className="min-h-screen w-full bg-background">
        <Outlet />
      </main>
    );
  }

  // Public Portal routes (suppliers): no sidebar/topbar, no role required
  if (path.startsWith("/portal")) {
    return (
      <main className="min-h-screen w-full bg-background">
        <Outlet />
      </main>
    );
  }

  // When Microsoft Entra ID SSO is enabled on Azure, enforce verified server session on all ERP routes
  if (ssoConfigured) {
    if (authLoading) {
      return (
        <main className="min-h-screen w-full bg-background flex items-center justify-center text-xs text-muted-foreground">
          Verifying Nordex Microsoft Entra ID session...
        </main>
      );
    }
    if (!authUser) {
      return <Navigate to="/login" />;
    }
  }

  // Landing (role picker in local dev): no sidebar/topbar
  if (path === "/") {
    return (
      <main className="min-h-screen w-full bg-background">
        <Outlet />
      </main>
    );
  }

  if (!role || !def) {
    return <Navigate to={ssoConfigured ? "/login" : "/"} />;
  }

  // Enforce strict per-role module access (blocks direct URL navigation to unauthorized modules)
  if (!isPathAllowedForUser(path, def, currentUser, ssoConfigured)) {
    return <Navigate to={def.defaultRoute} replace />;
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background">
        <AppSidebar />
        <div className="flex flex-1 flex-col min-w-0">
          <Topbar />
          <main className="flex-1 overflow-x-hidden">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
