import { useState, useMemo, useRef, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Search, Save, Plus, Trash2, CheckCircle2, AlertCircle,
  Weight, Grid3X3, TrendingUp, DoorOpen, ShieldAlert, X, Wind, ChevronDown,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { getTowerBOMs, saveTowerBOM, deleteTowerBOM } from "@/functions/master-data";
import { toast } from "sonner";

const CUSTOM_NACELLES_KEY = "vega_custom_nacelles";

export const Route = createFileRoute("/flanges/catalog")({
  loader: async () => {
    const boms = await getTowerBOMs();
    return { boms };
  },
  component: TowerCatalogPage,
});

// ── Tower name builder options ────────────────────────────────────────────────
const NACELLE_OPTIONS = [
  "N80/2500", "N117/2400", "N117/3000", "N117/3600",
  "N131/3000", "N131/3600", "N131/3900",
  "N133/4800",
  "N149/4.0-4.5", "N149/4800", "N149/5.X",
  "N155/4800",
  "N163/5.X", "N163/6.X",
  "N175/6.X",
];

// ── NacelleCombobox ───────────────────────────────────────────────────────────
// Custom dropdown that lets users add/delete their own nacelle options.
// Predefined options are read-only; custom ones show an × delete button.
function NacelleCombobox({
  value,
  onChange,
  t,
}: {
  value: string;
  onChange: (v: string) => void;
  t: (k: never, params?: Record<string, string | number>) => string;
}) {
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [customNacelles, setCustomNacelles] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(CUSTOM_NACELLES_KEY) || "[]"); }
    catch { return []; }
  });
  const [addingNew, setAddingNew] = useState(false);
  const [newValue, setNewValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false); setAddingNew(false); setNewValue("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  // Focus input when addingNew opens
  useEffect(() => {
    if (addingNew) setTimeout(() => inputRef.current?.focus(), 50);
  }, [addingNew]);

  const persist = (list: string[]) => {
    setCustomNacelles(list);
    localStorage.setItem(CUSTOM_NACELLES_KEY, JSON.stringify(list));
  };

  const handleAddCustom = () => {
    const trimmed = newValue.trim().toUpperCase();
    if (!trimmed) return;
    if ([...NACELLE_OPTIONS, ...customNacelles].includes(trimmed)) {
      toast.error(t("flanges.catalog.toast.modelExists" as never));
      return;
    }
    persist([...customNacelles, trimmed]);
    onChange(trimmed);
    setNewValue(""); setAddingNew(false); setOpen(false);
  };

  const handleDelete = (nacelle: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = customNacelles.filter(n => n !== nacelle);
    persist(updated);
    if (value === nacelle) onChange("");
  };

  const allOptions = [...NACELLE_OPTIONS, ...customNacelles];

  return (
    <div ref={containerRef} className="relative">
      {/* Trigger */}
      <button
        id="nacelle-combobox-trigger"
        type="button"
        onClick={() => setOpen(p => !p)}
        className={`flex h-9 w-full items-center justify-between rounded-md border px-3 py-2 text-xs ring-offset-background
          focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2
          ${open ? "border-primary ring-1 ring-primary/20" : "border-input bg-background hover:bg-accent/30"}
          ${!value ? "text-muted-foreground" : "text-foreground font-mono font-medium"}
        `}
      >
        <span>{value || t("flanges.catalog.nacelle.select" as never)}</span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 mt-1 w-full min-w-[200px] rounded-lg border border-border bg-white shadow-lg overflow-hidden">
          <div className="max-h-56 overflow-y-auto py-1">

            {/* Predefined (read-only) */}
            {NACELLE_OPTIONS.map(opt => (
              <button
                key={opt}
                type="button"
                onClick={() => { onChange(opt); setOpen(false); }}
                className={`flex w-full items-center justify-between px-3 py-1.5 text-xs font-mono text-left hover:bg-primary/10 transition-colors
                  ${value === opt ? "bg-primary/10 font-semibold text-primary" : "text-foreground"}`}
              >
                <span>{opt}</span>
                {value === opt && <CheckCircle2 className="h-3 w-3 text-primary shrink-0" />}
              </button>
            ))}

            {/* Separator + custom items */}
            {customNacelles.length > 0 && (
              <>
                <div className="border-t border-border/60 my-1 mx-2" />
                <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{t("flanges.catalog.nacelle.customLabel" as never)}</p>
                {customNacelles.map(opt => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => { onChange(opt); setOpen(false); }}
                    className={`group flex w-full items-center justify-between px-3 py-1.5 text-xs font-mono text-left hover:bg-primary/10 transition-colors
                      ${value === opt ? "bg-primary/10 font-semibold text-primary" : "text-foreground"}`}
                  >
                    <span>{opt}</span>
                    <span className="flex items-center gap-1">
                      {value === opt && <CheckCircle2 className="h-3 w-3 text-primary" />}
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => handleDelete(opt, e as any)}
                        className="ml-1 flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-destructive/20 hover:text-destructive transition-all"
                        title={t("flanges.catalog.nacelle.deleteTitle" as never, { name: opt })}
                      >
                        <X className="h-2.5 w-2.5" />
                      </span>
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>

          {/* Add new section */}
          <div className="border-t border-border/60">
            {!addingNew ? (
              <button
                type="button"
                onClick={() => setAddingNew(true)}
                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-primary hover:bg-primary/5 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                {t("flanges.catalog.nacelle.addCustom" as never)}
              </button>
            ) : (
              <div className="flex items-center gap-1.5 p-2">
                <Input
                  ref={inputRef}
                  value={newValue}
                  onChange={e => setNewValue(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") handleAddCustom(); if (e.key === "Escape") { setAddingNew(false); setNewValue(""); } }}
                  placeholder={lang === "es" ? "ej. N189/7.X" : "e.g. N189/7.X"}
                  className="h-7 text-xs font-mono flex-1"
                />
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={handleAddCustom}
                  disabled={!newValue.trim()}
                >
                  <Plus className="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 w-7 p-0"
                  onClick={() => { setAddingNew(false); setNewValue(""); }}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const WIND_CLASS_OPTIONS = [
  "IECS", "IECIIA", "IECIIB", "IECIIIA", "IECIIIB", "IECIA",
  "DIBTS",
];

// Tower construction type: TS = steel, TCS = concrete-steel hybrid
const TOWER_STRUCTURE_OPTIONS = [
  { value: "TS", label: "Steel (TS)" },
  { value: "TCS", label: "Concrete-Steel (TCS)" },
];

// TiT = Tower in Tower (steel), TiN = Tower in Nacelle (hybrid), TAT = Tower Above Tower
const MATERIAL_TYPE_OPTIONS = [
  { value: "TiT", label: "TiT — Steel" },
  { value: "TiN", label: "TiN — Hybrid" },
  { value: "TAT", label: "TAT" },
];

const FREQUENCY_OPTIONS = ["50HZ", "60HZ"];

const VARIANT_OPTIONS = ["NCV", "CCV"];

// ── Types ─────────────────────────────────────────────────────────────────────
type BOMEntry = {
  id: string;
  towerType: string;
  flangesWeightKg: number | null;
  doorFrameWeightKg: number | null;
  mappedFromKey: string | null;
  updatedAt: string | null;
};

type EditState = {
  flangesWeightKg: string;
  doorFrameWeightKg: string;
  dirty: boolean;
  saving: boolean;
};

type ConfirmState =
  | { type: "save"; bom: BOMEntry }
  | { type: "delete"; bom: BOMEntry }
  | null;

type NewTowerForm = {
  nacelle: string;
  windClass: string;
  towerStructure: string;  // TS or TCS
  towerCode: string;       // e.g. 118-03
  materialType: string;    // TiT, TiN, TAT
  frequency: string;
  variant: string;
  flangesWeightKg: string;
  doorFrameWeightKg: string;
};

const EMPTY_FORM: NewTowerForm = {
  nacelle: "",
  windClass: "",
  towerStructure: "TS",
  towerCode: "",
  materialType: "TiN",
  frequency: "50HZ",
  variant: "NCV",
  flangesWeightKg: "",
  doorFrameWeightKg: "",
};

/** Compose the full tower name from structured fields */
function composeTowerName(f: NewTowerForm): string {
  const parts = ["Tower"];
  if (f.nacelle) parts.push(f.nacelle);
  if (f.windClass) parts.push(f.windClass);
  if (f.towerCode) parts.push(`${f.towerStructure}${f.towerCode}`);
  if (f.materialType) parts.push(f.materialType);
  if (f.frequency) parts.push(f.frequency);
  if (f.variant) parts.push(f.variant);
  return parts.join(" ");
}

// ── Component ─────────────────────────────────────────────────────────────────
function TowerCatalogPage() {
  const { t, lang } = useI18n();
  const { boms: initialBoms } = Route.useLoaderData();
  const [boms, setBoms] = useState<BOMEntry[]>(initialBoms as BOMEntry[]);
  const [search, setSearch] = useState("");
  const [editState, setEditState] = useState<Record<string, EditState>>({});
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [newForm, setNewForm] = useState<NewTowerForm>(EMPTY_FORM);
  const [addingSaving, setAddingSaving] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState>(null);

  const fmt = (v: number | null) => v !== null ? new Intl.NumberFormat("en-US").format(Math.round(v)) : "—";

  const filtered = useMemo(() =>
    boms.filter(b => b.towerType.toLowerCase().includes(search.toLowerCase())),
    [boms, search]
  );

  const configured = boms.filter(b => b.flangesWeightKg !== null);
  const avgKg = configured.length > 0
    ? configured.reduce((acc, b) => acc + (b.flangesWeightKg || 0), 0) / configured.length
    : 0;

  const previewName = composeTowerName(newForm);
  const isFormValid = newForm.nacelle && newForm.windClass && newForm.towerCode.trim();

  // ── Edit handlers ─────────────────────────────────────────────────────────
  const getEdit = (id: string, bom: BOMEntry): EditState =>
    editState[id] ?? {
      flangesWeightKg: bom.flangesWeightKg !== null ? String(bom.flangesWeightKg) : "",
      doorFrameWeightKg: bom.doorFrameWeightKg !== null ? String(bom.doorFrameWeightKg) : "",
      dirty: false,
      saving: false,
    };

  const handleEdit = (id: string, field: "flangesWeightKg" | "doorFrameWeightKg", value: string, bom: BOMEntry) => {
    const current = getEdit(id, bom);
    setEditState(prev => ({ ...prev, [id]: { ...current, [field]: value, dirty: true } }));
  };

  const handleCancelEdit = (bom: BOMEntry) => {
    setEditState(prev => { const next = { ...prev }; delete next[bom.id]; return next; });
  };

  const handleSaveClick = (bom: BOMEntry) => {
    const state = getEdit(bom.id, bom);
    const flangesVal = parseFloat(state.flangesWeightKg);
    const doorVal = parseFloat(state.doorFrameWeightKg);
    if ((state.flangesWeightKg !== "" && (isNaN(flangesVal) || flangesVal < 0)) ||
        (state.doorFrameWeightKg !== "" && (isNaN(doorVal) || doorVal < 0))) {
      toast.error(t("flanges.catalog.toast.negativeWeight" as never));
      return;
    }
    setConfirm({ type: "save", bom });
  };

  const handleSaveConfirm = async () => {
    if (!confirm || confirm.type !== "save") return;
    const bom = confirm.bom;
    const state = getEdit(bom.id, bom);
    const flangesKg = parseFloat(state.flangesWeightKg) || null;
    const doorKg = parseFloat(state.doorFrameWeightKg) || null;
    setConfirm(null);
    setEditState(prev => ({ ...prev, [bom.id]: { ...state, saving: true } }));
    try {
      await saveTowerBOM({ data: { id: bom.id, towerType: bom.towerType, flangesWeightKg: flangesKg, doorFrameWeightKg: doorKg } });
      setBoms(prev => prev.map(b => b.id === bom.id
        ? { ...b, flangesWeightKg: flangesKg, doorFrameWeightKg: doorKg, updatedAt: new Date().toISOString() } : b
      ));
      setEditState(prev => ({ ...prev, [bom.id]: { ...state, dirty: false, saving: false } }));
      toast.success(t("flanges.catalog.toast.saved" as never, { name: bom.towerType }));
    } catch {
      setEditState(prev => ({ ...prev, [bom.id]: { ...state, saving: false } }));
      toast.error(t("flanges.catalog.toast.saveError" as never));
    }
  };

  const handleDeleteClick = (bom: BOMEntry) => setConfirm({ type: "delete", bom });

  const handleDeleteConfirm = async () => {
    if (!confirm || confirm.type !== "delete") return;
    const { bom } = confirm;
    setConfirm(null);
    try {
      await deleteTowerBOM({ data: { id: bom.id } });
      setBoms(prev => prev.filter(b => b.id !== bom.id));
      toast.success(t("flanges.catalog.toast.deleted" as never, { name: bom.towerType }));
    } catch {
      toast.error(t("flanges.catalog.toast.deleteError" as never));
    }
  };

  // ── Add new tower ─────────────────────────────────────────────────────────
  const handleAddNew = async () => {
    if (!isFormValid) return;
    const towerType = previewName;
    const flangesKg = parseFloat(newForm.flangesWeightKg) || null;
    const doorKg = parseFloat(newForm.doorFrameWeightKg) || null;
    if ((newForm.flangesWeightKg && flangesKg! < 0) || (newForm.doorFrameWeightKg && doorKg! < 0)) {
      toast.error(t("flanges.catalog.toast.negativeWeight" as never));
      return;
    }
    setAddingSaving(true);
    try {
      const res = await saveTowerBOM({ data: { towerType, flangesWeightKg: flangesKg, doorFrameWeightKg: doorKg } }) as any;
      setBoms(prev => [
        ...prev,
        { id: res.id, towerType, flangesWeightKg: flangesKg, doorFrameWeightKg: doorKg, mappedFromKey: null, updatedAt: new Date().toISOString() }
      ].sort((a, b) => a.towerType.localeCompare(b.towerType)));
      setNewForm(EMPTY_FORM);
      setShowAddDialog(false);
      toast.success(t("flanges.catalog.toast.added" as never, { name: towerType }));
    } catch {
      toast.error(t("flanges.catalog.toast.addError" as never));
    } finally {
      setAddingSaving(false);
    }
  };

  // ── Confirm dialog derived values ─────────────────────────────────────────
  const confirmBom = confirm?.bom;
  const confirmEdit = confirmBom ? getEdit(confirmBom.id, confirmBom) : null;
  const confirmOldFlanges = confirmBom?.flangesWeightKg !== null ? fmt(confirmBom?.flangesWeightKg ?? null) : "—";
  const confirmNewFlanges = confirmEdit?.flangesWeightKg ? fmt(parseFloat(confirmEdit.flangesWeightKg)) : "—";
  const confirmOldDoor = confirmBom?.doorFrameWeightKg !== null ? fmt(confirmBom?.doorFrameWeightKg ?? null) : "—";
  const confirmNewDoor = confirmEdit?.doorFrameWeightKg ? fmt(parseFloat(confirmEdit.doorFrameWeightKg)) : "—";

  return (
    <PageShell title={t("flanges.catalog.title" as never)}>
      <div className="grid gap-6">

        {/* ── Add Tower Dialog ── */}
        <Dialog open={showAddDialog} onOpenChange={(open) => { if (!open) { setNewForm(EMPTY_FORM); } setShowAddDialog(open); }}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Wind className="h-5 w-5 text-primary" />
                {t("flanges.catalog.dialog.title" as never)}
              </DialogTitle>
              <DialogDescription>
                {t("flanges.catalog.dialog.desc" as never)}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-2">
              {/* Live preview */}
              <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-primary mb-1">{t("flanges.catalog.dialog.preview" as never)}</p>
                <p className={`font-mono text-sm font-semibold leading-snug ${isFormValid ? "text-foreground" : "text-muted-foreground italic"}`}>
                  {isFormValid ? previewName : t("flanges.catalog.dialog.fillRequired" as never)}
                </p>
              </div>

              {/* Row 1: Nacelle + Wind Class */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t("flanges.catalog.dialog.nacelle" as never)}
                  </Label>
                  <NacelleCombobox
                    value={newForm.nacelle}
                    onChange={v => setNewForm(p => ({ ...p, nacelle: v }))}
                    t={t as never}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t("flanges.catalog.dialog.windClass" as never)}
                  </Label>
                  <Select value={newForm.windClass} onValueChange={v => setNewForm(p => ({ ...p, windClass: v }))}>
                    <SelectTrigger id="new-wind-class" className="h-9 text-xs">
                      <SelectValue placeholder={t("flanges.catalog.dialog.selectPlaceholder" as never)} />
                    </SelectTrigger>
                    <SelectContent>
                      {WIND_CLASS_OPTIONS.map(o => (
                        <SelectItem key={o} value={o} className="text-xs font-mono">{o}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Row 2: Tower Structure + Tower Code */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t("flanges.catalog.dialog.towerStructure" as never)}
                  </Label>
                  <Select value={newForm.towerStructure} onValueChange={v => setNewForm(p => ({ ...p, towerStructure: v }))}>
                    <SelectTrigger id="new-tower-structure" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TOWER_STRUCTURE_OPTIONS.map(o => (
                        <SelectItem key={o.value} value={o.value} className="text-xs">
                          {o.value === "TS"
                            ? (lang === "es" ? "Acero (TS)" : "Steel (TS)")
                            : (lang === "es" ? "Híbrido Hormigón-Acero (TCS)" : "Concrete-Steel (TCS)")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t("flanges.catalog.dialog.towerCode" as never)} <span className="normal-case font-normal">{t("flanges.catalog.dialog.towerCodeHint" as never)}</span>
                  </Label>
                  <Input
                    id="new-tower-code"
                    value={newForm.towerCode}
                    onChange={e => setNewForm(p => ({ ...p, towerCode: e.target.value.toUpperCase() }))}
                    placeholder="118-03"
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Row 3: Material Type + Frequency + Variant */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t("flanges.catalog.dialog.materialType" as never)}
                  </Label>
                  <Select value={newForm.materialType} onValueChange={v => setNewForm(p => ({ ...p, materialType: v }))}>
                    <SelectTrigger id="new-material-type" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MATERIAL_TYPE_OPTIONS.map(o => (
                        <SelectItem key={o.value} value={o.value} className="text-xs">
                          {o.value === "TiT"
                            ? (lang === "es" ? "TiT — Acero" : "TiT — Steel")
                            : o.value === "TiN"
                            ? (lang === "es" ? "TiN — Híbrido" : "TiN — Hybrid")
                            : o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t("flanges.catalog.dialog.frequency" as never)}
                  </Label>
                  <Select value={newForm.frequency} onValueChange={v => setNewForm(p => ({ ...p, frequency: v }))}>
                    <SelectTrigger id="new-frequency" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FREQUENCY_OPTIONS.map(o => (
                        <SelectItem key={o} value={o} className="text-xs font-mono">{o}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t("flanges.catalog.dialog.variant" as never)}
                  </Label>
                  <Select value={newForm.variant} onValueChange={v => setNewForm(p => ({ ...p, variant: v }))}>
                    <SelectTrigger id="new-variant" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {VARIANT_OPTIONS.map(o => (
                        <SelectItem key={o} value={o} className="text-xs font-mono">{o}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Divider */}
              <div className="border-t border-border/50 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-3">
                  {t("flanges.catalog.dialog.initialWeights" as never)}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                      <Weight className="h-3 w-3" /> {t("flanges.catalog.flangesKg" as never)}
                    </Label>
                    <Input
                      id="new-flanges-kg-dialog"
                      type="number"
                      min="0"
                      value={newForm.flangesWeightKg}
                      onChange={e => setNewForm(p => ({ ...p, flangesWeightKg: e.target.value }))}
                      placeholder={lang === "es" ? "ej. 27981" : "e.g. 27981"}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                      <DoorOpen className="h-3 w-3" /> {t("flanges.catalog.doorFrameKg" as never)}
                    </Label>
                    <Input
                      id="new-door-kg-dialog"
                      type="number"
                      min="0"
                      value={newForm.doorFrameWeightKg}
                      onChange={e => setNewForm(p => ({ ...p, doorFrameWeightKg: e.target.value }))}
                      placeholder={lang === "es" ? "ej. 850" : "e.g. 850"}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button id="btn-dialog-cancel" variant="ghost" onClick={() => { setNewForm(EMPTY_FORM); setShowAddDialog(false); }}>
                {t("flanges.catalog.dialog.cancel" as never)}
              </Button>
              <Button
                id="btn-dialog-save"
                disabled={!isFormValid || addingSaving}
                onClick={handleAddNew}
                className="gap-2"
              >
                <Plus className="h-4 w-4" />
                {addingSaving ? t("flanges.catalog.dialog.saving" as never) : t("flanges.catalog.dialog.addBtn" as never)}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── Confirmation Dialog ── */}
        <AlertDialog open={confirm !== null} onOpenChange={(open) => { if (!open) setConfirm(null); }}>
          <AlertDialogContent className="max-w-md">
            {confirm?.type === "save" && (
              <>
                <AlertDialogHeader>
                  <div className="flex items-center gap-3 mb-1">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100">
                      <ShieldAlert className="h-5 w-5 text-amber-600" />
                    </div>
                    <AlertDialogTitle className="text-base">{t("flanges.catalog.confirm.saveTitle" as never)}</AlertDialogTitle>
                  </div>
                  <AlertDialogDescription asChild>
                    <div className="space-y-3 text-sm text-muted-foreground">
                      <p>{t("flanges.catalog.confirm.saveDesc" as never)}</p>
                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                        <p className="font-mono text-xs font-semibold text-foreground leading-snug">{confirmBom?.towerType}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg border border-slate-200 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{t("flanges.catalog.flangesKg" as never)}</p>
                          <p className="text-muted-foreground line-through">{confirmOldFlanges}</p>
                          <p className="font-bold text-foreground text-sm">{confirmNewFlanges}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{t("flanges.catalog.doorFrameKg" as never)}</p>
                          <p className="text-muted-foreground line-through">{confirmOldDoor}</p>
                          <p className="font-bold text-foreground text-sm">{confirmNewDoor}</p>
                        </div>
                      </div>
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        {t("flanges.catalog.confirm.saveWarning" as never)}
                      </p>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel id="btn-cancel-save-confirm">{t("flanges.catalog.confirm.cancel" as never)}</AlertDialogCancel>
                  <AlertDialogAction id="btn-confirm-save" onClick={handleSaveConfirm}>{t("flanges.catalog.confirm.saveBtn" as never)}</AlertDialogAction>
                </AlertDialogFooter>
              </>
            )}
            {confirm?.type === "delete" && (
              <>
                <AlertDialogHeader>
                  <div className="flex items-center gap-3 mb-1">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100">
                      <Trash2 className="h-5 w-5 text-red-600" />
                    </div>
                    <AlertDialogTitle className="text-base">{t("flanges.catalog.confirm.deleteTitle" as never)}</AlertDialogTitle>
                  </div>
                  <AlertDialogDescription asChild>
                    <div className="space-y-3 text-sm text-muted-foreground">
                      <p>{t("flanges.catalog.confirm.deleteDesc" as never)}</p>
                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                        <p className="font-mono text-xs font-semibold text-foreground leading-snug">{confirmBom?.towerType}</p>
                      </div>
                      <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                        {t("flanges.catalog.confirm.deleteWarning" as never)}
                      </p>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel id="btn-cancel-delete-confirm">{t("flanges.catalog.confirm.cancel" as never)}</AlertDialogCancel>
                  <AlertDialogAction id="btn-confirm-delete" onClick={handleDeleteConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    {t("flanges.catalog.confirm.deleteBtn" as never)}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </>
            )}
          </AlertDialogContent>
        </AlertDialog>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-white to-primary/5 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-3 opacity-5"><Grid3X3 className="h-20 w-20" /></div>
            <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.catalog.totalTowers" as never)}</p>
            <p className="text-3xl font-black text-foreground mt-1">{boms.length}</p>
            <p className="text-xs text-muted-foreground mt-1">{t("flanges.catalog.kpi.fromSchedule" as never)}</p>
          </Card>
          <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-white to-success/5 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-3 opacity-5"><CheckCircle2 className="h-20 w-20 text-success" /></div>
            <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.catalog.configured" as never)}</p>
            <p className="text-3xl font-black text-success mt-1">{configured.length}</p>
            <p className="text-xs text-muted-foreground mt-1">{t("flanges.catalog.kpi.pctTotal" as never, { pct: Math.round((configured.length / (boms.length || 1)) * 100) })}</p>
          </Card>
          <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-white to-warning/5 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-3 opacity-5"><AlertCircle className="h-20 w-20 text-warning" /></div>
            <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.catalog.pendingCount" as never)}</p>
            <p className="text-3xl font-black text-warning mt-1">{boms.length - configured.length}</p>
            <p className="text-xs text-muted-foreground mt-1">{t("flanges.catalog.kpi.noWeights" as never)}</p>
          </Card>
          <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-white to-info/5 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-3 opacity-5"><TrendingUp className="h-20 w-20 text-info" /></div>
            <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.catalog.totalKgAvg" as never)}</p>
            <p className="text-3xl font-black text-foreground mt-1">{fmt(avgKg)}</p>
            <p className="text-xs text-muted-foreground mt-1">{t("flanges.catalog.kpi.kgPerSet" as never)}</p>
          </Card>
        </div>

        {/* Table Card */}
        <Card className="border-0 shadow-[var(--shadow-card)] rounded-2xl overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 border-b border-border/50 flex items-center justify-between gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="catalog-search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t("flanges.catalog.search" as never)}
                className="pl-9 h-9"
              />
            </div>
            <Button id="btn-add-tower" size="sm" className="gap-2" onClick={() => setShowAddDialog(true)}>
              <Plus className="h-4 w-4" />
              {t("flanges.catalog.addTower" as never)}
            </Button>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/50 bg-slate-50">
                  <th className="text-left px-4 py-3 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    {t("flanges.catalog.towerType" as never)}
                  </th>
                  <th className="text-left px-4 py-3 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <span className="flex items-center gap-1.5"><Weight className="h-3.5 w-3.5" />{t("flanges.catalog.flangesKg" as never)}</span>
                  </th>
                  <th className="text-left px-4 py-3 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <span className="flex items-center gap-1.5"><DoorOpen className="h-3.5 w-3.5" />{t("flanges.catalog.doorFrameKg" as never)}</span>
                  </th>
                  <th className="text-left px-4 py-3 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    {t("flanges.catalog.lastUpdated" as never)}
                  </th>
                  <th className="text-right px-4 py-3 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.catalog.col.actions" as never)}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground text-sm">
                      <Search className="h-8 w-8 mx-auto mb-2 opacity-30" />
                      {t("flanges.catalog.emptySearch" as never)}
                    </td>
                  </tr>
                )}

                {filtered.map((bom) => {
                  const edit = getEdit(bom.id, bom);
                  const isPending = bom.flangesWeightKg === null;
                  return (
                    <tr key={bom.id} className={`border-b border-border/30 transition-colors group hover:bg-slate-50/60 ${isPending ? "bg-amber-50/30" : ""}`}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          {isPending
                            ? <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                            : <CheckCircle2 className="h-3.5 w-3.5 text-success shrink-0" />
                          }
                          <span className="font-mono text-xs font-medium text-foreground leading-tight">{bom.towerType}</span>
                          {bom.mappedFromKey && (
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 shrink-0 hidden group-hover:inline-flex">
                              {bom.mappedFromKey}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <Input
                            id={`flanges-kg-${bom.id}`}
                            type="number" min="0"
                            value={edit.flangesWeightKg}
                            onChange={e => handleEdit(bom.id, "flangesWeightKg", e.target.value, bom)}
                            placeholder="—"
                            className={`h-8 w-32 text-xs font-mono transition-all
                              ${edit.dirty ? "border-primary bg-white ring-1 ring-primary/20" : "border-transparent bg-transparent hover:border-border hover:bg-white"}
                              ${isPending ? "placeholder-amber-400" : ""}
                            `}
                          />
                          {!edit.dirty && !isPending && <span className="text-xs text-muted-foreground">kg</span>}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <Input
                            id={`door-kg-${bom.id}`}
                            type="number" min="0"
                            value={edit.doorFrameWeightKg}
                            onChange={e => handleEdit(bom.id, "doorFrameWeightKg", e.target.value, bom)}
                            placeholder="—"
                            className={`h-8 w-32 text-xs font-mono transition-all
                              ${edit.dirty ? "border-primary bg-white ring-1 ring-primary/20" : "border-transparent bg-transparent hover:border-border hover:bg-white"}
                            `}
                          />
                          {!edit.dirty && bom.doorFrameWeightKg !== null && <span className="text-xs text-muted-foreground">kg</span>}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        {bom.updatedAt
                          ? <span className="text-xs text-muted-foreground">{new Date(bom.updatedAt).toLocaleDateString(lang === "es" ? "es-ES" : "en-GB", { day: "2-digit", month: "short", year: "numeric" })}</span>
                          : <span className="text-xs text-muted-foreground/50">—</span>
                        }
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {edit.dirty && (
                            <>
                              <Button id={`save-${bom.id}`} size="sm" className="h-7 px-3 text-xs gap-1" disabled={edit.saving} onClick={() => handleSaveClick(bom)}>
                                <Save className="h-3 w-3" />
                                {edit.saving ? "..." : t("flanges.catalog.saveRow" as never)}
                              </Button>
                              <Button id={`cancel-edit-${bom.id}`} size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground hover:bg-slate-100" title={t("flanges.catalog.cancelEdit" as never)} onClick={() => handleCancelEdit(bom)}>
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                          <Button id={`delete-${bom.id}`} size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 transition-all" onClick={() => handleDeleteClick(bom)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="px-4 py-3 border-t border-border/30 bg-slate-50 flex items-center justify-between text-xs text-muted-foreground">
            <span>{t("flanges.catalog.footer.showing" as never, { filtered: filtered.length, total: boms.length })}</span>
            <span className="flex items-center gap-1.5">
              <ShieldAlert className="h-3 w-3 text-amber-500" />
              {t("flanges.catalog.footer.confirmNote" as never)}
            </span>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
