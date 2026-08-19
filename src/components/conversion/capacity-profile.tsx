import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { updateConversionCapacity } from "@/functions/conversion-capacity";
import { Switch } from "@/components/ui/switch";
import { Loader2, Save, Factory, Ruler, Truck, Wrench, Activity, CheckCircle2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Badge } from "@/components/ui/badge";
import { useRouter } from "@tanstack/react-router";
import { saveConversionLogisticsRoute, deleteConversionLogisticsRoute } from "@/functions/conversion-capacity";
import { Trash2, Plus, Scissors, Wind, Droplet, Pencil, X } from "lucide-react";

export function CapacityProfileTab({ manufacturers, initialCapacities, initialRoutes = [] }: { manufacturers: any[], initialCapacities: any[], initialRoutes?: any[] }) {
  const router = useRouter();
  const [selectedManufacturer, setSelectedManufacturer] = useState<string | null>(manufacturers[0]?.id || null);
  const [formData, setFormData] = useState<any>({});
  const [isSaving, setIsSaving] = useState(false);
  const [selectedHeight, setSelectedHeight] = useState("H1500");
  const [isEditing, setIsEditing] = useState(false);
  
  const [newRoute, setNewRoute] = useState({ transportMethod: 'Camión', distanceKm: '', maxLengthBottomM: '', maxLengthTopMm: '' });
  const [isSavingRoute, setIsSavingRoute] = useState(false);
  const manufacturerRoutes = initialRoutes.filter(r => r.manufacturerId === selectedManufacturer);
  const isRouteFormValid = newRoute.distanceKm !== '' && newRoute.maxLengthBottomM !== '' && newRoute.maxLengthTopMm !== '';

  const handleAddRoute = async () => {
    if (!selectedManufacturer) return;
    setIsSavingRoute(true);
    try {
      await saveConversionLogisticsRoute({ data: {
        manufacturerId: selectedManufacturer,
        transportMethod: newRoute.transportMethod,
        distanceKm: newRoute.distanceKm ? Number(newRoute.distanceKm) : null,
        maxLengthBottomM: newRoute.maxLengthBottomM ? Number(newRoute.maxLengthBottomM) : null,
        maxLengthTopMm: newRoute.maxLengthTopMm ? Number(newRoute.maxLengthTopMm) : null,
      }});
      setNewRoute({ transportMethod: 'Camión', distanceKm: '', maxLengthBottomM: '', maxLengthTopMm: '' });
      router.invalidate();
      toast.success("Ruta añadida");
    } finally {
      setIsSavingRoute(false);
    }
  };

  const handleDeleteRoute = async (id: string) => {
    await deleteConversionLogisticsRoute({ data: { id } });
    router.invalidate();
    toast.success("Ruta eliminada");
  };

  const prevManufacturerRef = useRef<string | null>(null);

  useEffect(() => {
    if (selectedManufacturer) {
      const cap = initialCapacities.find(c => c.manufacturerId === selectedManufacturer);
      const isManufacturerSwitch = prevManufacturerRef.current !== selectedManufacturer;
      prevManufacturerRef.current = selectedManufacturer;

      if (isManufacturerSwitch) {
        if (cap) {
          setFormData(cap);
          setIsEditing(false); // Existing profile starts in view mode
        } else {
          setFormData({
            manufacturerId: selectedManufacturer,
            currentLoad: 0,
            sectionsPerYear: null, sectionsPerWeek: null,
            maxThicknessH1500: null, maxThicknessH2000: null, maxThicknessH2500: null, maxThicknessH2700: null, maxThicknessH2970: null,
            maxTonnageTon: null, maxDiameterM: null, roadMaxWeightTon: null, roadMaxDiameterMm: null, roadMaxLengthM: null,
            canWeldS355Plus: false, transportToPort: null, distanceToPortKm: null, maxTransportLengthBottomM: null, maxTransportLengthTopMm: null,
            cuttingTablesQty: null, plasmaCuttingRangeMm: null, bendingMachinesQty: null, blastingCabinsQty: null, paintingCabinsQty: null,
            notes: ""
          });
          setIsEditing(true); // New profile starts in edit mode
        }
      } else {
        // Data refresh (e.g. from handleAddRoute). Only update if NOT editing to avoid wiping unsaved changes
        if (!isEditing && cap) {
          setFormData(cap);
        }
      }
    }
  }, [selectedManufacturer, initialCapacities]);

  const handleChange = (field: string, value: any) => {
    setFormData((prev: any) => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    // Validation
    const missing: string[] = [];

    // Producción
    if (!formData.sectionsPerYear && !formData.sectionsPerWeek) {
      missing.push("Producción: Volumen Anual o Semanal");
    }

    // Límites Físicos
    if (!formData.maxTonnageTon || !formData.maxDiameterM) {
      missing.push("Límites Físicos: Capacidad Máxima de Producción y Diámetro Máximo");
    }
    const hasThickness = ['H1500', 'H2000', 'H2500', 'H2700', 'H2970'].some(h => formData[`maxThickness${h}`]);
    if (!hasThickness) {
      missing.push("Límites Físicos: Al menos un Espesor Máximo Permitido por Altura");
    }

    // Logística (Restricciones de carretera)
    if (!formData.roadMaxWeightTon || !formData.roadMaxDiameterMm || !formData.roadMaxLengthM) {
      missing.push("Logística (Entorno): Peso Máximo, Diámetro Máximo y Longitud Máxima");
    }

    if (missing.length > 0) {
      toast.error(
        <div className="flex flex-col gap-1">
          <span className="font-bold">Faltan datos obligatorios:</span>
          <ul className="list-disc pl-4 text-xs opacity-90">
            {missing.map((m, i) => <li key={i}>{m}</li>)}
          </ul>
        </div>
      );
      return false;
    }

    try {
      setIsSaving(true);
      
      const payload = { ...formData };
      const numberFields = [
        'sectionsPerYear', 'sectionsPerWeek', 'maxThicknessH1500', 'maxThicknessH2000', 'maxThicknessH2500', 
        'maxThicknessH2700', 'maxThicknessH2970', 'maxTonnageTon', 'maxDiameterM', 'roadMaxWeightTon', 
        'roadMaxDiameterMm', 'roadMaxLengthM', 'distanceToPortKm', 'maxTransportLengthBottomM', 'maxTransportLengthTopMm', 
        'cuttingTablesQty', 'plasmaCuttingRangeMm', 'bendingMachinesQty', 'blastingCabinsQty', 'paintingCabinsQty'
      ];
      
      numberFields.forEach(f => {
        if (payload[f] === "" || payload[f] === undefined) payload[f] = null;
        if (payload[f] !== null) payload[f] = Number(payload[f]);
      });

      await updateConversionCapacity({ data: payload });
      toast.success("Perfil de capacidad guardado correctamente");
      return true;
    } catch (e) {
      toast.error("Error al guardar perfil");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Calculate completeness progress
  const allFields = [
    'sectionsPerYear', 'sectionsPerWeek', 'maxThicknessH1500', 'maxThicknessH2000', 'maxThicknessH2500', 
    'maxThicknessH2700', 'maxThicknessH2970', 'maxTonnageTon', 'maxDiameterM', 'roadMaxWeightTon', 
    'roadMaxDiameterMm', 'roadMaxLengthM', 'transportToPort', 'distanceToPortKm', 'maxTransportLengthBottomM', 'maxTransportLengthTopMm', 
    'cuttingTablesQty', 'plasmaCuttingRangeMm', 'bendingMachinesQty', 'blastingCabinsQty', 'paintingCabinsQty'
  ];
  const filledFields = allFields.filter(f => formData[f] !== null && formData[f] !== undefined && formData[f] !== "");
  const progressPercentage = Math.round((filledFields.length / allFields.length) * 100) || 0;

  const currentManufacturer = manufacturers.find(m => m.id === selectedManufacturer);

  return (
    <div className="flex flex-col md:flex-row gap-6">
      
      {/* Sidebar de Proveedores */}
      <Card className="w-full md:w-72 shrink-0 p-4 shadow-sm border-primary/10 bg-gradient-to-b from-muted/30 to-background h-[calc(100vh-250px)] flex flex-col">
        <h3 className="font-bold text-xs text-muted-foreground mb-4 uppercase tracking-wider flex items-center gap-2">
          <Factory className="w-4 h-4" />
          Directorio de Torreros
        </h3>
        <div className="flex flex-col gap-1.5 overflow-y-auto pr-2 custom-scrollbar flex-1">
          {manufacturers.map(m => (
            <button 
              key={m.id}
              onClick={() => setSelectedManufacturer(m.id)}
              className={`text-left px-3 py-2.5 text-sm rounded-lg transition-all flex justify-between items-center group ${
                selectedManufacturer === m.id 
                  ? "bg-primary text-primary-foreground font-semibold shadow-md scale-[1.02]" 
                  : "bg-background hover:bg-muted border border-transparent hover:border-border"
              }`}
            >
              <div className="flex items-center gap-2 truncate">
                <Factory className={`w-4 h-4 shrink-0 ${selectedManufacturer === m.id ? "opacity-100" : "opacity-50 group-hover:opacity-100"}`} />
                <span className="truncate">{m.name}</span>
              </div>
            </button>
          ))}
        </div>
      </Card>

      {/* Area Principal de Edición */}
      <div className="flex-1 flex flex-col h-[calc(100vh-250px)]">
        {selectedManufacturer ? (
          <Card className="flex-1 flex flex-col shadow-sm border-primary/20 overflow-hidden bg-background/50 backdrop-blur-sm">
            
            {/* Header del Formulario */}
            <CardHeader className="bg-gradient-to-r from-primary/5 to-transparent border-b pb-4 shrink-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Factory className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="text-xl text-primary">{currentManufacturer?.name}</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">Configuración técnica y operativa para este proveedor.</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-4">
                  <div className="flex flex-col items-end gap-1 w-32">
                    <div className="flex justify-between w-full text-xs font-semibold text-muted-foreground">
                      <span>Completado</span>
                      <span className={progressPercentage === 100 ? "text-success" : ""}>{progressPercentage}%</span>
                    </div>
                    <Progress value={progressPercentage} className="h-1.5" />
                  </div>
                  
                  {!isEditing ? (
                    <Button onClick={() => setIsEditing(true)} size="sm" className="shadow-sm bg-secondary text-secondary-foreground hover:bg-secondary/80">
                      <Pencil className="w-4 h-4 mr-2" />
                      Editar Perfil
                    </Button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Button 
                        onClick={() => {
                          const cap = initialCapacities.find(c => c.manufacturerId === selectedManufacturer);
                          if (cap) {
                            setFormData(cap);
                            setIsEditing(false);
                          }
                        }} 
                        variant="ghost" 
                        size="sm"
                      >
                        <X className="w-4 h-4 mr-1" /> Cancelar
                      </Button>
                      <Button onClick={async () => {
                        const success = await handleSave();
                        if (success) setIsEditing(false);
                      }} disabled={isSaving} size="sm" className="shadow-sm">
                        {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                        Guardar Perfil
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </CardHeader>

            {/* Contenido del Formulario en Tabs */}
            <CardContent className="flex-1 overflow-y-auto p-0">
              <Tabs defaultValue="produccion" className="h-full flex flex-col">
                
                <div className="bg-muted/30 border-b px-6 py-2 sticky top-0 z-10 backdrop-blur-md">
                  <TabsList className="bg-transparent space-x-2">
                    <TabsTrigger value="produccion" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">
                      <Activity className="w-4 h-4 mr-2" /> Producción
                    </TabsTrigger>
                    <TabsTrigger value="fisicos" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">
                      <Ruler className="w-4 h-4 mr-2" /> Límites Físicos
                    </TabsTrigger>
                    <TabsTrigger value="logistica" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">
                      <Truck className="w-4 h-4 mr-2" /> Logística
                    </TabsTrigger>
                    <TabsTrigger value="maquinaria" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">
                      <Wrench className="w-4 h-4 mr-2" /> Maquinaria
                    </TabsTrigger>
                  </TabsList>
                </div>

                <div className="p-6">
                  {/* TAB 1: PRODUCCION */}
                  <TabsContent value="produccion" className="mt-0 p-2">
                    <div className="space-y-10 max-w-xl">
                      
                      <div>
                        <div className="border-b border-border pb-2 mb-4">
                          <h4 className="text-sm font-bold text-foreground uppercase tracking-widest">Volumen de Producción</h4>
                        </div>
                        <div className="flex flex-col gap-y-1">
                          
                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Volumen Anual</Label>
                            <div className="flex items-center gap-3">
                              <Input type="number" readOnly={!isEditing} value={formData.sectionsPerYear || ""} onChange={e => handleChange("sectionsPerYear", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                              <span className="text-[11px] text-muted-foreground font-medium w-14 text-right">secciones</span>
                            </div>
                          </div>

                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Volumen Semanal</Label>
                            <div className="flex items-center gap-3">
                              <Input type="number" readOnly={!isEditing} value={formData.sectionsPerWeek || ""} onChange={e => handleChange("sectionsPerWeek", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                              <span className="text-[11px] text-muted-foreground font-medium w-14 text-right">secciones</span>
                            </div>
                          </div>

                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 bg-primary/5 hover:bg-primary/10 px-3 -mx-3 transition-colors rounded-sm">
                            <Label className="text-[11px] font-bold text-primary uppercase tracking-wider">Carga Actual Asignada</Label>
                            <div className="flex items-center gap-3">
                              <Input type="number" readOnly value={formData.currentLoad || 0} className="w-20 h-8 text-right font-mono text-sm border-transparent bg-transparent shadow-none px-0 text-primary cursor-default font-bold" placeholder="0" />
                              <span className="text-[11px] text-primary font-bold w-14 text-right">torres</span>
                            </div>
                          </div>

                        </div>
                      </div>

                      <div>
                        <div className="border-b border-border pb-2 mb-4">
                          <h4 className="text-sm font-bold text-foreground uppercase tracking-widest flex items-center gap-2">Notas u Observaciones</h4>
                        </div>
                        <div className="flex flex-col gap-y-1">
                          <Input type="text" readOnly={!isEditing} value={formData.notes || ""} onChange={e => handleChange("notes", e.target.value)} placeholder={isEditing ? "Ej: La fábrica cierra 2 semanas en Agosto..." : ""} className={`w-full text-sm h-10 ${isEditing ? 'bg-background/50 border-muted-foreground/30 focus-visible:ring-1 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} />
                        </div>
                      </div>

                    </div>
                  </TabsContent>

                  {/* TAB 2: LIMITES FISICOS */}
                  <TabsContent value="fisicos" className="mt-0 p-2">
                    <div className="space-y-10 max-w-xl">
                      
                      <div>
                        <div className="border-b border-border pb-2 mb-4">
                          <h4 className="text-sm font-bold text-foreground uppercase tracking-widest">Capacidades Generales</h4>
                        </div>
                        <div className="flex flex-col gap-y-1">
                          
                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Capacidad Máxima</Label>
                            <div className="flex items-center gap-3">
                              <Input type="number" readOnly={!isEditing} value={formData.maxTonnageTon || ""} onChange={e => handleChange("maxTonnageTon", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                              <span className="text-[11px] text-muted-foreground font-medium w-6">ton</span>
                            </div>
                          </div>

                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Diámetro Máximo</Label>
                            <div className="flex items-center gap-3">
                              <Input type="number" step="0.1" readOnly={!isEditing} value={formData.maxDiameterM || ""} onChange={e => handleChange("maxDiameterM", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                              <span className="text-[11px] text-muted-foreground font-medium w-6">m</span>
                            </div>
                          </div>

                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <div className="space-y-0.5">
                              <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Acero Alta Resistencia</Label>
                              <p className="text-[9px] text-muted-foreground leading-tight">Homologado para soldar &gt; S355</p>
                            </div>
                            <div className="flex items-center gap-3 w-[116px] justify-end pr-2">
                              <Switch disabled={!isEditing} checked={formData.canWeldS355Plus || false} onCheckedChange={v => handleChange("canWeldS355Plus", v)} />
                            </div>
                          </div>

                        </div>
                      </div>

                      <div>
                        <div className="border-b border-border pb-2 mb-4">
                          <h4 className="text-sm font-bold text-foreground uppercase tracking-widest">Espesores por Altura de Sección</h4>
                        </div>
                        
                        <div className="flex flex-col gap-y-1 mb-4">
                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Configurar Altura</Label>
                            <Select value={selectedHeight} onValueChange={setSelectedHeight}>
                              <SelectTrigger className="w-[124px] h-8 text-xs bg-background/50 shadow-inner border-muted-foreground/30">
                                <SelectValue placeholder="Seleccione" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="H1500">1500 mm</SelectItem>
                                <SelectItem value="H2000">2000 mm</SelectItem>
                                <SelectItem value="H2500">2500 mm</SelectItem>
                                <SelectItem value="H2700">2700 mm</SelectItem>
                                <SelectItem value="H2970">2970 mm</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Espesor Máx. Permitido</Label>
                            <div className="flex items-center gap-3">
                              <Input 
                                type="number" 
                                readOnly={!isEditing}
                                value={formData[`maxThickness${selectedHeight}`] || ""} 
                                onChange={e => handleChange(`maxThickness${selectedHeight}`, e.target.value)} 
                                className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} 
                                placeholder="0"
                              />
                              <span className="text-[11px] text-muted-foreground font-medium w-6">mm</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </TabsContent>

                  {/* TAB 3: LOGISTICA */}
                  <TabsContent value="logistica" className="mt-0 space-y-8">
                    <div className="max-w-xl">
                      <div className="border-b border-border pb-2 mb-4">
                        <h4 className="text-sm font-bold text-foreground uppercase tracking-widest" title="Límites absolutos impuestos por la infraestructura local (puentes, túneles, rotondas) al salir de la planta.">
                          Límites del Entorno (Salida de Fábrica)
                        </h4>
                      </div>
                      
                      <div className="flex flex-col gap-y-1">
                        
                        <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                          <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider" title="Peso máximo permitido por puentes o vías locales inmediatas a la fábrica">Peso Máximo Total</Label>
                          <div className="flex items-center gap-3">
                            <Input type="number" readOnly={!isEditing} value={formData.roadMaxWeightTon || ""} onChange={e => handleChange("roadMaxWeightTon", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                            <span className="text-[11px] text-muted-foreground font-medium w-6">ton</span>
                          </div>
                        </div>

                        <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                          <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider" title="Diámetro máximo permitido por túneles o puentes peatonales cercanos">Diámetro Máximo</Label>
                          <div className="flex items-center gap-3">
                            <Input type="number" readOnly={!isEditing} value={formData.roadMaxDiameterMm || ""} onChange={e => handleChange("roadMaxDiameterMm", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                            <span className="text-[11px] text-muted-foreground font-medium w-6">mm</span>
                          </div>
                        </div>

                        <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                          <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider" title="Longitud máxima permitida por el radio de giro de calles o rotondas locales">Longitud Máxima</Label>
                          <div className="flex items-center gap-3">
                            <Input type="number" readOnly={!isEditing} value={formData.roadMaxLengthM || ""} onChange={e => handleChange("roadMaxLengthM", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                            <span className="text-[11px] text-muted-foreground font-medium w-6">m</span>
                          </div>
                        </div>

                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-4 flex items-center justify-between">
                        Rutas Logísticas al Puerto
                        <Badge variant="outline" className="text-xs bg-muted/50">{manufacturerRoutes.length} rutas</Badge>
                      </h4>
                      
                      <div className="space-y-4">
                        {/* List of existing routes */}
                        {manufacturerRoutes.length === 0 ? (
                          <div className="text-center p-6 bg-muted/5 border border-dashed rounded-lg text-muted-foreground text-sm">
                            No hay rutas logísticas registradas para este proveedor.
                          </div>
                        ) : (
                          <div className="grid gap-3">
                            {manufacturerRoutes.map((route: any) => (
                              <div key={route.id} className="flex items-center justify-between p-3 border rounded-lg bg-background shadow-sm group">
                                <div className="flex gap-6 items-center">
                                  <div className="flex items-center gap-2 w-28">
                                    <Truck className="w-4 h-4 text-primary" />
                                    <span className="font-semibold text-sm">{route.transportMethod}</span>
                                  </div>
                                  <div className="text-sm">
                                    <span className="text-muted-foreground text-[10px] uppercase block">Distancia</span>
                                    {route.distanceKm ? `${route.distanceKm} km` : '-'}
                                  </div>
                                  <div className="text-sm">
                                    <span className="text-muted-foreground text-[10px] uppercase block" title="Longitud máxima para sección inferior (Base)">Long. Máx. (Sección Inferior)</span>
                                    {route.maxLengthBottomM ? `${route.maxLengthBottomM} m` : '-'}
                                  </div>
                                  <div className="text-sm">
                                    <span className="text-muted-foreground text-[10px] uppercase block" title="Longitud máxima para sección superior (Punta)">Long. Máx. (Sección Superior)</span>
                                    {route.maxLengthTopMm ? `${route.maxLengthTopMm} mm` : '-'}
                                  </div>
                                </div>
                                {isEditing && (
                                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive opacity-50 hover:opacity-100 transition-opacity" onClick={() => handleDeleteRoute(route.id)}>
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Add new route form */}
                        {isEditing && (
                          <div className="mt-8 max-w-xl">
                            <div className="border-b border-border pb-2 mb-4 flex justify-between items-end">
                              <h4 className="text-sm font-bold text-primary uppercase tracking-widest">Añadir Nueva Ruta</h4>
                            </div>
                            
                            <div className="flex flex-col gap-y-1">
                              
                              <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                                <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Medio de Transporte</Label>
                                <Select value={newRoute.transportMethod} onValueChange={(v) => setNewRoute({...newRoute, transportMethod: v})}>
                                  <SelectTrigger className="w-[124px] h-8 text-xs bg-background/50 shadow-inner border-muted-foreground/30"><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="Camión">Camión</SelectItem>
                                    <SelectItem value="Tren">Tren</SelectItem>
                                    <SelectItem value="Barcaza">Barcaza</SelectItem>
                                    <SelectItem value="Buque Especial">Buque Especial</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>

                              <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                                <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Distancia</Label>
                                <div className="flex items-center gap-3">
                                  <Input type="number" className="w-20 h-8 text-right font-mono text-sm border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner" value={newRoute.distanceKm} onChange={e => setNewRoute({...newRoute, distanceKm: e.target.value})} placeholder="150" />
                                  <span className="text-[11px] text-muted-foreground font-medium w-6">km</span>
                                </div>
                              </div>

                              <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                                <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider" title="Longitud máxima para sección inferior (Base)">Long. Máx. (Sección Inferior)</Label>
                                <div className="flex items-center gap-3">
                                  <Input type="number" className="w-20 h-8 text-right font-mono text-sm border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner" value={newRoute.maxLengthBottomM} onChange={e => setNewRoute({...newRoute, maxLengthBottomM: e.target.value})} placeholder="35" />
                                  <span className="text-[11px] text-muted-foreground font-medium w-6">m</span>
                                </div>
                              </div>

                              <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                                <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider" title="Longitud máxima para sección superior (Punta)">Long. Máx. (Sección Superior)</Label>
                                <div className="flex items-center gap-3">
                                  <Input type="number" className="w-20 h-8 text-right font-mono text-sm border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner" value={newRoute.maxLengthTopMm} onChange={e => setNewRoute({...newRoute, maxLengthTopMm: e.target.value})} placeholder="42000" />
                                  <span className="text-[11px] text-muted-foreground font-medium w-6">mm</span>
                                </div>
                              </div>

                              <div className="flex justify-end mt-4">
                                <Button onClick={handleAddRoute} disabled={isSavingRoute || !isRouteFormValid} size="sm" className="w-32">
                                  {isSavingRoute ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                                  Agregar
                                </Button>
                              </div>

                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </TabsContent>

                  {/* TAB 4: MAQUINARIA */}
                  <TabsContent value="maquinaria" className="mt-0 p-2">
                    <div className="space-y-10 max-w-xl">
                      
                      {/* Sección: Corte y Conformado */}
                      <div>
                        <div className="border-b border-border pb-2 mb-4">
                          <h4 className="text-sm font-bold text-foreground uppercase tracking-widest">Corte y Conformado</h4>
                        </div>
                        <div className="flex flex-col gap-y-1">
                          
                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Mesas de Corte</Label>
                            <div className="flex items-center gap-3">
                              <Input type="number" readOnly={!isEditing} value={formData.cuttingTablesQty || ""} onChange={e => handleChange("cuttingTablesQty", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                              <span className="text-[11px] text-muted-foreground font-medium w-5">uds</span>
                            </div>
                          </div>

                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Máquinas de Doblado</Label>
                            <div className="flex items-center gap-3">
                              <Input type="number" readOnly={!isEditing} value={formData.bendingMachinesQty || ""} onChange={e => handleChange("bendingMachinesQty", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                              <span className="text-[11px] text-muted-foreground font-medium w-5">uds</span>
                            </div>
                          </div>

                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Rango Corte Plasma</Label>
                            <div className="flex items-center gap-3">
                              <Input type="number" readOnly={!isEditing} value={formData.plasmaCuttingRangeMm || ""} onChange={e => handleChange("plasmaCuttingRangeMm", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                              <span className="text-[11px] text-muted-foreground font-medium w-5">mm</span>
                            </div>
                          </div>

                        </div>
                      </div>

                      {/* Sección: Tratamiento de Superficies */}
                      <div>
                        <div className="border-b border-border pb-2 mb-4">
                          <h4 className="text-sm font-bold text-foreground uppercase tracking-widest">Tratamiento de Superficies</h4>
                        </div>
                        <div className="flex flex-col gap-y-1">
                          
                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Cabinas de Granallado</Label>
                            <div className="flex items-center gap-3">
                              <Input type="number" readOnly={!isEditing} value={formData.blastingCabinsQty || ""} onChange={e => handleChange("blastingCabinsQty", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                              <span className="text-[11px] text-muted-foreground font-medium w-5">uds</span>
                            </div>
                          </div>

                          <div className="flex justify-between items-center py-2.5 border-b border-border/40 hover:bg-muted/20 px-3 -mx-3 transition-colors">
                            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Cabinas de Pintura</Label>
                            <div className="flex items-center gap-3">
                              <Input type="number" readOnly={!isEditing} value={formData.paintingCabinsQty || ""} onChange={e => handleChange("paintingCabinsQty", e.target.value)} className={`w-20 h-8 text-right font-mono text-sm ${isEditing ? 'border-muted-foreground/30 focus-visible:ring-1 rounded-sm bg-background/50 shadow-inner' : 'border-transparent bg-transparent shadow-none px-0 cursor-default'}`} placeholder="0" />
                              <span className="text-[11px] text-muted-foreground font-medium w-5">uds</span>
                            </div>
                          </div>

                        </div>
                      </div>

                    </div>
                  </TabsContent>

                </div>
              </Tabs>
            </CardContent>
          </Card>
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground flex-col bg-muted/5 rounded-xl border border-dashed">
            <Factory className="w-16 h-16 mb-4 text-muted-foreground/30" />
            <h3 className="text-lg font-medium text-foreground mb-1">Ningún Proveedor Seleccionado</h3>
            <p className="text-sm text-center max-w-sm">Selecciona un proveedor en el menú lateral para visualizar y editar su capacidad técnica, maquinaria y logística.</p>
          </div>
        )}
      </div>
    </div>
  );
}
