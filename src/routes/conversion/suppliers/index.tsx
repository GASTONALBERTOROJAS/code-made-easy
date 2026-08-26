import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";

export const Route = createFileRoute("/conversion/suppliers/")({
  component: ConversionSuppliers,
});

function ConversionSuppliers() {
  return (
    <PageShell title="Conversion Suppliers" description="Proveedores del módulo de conversión">
      <div className="p-6">
        <h2 className="text-xl font-bold mb-4">Suppliers (En construcción)</h2>
        <p className="text-muted-foreground">Listado de proveedores de torres y capacidad de suministro.</p>
      </div>
    </PageShell>
  );
}
