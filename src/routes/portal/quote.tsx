import { createFileRoute } from "@tanstack/react-router";
import { getRfqByToken, submitQuoteByToken } from "@/functions/conversion-rfqs";
import { useState, useEffect, useMemo, Fragment } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useI18n } from "@/lib/i18n";
import { BASE_CONVERSION_ITEMS, CONVERSION_CATEGORIES } from "@/lib/constants";
import { Lock, Send, CheckCircle2, Factory, Coins, Layers, ArrowRight, Truck, FileText, ShieldCheck, Compass, BadgeCheck, PaintBucket, AlertTriangle, Info, Wrench, Sparkles } from "lucide-react";

interface PortalQuoteData {
  rfq: any;
  tcoData?: any;
  bomItems: any[];
  conversionItems: any[];
}

export const Route = createFileRoute("/portal/quote")({
  validateSearch: (search: Record<string, unknown>) => {
    return { token: (search.token as string) || "" };
  },
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: async ({ deps }) => {
    try {
      if (!deps.token) throw new Error("No token provided");
      const res = (await getRfqByToken({ data: { token: deps.token } })) as PortalQuoteData;
      return { data: res, error: null };
    } catch (e: any) {
      return { data: null as PortalQuoteData | null, error: e.message as string };
    }
  },
  component: PortalQuotePage,
});

function PortalQuotePage() {
  const loaderData = Route.useLoaderData();
  const data = loaderData?.data as PortalQuoteData | null;
  const error = loaderData?.error as string | null;
  const search = Route.useSearch();
  const { lang, t } = useI18n();

  // Enforce the 12 official conversion processes
  const standardConversionItems = useMemo(() => {
    const rawItems = data?.conversionItems || [];
    const itemMap = new Map<string, any>();
    rawItems.forEach((it: any) => {
      itemMap.set((it.name || "").trim().toLowerCase(), it);
    });
    return BASE_CONVERSION_ITEMS.map((name, idx) => {
      const match = itemMap.get(name.trim().toLowerCase());
      return {
        id: match?.id || `ci-${idx}`,
        name,
        cost: match ? Number(match.cost) || 0 : 0,
        sortOrder: idx,
      };
    });
  }, [data?.conversionItems]);

  const [costs, setCosts] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    const rawItems = data?.conversionItems || [];
    const itemMap = new Map<string, any>();
    rawItems.forEach((it: any) => itemMap.set((it.name || "").trim().toLowerCase(), it));
    BASE_CONVERSION_ITEMS.forEach((name, idx) => {
      const match = itemMap.get(name.trim().toLowerCase());
      const id = match?.id || `ci-${idx}`;
      initial[id] = match ? Number(match.cost) || 0 : 0;
    });
    return initial;
  });
  const [grossSteel, setGrossSteel] = useState<number>(() => {
    if (data?.rfq) {
      const net = Number(data.rfq.steelTonnage) || 0;
      return Number(data.rfq.grossSteelTonnage) || Math.round(net * 1.03);
    }
    return 0;
  });
  const [flangeCurrency, setFlangeCurrency] = useState<string>(() => data?.rfq?.flangeCurrency || "EUR");
  const [flangeFxRate, setFlangeFxRate] = useState<number>(() => {
    if (data?.rfq) {
      const cur = data.rfq.flangeCurrency || "EUR";
      return Number(data.rfq.flangeExchangeRate) || (cur === "USD" ? 1.08 : cur === "RMB" ? 7.82 : 1.0);
    }
    return 1.0;
  });
  const [offeredIncoterm, setOfferedIncoterm] = useState<string>(() => data?.rfq?.offeredIncoterm || "EXW");
  const [hasDiscount, setHasDiscount] = useState<boolean>(() => Boolean(data?.rfq?.hasDiscount));
  const [discountTerms, setDiscountTerms] = useState<string>(() => data?.rfq?.discountTerms || "");
  const [steelTariff, setSteelTariff] = useState<string>(() => data?.rfq?.steelTariff || "0.0%");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  
  useEffect(() => {
    if (data?.conversionItems) {
      const initial: Record<string, number> = {};
      const itemMap = new Map<string, any>();
      data.conversionItems.forEach((it: any) => itemMap.set((it.name || "").trim().toLowerCase(), it));
      BASE_CONVERSION_ITEMS.forEach((name, idx) => {
        const match = itemMap.get(name.trim().toLowerCase());
        const id = match?.id || `ci-${idx}`;
        initial[id] = match ? Number(match.cost) || 0 : 0;
      });
      setCosts(initial);
    }
    if (data?.rfq) {
      const net = Number(data.rfq.steelTonnage) || 0;
      const initialGross = Number(data.rfq.grossSteelTonnage) || Math.round(net * 1.03);
      setGrossSteel(initialGross);
      const cur = data.rfq.flangeCurrency || "EUR";
      setFlangeCurrency(cur);
      const fx = Number(data.rfq.flangeExchangeRate) || (cur === "USD" ? 1.08 : cur === "RMB" ? 7.82 : 1.0);
      setFlangeFxRate(fx);
      setOfferedIncoterm(data.rfq.offeredIncoterm || "EXW");
      setHasDiscount(Boolean(data.rfq.hasDiscount));
      setDiscountTerms(data.rfq.discountTerms || "");
      setSteelTariff(data.rfq.steelTariff || "0.0%");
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
            <CardTitle className="text-xl">Access Denied</CardTitle>
            <CardDescription className="text-base mt-2">{error}</CardDescription>
          </CardHeader>
          <CardContent className="text-center text-sm text-muted-foreground">
            The quotation link accessed is invalid, has expired, or the quotation was already submitted and the 24-hour editing grace period has closed. Please contact Nordex Global Supply Chain.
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
            <CardTitle className="text-xl">Quotation Successfully Submitted</CardTitle>
            <CardDescription className="text-base mt-2">
              Nordex has received your quotation. You may revisit this link to make adjustments during the next 24 hours.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const { rfq, bomItems, conversionItems, tcoData } = data;
  const tcoSpecs = tcoData?.specs;
  const netSteel = Number(rfq?.steelTonnage) || 0;
  const totalWTG = Number(rfq?.qty) || 1;
  const scrapPercent = netSteel > 0
    ? Number((((grossSteel - netSteel) / netSteel) * 100).toFixed(1))
    : 3.0;

  const handleSubmit = async () => {
    if (!search.token) return;
    setIsSubmitting(true);
    try {
      const updates = standardConversionItems.map((item) => ({
        id: item.id,
        cost: costs[item.id] || 0
      }));
      
      await submitQuoteByToken({
        data: {
          token: search.token as string,
          grossSteelTonnage: grossSteel,
          flangeCurrency,
          flangeExchangeRate: flangeFxRate,
          offeredIncoterm,
          hasDiscount,
          discountTerms,
          steelTariff,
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

  const costPerTower = standardConversionItems.reduce((sum, item) => sum + (Number(costs[item.id]) || 0), 0);
  const totalProjectCost = costPerTower * totalWTG;

  const directBuyTotal = (bomItems || []).reduce((sum: number, item: any) => sum + (Number(item.totalPrice) || 0), 0);
  const handlingFeeRate = Number(rfq?.handlingFeeRate) || 0.02;
  const handlingFeeTotal = directBuyTotal * handlingFeeRate;
  const towerCostPerTower = directBuyTotal + handlingFeeTotal + costPerTower;
  const transportCost = Number(rfq?.towerTransportCost) || 0;
  const totalLandedCostPerTower = towerCostPerTower + transportCost;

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
              <p className="text-primary-foreground/80 text-sm">Secure Supplier Quotation Portal</p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm text-primary-foreground/80">Supplier / Manufacturer</div>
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
                Project & RFQ Requirements
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">RFQ Identifier</div>
                <div className="font-medium">{rfq.id}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Project / Destination</div>
                <div className="font-medium">{rfq.project}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Tower Model</div>
                <div className="font-medium">{rfq.model}</div>
              </div>
              <div className="pt-2 border-t border-border/50 flex justify-between items-center">
                <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Project Volume</div>
                <div className="font-bold text-primary text-lg">{totalWTG} Towers (WTG)</div>
              </div>
              {/* Steel Quantity (Defined ONLY by Conversion, Read-only for TM) */}
              <div className="pt-2 border-t border-border/50 space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-muted-foreground uppercase tracking-wider font-semibold">
                    Steel Quantity
                  </span>
                  <span className="text-[10px] bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 px-1.5 py-0.5 rounded font-medium">
                    Defined by Conversion
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 bg-muted/40 rounded-lg border border-border/60">
                    <div className="text-[10px] text-muted-foreground uppercase font-semibold">Net Weight (NX)</div>
                    <div className="font-mono font-bold text-sm text-foreground mt-0.5">{netSteel.toLocaleString()} t</div>
                  </div>
                  <div className="p-2.5 bg-muted/40 rounded-lg border border-border/60">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-muted-foreground uppercase font-semibold">Gross Weight</span>
                      <span className="text-[9px] text-primary bg-primary/10 px-1 py-0.2 rounded font-mono font-medium">
                        {scrapPercent >= 0 ? `+${scrapPercent}%` : `${scrapPercent}%`}
                      </span>
                    </div>
                    <div className="font-mono font-bold text-sm text-foreground mt-0.5">{grossSteel.toLocaleString()} t</div>
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground leading-tight">
                  Tonnage allocated and fixed by Nordex Conversion department (Non-editable).
                </p>
              </div>

              {/* Steel Contract Parameters & TM Tariff Key-in */}
              <div className="pt-2 border-t border-border/50 space-y-2.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px]">
                    Steel Supply Conditions
                  </span>
                  <span className="text-[10px] bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 px-1.5 py-0.5 rounded font-medium">
                    Contract Basis
                  </span>
                </div>

                <div className="p-2.5 bg-muted/30 rounded-lg border border-border/60 text-xs space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground text-[11px] flex items-center gap-1">
                      <span>Port of Entry:</span>
                      <span className="text-[9px] bg-amber-500/10 text-amber-600 dark:text-amber-400 px-1 rounded font-medium">Steel Buyer</span>
                    </span>
                    <span className="font-semibold text-foreground font-mono text-[11px]">{rfq?.steelPortOfEntry || "Rotterdam / Bilbao Port"}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground text-[11px]">Delivery Incoterm:</span>
                    <span className="font-semibold text-foreground font-mono text-[11px]">{rfq?.steelIncoterm || "FCA"}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground text-[11px]">Logistic Cost:</span>
                    <span className="font-semibold text-foreground font-mono text-[11px]">€{Number(rfq?.steelLogisticCost ?? 200).toFixed(0)}/t</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground text-[11px]">Handling Fee:</span>
                    <span className="font-semibold text-foreground font-mono text-[11px]">{(Number(rfq?.steelHandlingFeeRate ?? 0.02) * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground text-[11px]">Anti Dumping:</span>
                    <span className="font-semibold text-foreground font-mono text-[11px]">{(Number(rfq?.steelAntiDumping ?? 0) * 100).toFixed(1)}%</span>
                  </div>
                </div>

                {/* Tariff % Input (Defined by Tower Manufacturer) */}
                <div className="p-3 bg-muted/40 rounded-lg border border-border/60 space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <label className="font-semibold text-foreground flex items-center gap-1.5">
                      <span>Tariff (%)</span>
                      <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-mono font-medium">
                        Defined by TM
                      </span>
                    </label>
                  </div>
                  <div className="relative flex items-center">
                    <Input
                      type="text"
                      value={steelTariff}
                      onChange={(e) => setSteelTariff(e.target.value)}
                      placeholder="e.g. 0.0% or 3.7%"
                      className="h-8 text-xs font-mono font-bold bg-background pr-7"
                    />
                    <span className="absolute right-2 text-xs text-muted-foreground font-medium pointer-events-none">%</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-tight">
                    Applicable customs tariff for raw steel plates imported at your factory location.
                  </p>
                </div>
              </div>

              {/* Flanges Contract Currency & Exchange Rate (TM Key-in) */}
              <div className="pt-2 border-t border-border/50 space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px]">
                    Flanges Contract Currency
                  </span>
                  <select
                    value={flangeCurrency}
                    onChange={(e) => {
                      const newCur = e.target.value;
                      setFlangeCurrency(newCur);
                      if (newCur === "EUR") setFlangeFxRate(1.0);
                      else if (newCur === "USD" && flangeFxRate === 1.0) setFlangeFxRate(1.08);
                      else if (newCur === "RMB" && flangeFxRate === 1.0) setFlangeFxRate(7.82);
                    }}
                    className="h-7 text-xs bg-background border border-border rounded px-2 font-semibold text-foreground focus:ring-1 focus:ring-primary shadow-xs"
                  >
                    <option value="EUR">EUR (€)</option>
                    <option value="USD">USD ($)</option>
                    <option value="RMB">RMB (¥)</option>
                  </select>
                </div>

                {flangeCurrency !== "EUR" ? (
                  <div className="p-3 bg-muted/40 rounded-lg border border-border/60 space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <label className="font-semibold text-foreground flex items-center gap-1.5">
                        <span>Exchange Rate (Key-in by TM)</span>
                        <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.5 rounded font-mono font-medium">
                          EUR / {flangeCurrency}
                        </span>
                      </label>
                    </div>
                    <div className="relative flex items-center">
                      <Input
                        type="number"
                        step="0.0001"
                        required
                        value={flangeFxRate || ""}
                        onChange={(e) => setFlangeFxRate(Number(e.target.value))}
                        placeholder={flangeCurrency === "USD" ? "1.0800" : "7.8200"}
                        className="h-8 text-xs font-mono font-bold pr-16 bg-background"
                      />
                      <span className="absolute right-2 text-xs text-muted-foreground font-medium pointer-events-none">
                        {flangeCurrency}/€
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-tight">
                      Key in the exchange rate applied to convert flange contract costs into your EUR quote.
                    </p>
                  </div>
                ) : (
                  <p className="text-[10.5px] text-muted-foreground">
                    Contract denominated in EUR. No foreign exchange conversion required (1.00).
                  </p>
                )}
              </div>

              {/* Offered Incoterm (TM Selected) */}
              <div className="pt-2 border-t border-border/50 space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-primary" /> Offered Incoterm
                  </span>
                  <select
                    value={offeredIncoterm}
                    onChange={(e) => setOfferedIncoterm(e.target.value)}
                    className="h-7 text-xs bg-background border border-border rounded px-2 font-semibold text-foreground focus:ring-1 focus:ring-primary shadow-xs"
                  >
                    <option value="EXW">EXW (Ex Works Factory)</option>
                    <option value="FCA">FCA (Free Carrier)</option>
                    <option value="DAP">DAP (Delivered at Place)</option>
                  </select>
                </div>
                <p className="text-[10px] text-muted-foreground leading-tight">
                  Specify the delivery condition and Incoterm basis for your tower manufacturing quote.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* TCO Contractual Manufacturing Requirements Card */}
          {tcoSpecs && (
            <Card className="border-primary/30 shadow-xs">
              <CardHeader className="pb-3 border-b border-border/50 bg-primary/5">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
                    <FileText className="w-4 h-4 text-primary" />
                    Contractual Specs (TCO)
                  </CardTitle>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold border border-primary/20">
                    Rev: {tcoSpecs.tcoRevision || "Official"}
                  </span>
                </div>
                <CardDescription className="text-[11px] truncate mt-1" title={tcoSpecs.documentName}>
                  Source: {tcoData?.tcoFile || tcoSpecs.documentName}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-3 space-y-3 text-xs">
                {/* 1. Painting & Corrosion */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-muted-foreground font-semibold text-[11px] uppercase tracking-wider">
                    <PaintBucket className="w-3.5 h-3.5 text-primary" />
                    <span>Corrosion Protection (ISO 12944)</span>
                  </div>
                  <div className="font-medium text-foreground bg-muted/40 p-2 rounded border text-xs">
                    {tcoSpecs.paintingSystem}
                  </div>
                </div>

                {/* 2. Door Frame & Security */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-muted-foreground font-semibold text-[11px] uppercase tracking-wider">
                    <Lock className="w-3.5 h-3.5 text-primary" />
                    <span>Door Security & SCADA</span>
                  </div>
                  <div className="font-medium text-foreground bg-muted/40 p-2 rounded border text-xs space-y-0.5">
                    <div>{tcoSpecs.doorLock}</div>
                    <div className="text-[10px] text-muted-foreground font-mono">{tcoSpecs.openDoorDetection}</div>
                  </div>
                </div>

                {/* 3. Internals & Elevator */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-muted-foreground font-semibold text-[11px] uppercase tracking-wider">
                    <Layers className="w-3.5 h-3.5 text-primary" />
                    <span>Internal Lift & Ladder Rail</span>
                  </div>
                  <div className="font-medium text-foreground bg-muted/40 p-2 rounded border text-xs space-y-0.5">
                    <div>{tcoSpecs.elevator}</div>
                    <div className="text-[10px] text-muted-foreground font-mono">{tcoSpecs.fallArrest}</div>
                  </div>
                </div>

                {/* 4. Scruton Coils / VIV Damping */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-muted-foreground font-semibold text-[11px] uppercase tracking-wider">
                    <Compass className="w-3.5 h-3.5 text-primary" />
                    <span>Aerodynamic Scruton Coils</span>
                  </div>
                  <div className="font-medium text-foreground bg-muted/40 p-2 rounded border text-xs">
                    {tcoSpecs.scrutonCoils}
                  </div>
                </div>

                {/* 5. Foundation Interface */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-muted-foreground font-semibold text-[11px] uppercase tracking-wider">
                    <Factory className="w-3.5 h-3.5 text-primary" />
                    <span>Anchor Cage / Civil Interface</span>
                  </div>
                  <div className="font-medium text-foreground bg-muted/40 p-2 rounded border text-xs">
                    {tcoSpecs.anchorCage}
                  </div>
                </div>

                {/* 6. Local Content & Origin Requirements */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-muted-foreground font-semibold text-[11px] uppercase tracking-wider">
                    <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                    <span>Content & Sourcing Restrictions</span>
                  </div>
                  <div className="font-medium text-foreground bg-muted/40 p-2 rounded border text-xs space-y-0.5">
                    <div>{tcoSpecs.localContent}</div>
                    <div className="text-[10px] text-muted-foreground">{tcoSpecs.sourcingRestrictions}</div>
                  </div>
                </div>

                {/* 7. Mandatory Specific Manufacturing Options (TCO "YES" Items) */}
                {(() => {
                  const tmOptions = (tcoData?.activeOptions || []).filter((o: any) => o.impactsTowerManufacturer);
                  const scopeSplits = tcoData?.scopeSplits || {};
                  const towerBasics = tcoData?.towerBasics || {};

                  if (tmOptions.length === 0 && !scopeSplits.anchorCage && !towerBasics.comments) return null;

                  return (
                    <div className="pt-2 border-t border-border/50 space-y-2">
                      <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-bold text-[11px] uppercase tracking-wider">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Tower Specific Contractual Directives (TCO 'YES')</span>
                      </div>

                      {/* Scope split note */}
                      {scopeSplits.anchorCage && (
                        <div className="p-2 bg-blue-500/10 border border-blue-500/30 rounded text-xs">
                          <span className="font-semibold text-foreground">Civil / Foundation Interface: </span>
                          <span className="font-mono text-primary">{scopeSplits.anchorCage}</span>
                          <span className="text-[10px] text-muted-foreground block mt-0.5">
                            * Contractual scope split (e.g. customer vs manufacturer scope).
                          </span>
                        </div>
                      )}

                      {/* Active options list */}
                      <div className="space-y-1.5">
                        {tmOptions.map((opt: any) => (
                          <div key={opt.id} className="p-2 bg-amber-500/5 border border-amber-500/20 rounded text-xs">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-semibold text-foreground">{opt.name}</span>
                              <span className="text-[9px] font-bold px-1 py-0.5 bg-emerald-500/10 text-emerald-600 rounded">
                                YES
                              </span>
                            </div>
                            {opt.refDocument && (
                              <div className="text-[10px] text-muted-foreground font-mono">Ref: {opt.refDocument}</div>
                            )}
                            {opt.comments && (
                              <div className="mt-1 text-[11px] text-foreground bg-muted/60 p-1 rounded font-sans">
                                <span className="font-semibold text-amber-700 dark:text-amber-400">Spec Note: </span>
                                {opt.comments}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Tower comments / CSA notes */}
                      {towerBasics.comments && (
                        <div className="p-2 bg-muted/60 rounded border text-[11px] text-foreground">
                          <span className="font-semibold text-primary">TCO Tower Notes: </span>
                          {towerBasics.comments}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3 border-b border-border/50 bg-muted/30">
              <CardTitle className="text-base">Bill of Materials (BOM Reference)</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 p-0">
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="text-xs">Component / Scope</TableHead>
                    <TableHead className="text-xs text-right">Reference / Spec</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bomItems.map((b: any) => (
                    <TableRow key={b.id}>
                      <TableCell className="text-xs font-medium py-2">{b.name}</TableCell>
                      <TableCell className="text-xs text-right py-2 text-muted-foreground font-mono">
                        {b.type === "flanges"
                          ? `Flanges (${flangeCurrency})`
                          : b.type === "steel"
                          ? "Heavy Plate"
                          : "Nordex Spec"}
                      </TableCell>
                    </TableRow>
                  ))}
                  {bomItems.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center text-xs text-muted-foreground py-4">No items listed</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Costs Entry */}
        <div className="md:col-span-2 space-y-6">
          {rfq.prefillMatchTier && (
            <Card className={`shadow-sm overflow-hidden ${
              rfq.prefillMatchTier === "cra"
                ? "border-purple-500/40 bg-purple-500/5 dark:bg-purple-950/20"
                : "border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-950/20"
            }`}>
              <CardContent className="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg mt-0.5 ${
                      rfq.prefillMatchTier === "cra"
                        ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20"
                        : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                    }`}>
                      {rfq.prefillMatchTier === "cra" ? (
                        <FileText className="w-5 h-5" />
                      ) : (
                        <BadgeCheck className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-foreground">
                          {rfq.prefillMatchTier === "cra"
                            ? `Pre-filled from CRA Framework Agreement (${rfq.conversionContract || 'Active CRA'})`
                            : "Pre-filled from Previous Quote (FCA Baseline)"}
                        </h3>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold uppercase tracking-wider ${
                          rfq.prefillMatchTier === "cra"
                            ? "bg-purple-500/20 text-purple-700 dark:text-purple-300"
                            : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                        }`}>
                          {rfq.prefillMatchTier === "cra" ? "CRA Framework Rates" : "SPOT Baseline (100% FCA)"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 max-w-xl leading-relaxed">
                        {rfq.prefillMatchTier === "cra"
                          ? `All fabrication operations are pre-filled under active Contract Reference Agreement (${rfq.conversionContract || 'CRA'}). Delivery terms: Incoterm FCA (Workshop Gate).`
                          : `Populated organically from your quotation for project "${rfq.prefillSourceProject ?? 'previous tender'}" (${rfq.prefillSourceDate ?? 'historical'}). All operations pre-filled under Incoterm FCA.`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center sm:self-center shrink-0">
                    <Button
                      type="button"
                      onClick={handleSubmit}
                      disabled={isSubmitting}
                      className={`shadow-sm text-xs font-semibold h-9 px-4 flex items-center gap-2 ${
                        rfq.prefillMatchTier === "cra"
                          ? "bg-purple-600 hover:bg-purple-700 text-white"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white"
                      }`}
                    >
                      {isSubmitting ? (
                        "Submitting..."
                      ) : (
                        <>
                          <BadgeCheck className="w-4 h-4" />
                          <span>
                            Accept Baseline Quote (€{costPerTower.toLocaleString(undefined, { maximumFractionDigits: 0 })}/wtg)
                          </span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="border-primary/20 shadow-sm">
            <CardHeader className="bg-primary/5 pb-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-lg text-primary">Tower Conversion Costs</CardTitle>
                    <Badge variant="outline" className="font-mono text-[10.5px] bg-primary/10 text-primary border-primary/25">
                      12 Official Processes
                    </Badge>
                  </div>
                  <CardDescription className="mt-1">
                    Enter your unit manufacturing costs per tower (€/tower) for each fabrication process.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-3">
                  <div className="bg-muted/60 border border-border px-3.5 py-2 rounded-lg text-right">
                    <div className="text-[10.5px] text-muted-foreground uppercase tracking-wider font-semibold">Project Total ({totalWTG} WTG)</div>
                    <div className="text-lg font-bold text-foreground font-mono">€ {totalProjectCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                  </div>
                  <div className="bg-primary text-primary-foreground px-4 py-2 rounded-lg text-right shadow-sm">
                    <div className="text-[10.5px] opacity-80 uppercase tracking-wider font-semibold">Cost per Tower</div>
                    <div className="text-xl font-bold font-mono">€ {costPerTower.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-12 text-center text-xs">#</TableHead>
                    <TableHead>Manufacturing Process / Operation</TableHead>
                    <TableHead className="text-right w-48">Cost per Tower (€/tower)</TableHead>
                    <TableHead className="text-right w-48">Project Total (€)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {CONVERSION_CATEGORIES.map((cat, catIdx) => {
                    const categoryItems = standardConversionItems.filter((it) =>
                      (cat.items as readonly string[]).includes(it.name)
                    );
                    const categoryUnitTotal = categoryItems.reduce(
                      (sum, it) => sum + (Number(costs[it.id]) || 0),
                      0
                    );
                    const categoryProjectTotal = categoryUnitTotal * totalWTG;

                    return (
                      <Fragment key={cat.category}>
                        <TableRow className="bg-muted/40 hover:bg-muted/40 border-y border-border/80">
                          <TableCell colSpan={2} className="py-2.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-xs text-foreground tracking-wide uppercase">
                                {catIdx + 1}. {cat.category}
                              </span>
                              <span className="text-[11px] text-muted-foreground font-normal">
                                ({cat.description})
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right py-2.5 font-mono text-xs font-bold text-primary">
                            € {categoryUnitTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="text-right py-2.5 font-mono text-xs font-bold text-muted-foreground pr-4">
                            € {categoryProjectTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </TableCell>
                        </TableRow>

                        {categoryItems.map((item) => {
                          const globalIdx = standardConversionItems.findIndex((x) => x.name === item.name) + 1;
                          const itemUnitCost = Number(costs[item.id]) || 0;
                          const itemTotalCost = itemUnitCost * totalWTG;
                          return (
                            <TableRow key={item.id} className="hover:bg-muted/20">
                              <TableCell className="text-center font-mono text-xs text-muted-foreground">
                                {globalIdx}
                              </TableCell>
                              <TableCell className="font-medium text-sm pl-2">
                                {item.name}
                              </TableCell>
                              <TableCell>
                                <div className="relative">
                                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm font-semibold">€</span>
                                  <Input 
                                    type="number"
                                    min="0"
                                    step="any"
                                    className="pl-7 text-right h-9 font-mono font-medium"
                                    value={costs[item.id] === 0 ? "" : costs[item.id]}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value);
                                      setCosts(prev => ({ ...prev, [item.id]: isNaN(val) ? 0 : val }));
                                    }}
                                    placeholder="0.00"
                                  />
                                </div>
                              </TableCell>
                              <TableCell className="text-right font-mono font-medium text-xs text-muted-foreground pr-4">
                                € {itemTotalCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>

            {/* Commercial Conditions & Volume Discounts */}
            <div className="p-4 border-t border-border/60 bg-muted/20 space-y-3">
              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="has-discount"
                  checked={hasDiscount}
                  onCheckedChange={(checked) => setHasDiscount(Boolean(checked))}
                  className="mt-0.5"
                />
                <div className="grid gap-1 leading-tight">
                  <label htmlFor="has-discount" className="text-xs font-semibold cursor-pointer text-foreground">
                    Do you offer volume rebates, prompt payment discounts, or multi-project terms?
                  </label>
                  <p className="text-[11px] text-muted-foreground">
                    Check to specify commercial discount percentages, payment milestones, or batch size incentives.
                  </p>
                </div>
              </div>

              {hasDiscount && (
                <div className="space-y-1.5 pt-1">
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase">
                    Discount Terms & Conditions Details
                  </label>
                  <Textarea
                    value={discountTerms}
                    onChange={(e) => setDiscountTerms(e.target.value)}
                    placeholder="e.g. 2% discount for payments within 14 days, or €2,500/tower discount if total volume exceeds 15 towers..."
                    className="text-xs min-h-[70px] bg-background"
                  />
                </div>
              )}
            </div>

            {/* Landed Cost Structure Breakdown Bar */}
            <div className="p-4 border-t border-border/70 bg-muted/30 space-y-2.5">
              <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-primary" /> Nordex Landed Cost Structure (Per Tower)
                </span>
                <span className="font-mono text-[11px] text-primary bg-primary/10 px-2 py-0.5 rounded font-semibold">
                  Incoterm: {offeredIncoterm}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-2.5 bg-background rounded-lg border">
                  <span className="text-[10px] text-muted-foreground block uppercase font-medium">Direct Buy Scope</span>
                  <span className="font-mono font-bold text-xs text-foreground">
                    € {directBuyTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="p-2.5 bg-background rounded-lg border">
                  <span className="text-[10px] text-muted-foreground block uppercase font-medium">Handling Fee (2%)</span>
                  <span className="font-mono font-bold text-xs text-foreground">
                    € {handlingFeeTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="p-2.5 bg-primary/5 border-primary/20 rounded-lg border text-primary">
                  <span className="text-[10px] block uppercase font-medium">Your Conversion Quote</span>
                  <span className="font-mono font-bold text-xs">
                    € {costPerTower.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="p-2.5 bg-primary/10 border-primary/30 rounded-lg border text-primary">
                  <span className="text-[10px] block uppercase font-semibold">Total Landed / Tower</span>
                  <span className="font-mono font-bold text-xs">
                    € {totalLandedCostPerTower.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </span>
                </div>
              </div>
              <p className="text-[10.5px] text-muted-foreground flex items-center gap-1">
                <span className="font-medium text-foreground">Note:</span> Carbon Border Adjustment Mechanism (CBAM) remains external to this Landed Cost calculation.
              </p>
            </div>

            <div className="p-6 bg-muted/10 border-t flex justify-end">
              <Button size="lg" className="w-full sm:w-auto shadow-md" onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? "Submitting Quotation..." : (
                  <>
                    <Send className="w-4 h-4 mr-2" />
                    Submit Official Quotation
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
