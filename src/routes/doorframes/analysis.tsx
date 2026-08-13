import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from "recharts";
import { TrendingUp, TrendingDown, Activity } from "lucide-react";
const MOCK_MARKET_DATA = {
  indices: [
    { name: "MEPS (EUR)", value: 860, trend: "up", changePct: 1.2, date: "2026-06-01" },
    { name: "Mysteel (USD)", value: 620, trend: "down", changePct: -0.5, date: "2026-06-01" },
    { name: "LME (USD)", value: 1200, trend: "up", changePct: 0.8, date: "2026-06-01" }
  ]
};

export const Route = createFileRoute("/doorframes/analysis")({
  component: PriceAnalysis,
});

const historicalMeps = [
  { month: "Jan", value: 750 },
  { month: "Feb", value: 765 },
  { month: "Mar", value: 780 },
  { month: "Apr", value: 815 },
  { month: "May", value: 850 },
  { month: "Jun", value: 860 },
];

function PriceAnalysis() {
  return (
    <PageShell 
      title="Análisis de Precios de Mercado" 
      subtitle="Tendencias de índices metálicos y tasas de cambio"
    >
      <div className="mb-6 bg-info/10 border border-info/30 rounded-xl p-4 flex items-start gap-3">
        <Activity className="h-5 w-5 text-info shrink-0 mt-0.5" />
        <div>
          <h4 className="font-semibold text-[14px] text-info">Nota sobre Datos de Mercado</h4>
          <p className="text-[13px] text-info/80 mt-1">
            Los datos actuales de índices (MEPS, Mysteel, LME) se actualizan manualmente desde reportes en Excel/PDF. La integración directa mediante API está planificada para el próximo trimestre. Los valores aplican a aceros de grado estándar (S355/S460).
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 mb-6">
        {MOCK_MARKET_DATA.indices.map((idx) => (
          <Card key={idx.name} className="p-5 border-border shadow-[var(--shadow-sm)]">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-[12px] font-medium text-muted-foreground uppercase">{idx.name} Index</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <p className="text-[26px] font-semibold">{idx.value}</p>
                  <span className={`text-[12px] font-medium flex items-center ${idx.trend === 'up' ? 'text-danger' : 'text-success'}`}>
                    {idx.trend === 'up' ? <TrendingUp className="h-3 w-3 mr-0.5" /> : <TrendingDown className="h-3 w-3 mr-0.5" />}
                    {idx.changePct > 0 ? '+' : ''}{idx.changePct}%
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">Última act. {idx.date}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                <Activity className="h-5 w-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6">
        <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
          <h3 className="text-[15px] font-semibold mb-6">Tendencia MEPS (EUR/t)</h3>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={historicalMeps} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorMeps" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-danger)" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="var(--color-danger)" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--color-muted-foreground)' }} />
                <YAxis domain={['dataMin - 50', 'dataMax + 50']} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--color-muted-foreground)' }} />
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-card)', fontSize: '13px' }}
                  itemStyle={{ color: 'var(--color-foreground)' }}
                />
                <Area type="monotone" dataKey="value" stroke="var(--color-danger)" strokeWidth={2} fillOpacity={1} fill="url(#colorMeps)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
