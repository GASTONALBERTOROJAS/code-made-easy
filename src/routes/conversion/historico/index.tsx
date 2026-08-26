import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";

export const Route = createFileRoute("/conversion/historico/")({
  component: ConversionHistorico,
});

function ConversionHistorico() {
  return (
    <PageShell title="Conversion Histórico" description="Historial de cambios y asignaciones">
      <div className="p-6">
        <h2 className="text-xl font-bold mb-4">Histórico (En construcción)</h2>
        <p className="text-muted-foreground">Registro inmutable de versiones y estados anteriores.</p>
      </div>
    </PageShell>
  );
}
