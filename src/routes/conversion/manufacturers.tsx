import { useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, Plus, Building2, MapPin, Phone, Mail, FileText, Check, ChevronsUpDown, Trash2, Filter, Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { COUNTRY_NAMES } from "@/lib/mock-data/internals-data";
import { getConversionManufacturers, addConversionManufacturer, updateConversionManufacturer, deleteConversionManufacturer } from "@/functions/conversion-manufacturers";

interface ManufacturerContact {
  id?: string;
  name?: string;
  country: string;
  phone: string;
  email: string;
  role: string;
}

interface Manufacturer {
  id: string;
  name: string;
  region?: string;
  country?: string;
  notes: string;
  active: boolean;
  createdAt?: string;
  contacts: ManufacturerContact[];
  activeContracts?: number;
}

interface TableFacetedFilterProps {
  title: string;
  options: string[];
  selectedValues: string[];
  onSelectedChange: (values: string[]) => void;
}

function TableFacetedFilter({ title, options, selectedValues, onSelectedChange }: TableFacetedFilterProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className={cn("p-1 hover:bg-muted/50 rounded-md transition-colors", selectedValues.length > 0 && "text-primary")}>
          <Filter className={cn("w-3.5 h-3.5", selectedValues.length > 0 ? "opacity-100" : "opacity-40")} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[200px] p-0" align="start">
        <Command>
          <CommandInput placeholder={title} />
          <CommandList>
            <CommandEmpty>No hay resultados.</CommandEmpty>
            <CommandGroup>
              {options.map((option) => {
                const isSelected = selectedValues.includes(option);
                return (
                  <CommandItem
                    key={option}
                    onSelect={() => {
                      if (isSelected) {
                        onSelectedChange(selectedValues.filter((v) => v !== option));
                      } else {
                        onSelectedChange([...selectedValues, option]);
                      }
                    }}
                  >
                    <div
                      className={cn(
                        "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary",
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "opacity-50 [&_svg]:invisible"
                      )}
                    >
                      <Check className={cn("h-4 w-4")} />
                    </div>
                    <span>{option}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
            {selectedValues.length > 0 && (
              <>
                <Separator />
                <CommandGroup>
                  <CommandItem
                    onSelect={() => onSelectedChange([])}
                    className="justify-center text-center"
                  >
                    Limpiar filtros
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export const Route = createFileRoute("/conversion/manufacturers")({
  loader: async () => {
    const data = await getConversionManufacturers();
    return data;
  },
  component: ManufacturersPage,
});

function ManufacturersPage() {
  const loadedManufacturers = Route.useLoaderData() as unknown as Manufacturer[];
  const { t } = useI18n();
  const [searchTerm, setSearchTerm] = useState("");
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>(loadedManufacturers);

  const [filterName, setFilterName] = useState<string[]>([]);
  const [filterCountry, setFilterCountry] = useState<string[]>([]);
  const [filterPhone, setFilterPhone] = useState<string[]>([]);
  const [filterEmail, setFilterEmail] = useState<string[]>([]);
  const [filterRole, setFilterRole] = useState<string[]>([]);
  const [filterNotes, setFilterNotes] = useState<string[]>([]);

  // Calculate unique options
  const uniqueNames = useMemo(() => Array.from(new Set(manufacturers.map(m => m.name))).sort(), [manufacturers]);
  const uniqueCountries = useMemo(() => Array.from(new Set(manufacturers.flatMap(m => m.contacts.map(c => COUNTRY_NAMES[c.country] || c.country)))).sort(), [manufacturers]);
  const uniquePhones = useMemo(() => Array.from(new Set(manufacturers.flatMap(m => m.contacts.map(c => c.phone)))).sort(), [manufacturers]);
  const uniqueEmails = useMemo(() => Array.from(new Set(manufacturers.flatMap(m => m.contacts.map(c => c.email)))).sort(), [manufacturers]);
  const uniqueRoles = useMemo(() => Array.from(new Set(manufacturers.flatMap(m => m.contacts.map(c => c.role || "")))).filter(Boolean).sort(), [manufacturers]);
  const uniqueNotes = useMemo(() => Array.from(new Set(manufacturers.map(m => m.notes).filter(Boolean))).sort(), [manufacturers]);

  // Filtered manufacturers
  const filteredManufacturers = useMemo(() => {
    const checkTerms = (selected: string[], texts: string[]) => {
      if (!selected || selected.length === 0) return true;
      return selected.some(term => texts.some(text => text === term));
    };

    return manufacturers.filter(m => {
      // Global search
      const q = searchTerm.toLowerCase();
      const matchContactsGlobal = m.contacts.some(c => {
        const cName = COUNTRY_NAMES[c.country] || c.country;
        return (
          cName.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          (c.role || "").toLowerCase().includes(q)
        );
      });
      const matchesGlobal = !q || (
        m.name.toLowerCase().includes(q) ||
        matchContactsGlobal ||
        m.notes.toLowerCase().includes(q)
      );

      // Column filters
      const matchesName = checkTerms(filterName, [m.name]);
      const matchesNotes = checkTerms(filterNotes, [m.notes]);
      const matchesCountry = checkTerms(filterCountry, m.contacts.map(c => COUNTRY_NAMES[c.country] || c.country));
      const matchesPhone = checkTerms(filterPhone, m.contacts.map(c => c.phone));
      const matchesEmail = checkTerms(filterEmail, m.contacts.map(c => c.email));
      const matchesRole = checkTerms(filterRole, m.contacts.map(c => c.role || ""));

      return matchesGlobal && matchesName && matchesNotes && matchesCountry && matchesPhone && matchesEmail && matchesRole;
    });
  }, [manufacturers, searchTerm, filterName, filterCountry, filterPhone, filterEmail, filterRole, filterNotes]);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newContacts, setNewContacts] = useState<ManufacturerContact[]>([]);
  const [countryOpen, setCountryOpen] = useState(false);
  const [newNotes, setNewNotes] = useState("");
  const [manufacturerToDelete, setManufacturerToDelete] = useState<Manufacturer | null>(null);
  const [editingManufacturerId, setEditingManufacturerId] = useState<string | null>(null);

  const handleOpenDialog = (manufacturer?: Manufacturer) => {
    if (manufacturer) {
      setEditingManufacturerId(manufacturer.id);
      setNewName(manufacturer.name);
      setNewContacts(manufacturer.contacts.map(c => ({...c})));
      setNewNotes(manufacturer.notes);
    } else {
      setEditingManufacturerId(null);
      setNewName("");
      setNewContacts([]);
      setNewNotes("");
    }
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (manufacturerToDelete) {
      setManufacturers(prev => prev.filter(m => m.id !== manufacturerToDelete.id));
      await deleteConversionManufacturer({ data: { id: manufacturerToDelete.id } });
      setManufacturerToDelete(null);
    }
  };

  const handleSave = async () => {
    if (!newName || newContacts.length === 0) return;
    
    if (editingManufacturerId) {
      const updated: Manufacturer = { 
        id: editingManufacturerId, 
        name: newName, 
        contacts: newContacts, 
        notes: newNotes, 
        active: true,
        region: "",
        country: newContacts.length > 0 ? newContacts[0].country : ""
      };
      setManufacturers(prev => prev.map(m => 
        m.id === editingManufacturerId ? updated : m
      ));
      await updateConversionManufacturer({ data: updated });
    } else {
      const newManufacturer: Manufacturer = {
        id: `M-${Date.now()}`, // Temporary local ID
        name: newName,
        contacts: newContacts,
        notes: newNotes,
        active: true,
        region: "",
        country: newContacts.length > 0 ? newContacts[0].country : ""
      };
      setManufacturers([...manufacturers, newManufacturer]);
      const res = await addConversionManufacturer({ data: newManufacturer });
      // Update with real ID from server
      setManufacturers(prev => prev.map(m => m.id === newManufacturer.id ? { ...m, id: res.id } : m));
    }
    setDialogOpen(false);
  };

  const isFormValid = newName.trim().length >= 3 && 
    newContacts.length > 0 && 
    newContacts.every(c => 
      c.phone.trim() !== "" && 
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim()) && 
      (c.role || "").trim() !== ""
    );

  return (
    <PageShell title="Fabricantes (Conversión)" subtitle="Gestión de fabricantes e información de contacto">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Buscar fabricantes..." 
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="pl-9 h-10 shadow-sm"
          />
        </div>
        
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <Button onClick={() => handleOpenDialog()} className="bg-primary text-primary-foreground gap-2 h-10 px-4 shadow-sm font-medium whitespace-nowrap">
            <Plus className="w-4 h-4" /> Nuevo Fabricante
          </Button>
          <DialogContent className="sm:max-w-[600px]">
            <DialogHeader className="mb-4">
              <DialogTitle className="text-xl">
                {editingManufacturerId ? "Editar fabricante" : "Añadir nuevo fabricante"}
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                {editingManufacturerId ? "Actualiza los datos del fabricante seleccionado." : "Ingresa los datos del nuevo fabricante de conversión."}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">Nombre del fabricante <span className="text-danger">*</span></Label>
                  <Input maxLength={100} value={newName} onChange={e => setNewName(e.target.value)} className="h-9" placeholder="CS Wind..." />
                </div>
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">País <span className="text-danger">*</span></Label>
                  <Popover open={countryOpen} onOpenChange={setCountryOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={countryOpen}
                        className="w-full justify-between min-h-9 h-auto py-1.5 text-[13px] font-normal"
                      >
                        <div className="flex flex-wrap gap-1 text-left">
                          {newContacts.length > 0 
                            ? newContacts.map(c => COUNTRY_NAMES[c.country] || c.country).join(", ") 
                            : "Añadir país..."}
                        </div>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[280px] p-0">
                      <Command>
                        <CommandInput placeholder="Buscar país..." />
                        <CommandList>
                          <CommandEmpty>No se encontró.</CommandEmpty>
                          <CommandGroup>
                            {Object.entries(COUNTRY_NAMES).sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) => {
                              const isSelected = newContacts.some(c => c.country === code);
                              return (
                                <CommandItem
                                  key={code}
                                  value={name}
                                  onSelect={() => {
                                    if (isSelected) {
                                      setNewContacts(prev => prev.filter(c => c.country !== code));
                                    } else {
                                      setNewContacts(prev => [...prev, { country: code, phone: "", email: "", role: "", name: "" }]);
                                    }
                                  }}
                                >
                                  <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")} />
                                  {name}
                                </CommandItem>
                              );
                            })}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

              {newContacts.length > 0 && (
                <div className="grid gap-3 p-4 bg-muted/30 rounded-md border border-border">
                  <Label className="text-[12px] font-semibold mb-1">Contacto por País</Label>
                  {newContacts.map((contact, idx) => (
                    <div key={contact.country} className="grid grid-cols-[100px_1fr_1fr_1fr] gap-3 items-center">
                      <div className="text-[13px] font-medium truncate" title={COUNTRY_NAMES[contact.country] || contact.country}>
                        {COUNTRY_NAMES[contact.country] || contact.country}
                      </div>
                      <Input 
                        placeholder="Teléfono" 
                        value={contact.phone} 
                        onChange={e => {
                          const updated = [...newContacts];
                          updated[idx].phone = e.target.value;
                          setNewContacts(updated);
                        }} 
                        className="h-8 text-[12px]"
                      />
                      <Input 
                        placeholder="Email" 
                        value={contact.email} 
                        onChange={e => {
                          const updated = [...newContacts];
                          updated[idx].email = e.target.value;
                          setNewContacts(updated);
                        }} 
                        className="h-8 text-[12px]"
                      />
                      <Input 
                        placeholder="Cargo" 
                        value={contact.role || ""} 
                        onChange={e => {
                          const updated = [...newContacts];
                          updated[idx].role = e.target.value;
                          setNewContacts(updated);
                        }} 
                        className="h-8 text-[12px]"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-2">
                <Label className="text-[12px] font-semibold">Notas</Label>
                <Textarea 
                  value={newNotes} 
                  onChange={e => setNewNotes(e.target.value)} 
                  className="min-h-[80px] resize-none text-[13px]" 
                  placeholder="Información adicional sobre el fabricante..." 
                />
              </div>
            </div>

            <DialogFooter className="mt-6 border-t pt-4">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button onClick={handleSave} disabled={!isFormValid}>Guardar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Main Table Content */}
      <Card className="overflow-hidden border-border shadow-[var(--shadow-sm)]">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] text-left">
            <thead className="bg-muted/30">
              <tr className="border-b border-border">
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    Nombre del Fabricante
                    <TableFacetedFilter title="Filtrar por nombre" options={uniqueNames} selectedValues={filterName} onSelectedChange={setFilterName} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    País
                    <TableFacetedFilter title="Filtrar por país" options={uniqueCountries} selectedValues={filterCountry} onSelectedChange={setFilterCountry} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    Teléfono
                    <TableFacetedFilter title="Filtrar por teléfono" options={uniquePhones} selectedValues={filterPhone} onSelectedChange={setFilterPhone} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    Email
                    <TableFacetedFilter title="Filtrar por email" options={uniqueEmails} selectedValues={filterEmail} onSelectedChange={setFilterEmail} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    Cargo
                    <TableFacetedFilter title="Filtrar por cargo" options={uniqueRoles} selectedValues={filterRole} onSelectedChange={setFilterRole} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    Notas
                    <TableFacetedFilter title="Filtrar por notas" options={uniqueNotes} selectedValues={filterNotes} onSelectedChange={setFilterNotes} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredManufacturers.length > 0 ? (
                filteredManufacturers.map((manufacturer) => (
                  <tr 
                    key={manufacturer.id} 
                    className="hover:bg-muted/20 transition-colors group cursor-pointer"
                    onClick={() => handleOpenDialog(manufacturer)}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[14px] text-foreground">{manufacturer.name}</span>
                          {manufacturer.activeContracts !== undefined && manufacturer.activeContracts > 0 && (
                            <Badge variant="default" className="text-[10px] px-1.5 py-0 h-5 bg-blue-500/15 text-blue-700 hover:bg-blue-500/25 border-0">
                              {manufacturer.activeContracts} {manufacturer.activeContracts === 1 ? 'Contrato activo' : 'Contratos activos'}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {manufacturer.contacts.map(c => (
                          <div key={c.country} className="flex items-center gap-2 h-5">
                            <MapPin className="w-4 h-4 shrink-0" />
                            <span className="font-medium truncate">{COUNTRY_NAMES[c.country] || c.country}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {manufacturer.contacts.map(c => (
                          <div key={c.country} className="flex items-center gap-2 h-5">
                            <Phone className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{c.phone || "—"}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {manufacturer.contacts.map(c => (
                          <div key={c.country} className="flex items-center gap-2 h-5">
                            <Mail className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{c.email || "—"}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {manufacturer.contacts.map(c => (
                          <div key={c.country} className="flex items-center gap-2 h-5">
                            <Briefcase className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{c.role || "—"}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground max-w-[300px] truncate" title={manufacturer.notes}>
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 shrink-0" />
                        <span className="truncate">{manufacturer.notes || "—"}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={(e) => {
                          e.stopPropagation();
                          setManufacturerToDelete(manufacturer);
                        }} 
                        className="text-muted-foreground hover:text-danger hover:bg-danger/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-muted-foreground">
                    <Building2 className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p>No se encontraron fabricantes registrados.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <AlertDialog open={!!manufacturerToDelete} onOpenChange={(open) => !open && setManufacturerToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar fabricante?</AlertDialogTitle>
            <AlertDialogDescription>
              Estás a punto de eliminar a <strong>{manufacturerToDelete?.name}</strong>. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-danger hover:bg-danger/90 text-white">Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </PageShell>
  );
}
