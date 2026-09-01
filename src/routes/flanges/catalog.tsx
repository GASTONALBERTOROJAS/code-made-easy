import { useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Search, Save, Plus, Trash2, CheckCircle2, AlertCircle,
  Weight, Grid3X3, TrendingUp, DoorOpen, ShieldAlert, X,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { getTowerBOMs, saveTowerBOM, deleteTowerBOM } from "@/functions/master-data";
import { toast } from "sonner";

export const Route = createFileRoute("/flanges/catalog")({
  loader: async () => {
    const boms = await getTowerBOMs();
    return { boms };
  },
  component: TowerCatalogPage,
});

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

// Dialog state for both save & delete confirmations
type ConfirmState =
  | { type: "save"; bom: BOMEntry }
  | { type: "delete"; bom: BOMEntry }
  | null;

function TowerCatalogPage() {
  const { t } = useI18n();
  const { boms: initialBoms } = Route.useLoaderData();
  const [boms, setBoms] = useState<BOMEntry[]>(initialBoms as BOMEntry[]);
  const [search, setSearch] = useState("");
  const [editState, setEditState] = useState<Record<string, EditState>>({});
  const [isAdding, setIsAdding] = useState(false);
  const [newTower, setNewTower] = useState({ towerType: "", flangesWeightKg: "", doorFrameWeightKg: "" });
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

  const getEdit = (id: string, bom: BOMEntry): EditState =>
    editState[id] ?? {
      flangesWeightKg: bom.flangesWeightKg !== null ? String(bom.flangesWeightKg) : "",
      doorFrameWeightKg: bom.doorFrameWeightKg !== null ? String(bom.doorFrameWeightKg) : "",
      dirty: false,
      saving: false,
    };

  const handleEdit = (id: string, field: "flangesWeightKg" | "doorFrameWeightKg", value: string, bom: BOMEntry) => {
    const current = getEdit(id, bom);
    setEditState(prev => ({
      ...prev,
      [id]: { ...current, [field]: value, dirty: true },
    }));
  };

  // Reverts a row back to the last saved values from DB
  const handleCancelEdit = (bom: BOMEntry) => {
    setEditState(prev => {
      const next = { ...prev };
      delete next[bom.id];
      return next;
    });
  };

  // Called when user clicks Save → validates then opens confirmation dialog
  const handleSaveClick = (bom: BOMEntry) => {
    const state = getEdit(bom.id, bom);
    const flangesVal = parseFloat(state.flangesWeightKg);
    const doorVal = parseFloat(state.doorFrameWeightKg);
    if ((state.flangesWeightKg !== "" && (isNaN(flangesVal) || flangesVal < 0)) ||
        (state.doorFrameWeightKg !== "" && (isNaN(doorVal) || doorVal < 0))) {
      toast.error("Los pesos no pueden ser negativos");
      return;
    }
    setConfirm({ type: "save", bom });
  };

  // Called when user confirms Save in dialog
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
        ? { ...b, flangesWeightKg: flangesKg, doorFrameWeightKg: doorKg, updatedAt: new Date().toISOString() }
        : b
      ));
      setEditState(prev => ({ ...prev, [bom.id]: { ...state, dirty: false, saving: false } }));
      toast.success(`${bom.towerType} guardado correctamente`);
    } catch {
      setEditState(prev => ({ ...prev, [bom.id]: { ...state, saving: false } }));
      toast.error("Error al guardar");
    }
  };

  // Called when user clicks Delete → opens confirmation dialog
  const handleDeleteClick = (bom: BOMEntry) => {
    setConfirm({ type: "delete", bom });
  };

  // Called when user confirms Delete in dialog
  const handleDeleteConfirm = async () => {
    if (!confirm || confirm.type !== "delete") return;
    const { bom } = confirm;
    setConfirm(null);
    try {
      await deleteTowerBOM({ data: { id: bom.id } });
      setBoms(prev => prev.filter(b => b.id !== bom.id));
      toast.success(`${bom.towerType} eliminado del catálogo`);
    } catch {
      toast.error("Error al eliminar");
    }
  };

  const handleAddNew = async () => {
    if (!newTower.towerType.trim()) {
      toast.error("El nombre de la torre es obligatorio");
      return;
    }
    const flangesKg = parseFloat(newTower.flangesWeightKg) || null;
    const doorKg = parseFloat(newTower.doorFrameWeightKg) || null;
    try {
      const res = await saveTowerBOM({ data: { towerType: newTower.towerType.trim(), flangesWeightKg: flangesKg, doorFrameWeightKg: doorKg } }) as any;
      setBoms(prev => [
        ...prev,
        { id: res.id, towerType: newTower.towerType.trim(), flangesWeightKg: flangesKg, doorFrameWeightKg: doorKg, mappedFromKey: null, updatedAt: new Date().toISOString() }
      ].sort((a, b) => a.towerType.localeCompare(b.towerType)));
      setNewTower({ towerType: "", flangesWeightKg: "", doorFrameWeightKg: "" });
      setIsAdding(false);
      toast.success(`${newTower.towerType} agregada al catálogo`);
    } catch {
      toast.error("Error al agregar la torre");
    }
  };

  // Derived info for the confirmation dialog
  const confirmBom = confirm?.bom;
  const confirmEdit = confirmBom ? getEdit(confirmBom.id, confirmBom) : null;
  const confirmOldFlanges = confirmBom?.flangesWeightKg !== null ? fmt(confirmBom?.flangesWeightKg ?? null) : "—";
  const confirmNewFlanges = confirmEdit?.flangesWeightKg ? fmt(parseFloat(confirmEdit.flangesWeightKg)) : "—";
  const confirmOldDoor = confirmBom?.doorFrameWeightKg !== null ? fmt(confirmBom?.doorFrameWeightKg ?? null) : "—";
  const confirmNewDoor = confirmEdit?.doorFrameWeightKg ? fmt(parseFloat(confirmEdit.doorFrameWeightKg)) : "—";

  return (
    <PageShell title={t("flanges.catalog.title" as never)}>
      <div className="grid gap-6">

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
                    <AlertDialogTitle className="text-base">¿Confirmar cambio de peso?</AlertDialogTitle>
                  </div>
                  <AlertDialogDescription asChild>
                    <div className="space-y-3 text-sm text-muted-foreground">
                      <p>Vas a modificar los pesos de:</p>
                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                        <p className="font-mono text-xs font-semibold text-foreground leading-snug">{confirmBom?.towerType}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg border border-slate-200 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Bridas (KG)</p>
                          <p className="text-muted-foreground line-through">{confirmOldFlanges}</p>
                          <p className="font-bold text-foreground text-sm">{confirmNewFlanges}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Marco Puerta (KG)</p>
                          <p className="text-muted-foreground line-through">{confirmOldDoor}</p>
                          <p className="font-bold text-foreground text-sm">{confirmNewDoor}</p>
                        </div>
                      </div>
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        Este cambio afectará los cálculos de demanda en KG de todos los proyectos que usen este tipo de torre.
                      </p>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel id="btn-cancel-save-confirm">Cancelar</AlertDialogCancel>
                  <AlertDialogAction id="btn-confirm-save" onClick={handleSaveConfirm}>
                    Sí, guardar cambio
                  </AlertDialogAction>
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
                    <AlertDialogTitle className="text-base">¿Eliminar torre del catálogo?</AlertDialogTitle>
                  </div>
                  <AlertDialogDescription asChild>
                    <div className="space-y-3 text-sm text-muted-foreground">
                      <p>Esta acción eliminará permanentemente:</p>
                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                        <p className="font-mono text-xs font-semibold text-foreground leading-snug">{confirmBom?.towerType}</p>
                      </div>
                      <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                        Los proyectos asociados a este tipo de torre perderán la referencia de peso automático.
                      </p>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel id="btn-cancel-delete-confirm">Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    id="btn-confirm-delete"
                    onClick={handleDeleteConfirm}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Sí, eliminar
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
            <p className="text-xs text-muted-foreground mt-1">Del Master Schedule</p>
          </Card>
          <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-white to-success/5 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-3 opacity-5"><CheckCircle2 className="h-20 w-20 text-success" /></div>
            <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.catalog.configured" as never)}</p>
            <p className="text-3xl font-black text-success mt-1">{configured.length}</p>
            <p className="text-xs text-muted-foreground mt-1">{Math.round((configured.length / (boms.length || 1)) * 100)}% del total</p>
          </Card>
          <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-white to-warning/5 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-3 opacity-5"><AlertCircle className="h-20 w-20 text-warning" /></div>
            <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.catalog.pendingCount" as never)}</p>
            <p className="text-3xl font-black text-warning mt-1">{boms.length - configured.length}</p>
            <p className="text-xs text-muted-foreground mt-1">Sin pesos asignados</p>
          </Card>
          <Card className="p-5 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-white to-info/5 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-3 opacity-5"><TrendingUp className="h-20 w-20 text-info" /></div>
            <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.catalog.totalKgAvg" as never)}</p>
            <p className="text-3xl font-black text-foreground mt-1">{fmt(avgKg)}</p>
            <p className="text-xs text-muted-foreground mt-1">KG por set de bridas</p>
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
            <Button
              id="btn-add-tower"
              size="sm"
              className="gap-2"
              onClick={() => setIsAdding(true)}
            >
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
                  <th className="text-right px-4 py-3 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* Add new row */}
                {isAdding && (
                  <tr className="border-b border-primary/20 bg-primary/5">
                    <td className="px-4 py-2.5">
                      <Input
                        id="new-tower-type"
                        autoFocus
                        value={newTower.towerType}
                        onChange={e => setNewTower(p => ({ ...p, towerType: e.target.value }))}
                        placeholder="ej. Tower N163/6.X IECS TS170-00..."
                        className="h-8 text-xs font-mono bg-white"
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <Input
                        id="new-flanges-kg"
                        type="number"
                        min="0"
                        value={newTower.flangesWeightKg}
                        onChange={e => setNewTower(p => ({ ...p, flangesWeightKg: e.target.value }))}
                        placeholder="KG"
                        className="h-8 w-32 text-xs bg-white"
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <Input
                        id="new-door-kg"
                        type="number"
                        min="0"
                        value={newTower.doorFrameWeightKg}
                        onChange={e => setNewTower(p => ({ ...p, doorFrameWeightKg: e.target.value }))}
                        placeholder="KG"
                        className="h-8 w-32 text-xs bg-white"
                      />
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">Ahora</td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button id="btn-confirm-add" size="sm" className="h-7 px-3 text-xs" onClick={handleAddNew}>
                          <Save className="h-3 w-3 mr-1" />Guardar
                        </Button>
                        <Button id="btn-cancel-add" size="sm" variant="ghost" className="h-7 px-3 text-xs" onClick={() => setIsAdding(false)}>
                          Cancelar
                        </Button>
                      </div>
                    </td>
                  </tr>
                )}

                {/* Empty state */}
                {filtered.length === 0 && !isAdding && (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground text-sm">
                      <Search className="h-8 w-8 mx-auto mb-2 opacity-30" />
                      {t("flanges.catalog.emptySearch" as never)}
                    </td>
                  </tr>
                )}

                {/* Existing rows */}
                {filtered.map((bom) => {
                  const edit = getEdit(bom.id, bom);
                  const isPending = bom.flangesWeightKg === null;

                  return (
                    <tr
                      key={bom.id}
                      className={`border-b border-border/30 transition-colors group hover:bg-slate-50/60 ${isPending ? "bg-amber-50/30" : ""}`}
                    >
                      {/* Tower Type */}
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

                      {/* Flanges KG */}
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <Input
                            id={`flanges-kg-${bom.id}`}
                            type="number"
                            min="0"
                            value={edit.flangesWeightKg}
                            onChange={e => handleEdit(bom.id, "flangesWeightKg", e.target.value, bom)}
                            placeholder="—"
                            className={`h-8 w-32 text-xs font-mono transition-all
                              ${edit.dirty ? "border-primary bg-white ring-1 ring-primary/20" : "border-transparent bg-transparent hover:border-border hover:bg-white"}
                              ${isPending ? "placeholder-amber-400" : ""}
                            `}
                          />
                          {!edit.dirty && !isPending && (
                            <span className="text-xs text-muted-foreground">kg</span>
                          )}
                        </div>
                      </td>

                      {/* Door Frame KG */}
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <Input
                            id={`door-kg-${bom.id}`}
                            type="number"
                            min="0"
                            value={edit.doorFrameWeightKg}
                            onChange={e => handleEdit(bom.id, "doorFrameWeightKg", e.target.value, bom)}
                            placeholder="—"
                            className={`h-8 w-32 text-xs font-mono transition-all
                              ${edit.dirty ? "border-primary bg-white ring-1 ring-primary/20" : "border-transparent bg-transparent hover:border-border hover:bg-white"}
                            `}
                          />
                          {!edit.dirty && bom.doorFrameWeightKg !== null && (
                            <span className="text-xs text-muted-foreground">kg</span>
                          )}
                        </div>
                      </td>

                      {/* Last Updated */}
                      <td className="px-4 py-2.5">
                        {bom.updatedAt
                          ? <span className="text-xs text-muted-foreground">{new Date(bom.updatedAt).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" })}</span>
                          : <span className="text-xs text-muted-foreground/50">—</span>
                        }
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-2.5 text-right">
                         <div className="flex items-center justify-end gap-1.5">
                           {edit.dirty && (
                             <>
                               <Button
                                 id={`save-${bom.id}`}
                                 size="sm"
                                 className="h-7 px-3 text-xs gap-1"
                                 disabled={edit.saving}
                                 onClick={() => handleSaveClick(bom)}
                               >
                                 <Save className="h-3 w-3" />
                                 {edit.saving ? "..." : t("flanges.catalog.saveRow" as never)}
                               </Button>
                               <Button
                                 id={`cancel-edit-${bom.id}`}
                                 size="sm"
                                 variant="ghost"
                                 className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground hover:bg-slate-100 transition-all"
                                 title="Cancelar edición"
                                 onClick={() => handleCancelEdit(bom)}
                               >
                                 <X className="h-3.5 w-3.5" />
                               </Button>
                             </>
                           )}
                          <Button
                            id={`delete-${bom.id}`}
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 transition-all"
                            onClick={() => handleDeleteClick(bom)}
                          >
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
            <span>Mostrando <strong>{filtered.length}</strong> de <strong>{boms.length}</strong> torres</span>
            <span className="flex items-center gap-1.5">
              <ShieldAlert className="h-3 w-3 text-amber-500" />
              Los cambios requieren confirmación antes de guardarse
            </span>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
