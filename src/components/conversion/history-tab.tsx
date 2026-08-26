import { useMemo } from "react";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer, ZAxis } from "recharts";
import { Download } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export function ConversionHistoryTab({ rfqs }: { rfqs: any[] }) {
  const { t } = useI18n();

  // Get awarded RFQs
  const awardedRfqs = useMemo(() => {
    return rfqs.filter(r => r.status === "Adjudicado").sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [rfqs]);

  // Filtered RFQs for the chart
  const baseData = useMemo(() => {
    return awardedRfqs.map((r: any) => {
      const getCostByType = (type: string) => {
        return (r.consolidatedBOM || [])
          .filter((item: any) => item.type === type)
          .reduce((sum: number, item: any) => sum + (item.totalPrice || 0), 0);
      };

      // Fallback a un costo de conversión fijo si no está en la BOM
      const conversionCost = getCostByType("conversion") || 35000;
      const steelCost = getCostByType("steel") || 0;
      const flangesCost = getCostByType("flanges") || 0;
      const doorFramesCost = getCostByType("doorframes") || 0;
      const internalsCost = getCostByType("internals") || 0;

      const parsedHeight = r.model ? parseInt(r.model.match(/(\d+)m$/)?.[1] || "0") : 0;

      const totalTco = conversionCost + steelCost + flangesCost + doorFramesCost + internalsCost;

      return {
        ...r,
        height: parsedHeight > 0 ? parsedHeight : 120, // fallback
        conversionCost,
        steelCost,
        flangesCost,
        doorFramesCost,
        internalsCost,
        totalTco,
        yCost: totalTco
      };
    });
  }, [awardedRfqs]);

  // Group data by Manufacturer for the ScatterChart so the Legend works properly
  const scatterDataByManufacturer = useMemo(() => {
    const grouped: Record<string, typeof baseData> = {};
    baseData.forEach(d => {
      if (!grouped[d.manufacturer]) grouped[d.manufacturer] = [];
      grouped[d.manufacturer].push(d);
    });
    return grouped;
  }, [baseData]);

  const COLORS = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4'];
  const manufacturerNames = Object.keys(scatterDataByManufacturer);

  const formatCurrency = (val: number) => `€ ${val.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-background border border-border p-3 rounded-lg shadow-xl text-sm z-50">
          <p className="font-bold mb-1 border-b pb-1 text-primary">{data.project}</p>
          <div className="space-y-1 mt-2">
            <p><span className="text-muted-foreground">Torrero:</span> <span className="font-medium">{data.manufacturer}</span></p>
            <p><span className="text-muted-foreground">Modelo de Torre:</span> <span className="font-medium text-emerald-600 dark:text-emerald-400">{data.model}</span></p>
            <p><span className="text-muted-foreground">Altura (Eje X):</span> <span className="font-medium">{data.height}m</span></p>
            <p><span className="text-muted-foreground">Torres:</span> <span className="font-medium">{data.qty} u.</span></p>
            <div className="mt-2 pt-2 border-t text-xs">
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Conversión:</span> 
                <span className="font-medium text-blue-500">{formatCurrency(data.conversionCost)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Acero:</span> 
                <span className="font-medium text-amber-700 dark:text-amber-500">{formatCurrency(data.steelCost)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Bridas:</span> 
                <span className="font-medium text-emerald-600 dark:text-emerald-400">{formatCurrency(data.flangesCost)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Marcos Pta:</span> 
                <span className="font-medium text-amber-500">{formatCurrency(data.doorFramesCost)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Internos:</span> 
                <span className="font-medium text-purple-500">{formatCurrency(data.internalsCost)}</span>
              </div>
              <div className="flex justify-between gap-4 mt-1 pt-1 border-t">
                <span className="text-muted-foreground font-bold">Torre Completa:</span> 
                <span className="font-black text-foreground">{formatCurrency(data.totalTco)}</span>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  const handleExportExcel = () => {
    // Definimos las cabeceras del CSV
    const headers = ["Fecha Adjudicacion", "Proyecto", "Torrero", "Modelo", "Altura (m)", "Cantidad", "Conversion", "Acero", "Bridas", "Internos", "Marcos Puerta", "Torre Completa"];
    
    // Mapeamos los datos filtrados (baseData) a filas de CSV
    const csvRows = baseData.map(r => [
      r.date,
      `"${r.project}"`, // Envuelto en comillas por si tiene comas
      `"${r.manufacturer}"`,
      r.model,
      r.height,
      r.qty,
      r.conversionCost.toFixed(2),
      r.steelCost.toFixed(2),
      r.flangesCost.toFixed(2),
      r.internalsCost.toFixed(2),
      r.doorFramesCost.toFixed(2),
      r.totalTco.toFixed(2)
    ]);

    // Unimos cabeceras y filas con comas y saltos de línea
    const csvContent = [headers.join(","), ...csvRows.map(row => row.join(","))].join("\n");
    
    // Creamos el Blob y forzamos la descarga
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `historico_conversion_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-muted/20 p-4 rounded-xl border border-border">
        <div>
          <h2 className="text-lg font-bold text-foreground">{t("conversion.history.scatter.title")}</h2>
          <p className="text-sm text-muted-foreground">{t("conversion.history.scatter.subtitle")}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        <Card className="border-primary/20 shadow-sm">
          <CardHeader>
            <CardTitle className="text-sm font-semibold">{t("conversion.history.card.title")}</CardTitle>
            <CardDescription>{t("conversion.history.card.desc")}</CardDescription>
          </CardHeader>
          <CardContent>
            {baseData.length === 0 ? (
              <div className="h-[400px] flex items-center justify-center text-muted-foreground text-sm border border-dashed rounded-xl">
                {t("conversion.history.empty")}
              </div>
            ) : (
              <div className="h-[450px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 20, right: 30, bottom: 20, left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#333" opacity={0.2} />
                    <XAxis 
                      type="number" 
                      dataKey="height" 
                      name={t("conversion.history.axis.height") as string}
                      unit="m"
                      domain={[0, 250]}
                      stroke="#888888" 
                      fontSize={13}
                      tickLine={false} 
                      axisLine={false}
                    />
                    <YAxis 
                      type="number" 
                      dataKey="yCost" 
                      name={t("conversion.history.axis.cost") as string} 
                      stroke="#888888" 
                      fontSize={12}
                      tickLine={false} 
                      axisLine={false}
                      tickFormatter={(value) => `€${(value / 1000)}k`}
                      domain={['auto', 'auto']}
                      width={80}
                    />
                    <ZAxis type="number" range={[100, 100]} /> {/* Fixed dot size */}
                    <RechartsTooltip cursor={{ strokeDasharray: '3 3' }} content={<CustomTooltip />} />
                    <Legend layout="vertical" verticalAlign="middle" align="left" wrapperStyle={{ paddingRight: '20px' }} />
                    
                    {/* Render a Scatter series for each manufacturer for colored legend */}
                    {manufacturerNames.map((manu, index) => (
                      <Scatter 
                        key={manu} 
                        name={manu} 
                        data={scatterDataByManufacturer[manu]} 
                        fill={COLORS[index % COLORS.length]} 
                        fillOpacity={0.65}
                        shape="circle"
                      />
                    ))}
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Ledger Table */}
      <Card className="border-primary/20 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <div>
            <CardTitle className="text-sm font-semibold">{t("conversion.history.table.title")}</CardTitle>
            <CardDescription>{t("conversion.history.table.desc")}</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={handleExportExcel} className="h-8 flex items-center gap-2">
            <Download className="h-4 w-4" />
            <span>{t("conversion.history.export")}</span>
          </Button>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="whitespace-nowrap">{t("conversion.history.col.date")}</TableHead>
                  <TableHead className="whitespace-nowrap">{t("conversion.history.col.project")}</TableHead>
                  <TableHead className="whitespace-nowrap">{t("conversion.history.col.manu")}</TableHead>
                  <TableHead className="whitespace-nowrap">{t("conversion.history.col.model")}</TableHead>
                  <TableHead className="text-right whitespace-nowrap text-blue-500">{t("conversion.history.col.conversion")}</TableHead>
                  <TableHead className="text-right whitespace-nowrap text-amber-700">{t("conversion.history.col.steel")}</TableHead>
                  <TableHead className="text-right whitespace-nowrap text-emerald-500">{t("conversion.history.col.flanges")}</TableHead>
                  <TableHead className="text-right whitespace-nowrap text-purple-500">{t("conversion.history.col.internals")}</TableHead>
                  <TableHead className="text-right whitespace-nowrap text-amber-500">{t("conversion.history.col.doorframes")}</TableHead>
                  <TableHead className="text-right whitespace-nowrap font-bold">{t("conversion.history.col.total")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {baseData.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-6 text-muted-foreground">{t("conversion.history.norecords")}</TableCell>
                  </TableRow>
                ) : (
                  baseData.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="text-xs whitespace-nowrap">{r.date.split('-').reverse().join('/')}</TableCell>
                      <TableCell className="font-medium text-xs whitespace-nowrap">{r.project}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] bg-primary/5 whitespace-nowrap">{r.manufacturer}</Badge>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">{r.model}</TableCell>
                      <TableCell className="text-right text-xs font-medium text-blue-600 dark:text-blue-400">
                        {formatCurrency(r.conversionCost)}
                      </TableCell>
                      <TableCell className="text-right text-xs text-amber-700 dark:text-amber-500">
                        {formatCurrency(r.steelCost)}
                      </TableCell>
                      <TableCell className="text-right text-xs text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(r.flangesCost)}
                      </TableCell>
                      <TableCell className="text-right text-xs text-purple-600 dark:text-purple-400">
                        {formatCurrency(r.internalsCost)}
                      </TableCell>
                      <TableCell className="text-right text-xs text-amber-600 dark:text-amber-400">
                        {formatCurrency(r.doorFramesCost)}
                      </TableCell>
                      <TableCell className="text-right text-xs font-black">
                        {formatCurrency(r.totalTco)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
