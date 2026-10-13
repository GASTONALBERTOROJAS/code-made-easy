import { createFileRoute } from "@tanstack/react-router";
import { getRfqByToken, submitQuoteByToken } from "@/functions/conversion-rfqs";
import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useI18n } from "@/lib/i18n";
import { Lock, Send, CheckCircle2, Factory } from "lucide-react";

export const Route = createFileRoute("/portal/quote")({
  validateSearch: (search: Record<string, unknown>) => {
    return { token: (search.token as string) || "" };
  },
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: async ({ deps }) => {
    try {
      if (!deps.token) throw new Error("No token provided");
      const data = await getRfqByToken({ data: { token: deps.token } });
      return { data, error: null };
    } catch (e: any) {
      return { data: null, error: e.message };
    }
  },
  component: PortalQuotePage,
});

function PortalQuotePage() {
  const { data, error } = Route.useLoaderData();
  const search = Route.useSearch();
  const { lang, t } = useI18n();

  const [costs, setCosts] = useState<Record<string, number>>({});
  const [grossSteel, setGrossSteel] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  
  useEffect(() => {
    if (data?.conversionItems) {
      const initial: Record<string, number> = {};
      data.conversionItems.forEach((item: any) => {
        initial[item.id] = Number(item.cost) || 0;
      });
      setCosts(initial);
    }
    if (data?.rfq) {
      const net = Number(data.rfq.steelTonnage) || 0;
      const initialGross = Number(data.rfq.grossSteelTonnage) || Math.round(net * 1.05);
      setGrossSteel(initialGross);
    }
  }, [data]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full border-danger/30 shadow-lg">
          <CardHeader className="text-center pb-4">
            <div className="mx-auto w-12 h-12 bg-danger/10 rounded-full flex items-center justify-center mb-4">
              <Lock className="w-6 h-6 text-danger" />
            </div>
            <CardTitle className="text-xl">Acceso Denegado</CardTitle>
            <CardDescription className="text-base mt-2">{error}</CardDescription>
          </CardHeader>
          <CardContent className="text-center text-sm text-muted-foreground">
            El enlace que has utilizado es inválido, ha caducado, o la cotización ya fue enviada y el período de gracia expiró. Por favor contacta a Nordex Supply Chain.
          </CardContent>
        </Card>
      </div>
    );
  }
  
  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full border-success/30 shadow-lg">
          <CardHeader className="text-center pb-4">
            <div className="mx-auto w-12 h-12 bg-success/10 rounded-full flex items-center justify-center mb-4">
              <CheckCircle2 className="w-6 h-6 text-success" />
            </div>
            <CardTitle className="text-xl">Cotización Enviada Exitosamente</CardTitle>
            <CardDescription className="text-base mt-2">
              Nordex ha recibido tus costos. Puedes volver a utilizar este enlace para hacer modificaciones durante las próximas 24 horas.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const { rfq, bomItems, conversionItems } = data;
  const netSteel = Number(rfq?.steelTonnage) || 0;
  const scrapPercent = netSteel > 0
    ? Number((((grossSteel - netSteel) / netSteel) * 100).toFixed(1))
    : 5.0;

  const handleSubmit = async () => {
    if (!search.token) return;
    setIsSubmitting(true);
    try {
      const updates = conversionItems.map((item: any) => ({
        id: item.id,
        cost: costs[item.id] || 0
      }));
      
      await submitQuoteByToken({
        data: {
          token: search.token as string,
          grossSteelTonnage: grossSteel,
          conversionItems: updates
        }
      });
      setSuccess(true);
    } catch (e: any) {
      alert("Error: " + e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalCost = Object.values(costs).reduce((sum, cost) => sum + (Number(cost) || 0), 0);

  return (
    <div className="min-h-screen bg-muted/20 pb-20">
      {/* Header */}
      <div className="bg-primary text-primary-foreground py-6 px-6 shadow-md">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white rounded-md flex items-center justify-center">
              <img src="/Ndx_icon.png" alt="Nordex" className="w-6 h-6" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            </div>
            <div>
              <h1 className="text-xl font-bold">Nordex Supply Chain</h1>
              <p className="text-primary-foreground/80 text-sm">Portal Seguro de Proveedores</p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm text-primary-foreground/80">Proveedor</div>
            <div className="font-semibold">{rfq.manufacturerName}</div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto mt-8 px-4 grid gap-6 md:grid-cols-3">
        {/* Left Column: Requirements */}
        <div className="md:col-span-1 space-y-6">
          <Card>
            <CardHeader className="pb-3 border-b border-border/50 bg-muted/30">
              <CardTitle className="text-base flex items-center gap-2">
                <Factory className="w-4 h-4 text-primary" />
                Detalles del Requerimiento
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">ID RFQ</div>
                <div className="font-medium">{rfq.id}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Proyecto / Destino</div>
                <div className="font-medium">{rfq.project}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Modelo de Torre</div>
                <div className="font-medium">{rfq.model}</div>
              </div>
              <div className="pt-2 border-t border-border/50 flex justify-between items-center">
                <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Torres (Cant.)</div>
                <div className="font-bold text-primary text-lg">{rfq.qty}</div>
              </div>
              <div className="pt-2 border-t border-border/50 space-y-2">
                <div className="flex justify-between items-center">
                  <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                    Net Weight (NX)
                  </div>
                  <div className="font-bold font-mono text-sm">{netSteel.toLocaleString()} t</div>
                </div>
                <div className="p-3 bg-muted/40 rounded-lg border border-border/60 space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <label className="font-semibold text-foreground flex items-center gap-1.5">
                      <span>Gross Weight (TM)</span>
                      <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.5 rounded font-mono font-medium">
                        {scrapPercent >= 0 ? `+${scrapPercent}%` : `${scrapPercent}%`} scrap
                      </span>
                    </label>
                  </div>
                  <div className="relative flex items-center">
                    <Input
                      type="number"
                      required
                      value={grossSteel || ""}
                      onChange={(e) => setGrossSteel(Number(e.target.value))}
                      placeholder="e.g. 1050"
                      className="h-8 text-xs font-mono font-bold pr-7 bg-background"
                    />
                    <span className="absolute right-2 text-xs text-muted-foreground font-medium pointer-events-none">t</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-tight">
                    Required steel plate tonnage including cutting, beveling & process scrap (Default +5%).
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3 border-b border-border/50 bg-muted/30">
              <CardTitle className="text-base">Lista de Materiales (BOM)</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 p-0">
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="text-xs">Componente</TableHead>
                    <TableHead className="text-xs text-right">Cant.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bomItems.map((b: any) => (
                    <TableRow key={b.id}>
                      <TableCell className="text-xs font-medium py-2">{b.name}</TableCell>
                      <TableCell className="text-xs text-right py-2">{b.qty}</TableCell>
                    </TableRow>
                  ))}
                  {bomItems.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center text-xs text-muted-foreground py-4">No hay items</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Costs Entry */}
        <div className="md:col-span-2 space-y-6">
          <Card className="border-primary/20 shadow-sm">
            <CardHeader className="bg-primary/5 pb-4">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-lg text-primary">Costos de Conversión</CardTitle>
                  <CardDescription className="mt-1">
                    Ingresa tus costos unitarios (por torre) para cada proceso de manufactura.
                  </CardDescription>
                </div>
                <div className="bg-primary text-primary-foreground px-4 py-2 rounded-lg text-right">
                  <div className="text-xs opacity-80 uppercase tracking-wider">Costo Total por Torre</div>
                  <div className="text-xl font-bold">€ {totalCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Proceso / Material</TableHead>
                    <TableHead className="text-right w-40">Costo Unitario (€)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {conversionItems.map((item: any) => (
                    <TableRow key={item.id} className="hover:bg-muted/20">
                      <TableCell className="font-medium text-sm">{item.name}</TableCell>
                      <TableCell>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">€</span>
                          <Input 
                            type="number"
                            className="pl-7 text-right h-9"
                            value={costs[item.id] === 0 ? "" : costs[item.id]}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              setCosts(prev => ({ ...prev, [item.id]: isNaN(val) ? 0 : val }));
                            }}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
            <div className="p-6 bg-muted/10 border-t flex justify-end">
              <Button size="lg" className="w-full sm:w-auto shadow-md" onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? "Enviando..." : (
                  <>
                    <Send className="w-4 h-4 mr-2" />
                    Enviar Cotización Oficial
                  </>
                )}
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
