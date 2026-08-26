import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";

export const Route = createFileRoute("/conversion/rfqs/")({
  component: ConversionRFQs,
});

function ConversionRFQs() {
  return (
    <PageShell title="Conversion RFQs" description="Request for Quotations de conversión">
      <div className="p-6">
        <h2 className="text-xl font-bold mb-4">RFQs (En construcción)</h2>
        <p className="text-muted-foreground">Gestión de cotizaciones, estados y costos.</p>
      </div>
    </PageShell>
  );
}
