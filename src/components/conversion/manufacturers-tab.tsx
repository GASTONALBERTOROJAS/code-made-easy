import { useState, useMemo } from "react";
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { COUNTRY_NAMES } from "@/lib/mock-data/internals-data";
import { addConversionManufacturer, updateConversionManufacturer, deleteConversionManufacturer } from "@/functions/conversion-manufacturers";

interface TableFacetedFilterProps {
  title: string;
  options: string[];
  selectedValues: string[];
  onSelectedChange: (values: string[]) => void;
}

function TableFacetedFilter({ title, options, selectedValues, onSelectedChange }: TableFacetedFilterProps) {
  const { t } = useI18n();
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
            <CommandEmpty>{t("conversion.manu.empty")}</CommandEmpty>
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
                    className="justify-center text-center cursor-pointer"
                  >
                    {t("conversion.manu.clear")}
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

export function ConversionManufacturersTab({ 
  manufacturers,
  setManufacturers 
}: { 
  manufacturers: any[],
  setManufacturers: React.Dispatch<React.SetStateAction<any[]>>
}) {
  const { t } = useI18n();
  const [searchTerm, setSearchTerm] = useState("");

  const [filterName, setFilterName] = useState<string[]>([]);
  const [filterCountry, setFilterCountry] = useState<string[]>([]);
  const [filterPhone, setFilterPhone] = useState<string[]>([]);
  const [filterEmail, setFilterEmail] = useState<string[]>([]);
  const [filterRole, setFilterRole] = useState<string[]>([]);
  const [filterNotes, setFilterNotes] = useState<string[]>([]);

  // Calculate unique options
  const uniqueNames = useMemo(() => Array.from(new Set(manufacturers.map(m => m.name))).sort(), [manufacturers]);
  const uniqueCountries = useMemo(() => Array.from(new Set(manufacturers.flatMap(m => m.contacts?.map((c: any) => COUNTRY_NAMES[c.country] || c.country) || []))).sort(), [manufacturers]);
  const uniquePhones = useMemo(() => Array.from(new Set(manufacturers.flatMap(m => m.contacts?.map((c: any) => c.phone) || []))).sort(), [manufacturers]);
  const uniqueEmails = useMemo(() => Array.from(new Set(manufacturers.flatMap(m => m.contacts?.map((c: any) => c.email) || []))).sort(), [manufacturers]);
  const uniqueRoles = useMemo(() => Array.from(new Set(manufacturers.flatMap(m => m.contacts?.map((c: any) => c.role || "") || []))).filter(Boolean).sort(), [manufacturers]);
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
      const matchContactsGlobal = m.contacts?.some((c: any) => {
        const cName = COUNTRY_NAMES[c.country] || c.country;
        return (
          cName.toLowerCase().includes(q) ||
          c.phone?.toLowerCase().includes(q) ||
          c.email?.toLowerCase().includes(q) ||
          (c.role || "").toLowerCase().includes(q)
        );
      });
      const matchesGlobal = !q || (
        m.name?.toLowerCase().includes(q) ||
        matchContactsGlobal ||
        m.notes?.toLowerCase().includes(q)
      );

      // Column filters
      const matchesName = checkTerms(filterName, [m.name]);
      const matchesNotes = checkTerms(filterNotes, [m.notes]);
      const matchesCountry = checkTerms(filterCountry, (m.contacts || []).map((c: any) => COUNTRY_NAMES[c.country] || c.country));
      const matchesPhone = checkTerms(filterPhone, (m.contacts || []).map((c: any) => c.phone));
      const matchesEmail = checkTerms(filterEmail, (m.contacts || []).map((c: any) => c.email));
      const matchesRole = checkTerms(filterRole, (m.contacts || []).map((c: any) => c.role || ""));

      return matchesGlobal && matchesName && matchesNotes && matchesCountry && matchesPhone && matchesEmail && matchesRole;
    });
  }, [manufacturers, searchTerm, filterName, filterCountry, filterPhone, filterEmail, filterRole, filterNotes]);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [newContacts, setNewContacts] = useState<any[]>([]);
  const [countryOpen, setCountryOpen] = useState(false);
  const [newNotes, setNewNotes] = useState("");
  const [manufacturerToDelete, setManufacturerToDelete] = useState<any | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleOpenDialog = (manufacturer?: any) => {
    if (manufacturer) {
      setEditingId(manufacturer.id);
      setNewName(manufacturer.name);
      const uniqueCountries = Array.from(new Set(manufacturer.contacts?.map((c: any) => c.country).filter(Boolean) || [])) as string[];
      if (manufacturer.country && !uniqueCountries.includes(manufacturer.country)) {
          uniqueCountries.unshift(manufacturer.country);
      }
      setSelectedCountries(uniqueCountries);
      setNewContacts(manufacturer.contacts?.map((c: any) => ({...c})) || []);
      setNewNotes(manufacturer.notes);
    } else {
      setEditingId(null);
      setNewName("");
      setSelectedCountries([]);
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
    if (!newName || selectedCountries.length === 0) return;
    
    const payload = {
      name: newName,
      contacts: newContacts,
      notes: newNotes,
      active: true,
      region: "",
      country: selectedCountries[0] || ""
    };

    if (editingId) {
      // optimistic update
      setManufacturers(prev => prev.map(m => m.id === editingId ? { ...m, ...payload, id: editingId } : m));
      await updateConversionManufacturer({ data: { id: editingId, ...payload } });
    } else {
      const tempId = `temp-${Date.now()}`;
      setManufacturers(prev => [{ ...payload, id: tempId, createdAt: new Date().toISOString() }, ...prev]);
      const res = await addConversionManufacturer({ data: payload });
      setManufacturers(prev => prev.map(m => m.id === tempId ? { ...m, id: res.id! } : m));
    }
    setDialogOpen(false);
  };

  const isFormValid = newName.trim().length >= 3 && selectedCountries.length > 0 &&
    (newContacts.length === 0 || newContacts.every(c => 
      c.country.trim() !== "" &&
      c.phone.trim() !== "" && 
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim()) && 
      (c.role || "").trim() !== ""
    ));

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder={t("conversion.manu.search") as string} 
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="pl-9 h-10 shadow-sm"
          />
        </div>
        
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <Button onClick={() => handleOpenDialog()} className="bg-primary text-primary-foreground gap-2 h-10 px-4 shadow-sm font-medium whitespace-nowrap">
            <Plus className="w-4 h-4" /> Nuevo Fabricante
          </Button>
          <DialogContent className="sm:max-w-[700px]">
            <DialogHeader className="mb-4">
              <DialogTitle className="text-xl">
                {editingId ? t("conversion.manu.edit") : t("conversion.manu.add")}
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                {editingId ? "Actualiza los datos del fabricante seleccionado." : "Ingresa los datos del nuevo fabricante de conversión."}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">Nombre del fabricante <span className="text-danger">*</span></Label>
                  <Input maxLength={100} value={newName} onChange={e => setNewName(e.target.value)} className="h-9" placeholder="CS Wind..." />
                </div>
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">Países Operativos <span className="text-danger">*</span></Label>
                  <Popover open={countryOpen} onOpenChange={setCountryOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={countryOpen}
                        className="w-full justify-between min-h-9 h-auto py-1.5 text-[13px] font-normal"
                      >
                        <div className="flex flex-wrap gap-1 text-left">
                          {selectedCountries.length > 0 
                            ? selectedCountries.map(c => COUNTRY_NAMES[c] || c).join(", ") 
                            : "Seleccionar países..."}
                        </div>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[280px] p-0">
                      <Command>
                        <CommandInput placeholder={t("conversion.manu.searchCountry") as string} />
                        <CommandList>
                          <CommandEmpty>No se encontró.</CommandEmpty>
                          <CommandGroup>
                            {Object.entries(COUNTRY_NAMES).sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) => {
                              const isSelected = selectedCountries.includes(code);
                              return (
                                <CommandItem
                                  key={code}
                                  value={name}
                                  onSelect={() => {
                                    if (isSelected) {
                                      setSelectedCountries(prev => prev.filter(c => c !== code));
                                      setNewContacts(prev => prev.filter(c => c.country !== code));
                                    } else {
                                      setSelectedCountries(prev => [...prev, code]);
                                      setNewContacts(prev => [...prev, { country: code, phone: "", email: "", role: "", name: "" }]);
                                    }
                                  }}
                                  className="cursor-pointer"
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

              <div className="grid gap-3 p-4 bg-muted/30 rounded-md border border-border">
                <div className="flex items-center justify-between mb-1">
                  <Label className="text-[12px] font-semibold">Contactos Operativos</Label>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => {
                      const initialCountry = selectedCountries.length === 1 ? selectedCountries[0] : "";
                      setNewContacts([...newContacts, { country: initialCountry, phone: "", email: "", role: "", name: "" }]);
                    }}
                    className="h-7 text-[11px] px-2"
                  >
                    <Plus className="w-3 h-3 mr-1" />
                    {t("conversion.manu.addContact")}
                  </Button>
                </div>
                
                {newContacts.length === 0 ? (
                  <p className="text-[12px] text-muted-foreground text-center py-4 italic">No hay contactos definidos. Añade uno con el botón superior.</p>
                ) : (
                  newContacts.map((contact, idx) => (
                    <div key={idx} className="relative group p-3 rounded-lg border bg-background flex flex-col gap-3">
                      <button 
                        onClick={() => {
                          const updated = [...newContacts];
                          updated.splice(idx, 1);
                          setNewContacts(updated);
                        }} 
                        className="absolute right-2 top-2 p-1 rounded-md text-muted-foreground hover:text-danger hover:bg-danger/10 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Eliminar contacto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      <div className="grid grid-cols-[150px_1fr_1fr] gap-3 pr-8">
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">País</Label>
                          <select 
                            value={contact.country}
                            onChange={(e) => {
                              const updated = [...newContacts];
                              updated[idx].country = e.target.value;
                              setNewContacts(updated);
                            }}
                            className="flex h-8 w-full items-center justify-between rounded-md border border-input bg-background px-2 py-1 text-[12px] shadow-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <option value="">Seleccione...</option>
                            {selectedCountries.map(code => (
                              <option key={code} value={code}>{COUNTRY_NAMES[code] || code}</option>
                            ))}
                          </select>
                        </div>
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Nombre</Label>
                          <Input 
                            placeholder="Nombre del contacto" 
                            value={contact.name || ""} 
                            onChange={e => {
                              const updated = [...newContacts];
                              updated[idx].name = e.target.value;
                              setNewContacts(updated);
                            }} 
                            className="h-8 text-[12px]"
                          />
                        </div>
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Cargo</Label>
                          <Input 
                            placeholder="Ej. KAM" 
                            value={contact.role || ""} 
                            onChange={e => {
                              const updated = [...newContacts];
                              updated[idx].role = e.target.value;
                              setNewContacts(updated);
                            }} 
                            className="h-8 text-[12px]"
                          />
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3 pr-8">
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Email</Label>
                          <Input 
                            placeholder="correo@ejemplo.com" 
                            value={contact.email} 
                            onChange={e => {
                              const updated = [...newContacts];
                              updated[idx].email = e.target.value;
                              setNewContacts(updated);
                            }} 
                            className="h-8 text-[12px]"
                          />
                        </div>
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Teléfono</Label>
                          <Input 
                            placeholder="+00 000 000 000" 
                            value={contact.phone} 
                            onChange={e => {
                              const updated = [...newContacts];
                              updated[idx].phone = e.target.value;
                              setNewContacts(updated);
                            }} 
                            className="h-8 text-[12px]"
                          />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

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
              <Button onClick={handleSave} disabled={!isFormValid}>{t("conversion.manu.save")}</Button>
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
                    {t("conversion.manu.col.name")}
                    <TableFacetedFilter title={t("conversion.manu.filter.name")} options={uniqueNames} selectedValues={filterName} onSelectedChange={setFilterName} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("conversion.manu.col.country")}
                    <TableFacetedFilter title={t("conversion.manu.filter.country")} options={uniqueCountries} selectedValues={filterCountry} onSelectedChange={setFilterCountry} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("conversion.manu.col.phone")}
                    <TableFacetedFilter title={t("conversion.manu.filter.phone")} options={uniquePhones} selectedValues={filterPhone} onSelectedChange={setFilterPhone} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("conversion.manu.col.email")}
                    <TableFacetedFilter title={t("conversion.manu.filter.email")} options={uniqueEmails} selectedValues={filterEmail} onSelectedChange={setFilterEmail} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("conversion.manu.col.role")}
                    <TableFacetedFilter title={t("conversion.manu.filter.role")} options={uniqueRoles} selectedValues={filterRole} onSelectedChange={setFilterRole} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    {t("conversion.manu.col.notes")}
                    <TableFacetedFilter title={t("conversion.manu.filter.notes")} options={uniqueNotes} selectedValues={filterNotes} onSelectedChange={setFilterNotes} />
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
                    <td className="px-6 py-4 align-top">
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
                    <td className="px-6 py-4 align-top">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {(manufacturer.contacts || []).map((c: any, i: number) => (
                          <div key={i} className="flex items-center gap-2 h-5">
                            <MapPin className="w-4 h-4 shrink-0" />
                            <span className="font-medium truncate">{COUNTRY_NAMES[c.country] || c.country}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 align-top">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {(manufacturer.contacts || []).map((c: any, i: number) => (
                          <div key={i} className="flex items-center gap-2 h-5">
                            <Phone className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{c.phone || "—"}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 align-top">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {(manufacturer.contacts || []).map((c: any, i: number) => (
                          <div key={i} className="flex items-center gap-2 h-5">
                            <Mail className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{c.email || "—"}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 align-top">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {(manufacturer.contacts || []).map((c: any, i: number) => (
                          <div key={i} className="flex items-center gap-2 h-5">
                            <Briefcase className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{c.role || "—"}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 align-top text-muted-foreground max-w-[300px] truncate" title={manufacturer.notes}>
                      <div className="flex items-start gap-2">
                        <FileText className="w-4 h-4 shrink-0 mt-0.5" />
                        <span className="line-clamp-3">{manufacturer.notes || "—"}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 align-top text-right">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={(e) => {
                          e.stopPropagation();
                          setManufacturerToDelete(manufacturer);
                        }} 
                        className="text-muted-foreground hover:text-danger hover:bg-danger/10 h-8 w-8"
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

    </div>
  );
}
