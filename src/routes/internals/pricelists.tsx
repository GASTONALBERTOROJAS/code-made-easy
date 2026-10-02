import { useState, useMemo } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Coins,
  DollarSign,
  TrendingDown,
  TrendingUp,
  FileSpreadsheet,
  Layers,
  Filter,
  Search,
  CheckCircle2,
  AlertCircle,
  Building,
  Globe,
  Sliders,
  Sparkles,
  ArrowRight,
  Eye,
  Edit,
  Save,
  RefreshCw,
  Award,
  ChevronRight,
  Calculator,
  Download,
  Percent,
  Plus,
} from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  getInternalsPricelists,
  getInternalsPricelistDetails,
  getInternalsMarketIndices,
  updateInternalsMarketIndex,
  getInternalsComparisonMatrix,
  updateInternalsPricelistItem,
  updateInternalsPricelistMeta,
  createInternalsPricelist,
  getInternalsTowerBom,
  type PricelistHeader,
  type PricelistItem,
  type MarketIndex,
  type ComparisonMatrixRow,
} from "@/functions/internals-pricelists";
import { getInternalsSuppliers } from "@/functions/internals-suppliers";

export const Route = createFileRoute("/internals/pricelists")({
  loader: async () => {
    const [pricelistsData, marketIndices, matrixData, suppliersData, towerBomData] = await Promise.all([
      getInternalsPricelists(),
      getInternalsMarketIndices(),
      getInternalsComparisonMatrix({ data: { category: "LV-Cables", destinationRegion: "DEU/DNK" } }),
      getInternalsSuppliers(),
      getInternalsTowerBom({ data: {} }),
    ]);
    return {
      pricelists: pricelistsData.pricelists,
      categories: pricelistsData.categories,
      marketIndices,
      matrix: matrixData,
      suppliers: suppliersData,
      towerBom: towerBomData,
    };
  },
  component: InternalsPriceListPage,
  head: () => ({
    meta: [
      { title: "Price List — Internals | VEGA ERP" },
      { name: "description", content: "Component price lists, copper indexation & landed cost benchmarking." },
    ],
  }),
});

function InternalsPriceListPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const loaderData = Route.useLoaderData();

  // State
  const [activeCategory, setActiveCategory] = useState<string>("LV-Cables");
  const [destRegion, setDestRegion] = useState<string>("DEU/DNK");
  const [normFilter, setNormFilter] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState<string>("");

  // Copper rate override state (for live what-if simulation)
  const [copperRateInput, setCopperRateInput] = useState<string>(
    loaderData.marketIndices.find((m) => m.id === "copper_lme")?.rate.toString() || "1245.55"
  );
  const [isEditingCopper, setIsEditingCopper] = useState(false);

  // Selected pricelist details modal
  const [selectedPricelistId, setSelectedPricelistId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingHollowPrice, setEditingHollowPrice] = useState<string>("");

  // SOW Simulator state
  const [sowLynxeo, setSowLynxeo] = useState<number>(46);
  const [sowFarEast, setSowFarEast] = useState<number>(54);

  // Tower BOM Catalog state
  const [bomSearchTerm, setBomSearchTerm] = useState<string>("");
  const [bomTowerFilter, setBomTowerFilter] = useState<string>("ALL");
  const [bomCategoryFilter, setBomCategoryFilter] = useState<string>("ALL");

  const { data: towerBomData } = useQuery({
    queryKey: ["internals-tower-bom"],
    queryFn: () => getInternalsTowerBom({ data: {} }),
    initialData: loaderData.towerBom,
  });

  const uniqueBomTowers = useMemo(() => {
    if (!towerBomData) return [];
    const map = new Map<string, { model: string; fullName: string }>();
    towerBomData.forEach((b) => {
      if (b.towerModel && !map.has(b.towerModel)) {
        map.set(b.towerModel, {
          model: b.towerModel,
          fullName: b.fullTowerName || b.towerModel,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [towerBomData]);

  const filteredBomItems = useMemo(() => {
    if (!towerBomData) return [];
    return towerBomData.filter((item) => {
      const matchSearch =
        !bomSearchTerm ||
        item.componentName.toLowerCase().includes(bomSearchTerm.toLowerCase()) ||
        (item.sapCode && item.sapCode.toLowerCase().includes(bomSearchTerm.toLowerCase())) ||
        (item.nxDoc && item.nxDoc.toLowerCase().includes(bomSearchTerm.toLowerCase())) ||
        item.towerModel.toLowerCase().includes(bomSearchTerm.toLowerCase()) ||
        (item.fullTowerName && item.fullTowerName.toLowerCase().includes(bomSearchTerm.toLowerCase()));
      const matchTower = bomTowerFilter === "ALL" || item.towerModel === bomTowerFilter;
      const matchCat = bomCategoryFilter === "ALL" || item.category === bomCategoryFilter;
      return matchSearch && matchTower && matchCat;
    });
  }, [towerBomData, bomSearchTerm, bomTowerFilter, bomCategoryFilter]);

  // Queries
  const { data: pricelistsData, refetch: refetchPricelists } = useQuery({
    queryKey: ["internals-pricelists", activeCategory],
    queryFn: () => getInternalsPricelists(),
    initialData: { pricelists: loaderData.pricelists, categories: loaderData.categories },
  });

  const { data: marketIndices, refetch: refetchIndices } = useQuery({
    queryKey: ["internals-market-indices"],
    queryFn: () => getInternalsMarketIndices(),
    initialData: loaderData.marketIndices,
  });

  const currentCopper = useMemo(() => {
    const idx = marketIndices.find((m) => m.id === "copper_lme");
    return idx ? idx.rate : 1245.55;
  }, [marketIndices]);

  const { data: matrixData, isFetching: isMatrixLoading, refetch: refetchMatrix } = useQuery({
    queryKey: ["internals-matrix", activeCategory, destRegion, currentCopper, normFilter],
    queryFn: () =>
      getInternalsComparisonMatrix({
        data: {
          category: activeCategory,
          destinationRegion: destRegion,
          copperRateOverride: currentCopper,
          normFilter: normFilter === "ALL" ? undefined : normFilter,
        },
      }),
    initialData: loaderData.matrix,
  });

  const { data: detailsData, isFetching: isDetailsLoading, refetch: refetchDetails } = useQuery({
    queryKey: ["internals-pricelist-details", selectedPricelistId],
    queryFn: () =>
      selectedPricelistId
        ? getInternalsPricelistDetails({ data: { pricelistId: selectedPricelistId } })
        : Promise.resolve({ header: null, items: [] }),
    enabled: !!selectedPricelistId,
  });

  // Suppliers query & category filtering
  const { data: dbSuppliers } = useQuery({
    queryKey: ["internals-suppliers-all"],
    queryFn: () => getInternalsSuppliers(),
    initialData: loaderData.suppliers,
  });

  const categorySuppliers = useMemo(() => {
    if (!dbSuppliers) return [];
    return dbSuppliers.filter(
      (s) => s.categories && s.categories.includes(activeCategory)
    );
  }, [dbSuppliers, activeCategory]);

  // New Pricelist Dialog state
  const [isNewPricelistOpen, setIsNewPricelistOpen] = useState(false);
  const [newPlSupplierId, setNewPlSupplierId] = useState("");
  const [newPlYear, setNewPlYear] = useState<number>(2027);
  const [newPlRound, setNewPlRound] = useState<string>("Round 1");
  const [newPlCurrency, setNewPlCurrency] = useState<string>("EUR");
  const [newPlNotes, setNewPlNotes] = useState<string>("");

  const createPricelistMutation = useMutation({
    mutationFn: (data: {
      supplierId?: string;
      supplierName: string;
      supplierCountry?: string;
      category: string;
      year: number;
      round: string;
      currency: string;
      notes?: string;
    }) => createInternalsPricelist({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["internals-pricelists"] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      setIsNewPricelistOpen(false);
      setNewPlSupplierId("");
      setNewPlNotes("");
      toast.success("Nueva lista de precios creada exitosamente con plantilla de torres.");
    },
    onError: (err: any) => {
      toast.error(err.message || "Error al crear la lista de precios");
    },
  });

  const handleCreatePricelist = () => {
    const supplier = categorySuppliers.find((s) => s.id === newPlSupplierId);
    if (!supplier) {
      toast.error("Selecciona un proveedor válido.");
      return;
    }
    createPricelistMutation.mutate({
      supplierId: supplier.id,
      supplierName: supplier.name,
      supplierCountry: supplier.country || "Germany",
      category: activeCategory,
      year: newPlYear,
      round: newPlRound,
      currency: newPlCurrency,
      notes: newPlNotes,
    });
  };

  // Mutations
  const updateCopperMutation = useMutation({
    mutationFn: (newRate: number) =>
      updateInternalsMarketIndex({ data: { id: "copper_lme", rate: newRate } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["internals-market-indices"] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      setIsEditingCopper(false);
      toast.success("Cotización de Cobre actualizada exitosamente.");
    },
    onError: (err: any) => {
      toast.error(err.message || "Error al actualizar cobre");
    },
  });

  const updateItemMutation = useMutation({
    mutationFn: (params: { id: string; hollowPrice: number }) =>
      updateInternalsPricelistItem({ data: params }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["internals-pricelist-details"] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      setEditingItemId(null);
      toast.success("Precio base (Hollow) actualizado.");
    },
    onError: (err: any) => {
      toast.error(err.message || "Error al guardar precio");
    },
  });

  // Handlers
  const handleSaveCopper = () => {
    const val = parseFloat(copperRateInput);
    if (isNaN(val) || val <= 0) {
      toast.error("Introduce un valor numérico válido para el cobre.");
      return;
    }
    updateCopperMutation.mutate(val);
  };

  const handleSaveItemPrice = (itemId: string) => {
    const val = parseFloat(editingHollowPrice);
    if (isNaN(val) || val < 0) {
      toast.error("Introduce un precio válido.");
      return;
    }
    updateItemMutation.mutate({ id: itemId, hollowPrice: val });
  };

  // Filtered rows for matrix view
  const filteredMatrixRows = useMemo(() => {
    if (!matrixData?.rows) return [];
    if (!searchTerm.trim()) return matrixData.rows;
    const term = searchTerm.toLowerCase();
    return matrixData.rows.filter(
      (r) =>
        r.towerModel.toLowerCase().includes(term) ||
        (r.fullTowerName && r.fullTowerName.toLowerCase().includes(term)) ||
        r.componentName.toLowerCase().includes(term) ||
        r.sapCode.toLowerCase().includes(term) ||
        r.nxDoc.toLowerCase().includes(term)
    );
  }, [matrixData?.rows, searchTerm]);

  // SOW Calculation estimates
  const sowSimulation = useMemo(() => {
    const basePvo = 4872500; // Baseline PVO in EUR
    const lynxeoAvgDelta = -0.0307; // -3.07% negotiated YoY
    const farEastAvgDelta = +0.0470; // +4.70%
    const lynxeoVol = basePvo * (sowLynxeo / 100);
    const farEastVol = basePvo * (sowFarEast / 100);

    const projectedCost =
      lynxeoVol * (1 + lynxeoAvgDelta) + farEastVol * (1 + farEastAvgDelta);
    const netSavings = basePvo - projectedCost;
    const netSavingsPercent = (netSavings / basePvo) * 100;

    return {
      lynxeoCost: lynxeoVol * (1 + lynxeoAvgDelta),
      farEastCost: farEastVol * (1 + farEastAvgDelta),
      totalProjectedCost: projectedCost,
      netSavings,
      netSavingsPercent,
    };
  }, [sowLynxeo, sowFarEast]);

  return (
    <PageShell
      title="Price List"
      subtitle="Base de datos de cotizaciones, materias primas indexadas y comparativa Landed Cost multi-proveedor."
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              refetchPricelists();
              refetchIndices();
              refetchMatrix();
              toast.info("Datos recargados");
            }}
          >
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Actualizar
          </Button>
        </div>
      }
    >
      {/* 1. TOP MARKET INDICES & CATEGORY BAR */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        {/* Component Category Selector */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between">
          <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-primary" />
            Componente / Categoría
          </div>
          <Select value={activeCategory} onValueChange={(val) => setActiveCategory(val)}>
            <SelectTrigger className="w-full font-semibold">
              <SelectValue placeholder="Selecciona componente" />
            </SelectTrigger>
            <SelectContent>
              {pricelistsData?.categories.map((c) => (
                <SelectItem key={c} value={c} className="font-medium">
                  {c === "LV-Cables"
                    ? "⚡ Cables de Baja Tensión (LV-Cables)"
                    : c === "MV-Cables"
                    ? "🔌 Cables de Media Tensión (MV-Cables)"
                    : c === "Tower Bolts"
                    ? "🔩 Tornillería de Torre (Tower Bolts)"
                    : c === "Cable Clamps"
                    ? "🗜️ Abrazaderas de Cable (Cable Clamps)"
                    : c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="text-[11px] text-muted-foreground mt-2">
            {pricelistsData?.pricelists.filter((p) => p.category === activeCategory).length || 0} listas de precios vinculadas
          </div>
        </Card>

        {/* Copper LME Rate Widget */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between border-l-4 border-l-amber-500">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 text-amber-500" />
              Cobre LME Cash (Hedging)
            </span>
            <Badge variant="outline" className="text-[10px] text-amber-600 bg-amber-50 dark:bg-amber-950/40">
              LME Oficial
            </Badge>
          </div>
          {isEditingCopper ? (
            <div className="flex items-center gap-2 mt-1">
              <Input
                type="number"
                step="0.01"
                className="h-8 text-base font-bold"
                value={copperRateInput}
                onChange={(e) => setCopperRateInput(e.target.value)}
                autoFocus
              />
              <Button size="sm" className="h-8 px-2.5" onClick={handleSaveCopper} disabled={updateCopperMutation.isPending}>
                <Save className="w-3.5 h-3.5" />
              </Button>
              <Button size="sm" variant="ghost" className="h-8 px-2" onClick={() => setIsEditingCopper(false)}>
                ✕
              </Button>
            </div>
          ) : (
            <div className="flex items-baseline justify-between mt-1">
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {currentCopper.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                <span className="text-xs font-normal text-muted-foreground ml-1.5">€/100kg</span>
              </div>
              <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground hover:text-foreground" onClick={() => setIsEditingCopper(true)}>
                <Edit className="w-3 h-3 mr-1" /> Editar
              </Button>
            </div>
          )}
          <div className="text-[11px] text-muted-foreground">
            Recalcula el coste del metal de forma global
          </div>
        </Card>

        {/* Divisas EUR/RMB */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-blue-500" />
              Tipo de Cambio EUR/RMB
            </span>
            <Badge variant="secondary" className="text-[10px]">Oanda</Badge>
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground mt-1">
            7.8364
            <span className="text-xs font-normal text-muted-foreground ml-1.5">RMB por €</span>
          </div>
          <div className="text-[11px] text-muted-foreground">
            Aplica a cotizaciones de origen China (Far East / Baosheng)
          </div>
        </Card>

        {/* Proveedores Activos & Campaña */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5 text-emerald-500" />
              Campaña de Contratación
            </span>
            <Badge className="bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[10px]">
              2027 Awarded
            </Badge>
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground mt-1">
            6 Proveedores
            <span className="text-xs font-normal text-emerald-600 ml-1.5 font-medium">Dual Sourcing</span>
          </div>
          <div className="text-[11px] text-muted-foreground">
            Lynxeo (46% SOW) · Far East (54% SOW)
          </div>
        </Card>
      </div>

      {/* 2. MAIN TABS INTERFACE */}
      <Tabs defaultValue="matrix" className="w-full">
        <TabsList className="grid grid-cols-4 max-w-2xl mb-4 bg-muted/60">
          <TabsTrigger value="matrix" className="text-xs font-medium">
            <Layers className="w-3.5 h-3.5 mr-1.5" />
            Comparador Proveedores
          </TabsTrigger>
          <TabsTrigger value="pricelists" className="text-xs font-medium">
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
            Listas de Precios ({pricelistsData?.pricelists.length || 0})
          </TabsTrigger>
          <TabsTrigger value="catalog" className="text-xs font-medium">
            <Building className="w-3.5 h-3.5 mr-1.5" />
            BOM de Torres ({towerBomData?.length || 0})
          </TabsTrigger>
          <TabsTrigger value="simulator" className="text-xs font-medium">
            <Sliders className="w-3.5 h-3.5 mr-1.5" />
            Simulador SOW & Ahorros
          </TabsTrigger>
        </TabsList>

        {/* ============================================================== */}
        {/* TAB 1: COMPARADOR MULTI-PROVEEDOR (MATRIX & LANDED BENCHMARK) */}
        {/* ============================================================== */}
        <TabsContent value="matrix" className="space-y-4">
          {/* Controls & Filters Bar */}
          <Card className="p-4 bg-card/40 border-border">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                {/* Search */}
                <div className="relative w-64">
                  <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                  <Input
                    placeholder="Buscar torre, SAP, NX Doc..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8 text-xs h-9"
                  />
                </div>

                {/* Destination Hub (Landed Cost Engine) */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5" /> Destino (Landed DAP):
                  </span>
                  <Select value={destRegion} onValueChange={(val) => setDestRegion(val)}>
                    <SelectTrigger className="w-44 text-xs h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DEU/DNK">🇩🇪 / 🇩🇰 Alemania / Dinamarca</SelectItem>
                      <SelectItem value="ESP/PRT">🇪🇸 / 🇵🇹 España / Portugal</SelectItem>
                      <SelectItem value="TUR">🇹🇷 Turquía (Arancel 24.7%)</SelectItem>
                      <SelectItem value="CHN">🇨🇳 China Local</SelectItem>
                      <SelectItem value="APAC">🌏 Asia Pacífico</SelectItem>
                      <SelectItem value="US">🇺🇸 Estados Unidos (UL)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Norm Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Norma:</span>
                  <div className="flex border rounded-md overflow-hidden bg-background">
                    {["ALL", "IEC", "UL/CSA"].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setNormFilter(n)}
                        className={`text-xs px-2.5 py-1 transition-colors ${
                          normFilter === n
                            ? "bg-primary text-primary-foreground font-semibold"
                            : "text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Status summary */}
              <div className="text-xs text-muted-foreground flex items-center gap-2">
                <span>Mostrando <strong>{filteredMatrixRows.length}</strong> referencias de torre</span>
                <Badge variant="outline" className="text-[11px] text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30">
                  <CheckCircle2 className="w-3 h-3 mr-1" /> Mejor precio resaltado en verde
                </Badge>
              </div>
            </div>
          </Card>

          {/* Large Side-by-Side Matrix Table */}
          <Card className="overflow-hidden border-border">
            <div className="overflow-x-auto max-h-[620px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-muted/80 backdrop-blur-sm sticky top-0 z-10 border-b border-border shadow-xs">
                  <tr>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[170px]">Torre / Modelo</th>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[190px]">Componente / SAP</th>
                    {activeCategory === "Tower Bolts" ? (
                      <>
                        <th className="p-3 font-semibold text-muted-foreground text-center w-28">Brida</th>
                        <th className="p-3 font-semibold text-muted-foreground text-center w-24">QTY</th>
                      </>
                    ) : activeCategory === "Cable Clamps" ? (
                      <>
                        <th className="p-3 font-semibold text-muted-foreground text-center w-28">Material</th>
                        <th className="p-3 font-semibold text-muted-foreground text-center w-24">QTY / Torre</th>
                      </>
                    ) : (
                      <th className="p-3 font-semibold text-muted-foreground text-center w-24">Cobre (kg)</th>
                    )}

                    {/* Dynamic Supplier Columns */}
                    {matrixData?.suppliers.map((sup) => (
                      <th
                        key={sup.name}
                        className={`p-3 font-semibold text-center border-l min-w-[170px] ${
                          sup.isAwarded
                            ? "bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400"
                            : "text-muted-foreground"
                        }`}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span>{sup.name}</span>
                          {sup.isAwarded && (
                            <Badge className="bg-emerald-600 text-white text-[9px] px-1 py-0 h-4">
                              {(sup.awardedSow * 100).toFixed(0)}% SOW
                            </Badge>
                          )}
                        </div>
                        <div className="text-[10px] font-normal text-muted-foreground">
                          {sup.country} · Landed DAP
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredMatrixRows.map((row, rIdx) => {
                    return (
                      <tr key={rIdx} className="hover:bg-muted/30 transition-colors">
                        {/* Tower */}
                        <td className="p-3 text-foreground min-w-[240px]">
                          <div className="font-semibold text-[13px] leading-snug text-foreground">
                            {row.fullTowerName || row.towerModel}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <Badge variant="secondary" className="font-mono text-[11px] py-0 px-1.5 font-medium">
                              {row.towerModel}
                            </Badge>
                            {row.norm && (
                              <Badge variant="outline" className="text-[10px] py-0 px-1 font-normal">
                                {row.norm}
                              </Badge>
                            )}
                          </div>
                        </td>

                        {/* Component Name & SAP */}
                        <td className="p-3">
                          <div className="font-medium text-foreground truncate max-w-[200px]" title={row.componentName}>
                            {row.componentName}
                          </div>
                          <div className="text-[11px] text-muted-foreground font-mono flex items-center gap-2">
                            <span>SAP: {row.sapCode}</span>
                            <span>NX: {row.nxDoc}</span>
                          </div>
                        </td>

                        {/* Raw Material / Specs */}
                        {activeCategory === "Tower Bolts" ? (
                          <>
                            <td className="p-3 text-center">
                              <span className="bg-muted px-2 py-0.5 rounded text-[11px] font-medium">
                                {row.flangeLocation || "Flange"}
                              </span>
                            </td>
                            <td className="p-3 text-center font-mono font-bold text-primary">
                              {row.quantity || 1} uds
                            </td>
                          </>
                        ) : activeCategory === "Cable Clamps" ? (
                          <>
                            <td className="p-3 text-center">
                              <span className="bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 px-2 py-0.5 rounded text-[11px] font-medium">
                                Poliamida PA6
                              </span>
                            </td>
                            <td className="p-3 text-center font-mono font-bold text-primary">
                              {row.quantity || 1} uds
                            </td>
                          </>
                        ) : (
                          <td className="p-3 text-center font-mono font-medium">
                            {row.cuContentKg > 0 ? (
                              <span className="text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded">
                                {row.cuContentKg} kg
                              </span>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </td>
                        )}

                        {/* Dynamic Supplier Quotes */}
                        {matrixData?.suppliers.map((sup) => {
                          const quote = row.quotes[sup.name];
                          return (
                            <td
                              key={sup.name}
                              className={`p-3 text-center border-l ${
                                quote?.isLowest
                                  ? "bg-emerald-500/10 font-bold text-emerald-700 dark:text-emerald-300"
                                  : ""
                              }`}
                            >
                              {quote ? (
                                <div>
                                  <div className="text-sm font-bold flex items-center justify-center gap-1">
                                    {quote.landedDap.toLocaleString("es-ES", { minimumFractionDigits: 2 })} €
                                    {quote.isLowest && (
                                      <Badge className="bg-emerald-600 text-white text-[9px] px-1 py-0 h-3.5">
                                        ★ Top
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground">
                                    {quote.cuPrice > 0 ? (
                                      <span>H: {quote.hollowPrice.toFixed(0)}€ + Cu: {quote.cuPrice.toFixed(0)}€</span>
                                    ) : (
                                      <span>Base: {quote.hollowPrice.toFixed(0)}€</span>
                                    )}
                                  </div>
                                  {!quote.isLowest && quote.deltaPercent > 0 && (
                                    <div className="text-[10px] text-amber-600">+{quote.deltaPercent}%</div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* ============================================================== */}
        {/* TAB 2: PRICELISTS MANAGER (CARDS & DETAIL MODAL)              */}
        {/* ============================================================== */}
        <TabsContent value="pricelists" className="space-y-4">
          {/* Header Action Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-card/60 backdrop-blur-sm border rounded-lg">
            <div>
              <h2 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                Listas de Precios de {activeCategory}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {categorySuppliers.length} proveedor(es) homologado(s) en la base de datos para esta categoría.
              </p>
            </div>

            <Button
              size="sm"
              className="text-xs gap-1.5 bg-primary text-primary-foreground font-medium shadow-xs"
              onClick={() => {
                if (categorySuppliers.length > 0) {
                  setNewPlSupplierId(categorySuppliers[0].id);
                } else {
                  setNewPlSupplierId("");
                }
                setIsNewPricelistOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Nueva Lista de Precios
            </Button>
          </div>

          {/* Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pricelistsData?.pricelists
              .filter((pl) => pl.category === activeCategory)
              .map((pl) => (
                <Card key={pl.id} className="p-5 border-border flex flex-col justify-between hover:shadow-md transition-shadow">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <h3 className="font-bold text-base text-foreground flex items-center gap-1.5">
                          {pl.supplierName}
                          <span className="text-xs font-normal text-muted-foreground">({pl.supplierCountry})</span>
                        </h3>
                        <div className="text-xs text-muted-foreground mt-0.5">{pl.round} · Campaña {pl.year}</div>
                      </div>
                      {pl.isAwarded ? (
                        <Badge className="bg-emerald-600 text-white text-xs">
                          <Award className="w-3 h-3 mr-1" />
                          {Math.round(pl.awardedSow * 100)}% SOW
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs text-muted-foreground">
                          {pl.status}
                        </Badge>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
                      {pl.notes || "Lista de precios oficial cargada desde Excel del comprador."}
                    </p>
                  </div>

                  <div className="pt-4 mt-4 border-t border-border flex items-center justify-between">
                    <div className="text-xs">
                      <span className="font-bold text-foreground">{pl.itemCount}</span>{" "}
                      <span className="text-muted-foreground">torres cotizadas</span>
                    </div>
                    <Button
                      variant="default"
                      size="sm"
                      className="text-xs"
                      onClick={() => setSelectedPricelistId(pl.id)}
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" />
                      Ver / Editar Líneas
                    </Button>
                  </div>
                </Card>
              ))}
          </div>

          {/* Empty state when no pricelists for activeCategory */}
          {pricelistsData?.pricelists.filter((pl) => pl.category === activeCategory).length === 0 && (
            <div className="text-center py-12 border rounded-lg bg-card/30">
              <FileSpreadsheet className="w-10 h-10 mx-auto mb-2 text-muted-foreground opacity-30" />
              <h4 className="text-sm font-semibold">No hay listas de precios activas para {activeCategory}</h4>
              <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                Crea una nueva lista de precios para uno de los proveedores homologados en esta categoría para empezar a cargar ofertas.
              </p>
            </div>
          )}

          {/* Modal: Create New Pricelist */}
          <Dialog open={isNewPricelistOpen} onOpenChange={setIsNewPricelistOpen}>
            <DialogContent className="sm:max-w-[500px]">
              <DialogHeader>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-primary" />
                  Nueva Lista de Precios — {activeCategory}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Crea una nueva ronda u oferta para un proveedor registrado en la categoría.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                {/* Supplier select */}
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">
                    Proveedor Homologado <span className="text-danger">*</span>
                  </Label>
                  {categorySuppliers.length > 0 ? (
                    <Select value={newPlSupplierId} onValueChange={setNewPlSupplierId}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Selecciona un proveedor..." />
                      </SelectTrigger>
                      <SelectContent>
                        {categorySuppliers.map((s) => (
                          <SelectItem key={s.id} value={s.id} className="text-xs">
                            {s.name} ({s.country || "Global"}) — Incoterm: {s.incoterm || "EXW"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-md text-xs text-amber-800 dark:text-amber-300">
                      ⚠️ No hay proveedores registrados que suministren <strong>{activeCategory}</strong>.
                      Ve a la pantalla de <strong>Proveedores</strong> para asociar esta categoría a un proveedor existente o dar de alta uno nuevo.
                    </div>
                  )}
                </div>

                {/* Year & Round */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label className="text-xs font-semibold">Año / Campaña</Label>
                    <Input
                      type="number"
                      value={newPlYear}
                      onChange={(e) => setNewPlYear(parseInt(e.target.value) || 2027)}
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <Label className="text-xs font-semibold">Ronda de Negociación</Label>
                    <Select value={newPlRound} onValueChange={setNewPlRound}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Round 1" className="text-xs">Ronda 1 (RFQ Inicial)</SelectItem>
                        <SelectItem value="Round 2" className="text-xs">Ronda 2 (Negociación)</SelectItem>
                        <SelectItem value="Round 3" className="text-xs">Ronda 3 (Ajuste Final)</SelectItem>
                        <SelectItem value="Final / Awarded" className="text-xs">Final / Adjudicado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Currency */}
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">Moneda de Cotización</Label>
                  <Select value={newPlCurrency} onValueChange={setNewPlCurrency}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EUR" className="text-xs">EUR (€) — Euro</SelectItem>
                      <SelectItem value="USD" className="text-xs">USD ($) — Dólar Americano</SelectItem>
                      <SelectItem value="RMB" className="text-xs">RMB (¥) — Yuan Chino</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Notes */}
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">Observaciones / Alcance</Label>
                  <Input
                    placeholder="Ej. Oferta incluye flete a puerto o condiciones especiales..."
                    value={newPlNotes}
                    onChange={(e) => setNewPlNotes(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <DialogFooter className="border-t pt-3">
                <Button variant="outline" size="sm" onClick={() => setIsNewPricelistOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  onClick={handleCreatePricelist}
                  disabled={!newPlSupplierId || createPricelistMutation.isPending}
                >
                  {createPricelistMutation.isPending ? "Creando..." : "Crear Lista de Precios"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </TabsContent>

        {/* ============================================================== */}
        {/* TAB 3: SOW SIMULATOR & YOY SAVINGS                            */}
        {/* ============================================================== */}
        <TabsContent value="simulator" className="space-y-6">
          <Card className="p-6 border-border">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2 mb-2">
              <Calculator className="w-5 h-5 text-primary" />
              Simulador de Adjudicación Dual Sourcing (Share of Wallet)
            </h3>
            <p className="text-xs text-muted-foreground mb-6">
              Ajusta los porcentajes de cuota de mercado entre los proveedores adjudicados para evaluar en tiempo real el
              impacto en el Purchasing Volume (PVO) y el ahorro Year-over-Year (YoY) respecto a la campaña 2026.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              {/* Sliders */}
              <div className="space-y-6 bg-muted/30 p-5 rounded-lg border border-border">
                {/* Lynxeo Slider */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-semibold flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
                      Lynxeo (Polonia / UE)
                    </span>
                    <span className="text-base font-bold text-emerald-600">{sowLynxeo}%</span>
                  </div>
                  <Slider
                    value={[sowLynxeo]}
                    max={100}
                    step={1}
                    onValueChange={(val) => {
                      const l = val[0];
                      setSowLynxeo(l);
                      setSowFarEast(100 - l);
                    }}
                  />
                  <div className="text-[11px] text-muted-foreground mt-1">
                    Proveedor primario europeo · Menor flete y 0% arancel en UE
                  </div>
                </div>

                {/* Far East Slider */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-semibold flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-blue-500 inline-block" />
                      Far East Cable (China / Asia)
                    </span>
                    <span className="text-base font-bold text-blue-600">{sowFarEast}%</span>
                  </div>
                  <Slider
                    value={[sowFarEast]}
                    max={100}
                    step={1}
                    onValueChange={(val) => {
                      const f = val[0];
                      setSowFarEast(f);
                      setSowLynxeo(100 - f);
                    }}
                  />
                  <div className="text-[11px] text-muted-foreground mt-1">
                    Proveedor asiático · Menor coste de fabricación (Hollow)
                  </div>
                </div>
              </div>

              {/* Real-time KPI Card */}
              <div className="grid grid-cols-2 gap-4">
                <Card className="p-4 bg-card border-border">
                  <div className="text-xs text-muted-foreground">Volumen Total Proyectado</div>
                  <div className="text-2xl font-bold text-foreground mt-1">
                    {(sowSimulation.totalProjectedCost / 1_000_000).toFixed(2)} M€
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">Demanda contratada 2027</div>
                </Card>

                <Card className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border-emerald-500/30">
                  <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Ahorro Neto Estimado (YoY)</div>
                  <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    {(sowSimulation.netSavings / 1_000).toFixed(0)} k€
                  </div>
                  <div className="text-[11px] text-emerald-600/80 font-medium mt-1">
                    {sowSimulation.netSavingsPercent.toFixed(1)}% vs. Contrato 2026
                  </div>
                </Card>

                <Card className="p-4 bg-card border-border">
                  <div className="text-xs text-muted-foreground">Gasto Asignado Lynxeo</div>
                  <div className="text-lg font-bold text-emerald-600 mt-1">
                    {(sowSimulation.lynxeoCost / 1_000_000).toFixed(2)} M€
                  </div>
                  <div className="text-[11px] text-muted-foreground">Cuota: {sowLynxeo}%</div>
                </Card>

                <Card className="p-4 bg-card border-border">
                  <div className="text-xs text-muted-foreground">Gasto Asignado Far East</div>
                  <div className="text-lg font-bold text-blue-600 mt-1">
                    {(sowSimulation.farEastCost / 1_000_000).toFixed(2)} M€
                  </div>
                  <div className="text-[11px] text-muted-foreground">Cuota: {sowFarEast}%</div>
                </Card>
              </div>
            </div>
          </Card>
        </TabsContent>

        {/* ============================================================== */}
        {/* TAB 4: MASTER TOWER BOM (663 COMPONENTS FROM EXCEL)           */}
        {/* ============================================================== */}
        <TabsContent value="catalog" className="space-y-4">
          <Card className="p-4 bg-card/40 border-border">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                {/* Search */}
                <div className="relative w-64">
                  <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                  <Input
                    placeholder="Buscar componente, SAP, NX Doc..."
                    value={bomSearchTerm}
                    onChange={(e) => setBomSearchTerm(e.target.value)}
                    className="pl-8 h-9 text-xs"
                  />
                </div>

                {/* Filter by Category */}
                <Select value={bomCategoryFilter} onValueChange={setBomCategoryFilter}>
                  <SelectTrigger className="w-44 h-9 text-xs">
                    <SelectValue placeholder="Categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Todas las Categorías</SelectItem>
                    <SelectItem value="LV-Cables">LV-Cables</SelectItem>
                    <SelectItem value="MV-Cables">MV-Cables</SelectItem>
                    <SelectItem value="Tower Bolts">Tower Bolts</SelectItem>
                    <SelectItem value="Cable Clamps">Cable Clamps</SelectItem>
                  </SelectContent>
                </Select>

                {/* Filter by Tower Model */}
                <Select value={bomTowerFilter} onValueChange={setBomTowerFilter}>
                  <SelectTrigger className="w-80 h-9 text-xs">
                    <SelectValue placeholder="Modelo Canónico de Torre" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value="ALL">Todas las Torres ({uniqueBomTowers.length})</SelectItem>
                    {uniqueBomTowers.map((tm) => (
                      <SelectItem key={tm.model} value={tm.model} className="text-xs">
                        <span className="font-medium">{tm.fullName}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="text-xs text-muted-foreground flex items-center gap-2">
                <span>Total: <strong>{filteredBomItems.length}</strong> componentes en BOM</span>
                <Badge variant="outline" className="text-[11px] text-blue-600 bg-blue-50 dark:bg-blue-950/30">
                  <Layers className="w-3 h-3 mr-1" /> Vinculado a Master Schedule
                </Badge>
              </div>
            </div>
          </Card>

          {/* BOM Table */}
          <Card className="overflow-hidden border-border">
            <div className="overflow-x-auto max-h-[620px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-muted/80 backdrop-blur-sm sticky top-0 z-10 border-b border-border shadow-xs">
                  <tr>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[160px]">Modelo de Torre</th>
                    <th className="p-3 font-semibold text-muted-foreground w-28">Categoría</th>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[220px]">Componente & Ensamblaje</th>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[170px]">Códigos Oficiales</th>
                    <th className="p-3 font-semibold text-muted-foreground text-center w-28">Brida / Ubic.</th>
                    <th className="p-3 font-semibold text-muted-foreground text-center w-24">QTY / Longitud</th>
                    <th className="p-3 font-semibold text-muted-foreground text-center w-28">Materia Prima</th>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[180px]">Tapa / Protección</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredBomItems.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                      <td className="p-3 text-foreground min-w-[260px]">
                        <div className="font-semibold text-xs text-foreground leading-snug">
                          {item.fullTowerName || item.towerModel}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <Badge variant="secondary" className="font-mono text-[10px] py-0 px-1.5 font-medium">
                            {item.towerModel}
                          </Badge>
                          {item.norm && item.norm !== "Universal" && (
                            <Badge variant="outline" className="text-[9px] py-0 px-1 font-normal">
                              {item.norm}
                            </Badge>
                          )}
                          <span className="text-[10px] text-muted-foreground font-sans">
                            {item.platform || "Delta 4000"}
                          </span>
                        </div>
                      </td>

                      <td className="p-3">
                        <Badge
                          variant="secondary"
                          className={`text-[10px] ${
                            item.category === "LV-Cables"
                              ? "bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300"
                              : item.category === "MV-Cables"
                              ? "bg-purple-100 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300"
                              : item.category === "Cable Clamps"
                              ? "bg-teal-100 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300"
                              : "bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300"
                          }`}
                        >
                          {item.category}
                        </Badge>
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          {item.subCategory || "-"}
                        </div>
                      </td>

                      <td className="p-3 font-medium text-foreground">
                        <div className="truncate max-w-[240px]" title={item.componentName}>
                          {item.componentName}
                        </div>
                        {item.voltageClassKv && (
                          <div className="text-[10px] text-muted-foreground">
                            {item.voltageClassKv} kV · {item.crossSectionMm2}
                          </div>
                        )}
                      </td>

                      <td className="p-3 font-mono text-[11px]">
                        <div>SAP: <strong className="text-foreground">{item.sapCode || "-"}</strong></div>
                        <div className="text-muted-foreground">NX: {item.nxDoc || "-"}</div>
                      </td>

                      <td className="p-3 text-center">
                        {item.flangeLocation ? (
                          <span className="inline-block px-2 py-0.5 rounded bg-muted font-medium text-[11px]">
                            {item.flangeLocation}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>

                      <td className="p-3 text-center font-mono font-medium">
                        {item.category === "Tower Bolts" ? (
                          <span className="font-bold text-primary">{item.quantity} sets</span>
                        ) : (
                          <span>{item.lengthM} m</span>
                        )}
                      </td>

                      <td className="p-3 text-center font-mono">
                        {item.cuContentKg && item.cuContentKg > 0 ? (
                          <span className="text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded font-medium text-[11px]">
                            {item.cuContentKg} kg Cu
                          </span>
                        ) : item.totalWeightKg && item.totalWeightKg > 0 ? (
                          <span className="text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-[11px]">
                            {item.totalWeightKg} kg
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>

                      <td className="p-3 text-[11px]">
                        {item.capMaterialName ? (
                          <div>
                            <div className="truncate max-w-[170px] text-foreground font-medium" title={item.capMaterialName}>
                              {item.capMaterialName}
                            </div>
                            <div className="text-muted-foreground font-mono text-[10px]">
                              SAP: {item.capSapCode || "-"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* 3. DETAIL / EDIT ITEMS MODAL */}
      <Dialog open={!!selectedPricelistId} onOpenChange={(open) => !open && setSelectedPricelistId(null)}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center justify-between">
              <span>Líneas de Precio: {detailsData?.header?.supplierName} ({detailsData?.header?.round})</span>
              <Badge variant="outline" className="font-mono text-xs">{detailsData?.items.length || 0} referencias</Badge>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Edita el coste de fabricación base (Hollow Price) para cada modelo de torre. El precio EXW final se recalcula automáticamente con el cobre LME.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto py-2">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted sticky top-0 border-b">
                <tr>
                  <th className="p-2 font-semibold">Torre</th>
                  <th className="p-2 font-semibold">Componente / SAP</th>
                  <th className="p-2 font-semibold text-center">Cobre (kg)</th>
                  <th className="p-2 font-semibold text-right">Precio Hollow</th>
                  <th className="p-2 font-semibold text-right">Precio EXW Calc.</th>
                  <th className="p-2 font-semibold text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {detailsData?.items.map((it) => (
                  <tr key={it.id} className="hover:bg-muted/40">
                    <td className="p-2 min-w-[220px]">
                      <div className="font-semibold text-xs text-foreground">
                        {it.fullTowerName || it.towerModel}
                      </div>
                      <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                        {it.towerModel}
                      </div>
                    </td>
                    <td className="p-2">
                      <div className="font-medium">{it.componentName}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">{it.sapCode || "-"}</div>
                    </td>
                    <td className="p-2 text-center font-mono">{it.cuContentKg} kg</td>
                    <td className="p-2 text-right">
                      {editingItemId === it.id ? (
                        <Input
                          type="number"
                          step="0.01"
                          value={editingHollowPrice}
                          onChange={(e) => setEditingHollowPrice(e.target.value)}
                          className="h-7 w-24 text-right inline-block text-xs"
                          autoFocus
                        />
                      ) : (
                        <span className="font-bold">{it.hollowPrice.toLocaleString("es-ES", { minimumFractionDigits: 2 })} €</span>
                      )}
                    </td>
                    <td className="p-2 text-right font-mono font-medium text-emerald-600">
                      {(it.hollowPrice + (it.cuContentKg * currentCopper) / 100).toLocaleString("es-ES", { minimumFractionDigits: 2 })} €
                    </td>
                    <td className="p-2 text-center">
                      {editingItemId === it.id ? (
                        <div className="flex items-center justify-center gap-1">
                          <Button size="sm" className="h-6 px-2 text-[10px]" onClick={() => handleSaveItemPrice(it.id)} disabled={updateItemMutation.isPending}>
                            Guardar
                          </Button>
                          <Button size="sm" variant="ghost" className="h-6 px-1.5 text-[10px]" onClick={() => setEditingItemId(null)}>
                            ✕
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setEditingItemId(it.id);
                            setEditingHollowPrice(it.hollowPrice.toString());
                          }}
                        >
                          <Edit className="w-3 h-3 mr-1" /> Editar
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <DialogFooter className="border-t pt-3 flex justify-between items-center sm:justify-between">
            <span className="text-xs text-muted-foreground">
              Cobre de referencia aplicado: <strong>{currentCopper} €/100kg</strong>
            </span>
            <Button variant="outline" size="sm" onClick={() => setSelectedPricelistId(null)}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
