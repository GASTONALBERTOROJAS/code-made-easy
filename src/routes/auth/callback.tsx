import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { completeMicrosoftCallback } from "@/functions/auth";
import { useRole } from "@/lib/role";

export const Route = createFileRoute("/auth/callback")({
  component: AuthCallbackPage,
  head: () => ({
    meta: [{ title: "Completing Microsoft Sign-In — VEGA ERP" }],
  }),
});

function AuthCallbackPage() {
  const navigate = useNavigate();
  const { refreshAuth } = useRole();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Verifying Microsoft Entra ID credentials...");
  const processedRef = useRef(false);

  useEffect(() => {
    if (processedRef.current) return;
    processedRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const error = params.get("error");
    const errorDesc = params.get("error_description");
    const code = params.get("code");
    const state = params.get("state");

    if (error) {
      setStatus("error");
      setMessage(errorDesc || `Microsoft sign-in failed (${error}).`);
      return;
    }

    if (!code || !state) {
      setStatus("error");
      setMessage("Missing authorization code or state parameter from Microsoft Entra ID.");
      return;
    }

    (async () => {
      try {
        const res = await completeMicrosoftCallback({ data: { code, state } });
        await refreshAuth();
        setStatus("success");
        setMessage(`Welcome, ${res.user.name}. Redirecting to your workspace...`);
        window.setTimeout(() => {
          void navigate({ to: res.redirectTo as "/dashboard" });
        }, 450);
      } catch (err: unknown) {
        setStatus("error");
        setMessage(
          err instanceof Error
            ? err.message
            : "Could not complete Microsoft Entra ID authentication."
        );
      }
    })();
  }, [navigate, refreshAuth]);

  return (
    <div className="min-h-screen w-full bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-border shadow-md">
        <CardHeader className="text-center pb-3">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <CardTitle className="text-lg font-bold">Microsoft Entra ID Sign-In</CardTitle>
        </CardHeader>
        <CardContent className="text-center space-y-4">
          {status === "loading" && (
            <div className="flex flex-col items-center gap-3 py-4 text-xs text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span>{message}</span>
            </div>
          )}

          {status === "success" && (
            <div className="flex flex-col items-center gap-3 py-4 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
              <CheckCircle2 className="w-7 h-7 text-emerald-600" />
              <span>{message}</span>
            </div>
          )}

          {status === "error" && (
            <div className="space-y-4">
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive text-left flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{message}</span>
              </div>
              <Button
                type="button"
                onClick={() => void navigate({ to: "/login" })}
                className="w-full text-xs font-semibold"
              >
                Back to Sign In
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
