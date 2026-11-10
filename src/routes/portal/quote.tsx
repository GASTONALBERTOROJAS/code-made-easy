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
import {
  Lock,
  Send,
  CheckCircle2,
  Factory,
  Coins,
  Layers,
  ArrowRight,
  Truck,
  FileText,
  ShieldCheck,
  Compass,
  BadgeCheck,
  PaintBucket,
  AlertTriangle,
  Info,
  Wrench,
  Sparkles,
  ChevronDown,
  ChevronRight,
  CircleDot,
  DoorClosed,
  Boxes,
  Package,
  RotateCcw,
  Building2,
  Scale,
  Calendar,
} from "lucide-react";

interface PortalQuoteData {
  rfq: any;
  tcoData?: any;
  bomItems: any[];
  conversionItems: any[];
  steelContractsDB?: any[];
}

function SteelDetailItem({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div className="space-y-0.5">
      <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">{label}</div>
      <div className="text-xs font-semibold text-foreground tabular-nums truncate" title={value}>{value}</div>
    </div>
  );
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
  const [grossInput, setGrossInput] = useState<string>(() => {
    if (data?.rfq) {
      const net = Number(data.rfq.steelTonnage) || 0;
      const initialGross = Number(data.rfq.grossSteelTonnage) || Math.round(net * 1.03);
      return String(initialGross);
    }
    return "0";
  });
  const [scrapInput, setScrapInput] = useState<string>(() => {
    if (data?.rfq) {
      const net = Number(data.rfq.steelTonnage) || 0;
      const initialGross = Number(data.rfq.grossSteelTonnage) || Math.round(net * 1.03);
      if (net > 0 && initialGross > 0) {
        return (((initialGross - net) / net) * 100).toFixed(1);
      }
    }
    return "3.0";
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

  const [expandedContracts, setExpandedContracts] = useState<Record<string, boolean>>({
    steel: false,
    flanges: false,
    doorframes: false,
    internals: false,
    conversion: false,
  });

  const toggleContractExpanded = (section: string) => {
    setExpandedContracts((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const expandAll = () =>
    setExpandedContracts({
      steel: true,
      flanges: true,
      doorframes: true,
      internals: true,
      conversion: true,
    });

  const collapseAll = () =>
    setExpandedContracts({
      steel: false,
      flanges: false,
      doorframes: false,
      internals: false,
      conversion: false,
    });

  const expandedCount = Object.values(expandedContracts).filter(Boolean).length;
  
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
      setGrossInput(String(initialGross));
      if (net > 0 && initialGross > 0) {
        setScrapInput((((initialGross - net) / net) * 100).toFixed(1));
      } else {
        setScrapInput("3.0");
      }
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

  const { rfq, bomItems, conversionItems, tcoData, steelContractsDB } = data;
  const tcoSpecs = tcoData?.specs;
  const netSteel = Number(rfq?.steelTonnage) || 0;
  const totalWTG = Number(rfq?.qty) || 1;
  const defaultGross = netSteel > 0 ? Math.round(netSteel * 1.03) : 0;
  const effectiveGross = grossSteel >= netSteel && grossSteel > 0 ? grossSteel : defaultGross;
  const displayDiff = Math.max(0, effectiveGross - netSteel);
  const displayScrap = netSteel > 0 && parseFloat(scrapInput) >= 0 ? parseFloat(scrapInput).toFixed(1) : "3.0";

  const handleGrossInputChange = (raw: string) => {
    setGrossInput(raw);
    const val = Number(raw);
    if (raw.trim() !== "" && !isNaN(val) && val >= netSteel && netSteel > 0) {
      setGrossSteel(val);
      const calc = (((val - netSteel) / netSteel) * 100).toFixed(1);
      setScrapInput(calc);
    }
  };

  const handleGrossInputBlur = () => {
    const val = Number(grossInput);
    if (!grossInput.trim() || isNaN(val) || val < netSteel) {
      const fallback = defaultGross || netSteel;
      setGrossSteel(fallback);
      setGrossInput(String(fallback));
      setScrapInput("3.0");
    } else {
      const rounded = Math.round(val);
      setGrossSteel(rounded);
      setGrossInput(String(rounded));
      if (netSteel > 0) {
        setScrapInput((((rounded - netSteel) / netSteel) * 100).toFixed(1));
      }
    }
  };

  const handleScrapInputChange = (raw: string) => {
    setScrapInput(raw);
    const num = parseFloat(raw);
    if (raw.trim() !== "" && !isNaN(num) && num >= 0 && netSteel > 0) {
      const calculatedGross = Math.round(netSteel * (1 + num / 100));
      setGrossSteel(calculatedGross);
      setGrossInput(String(calculatedGross));
    }
  };

  const handleScrapInputBlur = () => {
    const num = parseFloat(scrapInput);
    if (!scrapInput.trim() || isNaN(num) || num < 0) {
      setScrapInput("3.0");
      if (netSteel > 0) {
        setGrossSteel(defaultGross);
        setGrossInput(String(defaultGross));
      }
    } else {
      const rounded = Number(num.toFixed(1));
      setScrapInput(rounded.toFixed(1));
      if (netSteel > 0) {
        const calculatedGross = Math.round(netSteel * (1 + rounded / 100));
        setGrossSteel(calculatedGross);
        setGrossInput(String(calculatedGross));
      }
    }
  };

  const resetToSuggestedScrap = () => {
    setScrapInput("3.0");
    if (netSteel > 0) {
      setGrossSteel(defaultGross);
      setGrossInput(String(defaultGross));
    }
  };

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
          grossSteelTonnage: effectiveGross,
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

  const steelAllocations: Array<any> = Array.isArray(rfq?.steelContracts) && rfq.steelContracts.length > 0
    ? rfq.steelContracts
    : [
        {
          id: "primary-steel",
          supplierName: rfq?.steelProvider || "Ilsenburger",
          contractId: rfq?.steelContract || "65568ed5-c758-47a1-bd1a-e513e638aba7",
          allocatedQty: netSteel,
          portOfEntry: rfq?.steelPortOfEntry || "Rotterdam / Bilbao Port",
          logisticCost: Number(rfq?.steelLogisticCost ?? 200),
          incoterm: rfq?.steelIncoterm || "CIP",
          handlingFeeRate: Number(rfq?.steelHandlingFeeRate ?? 0.02),
          antiDumping: Number(rfq?.steelAntiDumping ?? 0),
        },
      ];
  const primarySteelContractDetails = (steelContractsDB || []).find(
    (c: any) => c.id === steelAllocations[0]?.contractId || c.contractName === steelAllocations[0]?.contractId || (steelAllocations[0]?.supplierName && c.supplierName === steelAllocations[0]?.supplierName)
  ) || (steelContractsDB?.[0]);
  const primaryBaseRate = Number(primarySteelContractDetails?.currencies?.find((p: any) => !p.type || p.type === "Base Price")?.basePrice ?? primarySteelContractDetails?.currencies?.[0]?.basePrice ?? 900);
  const steelEstimatedCost = Math.round(effectiveGross * primaryBaseRate);

  const flangesAllocations: Array<any> = Array.isArray(rfq?.flangesContracts) && rfq.flangesContracts.length > 0
    ? rfq.flangesContracts
    : [
        {
          id: "primary-flanges",
          supplierName: rfq?.flangesProvider || "Wuxi Paike New Materials Technology Co., Ltd",
          contractId: rfq?.flangesContract || "dcea65a7-f702-4c66-a16d-5b2c10c641bc",
          allocatedQty: totalWTG,
        },
      ];
  const flangesEstimatedCost = totalWTG * 51000;

  const doorFramesAllocations: Array<any> = Array.isArray(rfq?.doorFramesContracts) && rfq.doorFramesContracts.length > 0
    ? rfq.doorFramesContracts
    : [
        {
          id: "primary-doorframes",
          supplierName: rfq?.doorFramesProvider || "Mock Door Frames Supplier",
          contractId: rfq?.doorFramesContract || "8cc7d608-c067-4915-92a9-be4b01b90125",
          allocatedQty: totalWTG,
        },
      ];
  const doorFramesEstimatedCost = totalWTG * 4;

  const internalsAllocations: Array<any> = Array.isArray(rfq?.internalsContracts) && rfq.internalsContracts.length > 0
    ? rfq.internalsContracts
    : [
        {
          id: "primary-internals",
          supplierName: rfq?.internalsProvider || "Lynxeo",
          contractId: rfq?.internalsContract || "CTR-2027-LYNXEO-01",
          allocatedQty: totalWTG,
        },
      ];

  const internalsMfrComponents = useMemo(() => {
    const fromBom = (bomItems || []).filter(
      (b: any) =>
        b.type === "internals" ||
        b.type === "extra" ||
        (!["steel", "flanges", "door_frame"].includes(b.type) && b.name)
    );
    if (fromBom.length > 0) return fromBom;

    return [
      { id: "int-1", name: "Internal Lift (Elevator)", qty: totalWTG, unit: "unit", destination: "Tower Manufacturer", unitPrice: 0 },
      { id: "int-2", name: "Service Platforms", qty: totalWTG * 3, unit: "platforms", destination: "Tower Manufacturer", unitPrice: 0 },
      { id: "int-3", name: "Aluminum Ladders & Fall Arrest Rail", qty: totalWTG * 5, unit: "sections", destination: "Tower Manufacturer", unitPrice: 0 },
      { id: "int-4", name: "Electrical Cables & Busbars (LV / Control)", qty: totalWTG, unit: "sets", destination: "Tower Manufacturer", unitPrice: 0 },
      { id: "int-5", name: "Aviation Lights & Flange Glands", qty: totalWTG, unit: "sets", destination: "Tower Manufacturer", unitPrice: 0 },
      { id: "int-6", name: "Grounding & Lightning Protection Down-conductors", qty: totalWTG, unit: "sets", destination: "Tower Manufacturer", unitPrice: 0 },
    ];
  }, [bomItems, totalWTG]);

  return (
    <div className="min-h-screen bg-muted/20 pb-20">
      {/* Header */}
      <div className="bg-primary text-primary-foreground py-5 px-6 shadow-md">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center">
            <h1 className="text-2xl font-bold !text-white text-white tracking-tight">Nordex Partner Portal</h1>
          </div>
          <div className="bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-right backdrop-blur-xs">
            <span className="text-[10.5px] uppercase tracking-wider font-semibold text-white/75 block">
              Manufacturing Partner
            </span>
            <span className="font-bold text-white text-sm sm:text-base tracking-tight block mt-0.5">
              {rfq.manufacturerName}
            </span>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-5xl mx-auto mt-6 px-4 space-y-6">
        {/* Project Information - 5 Executive KPI Blocks */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* 1. Offer ID */}
          <div className="bg-card rounded-xl border border-border/70 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-muted-foreground tracking-wider block">
              Offer ID
            </span>
            <div className="mt-1.5">
              <span className="font-mono font-bold text-sm text-primary block truncate" title={rfq.id}>
                {rfq.id}
              </span>
              <span className="text-[10px] text-muted-foreground block mt-0.5">
                Official RFQ Tender
              </span>
            </div>
          </div>

          {/* 2. Project ID / SAP */}
          <div className="bg-card rounded-xl border border-border/70 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-muted-foreground tracking-wider block">
              Project ID / SAP
            </span>
            <div className="mt-1.5">
              <span className="font-bold text-sm text-foreground block truncate" title={rfq.project}>
                {rfq.project}
              </span>
              <span className="font-mono text-[10px] text-muted-foreground block mt-0.5 truncate">
                SAP: {tcoData?.projectKey || `PRJ-${(rfq.project || "NDX").replace(/\s+/g, "").substring(0, 5).toUpperCase()}-01`}
              </span>
            </div>
          </div>

          {/* 3. Milestone */}
          <div className="bg-card rounded-xl border border-border/70 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-muted-foreground tracking-wider block">
              Milestone
            </span>
            <div className="mt-1.5">
              <span className="font-semibold text-sm text-foreground block truncate">
                M1 - Quotation
              </span>
              <span className="text-[10px] text-primary font-medium block mt-0.5">
                Target: Q2 2027
              </span>
            </div>
          </div>

          {/* 4. Tower Type */}
          <div className="bg-card rounded-xl border border-border/70 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-muted-foreground tracking-wider block">
              Tower Type
            </span>
            <div className="mt-1.5">
              <span className="font-bold text-xs text-foreground block truncate" title={rfq.model}>
                {rfq.model}
              </span>
              <span className="text-[10px] text-muted-foreground block mt-0.5">
                {tcoSpecs?.towerVariant ? `Variant ${tcoSpecs.towerVariant}` : "Steel Tubular"}
              </span>
            </div>
          </div>

          {/* 5. Tower Quantity */}
          <div className="bg-card rounded-xl border border-primary/25 bg-primary/5 p-3.5 shadow-xs flex flex-col justify-between col-span-2 sm:col-span-1">
            <span className="text-[10.5px] uppercase font-semibold text-primary tracking-wider block">
              Tower Quantity
            </span>
            <div className="mt-1.5">
              <span className="font-bold text-base text-primary font-mono block">
                {totalWTG} {totalWTG === 1 ? "Tower" : "Towers"} (WTG)
              </span>
              <span className="text-[10px] text-primary/80 font-medium block mt-0.5">
                Complete Sets Scope
              </span>
            </div>
          </div>
        </div>

        {/* 5 CONTRACT & CONVERSION SECTIONS (FULL-WIDTH ACCORDION) */}
        <div className="space-y-3">
          {/* Quick Expand / Collapse Controls */}
          <div className="flex items-center justify-between text-xs text-muted-foreground px-1 pb-1">
            <span>Direct buy & conversion contracts ({expandedCount}/5 expanded)</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={expandAll}
                className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
              >
                Expand all
              </Button>
              <span className="text-muted-foreground/30">•</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={collapseAll}
                className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
              >
                Collapse all
              </Button>
            </div>
          </div>

          {/* 1. STEEL PLATES CONTRACT */}
          <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
            <div
              onClick={() => toggleContractExpanded("steel")}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                {expandedContracts.steel ? (
                  <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                  <Layers className="h-4 w-4 text-primary" /> 1. STEEL PLATES CONTRACT
                </span>
                {netSteel > 0 && (
                  <Badge variant="secondary" className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/25">
                    Demand: {netSteel.toLocaleString()} t Net (~{effectiveGross.toLocaleString()} t Gross)
                  </Badge>
                )}
                {steelAllocations.length > 1 ? (
                  <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                    {steelAllocations.length} Contracts • {steelAllocations.map((a) => `${a.supplierName || "—"}: ${a.allocatedQty || 0}t`).join(" + ")}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                    {steelAllocations[0]?.supplierName || "Ilsenburger"} • {steelAllocations[0]?.contractId || "65568ed5-c758-47a1-bd1a-e513e638aba7"}
                  </Badge>
                )}
                {steelEstimatedCost > 0 && (
                  <Badge variant="secondary" className="text-[10px] font-mono font-semibold text-foreground bg-muted/50 border border-border/60">
                    €{steelEstimatedCost.toLocaleString()}
                  </Badge>
                )}
              </div>
            </div>

            {expandedContracts.steel && (
              <div className="p-4 pt-3 space-y-4 border-t border-border/40 bg-muted/5">
                {/* 1. Scrap & Material Flow Visualizer */}
                <div className="bg-card rounded-xl border border-border/70 p-4 shadow-xs">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    {/* Left: Net Weight */}
                    <div className="flex-1 w-full bg-muted/30 rounded-lg p-3.5 border border-border/50">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Net Steel Weight
                        </span>
                      </div>
                      <div className="font-mono font-bold text-xl text-foreground mt-1.5">
                        {netSteel.toLocaleString()} <span className="text-sm font-sans font-normal text-muted-foreground">t Net</span>
                      </div>
                      <p className="text-[10.5px] text-muted-foreground mt-1.5 leading-tight">
                        Weight estimated by Nordex
                      </p>
                    </div>

                    {/* Middle: Scrap Flow Connector */}
                    <div className="flex items-center justify-center shrink-0 px-2 text-center">
                      <div className="flex items-center gap-1.5 bg-primary/10 border border-primary/25 text-primary px-3 py-1 rounded-full text-xs font-mono font-bold whitespace-nowrap">
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>
                          +{displayScrap}% Scrap (+{displayDiff.toLocaleString()} t)
                        </span>
                      </div>
                    </div>

                    {/* Right: Gross Weight (Editable by Tower Manufacturer) */}
                    <div className="flex-1 w-full bg-primary/5 rounded-lg p-3.5 border border-primary/25">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                          Gross Steel Required
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          <Input
                            type="number"
                            min={netSteel}
                            value={grossInput}
                            onChange={(e) => handleGrossInputChange(e.target.value)}
                            onBlur={handleGrossInputBlur}
                            className="h-9 w-32 font-mono font-bold text-lg text-primary bg-background border-primary/40 focus:border-primary pr-2"
                          />
                          <span className="font-mono font-bold text-xs text-primary">t Gross</span>
                        </div>
                        {Math.abs(parseFloat(displayScrap || "0") - 3.0) >= 0.05 && (
                          <button
                            type="button"
                            onClick={resetToSuggestedScrap}
                            className="text-[10px] text-primary hover:underline font-mono ml-auto"
                            title="Reset to 3.0% suggested default"
                          >
                            Reset (3%)
                          </button>
                        )}
                      </div>

                      <p className="text-[10.5px] text-muted-foreground mt-1.5 leading-tight">
                        Weight estimated by Tower Manufacturer
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2. Sourcing & Logistics Matrix */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-primary" />
                      Steel Sourcing & Port Delivery Terms
                    </span>
                    <Badge variant="outline" className="text-[10.5px] font-mono bg-muted/30">
                      {steelAllocations.length} {steelAllocations.length === 1 ? "Supply Contract" : "Supply Contracts"}
                    </Badge>
                  </div>

                  <div className="space-y-4">
                    {steelAllocations.map((alloc, idx) => {
                      const contractDetails = (steelContractsDB || []).find(
                        (c: any) => c.id === alloc.contractId || c.contractName === alloc.contractId || (alloc.supplierName && c.supplierName === alloc.supplierName)
                      ) || (steelContractsDB?.[0]);

                      const supplierDisplay = alloc.supplierName || contractDetails?.supplierName || "Ilsenburger";
                      const contractNameDisplay = contractDetails?.contractName || alloc.contractId || "Ilsenburger-2026-02";
                      const orderCutOff = contractDetails?.orderCutOffDate 
                        ? (isNaN(Number(contractDetails.orderCutOffDate)) ? String(contractDetails.orderCutOffDate) : `${contractDetails.orderCutOffDate} weeks`)
                        : "8 weeks";
                      const prodLeadTime = contractDetails?.productionTimeWeeks
                        ? (isNaN(Number(contractDetails.productionTimeWeeks)) ? String(contractDetails.productionTimeWeeks) : `${contractDetails.productionTimeWeeks} weeks`)
                        : "12 weeks";
                      const currencyDisplay = contractDetails?.primaryCurrency || "EUR";
                      const destPortDisplay = contractDetails?.portOfDestination || alloc.portOfEntry || rfq?.steelPortOfEntry || "Rotterdam / Bilbao Port";
                      const contractIncoterm = contractDetails?.incoterm || alloc.incoterm || rfq?.steelIncoterm || "FCA";

                      // Determine allocated towers for this contract dynamically
                      const totalAllocQty = steelAllocations.reduce((acc, a) => acc + (Number(a.allocatedQty) || 0), 0) || netSteel || 1;
                      const allocQty = Number(alloc.allocatedQty) || 0;
                      const contractTowers = alloc.allocatedTowers ? Number(alloc.allocatedTowers) : (
                        steelAllocations.length === 1 ? totalWTG : Math.max(1, Math.round(totalWTG * (allocQty / totalAllocQty)))
                      );

                      const pricesList = contractDetails?.currencies && contractDetails.currencies.length > 0
                        ? contractDetails.currencies
                        : [
                            { type: "Base Price", basePrice: 900, currency: "EUR", conditions: "Heavy plates according to EN 10025-2/3" }
                          ];
                      const primaryBasePrice = Number(pricesList?.[0]?.basePrice) || 900;

                      // Surcharges breakdown: filter batch tiers to only the applicable tier for contractTowers
                      const allSurcharges = contractDetails?.surcharges && contractDetails.surcharges.length > 0
                        ? contractDetails.surcharges
                        : [];

                      const batchRows = allSurcharges.filter(
                        (s: any) => (s.type || "").toLowerCase().replace(/[- ]/g, "_") === "tower_batch"
                      );
                      const nonBatchRows = allSurcharges.filter(
                        (s: any) => (s.type || "").toLowerCase().replace(/[- ]/g, "_") !== "tower_batch"
                      );

                      // Match the applicable batch tier
                      const activeBatchRow = batchRows.find((r: any) => {
                        const desc = (r.description || "").toLowerCase();
                        if (contractTowers === 1) return /1\s*(tower|torre)/i.test(desc) && !/>|\+|more/.test(desc);
                        if (contractTowers === 2) return /2\s*(tower|torre)/i.test(desc);
                        if (contractTowers === 3) return /3\s*(tower|torre)/i.test(desc);
                        if (contractTowers === 4) return /4\s*(tower|torre)/i.test(desc);
                        return /(>|\+|more|más|mayor)\s*4/i.test(desc);
                      });

                      const fallbackBatchAmount = contractTowers === 1 ? 80 : contractTowers === 2 ? 50 : contractTowers === 3 ? 30 : contractTowers === 4 ? 15 : 0;
                      const tierName = contractTowers > 4 ? "> 4 Towers" : `${contractTowers} ${contractTowers === 1 ? "Tower" : "Towers"}`;

                      const applicableBatchSurcharge = batchRows.length > 0 || allSurcharges.length === 0 ? {
                        id: activeBatchRow?.id || "batch-tier-surcharge",
                        type: "Tower Batch Surcharge",
                        amount: activeBatchRow !== undefined ? Number(activeBatchRow.amount) : fallbackBatchAmount,
                        currency: activeBatchRow?.currency || currencyDisplay,
                        description: `${tierName} (Applied for ${contractTowers} ${contractTowers === 1 ? "Tower" : "Towers"} allocated)`,
                        isIndexed: false,
                        appliedRule: `${contractTowers} WTG volume tier`,
                      } : null;

                      const applicableSurcharges = [
                        ...(applicableBatchSurcharge ? [applicableBatchSurcharge] : []),
                        ...nonBatchRows
                      ];

                      const totalSurchargesAmount = applicableSurcharges.reduce((acc: number, s: any) => acc + (Number(s.amount) || 0), 0);
                      const effectivePlateRate = primaryBasePrice + totalSurchargesAmount;

                      const minThick = contractDetails?.plateConditions?.minThickness || 15;
                      const maxThick = contractDetails?.plateConditions?.maxThickness || 80;
                      const maxWidth = contractDetails?.plateConditions?.maxWidth || 3800;
                      const maxLength = contractDetails?.plateConditions?.maxLength || 18000;
                      const maxWeight = contractDetails?.plateConditions?.maxWeight || 25;
                      const steelGrades = contractDetails?.plateConditions?.steelGrades && contractDetails.plateConditions.steelGrades.length > 0
                        ? contractDetails.plateConditions.steelGrades.join(", ")
                        : "Standard EN 10025-S355, S355NL, S355ML";

                      return (
                        <div
                          key={alloc.id || idx}
                          className="bg-card rounded-xl border border-border/80 p-4 sm:p-5 shadow-xs space-y-4"
                        >
                          {/* 1. Contract Header Row */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border/50">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <span className="font-mono font-bold text-xs bg-primary/10 text-primary px-2 py-0.5 rounded">
                                #{idx + 1}
                              </span>
                              <span className="font-bold text-sm sm:text-base text-foreground">
                                {supplierDisplay}
                              </span>
                              <Badge variant="outline" className="font-mono text-xs bg-muted/40 text-foreground border-border/70 flex items-center gap-1.5 px-2.5 py-1">
                                <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                                <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider">Contract No:</span>
                                <span className="font-bold">{contractNameDisplay}</span>
                              </Badge>
                            </div>
                            {steelAllocations.length > 1 && (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground">Contract Allocation:</span>
                                <Badge variant="secondary" className="font-mono font-bold text-xs bg-primary/10 text-primary border-primary/20">
                                  {alloc.allocatedQty ? Number(alloc.allocatedQty).toLocaleString() : Math.round(effectiveGross).toLocaleString()} t Gross
                                </Badge>
                              </div>
                            )}
                          </div>

                          {/* 2. General Commercial Terms (4 Operational Cards) */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground">
                              <span className="flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 text-primary" />
                                General Commercial Terms
                              </span>
                              <span className="text-[10px] text-muted-foreground font-mono">Contract Basis</span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                              <div className="p-3 rounded-lg bg-muted/20 border border-border/50 flex flex-col justify-between">
                                <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider mb-1">Incoterm & Destination</div>
                                <div>
                                  <span className="font-bold text-foreground text-xs">{contractIncoterm}</span>
                                  <span className="text-[11px] text-muted-foreground block truncate" title={destPortDisplay}>
                                    {destPortDisplay}
                                  </span>
                                </div>
                              </div>

                              <div className="p-3 rounded-lg bg-muted/20 border border-border/50 flex flex-col justify-between">
                                <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider mb-1">Settlement Currency</div>
                                <div className="font-bold text-foreground text-xs">
                                  {currencyDisplay === "EUR" ? "EUR (€)" : currencyDisplay}
                                </div>
                              </div>

                              <div className="p-3 rounded-lg bg-muted/20 border border-border/50 flex flex-col justify-between">
                                <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider mb-1">Order Cut-Off</div>
                                <div className="font-bold text-foreground text-xs font-mono">
                                  {orderCutOff}
                                </div>
                              </div>

                              <div className="p-3 rounded-lg bg-muted/20 border border-border/50 flex flex-col justify-between">
                                <div className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider mb-1">Production Lead Time</div>
                                <div className="font-bold text-foreground text-xs font-mono">
                                  {prodLeadTime}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* 3. Contract Price Details (Direct Linear Breakdown) */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground">
                              <span>
                                Contract Price Details
                              </span>
                              <Badge variant="outline" className="text-[10.5px] font-mono font-bold bg-primary/5 text-primary border-primary/25">
                                {contractTowers} {contractTowers === 1 ? "TOWER" : "TOWERS"}
                              </Badge>
                            </div>

                            <div className="bg-muted/15 border border-border/70 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
                              {/* 1. Base Price */}
                              <div className="flex items-center justify-between gap-4 text-xs sm:text-sm">
                                <span className="font-semibold text-foreground">
                                  Base Price (Plate Steel)
                                </span>
                                <span className="font-mono font-bold text-foreground tabular-nums">
                                  {currencyDisplay} {primaryBasePrice.toLocaleString("en-US", { minimumFractionDigits: 2 })} / t
                                </span>
                              </div>

                              {/* 2. Applicable Batch Surcharge */}
                              {applicableBatchSurcharge && (
                                <div className="flex items-start justify-between gap-4 text-xs sm:text-sm">
                                  <div>
                                    <span className="font-semibold text-foreground block">
                                      {applicableBatchSurcharge.type}
                                    </span>
                                    <span className="text-[11px] text-muted-foreground block mt-0.5">
                                      Volume tier {tierName}
                                    </span>
                                  </div>
                                  <span className="font-mono font-bold tabular-nums">
                                    <span className={(Number(applicableBatchSurcharge.amount) || 0) === 0 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}>
                                      +{(Number(applicableBatchSurcharge.amount) || 0) === 0 ? `${currencyDisplay} 0.00` : `${currencyDisplay} ${(Number(applicableBatchSurcharge.amount) || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}`} / t
                                    </span>
                                  </span>
                                </div>
                              )}

                              {/* 2b. Other non-batch surcharges if present */}
                              {nonBatchRows.map((s: any, sIdx: number) => (
                                <div key={s.id || sIdx} className="flex items-start justify-between gap-4 text-xs sm:text-sm">
                                  <div>
                                    <span className="font-semibold text-foreground capitalize block">
                                      {s.type}
                                    </span>
                                    {s.description && (
                                      <span className="text-[11px] text-muted-foreground block mt-0.5">
                                        {s.description}
                                      </span>
                                    )}
                                  </div>
                                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                                    +{s.currency || currencyDisplay} {(Number(s.amount) || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} / t
                                  </span>
                                </div>
                              ))}

                              {/* Divider Line */}
                              <div className="border-t border-border/80 pt-3">
                                {/* 3. Total Steel Price */}
                                <div className="flex items-center justify-between gap-4">
                                  <span className="font-bold text-xs sm:text-sm uppercase tracking-wider text-foreground">
                                    Total Steel Price
                                  </span>
                                  <span className="font-mono font-bold text-base sm:text-lg text-primary tabular-nums">
                                    {currencyDisplay} {effectivePlateRate.toLocaleString("en-US", { minimumFractionDigits: 2 })} / t
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>


                          {/* 6. Plate Technical Dimensions & Supported Steel Grades */}
                          <div className="p-3 rounded-lg bg-muted/15 border border-border/50 text-xs space-y-2">
                            <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 text-primary" />
                              Plate Technical Dimensions & Supported Steel Grades
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                              <div>Thickness: <strong className="text-foreground font-mono">{minThick} – {maxThick} mm</strong></div>
                              <div>Max Width: <strong className="text-foreground font-mono">{maxWidth.toLocaleString()} mm</strong></div>
                              <div>Max Length: <strong className="text-foreground font-mono">{maxLength.toLocaleString()} mm</strong></div>
                              <div>Max Weight: <strong className="text-foreground font-mono">{maxWeight} t</strong></div>
                              <div className="col-span-2 sm:col-span-1">Steel Grades: <strong className="text-foreground font-mono truncate block" title={steelGrades}>{steelGrades}</strong></div>
                            </div>
                            {contractDetails?.additionalConditions && (
                              <div className="text-[11px] text-muted-foreground bg-muted/20 p-2 rounded border border-border/40">
                                <strong className="text-foreground">Additional Conditions: </strong> {contractDetails.additionalConditions}
                              </div>
                            )}
                          </div>

                          {/* 7. RFQ Delivery Logistics & Port Terms (Additional Parameters) */}
                          <div className="space-y-1.5 pt-2 border-t border-border/50">
                            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground">
                              <span className="flex items-center gap-1.5">
                                <Truck className="w-3.5 h-3.5 text-primary" />
                                Steel Supply Conditions & Port Logistics (Contract Basis)
                              </span>
                              <span className="text-[10px] text-muted-foreground">RFQ Sourcing Terms</span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                              <div className="p-2 bg-muted/30 rounded-lg border border-border/50">
                                <span className="text-[9.5px] text-muted-foreground uppercase font-semibold block">Port of Entry</span>
                                <span className="font-semibold font-mono text-foreground text-[11px] mt-0.5 block truncate" title={alloc.portOfEntry || rfq?.steelPortOfEntry || "Rotterdam / Bilbao Port"}>
                                  {alloc.portOfEntry || rfq?.steelPortOfEntry || "Rotterdam / Bilbao Port"}
                                </span>
                              </div>

                              <div className="p-2 bg-muted/30 rounded-lg border border-border/50">
                                <span className="text-[9.5px] text-muted-foreground uppercase font-semibold block">Delivery Incoterm</span>
                                <span className="font-semibold font-mono text-foreground text-[11px] mt-0.5 block">
                                  {alloc.incoterm || rfq?.steelIncoterm || "FCA"}
                                </span>
                              </div>

                              <div className="p-2 bg-muted/30 rounded-lg border border-border/50">
                                <span className="text-[9.5px] text-muted-foreground uppercase font-semibold block">Logistic Cost</span>
                                <span className="font-semibold font-mono text-foreground text-[11px] mt-0.5 block">
                                  €{Number(alloc.logisticCost ?? rfq?.steelLogisticCost ?? 200).toFixed(0)}/t
                                </span>
                              </div>

                              <div className="p-2 bg-muted/30 rounded-lg border border-border/50">
                                <span className="text-[9.5px] text-muted-foreground uppercase font-semibold block">Exchange Rate</span>
                                <span className="font-semibold font-mono text-foreground text-[11px] mt-0.5 block">
                                  {Number(alloc.exchangeRate ?? rfq?.steelExchangeRate ?? 1.0).toFixed(4)} EUR
                                </span>
                              </div>

                              <div className="p-2 bg-muted/30 rounded-lg border border-border/50">
                                <span className="text-[9.5px] text-muted-foreground uppercase font-semibold block">Handling Fee</span>
                                <span className="font-semibold font-mono text-foreground text-[11px] mt-0.5 block">
                                  {(Number(alloc.handlingFeeRate ?? rfq?.steelHandlingFeeRate ?? 0.02) * 100).toFixed(1)}%
                                </span>
                              </div>

                              <div className="p-2 bg-muted/30 rounded-lg border border-border/50">
                                <span className="text-[9.5px] text-muted-foreground uppercase font-semibold block">Anti-Dumping</span>
                                <span className="font-semibold font-mono text-foreground text-[11px] mt-0.5 block">
                                  {(Number(alloc.antiDumping ?? rfq?.steelAntiDumping ?? 0) * 100).toFixed(1)}%
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Partner Action Required: Customs Tariff */}
                <div className="bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent rounded-xl border border-emerald-500/30 p-4 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                          <BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          Partner Action Required: Local Customs Tariff
                        </span>
                        <Badge variant="outline" className="text-[10px] bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-semibold">
                          Defined by TM
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground max-w-xl leading-relaxed">
                        Specify the applicable customs tariff percentage for raw heavy steel plates imported at your factory location. This rate will be factored into the final landed cost.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="relative flex items-center w-36">
                        <Input
                          type="text"
                          value={steelTariff}
                          onChange={(e) => setSteelTariff(e.target.value)}
                          placeholder="e.g. 0.0% or 3.7%"
                          className="h-9 text-sm font-mono font-bold bg-background pr-8 border-emerald-500/40 focus:border-emerald-500"
                        />
                        <span className="absolute right-3 text-xs text-muted-foreground font-semibold pointer-events-none">
                          %
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. FLANGES CONTRACT */}
          <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
            <div
              onClick={() => toggleContractExpanded("flanges")}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                {expandedContracts.flanges ? (
                  <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                  <CircleDot className="h-4 w-4 text-primary" /> 2. FLANGES CONTRACT
                </span>
                <Badge variant="secondary" className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/25">
                  Demand: {totalWTG} complete sets
                </Badge>
                {flangesAllocations.length > 1 ? (
                  <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                    {flangesAllocations.length} Contracts • {flangesAllocations.map((a) => `${a.supplierName || "—"}: ${a.allocatedQty || 0} sets`).join(" + ")}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                    {flangesAllocations[0]?.supplierName || "Wuxi Paike New Materials Technology Co., Ltd"} • {flangesAllocations[0]?.contractId || "dcea65a7-f702-4c66-a16d-5b2c10c641bc"}
                  </Badge>
                )}
                {flangesEstimatedCost > 0 && (
                  <Badge variant="secondary" className="text-[10px] font-mono font-semibold text-foreground bg-muted/50 border border-border/60">
                    €{flangesEstimatedCost.toLocaleString()}
                  </Badge>
                )}
              </div>
            </div>

            {expandedContracts.flanges && (
              <div className="p-4 pt-3 space-y-4 border-t border-border/40 bg-muted/5">
                <div className="space-y-2">
                  <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px]">
                    Allocated Flanges Supply Contracts
                  </span>
                  <div className="space-y-2">
                    {flangesAllocations.map((alloc, idx) => (
                      <div key={alloc.id || idx} className="p-3 rounded-lg bg-card border border-border/70 flex flex-col sm:flex-row justify-between sm:items-center gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-primary font-mono">#{idx + 1}</span>
                          <span className="font-semibold text-foreground">{alloc.supplierName || "Wuxi Paike New Materials Technology Co., Ltd"}</span>
                          <span className="text-muted-foreground font-mono text-[11px]">({alloc.contractId || "dcea65a7-f702-4c66-a16d-5b2c10c641bc"})</span>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px]">
                          <span className="text-muted-foreground">Scope: <strong className="text-foreground">{alloc.allocatedQty || totalWTG} complete sets</strong></span>
                          <span className="text-muted-foreground">Delivery: <strong className="text-foreground">CIP (Workshop Gate)</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Flanges Currency & Exchange Rate (TM Key-in) */}
                <div className="p-3.5 bg-muted/30 rounded-lg border border-border/70 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="font-semibold text-foreground text-xs flex items-center gap-1.5">
                        <span>Flanges Contract Currency</span>
                        <span className="text-[10px] bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 px-1.5 py-0.5 rounded font-mono font-medium">
                          TM Selected
                        </span>
                      </span>
                      <p className="text-[10.5px] text-muted-foreground">
                        Select the settlement currency applicable to your flange contract and foreign exchange rate.
                      </p>
                    </div>

                    <select
                      value={flangeCurrency}
                      onChange={(e) => {
                        const newCur = e.target.value;
                        setFlangeCurrency(newCur);
                        if (newCur === "EUR") setFlangeFxRate(1.0);
                        else if (newCur === "USD" && flangeFxRate === 1.0) setFlangeFxRate(1.08);
                        else if (newCur === "RMB" && flangeFxRate === 1.0) setFlangeFxRate(7.82);
                      }}
                      className="h-8 text-xs bg-background border border-border rounded px-3 font-semibold text-foreground focus:ring-1 focus:ring-primary shadow-xs w-36"
                    >
                      <option value="EUR">EUR (€)</option>
                      <option value="USD">USD ($)</option>
                      <option value="RMB">RMB (¥)</option>
                    </select>
                  </div>

                  {flangeCurrency !== "EUR" ? (
                    <div className="p-3 bg-background rounded-lg border border-border/60 space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <label className="font-semibold text-foreground flex items-center gap-1.5">
                          <span>Exchange Rate (Key-in by TM)</span>
                          <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.5 rounded font-mono font-medium">
                            EUR / {flangeCurrency}
                          </span>
                        </label>
                      </div>
                      <div className="relative flex items-center max-w-xs">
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
                      <p className="text-[10.5px] text-muted-foreground leading-tight">
                        Key in the exchange rate applied to convert flange contract costs into your EUR quote.
                      </p>
                    </div>
                  ) : (
                    <p className="text-[10.5px] text-muted-foreground">
                      Contract denominated in EUR. No foreign exchange conversion required (1.00).
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 3. DOOR FRAMES CONTRACT */}
          <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
            <div
              onClick={() => toggleContractExpanded("doorframes")}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                {expandedContracts.doorframes ? (
                  <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                  <DoorClosed className="h-4 w-4 text-primary" /> 3. DOOR FRAMES CONTRACT
                </span>
                <Badge variant="secondary" className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/25">
                  Demand: {totalWTG} sets
                </Badge>
                {doorFramesAllocations.length > 1 ? (
                  <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                    {doorFramesAllocations.length} Contracts • {doorFramesAllocations.map((a) => `${a.supplierName || "—"}: ${a.allocatedQty || 0} sets`).join(" + ")}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                    {doorFramesAllocations[0]?.supplierName || "Mock Door Frames Supplier"} • {doorFramesAllocations[0]?.contractId || "8cc7d608-c067-4915-92a9-be4b01b90125"}
                  </Badge>
                )}
                <Badge variant="secondary" className="text-[10px] font-mono font-semibold text-foreground bg-muted/50 border border-border/60">
                  €{doorFramesEstimatedCost.toLocaleString()}
                </Badge>
              </div>
            </div>

            {expandedContracts.doorframes && (
              <div className="p-4 pt-3 space-y-4 border-t border-border/40 bg-muted/5">
                <div className="space-y-2">
                  <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px]">
                    Allocated Door Frames Supply Contracts
                  </span>
                  <div className="space-y-2">
                    {doorFramesAllocations.map((alloc, idx) => (
                      <div key={alloc.id || idx} className="p-3 rounded-lg bg-card border border-border/70 flex flex-col sm:flex-row justify-between sm:items-center gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-primary font-mono">#{idx + 1}</span>
                          <span className="font-semibold text-foreground">{alloc.supplierName || "Mock Door Frames Supplier"}</span>
                          <span className="text-muted-foreground font-mono text-[11px]">({alloc.contractId || "8cc7d608-c067-4915-92a9-be4b01b90125"})</span>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px]">
                          <span className="text-muted-foreground">Scope: <strong className="text-foreground">{alloc.allocatedQty || totalWTG} sets</strong></span>
                          <span className="text-muted-foreground">Delivery: <strong className="text-foreground">FCA / DAP Workshop Gate</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Door Frame TCO Technical Specifications */}
                <div className="p-3.5 bg-muted/30 rounded-lg border border-border/70 space-y-2 text-xs">
                  <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px] block">
                    Technical Directives (TCO Specs)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-2.5 bg-background rounded-lg border border-border/60 space-y-1">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase block">Security Door Lock</span>
                      <div className="font-medium text-foreground text-[11px]">{tcoSpecs?.doorLock || "Heavy-Duty Security 3-Point Lock"}</div>
                    </div>
                    <div className="p-2.5 bg-background rounded-lg border border-border/60 space-y-1">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase block">Open Door Detection</span>
                      <div className="font-medium text-foreground text-[11px]">{tcoSpecs?.openDoorDetection || "Microswitch wired to bottom cabinet SCADA"}</div>
                    </div>
                    <div className="p-2.5 bg-background rounded-lg border border-border/60 space-y-1">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase block">Corrosion Protection</span>
                      <div className="font-medium text-foreground text-[11px]">{tcoSpecs?.paintingSystem || rfq?.paintingSystem || "ISO 12944 C5-M High Durability"}</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. TOWER INTERNALS */}
          <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
            <div
              onClick={() => toggleContractExpanded("internals")}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                {expandedContracts.internals ? (
                  <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                  <Boxes className="h-4 w-4 text-primary" /> 4. TOWER INTERNALS
                </span>
                <Badge variant="secondary" className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/25">
                  Demand: {totalWTG} WTG lots
                </Badge>
                <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                  {internalsAllocations[0]?.supplierName || "Lynxeo"} • {internalsAllocations[0]?.contractId || "CTR-2027-LYNXEO-01"}
                </Badge>
                <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                  {internalsMfrComponents.length} Components
                </Badge>
              </div>
            </div>

            {expandedContracts.internals && (
              <div className="p-4 pt-3 space-y-4 border-t border-border/40 bg-muted/5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Tower Internals Components & Extra BOM Scope
                    </h4>
                    <p className="text-[11px] text-muted-foreground">
                      Physical internals bill of materials derived from tower model. All components listed below are delivered to the tower manufacturer for in-shop pre-assembly.
                    </p>
                  </div>
                  <Badge variant="outline" className="text-xs font-mono font-bold bg-muted/30 shrink-0">
                    {internalsMfrComponents.length} Scope Items
                  </Badge>
                </div>

                <div className="border border-border rounded-xl overflow-hidden bg-card/60">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow className="h-8">
                        <TableHead className="text-xs font-semibold pl-4">Component / Internals Scope</TableHead>
                        <TableHead className="text-xs font-semibold">Delivery Destination</TableHead>
                        <TableHead className="text-xs font-semibold text-center w-28">Quantity</TableHead>
                        <TableHead className="text-xs font-semibold text-right pr-4 w-32">Scope Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {internalsMfrComponents.map((item) => (
                        <TableRow key={item.id} className="h-8 border-b border-border/50 hover:bg-muted/20">
                          <TableCell className="text-xs font-medium pl-4 py-2 text-foreground">
                            {item.name}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground py-2">
                            <span className="inline-flex items-center gap-1 text-[11px] bg-primary/10 text-primary px-2 py-0.5 rounded font-medium">
                              To Tower Manufacturer
                            </span>
                          </TableCell>
                          <TableCell className="text-xs font-mono text-center py-2 font-bold">
                            {item.qty} {item.unit || "lots"}
                          </TableCell>
                          <TableCell className="text-xs text-right pr-4 py-2 font-mono text-muted-foreground">
                            Included in Master Contract
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* TCO Elevator & Fall Arrest specs */}
                {tcoSpecs && (
                  <div className="p-3.5 bg-muted/30 rounded-lg border border-border/70 text-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-2.5 bg-background rounded-lg border border-border/60 space-y-1">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase block">Internal Lift Specification</span>
                      <div className="font-medium text-foreground text-[11px]">{tcoSpecs.elevator || "Avanti / Dual Lift System"}</div>
                    </div>
                    <div className="p-2.5 bg-background rounded-lg border border-border/60 space-y-1">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase block">Ladder Fall Arrest Rail</span>
                      <div className="font-medium text-foreground text-[11px]">{tcoSpecs.fallArrest || "Integrated center-rail arrest system"}</div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 5. CONVERSION */}
          <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
            <div
              onClick={() => toggleContractExpanded("conversion")}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                {expandedContracts.conversion ? (
                  <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                  <Factory className="h-4 w-4 text-primary" /> 5. CONVERSION
                </span>
                <Badge variant="secondary" className="text-[10px] font-mono bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/25">
                  12 Concepts
                </Badge>
                <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                  {rfq.prefillMatchTier === "cra" ? "CRA Framework Agreement" : "SPOT Order (FCA Market Rate)"}
                </Badge>
                <Badge variant="outline" className="text-[10px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                  {offeredIncoterm} (Workshop Gate)
                </Badge>
                <Badge variant="secondary" className="text-[10px] font-mono font-semibold text-foreground bg-muted/50 border border-border/60">
                  €{costPerTower.toLocaleString(undefined, { maximumFractionDigits: 0 })} / wtg
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-primary font-mono hidden sm:inline">
                  Total: €{totalProjectCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
            </div>

            {expandedContracts.conversion && (
              <div className="p-4 pt-3 space-y-6 border-t border-border/40 bg-muted/5">
                {/* Pre-fill CRA or SPOT Match Banner */}
                {rfq.prefillMatchTier && (
                  <Card className={`shadow-xs overflow-hidden ${
                    rfq.prefillMatchTier === "cra"
                      ? "border-purple-500/40 bg-purple-500/5 dark:bg-purple-950/20"
                      : "border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-950/20"
                  }`}>
                    <CardContent className="p-4">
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
                            className={`shadow-xs text-xs font-semibold h-9 px-4 flex items-center gap-2 ${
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

                {/* 12 Conversion Processes Table */}
                <Card className="border-border shadow-xs overflow-hidden">
                  <CardHeader className="bg-muted/40 pb-3 pt-3 px-4 border-b border-border/60">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <CardTitle className="text-sm font-bold text-foreground uppercase tracking-wide">
                            Tower Conversion Manufacturing Operations
                          </CardTitle>
                          <Badge variant="outline" className="font-mono text-[10.5px] bg-primary/10 text-primary border-primary/25">
                            12 Official Processes
                          </Badge>
                        </div>
                        <CardDescription className="text-xs mt-0.5">
                          Enter your unit manufacturing costs per tower (€/tower) for each fabrication process.
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="bg-background border border-border px-3 py-1.5 rounded-lg text-right">
                          <div className="text-[10px] text-muted-foreground uppercase font-semibold">Total ({totalWTG} WTG)</div>
                          <div className="text-sm font-bold text-foreground font-mono">
                            € {totalProjectCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                        </div>
                        <div className="bg-primary text-primary-foreground px-3.5 py-1.5 rounded-lg text-right shadow-xs">
                          <div className="text-[10px] opacity-80 uppercase font-semibold">Cost per Tower</div>
                          <div className="text-base font-bold font-mono">
                            € {costPerTower.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/30">
                          <TableHead className="w-12 text-center text-xs">#</TableHead>
                          <TableHead className="text-xs">Manufacturing Process / Operation</TableHead>
                          <TableHead className="text-right w-48 text-xs">Cost per Tower (€/tower)</TableHead>
                          <TableHead className="text-right w-48 text-xs pr-4">Project Total (€)</TableHead>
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
                </Card>

                {/* Offered Incoterm & Commercial Discounts */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Offered Incoterm */}
                  <div className="p-4 bg-card rounded-xl border border-border/70 space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-semibold text-foreground uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <Truck className="w-4 h-4 text-primary" /> Offered Incoterm
                      </span>
                      <span className="text-[10px] bg-primary/10 text-primary border border-primary/20 px-1.5 py-0.5 rounded font-mono font-medium">
                        TM Selected
                      </span>
                    </div>
                    <select
                      value={offeredIncoterm}
                      onChange={(e) => setOfferedIncoterm(e.target.value)}
                      className="w-full h-9 text-xs bg-background border border-border rounded-lg px-3 font-semibold text-foreground focus:ring-1 focus:ring-primary shadow-xs"
                    >
                      <option value="EXW">EXW (Ex Works Factory)</option>
                      <option value="FCA">FCA (Free Carrier)</option>
                      <option value="DAP">DAP (Delivered at Place)</option>
                    </select>
                    <p className="text-[10.5px] text-muted-foreground leading-tight">
                      Specify the delivery condition and Incoterm basis for your tower manufacturing quotation.
                    </p>
                  </div>

                  {/* Volume Discounts */}
                  <div className="p-4 bg-card rounded-xl border border-border/70 space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <Checkbox
                        id="has-discount"
                        checked={hasDiscount}
                        onCheckedChange={(checked) => setHasDiscount(Boolean(checked))}
                        className="mt-0.5"
                      />
                      <div className="grid gap-0.5 leading-tight">
                        <label htmlFor="has-discount" className="text-xs font-semibold cursor-pointer text-foreground">
                          Volume rebates or payment discounts?
                        </label>
                        <p className="text-[10.5px] text-muted-foreground">
                          Check to specify commercial discount terms, prompt payment milestones, or batch incentives.
                        </p>
                      </div>
                    </div>

                    {hasDiscount && (
                      <div className="space-y-1 pt-1">
                        <Textarea
                          value={discountTerms}
                          onChange={(e) => setDiscountTerms(e.target.value)}
                          placeholder="e.g. 2% discount for payments within 14 days, or €2,500/tower discount if total volume exceeds 15 towers..."
                          className="text-xs min-h-[60px] bg-background"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Contractual Manufacturing Directives (TCO 'YES' Items) */}
                {tcoSpecs && (
                  <div className="p-4 bg-card rounded-xl border border-border/70 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs uppercase tracking-wider text-foreground flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-primary" /> Contractual Specs & Manufacturing Directives (TCO)
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold border border-primary/20">
                        Rev: {tcoSpecs.tcoRevision || "Official"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-2.5 bg-muted/40 rounded-lg border border-border/60">
                        <div className="text-[10px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                          <PaintBucket className="w-3 h-3 text-primary" /> Corrosion Protection
                        </div>
                        <div className="font-medium text-foreground text-[11px] mt-1">{tcoSpecs.paintingSystem}</div>
                      </div>
                      <div className="p-2.5 bg-muted/40 rounded-lg border border-border/60">
                        <div className="text-[10px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                          <Compass className="w-3 h-3 text-primary" /> Aerodynamic Scruton Coils
                        </div>
                        <div className="font-medium text-foreground text-[11px] mt-1">{tcoSpecs.scrutonCoils}</div>
                      </div>
                      <div className="p-2.5 bg-muted/40 rounded-lg border border-border/60">
                        <div className="text-[10px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                          <Factory className="w-3 h-3 text-primary" /> Anchor Cage / Civil Scope Split
                        </div>
                        <div className="font-medium text-foreground text-[11px] mt-1">{tcoSpecs.anchorCage}</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Landed Cost Structure Breakdown Bar */}
                <div className="p-4 rounded-xl border border-border/70 bg-muted/30 space-y-2.5">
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
                </div>

                {/* Final Submit Quotation Button */}
                <div className="p-4 bg-card rounded-xl border border-border/70 flex flex-col sm:flex-row justify-between items-center gap-4">
                  <div className="text-xs text-muted-foreground">
                    By submitting this quotation, you confirm that all manufacturing operations reflect your firm offer under the selected Incoterm ({offeredIncoterm}).
                  </div>
                  <Button size="lg" className="w-full sm:w-auto shadow-md shrink-0" onClick={handleSubmit} disabled={isSubmitting}>
                    {isSubmitting ? "Submitting Quotation..." : (
                      <>
                        <Send className="w-4 h-4 mr-2" />
                        Submit Official Quotation
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
