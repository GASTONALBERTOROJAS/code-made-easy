import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";

export const Route = createFileRoute("/conversion/")({
  component: ConversionDashboard,
});

function ConversionDashboard() {
  return (
    <PageShell title="Conversion Dashboard" description="Vista general de métricas y conversión">
      <div className="p-6">
        <h2 className="text-xl font-bold mb-4">Dashboard (En construcción)</h2>
        <p className="text-muted-foreground">Métricas, gráficos y KPIs del módulo de conversión.</p>
      </div>
    </PageShell>
  );
}
