import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Factory, MapPin, Check, Plus, Trash2, Loader2, Target } from "lucide-react";
import { toast } from "sonner";
import { assignTowersToProject } from "@/functions/conversion-projects";

export function TowerAssignmentPanel({ 
  project, 
  manufacturers, 
  capacities, 
  rules 
}: { 
  project: any; 
  manufacturers: any[]; 
  capacities: any[]; 
  rules: any[]; 
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [assignments, setAssignments] = useState<{ manufacturerId: string; manufacturerName: string; qty: number }[]>(
    project.towerAssignments?.map((a: any) => ({
      manufacturerId: a.contractId,
      manufacturerName: a.supplierName,
      qty: a.assignedQty
    })) || []
  );

  // Find eligible manufacturers for this project's country
  const projectCountry = project.location;
  const eligibleManufacturers = manufacturers.map(m => {
    const rule = rules.find(r => r.towerManufacturerId === m.id);
    const capacity = capacities.find(c => c.manufacturerId === m.id);
    
    // Check if country is prioritized
    let priority = -1;
    if (rule && rule.destinationCountry === projectCountry) {
      priority = rule.priority || 0;
    } else if (rule && Array.isArray(rule.prioritizedDestinationCountries)) {
      const idx = rule.prioritizedDestinationCountries.indexOf(projectCountry);
      if (idx !== -1) priority = idx + 1;
    }

    return {
      ...m,
      priority,
      capacity
    };
  }).filter(m => m.priority !== -1).sort((a, b) => a.priority - b.priority);

  const unassignedTowers = project.qtyTowers - assignments.reduce((acc, curr) => acc + (Number(curr.qty) || 0), 0);

  const handleAddAssignment = (m: any) => {
    if (assignments.find(a => a.manufacturerId === m.id)) return; // Already added
    setAssignments([...assignments, { 
      manufacturerId: m.id, 
      manufacturerName: m.name, 
      qty: unassignedTowers > 0 ? unassignedTowers : 0 
    }]);
  };

  const handleRemoveAssignment = (id: string) => {
    setAssignments(assignments.filter(a => a.manufacturerId !== id));
  };

  const handleUpdateQty = (id: string, qty: number) => {
    setAssignments(assignments.map(a => a.manufacturerId === id ? { ...a, qty } : a));
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      if (unassignedTowers < 0) {
        toast.error("Has asignado más torres de las que el proyecto requiere.");
        return;
      }
      
      await assignTowersToProject({
        data: {
          projectId: project.id,
          assignments: assignments.filter(a => a.qty > 0)
        }
      });
      toast.success("Asignación de torres guardada correctamente");
    } catch (e) {
      toast.error("Error al guardar la asignación");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="border-primary/20 shadow-sm mt-6">
      <CardHeader className="pb-3 border-b bg-primary/5">
        <CardTitle className="text-sm font-semibold text-primary flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Factory className="w-4 h-4" />
            Asignación de Torreros (Conversión)
          </div>
          <Badge variant={unassignedTowers === 0 ? "default" : (unassignedTowers < 0 ? "destructive" : "secondary")} className="font-mono">
            {unassignedTowers === 0 ? "100% Asignado" : `Faltan ${unassignedTowers} torres`}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Lado Izquierdo: Sugerencias */}
        <div className="space-y-4">
          <h4 className="text-sm font-semibold flex items-center gap-2 text-muted-foreground">
            <Target className="w-4 h-4" /> 
            Recomendados para {projectCountry || 'N/A'}
          </h4>
          
          {eligibleManufacturers.length > 0 ? (
            <div className="space-y-3">
              {eligibleManufacturers.map(m => {
                const isSelected = assignments.some(a => a.manufacturerId === m.id);
                return (
                  <div key={m.id} className={`p-3 border rounded-lg transition-colors flex justify-between items-center ${isSelected ? 'bg-primary/5 border-primary/30' : 'bg-muted/10 hover:border-border/80'}`}>
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{m.name}</span>
                        <Badge variant="outline" className="text-[10px] py-0 h-4">Prioridad {m.priority}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1 flex items-center gap-3">
                        <span title="Capacidad de secciones por año">Cap: {m.capacity?.sectionsPerYear ? `${m.capacity.sectionsPerYear} sec/año` : 'N/D'}</span>
                        <span title="Carga actual">Carga: {m.capacity?.currentLoad || 0}</span>
                      </div>
                    </div>
                    <Button 
                      size="sm" 
                      variant={isSelected ? "secondary" : "outline"}
                      onClick={() => isSelected ? handleRemoveAssignment(m.id) : handleAddAssignment(m)}
                    >
                      {isSelected ? <Check className="w-4 h-4 text-primary" /> : <Plus className="w-4 h-4" />}
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 bg-muted/20 border border-dashed rounded-lg text-sm text-muted-foreground text-center">
              No hay torreros con prioridad configurada para este país. Modifica las Reglas de Asignación.
            </div>
          )}
        </div>

        {/* Lado Derecho: Asignación Manual / Split */}
        <div className="space-y-4">
          <h4 className="text-sm font-semibold text-muted-foreground">Torreros Asignados (Split)</h4>
          
          <div className="space-y-3 bg-muted/10 p-4 rounded-lg min-h-[200px] border">
            {assignments.length > 0 ? (
              assignments.map(a => (
                <div key={a.manufacturerId} className="flex items-center gap-3 bg-background p-3 border rounded-md shadow-sm">
                  <div className="flex-1">
                    <span className="font-semibold text-sm block">{a.manufacturerName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input 
                      type="number" 
                      value={a.qty || ""} 
                      onChange={(e) => handleUpdateQty(a.manufacturerId, Number(e.target.value))}
                      className="w-20 h-8 font-mono text-right"
                    />
                    <span className="text-xs text-muted-foreground w-10">torres</span>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => handleRemoveAssignment(a.manufacturerId)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground italic">
                Ningún torrero asignado. Usa el panel izquierdo para añadir.
              </div>
            )}

            {assignments.length > 0 && (
              <div className="mt-6 flex justify-end">
                <Button onClick={handleSave} disabled={isSaving || unassignedTowers < 0} className="w-full">
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Check className="w-4 h-4 mr-2" />}
                  Confirmar Asignación
                </Button>
              </div>
            )}
          </div>
        </div>

      </CardContent>
    </Card>
  );
}
