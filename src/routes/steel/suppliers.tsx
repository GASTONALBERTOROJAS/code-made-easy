import { useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, Plus, Building2, MapPin, Phone, Mail, FileText, Check, ChevronsUpDown, Trash2, Filter } from "lucide-react";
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
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { MOCK_SUPPLIERS, type Supplier, type SupplierContact } from "@/lib/mock-data/suppliers-data";
import { COUNTRY_NAMES } from "@/lib/mock-data/steel-data";

export const Route = createFileRoute("/steel/suppliers")({
  component: SuppliersPage,
});

function SuppliersPage() {
  const { t } = useI18n();
  const [searchTerm, setSearchTerm] = useState("");
  const [suppliers, setSuppliers] = useState<Supplier[]>(MOCK_SUPPLIERS);

  const [filterName, setFilterName] = useState("");
  const [filterCountry, setFilterCountry] = useState("");
  const [filterPhone, setFilterPhone] = useState("");
  const [filterEmail, setFilterEmail] = useState("");
  const [filterNotes, setFilterNotes] = useState("");

  // Filtered suppliers
  const filteredSuppliers = useMemo(() => {
    const checkTerms = (filterStr: string, texts: string[]) => {
      if (!filterStr) return true;
      const terms = filterStr.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
      if (terms.length === 0) return true;
      return terms.some(term => texts.some(text => text.toLowerCase().includes(term)));
    };

    return suppliers.filter(s => {
      // Global search
      const q = searchTerm.toLowerCase();
      const matchContactsGlobal = s.contacts.some(c => {
        const cName = COUNTRY_NAMES[c.country] || c.country;
        return (
          cName.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q)
        );
      });
      const matchesGlobal = !q || (
        s.name.toLowerCase().includes(q) ||
        matchContactsGlobal ||
        s.notes.toLowerCase().includes(q)
      );

      // Column filters
      const matchesName = checkTerms(filterName, [s.name]);
      const matchesNotes = checkTerms(filterNotes, [s.notes]);
      const matchesCountry = checkTerms(filterCountry, s.contacts.map(c => COUNTRY_NAMES[c.country] || c.country));
      const matchesPhone = checkTerms(filterPhone, s.contacts.map(c => c.phone));
      const matchesEmail = checkTerms(filterEmail, s.contacts.map(c => c.email));

      return matchesGlobal && matchesName && matchesNotes && matchesCountry && matchesPhone && matchesEmail;
    });
  }, [suppliers, searchTerm, filterName, filterCountry, filterPhone, filterEmail, filterNotes]);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newContacts, setNewContacts] = useState<SupplierContact[]>([]);
  const [countryOpen, setCountryOpen] = useState(false);
  const [newNotes, setNewNotes] = useState("");
  const [supplierToDelete, setSupplierToDelete] = useState<Supplier | null>(null);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);

  const handleOpenDialog = (supplier?: Supplier) => {
    if (supplier) {
      setEditingSupplierId(supplier.id);
      setNewName(supplier.name);
      setNewContacts(supplier.contacts.map(c => ({...c})));
      setNewNotes(supplier.notes);
    } else {
      setEditingSupplierId(null);
      setNewName("");
      setNewContacts([]);
      setNewNotes("");
    }
    setDialogOpen(true);
  };

  const handleDelete = () => {
    if (supplierToDelete) {
      setSuppliers(prev => prev.filter(s => s.id !== supplierToDelete.id));
      setSupplierToDelete(null);
    }
  };

  const handleSave = () => {
    if (!newName || newContacts.length === 0) return;
    
    if (editingSupplierId) {
      setSuppliers(prev => prev.map(s => 
        s.id === editingSupplierId 
          ? { ...s, name: newName, contacts: newContacts, notes: newNotes } 
          : s
      ));
    } else {
      const newSupplier: Supplier = {
        id: `S-${Date.now()}`,
        name: newName,
        contacts: newContacts,
        notes: newNotes,
      };
      setSuppliers([...suppliers, newSupplier]);
    }
    setDialogOpen(false);
  };

  return (
    <PageShell title={t("suppliers.title")} subtitle={t("suppliers.subtitle")}>
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder={t("suppliers.search")} 
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="pl-9 h-10 shadow-sm"
          />
        </div>
        
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <Button onClick={() => handleOpenDialog()} className="bg-primary text-primary-foreground gap-2 h-10 px-4 shadow-sm font-medium whitespace-nowrap">
            <Plus className="w-4 h-4" /> {t("suppliers.new")}
          </Button>
          <DialogContent className="sm:max-w-[600px]">
            <DialogHeader className="mb-4">
              <DialogTitle className="text-xl">
                {editingSupplierId ? "Editar proveedor" : t("suppliers.dialog.title")}
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                {editingSupplierId ? "Actualiza los datos del proveedor seleccionado." : t("suppliers.dialog.desc")}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">{t("suppliers.table.name")} <span className="text-danger">*</span></Label>
                  <Input maxLength={100} value={newName} onChange={e => setNewName(e.target.value)} className="h-9" placeholder="ArcelorMittal..." />
                </div>
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">{t("suppliers.table.country")} <span className="text-danger">*</span></Label>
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
                                      setNewContacts(prev => [...prev, { country: code, phone: "", email: "" }]);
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
                    <div key={contact.country} className="grid grid-cols-[100px_1fr_1fr] gap-3 items-center">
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
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-2">
                <Label className="text-[12px] font-semibold">{t("suppliers.table.notes")}</Label>
                <Textarea 
                  value={newNotes} 
                  onChange={e => setNewNotes(e.target.value)} 
                  className="min-h-[80px] resize-none text-[13px]" 
                  placeholder="Información adicional sobre el proveedor..." 
                />
              </div>
            </div>

            <DialogFooter className="mt-6 border-t pt-4">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>{t("suppliers.dialog.cancel")}</Button>
              <Button onClick={handleSave} disabled={!newName || newContacts.length === 0}>{t("suppliers.dialog.save")}</Button>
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
                    {t("suppliers.table.name")}
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className={cn("p-1 hover:bg-muted/50 rounded-md transition-colors", filterName && "text-primary")}>
                          <Filter className={cn("w-3.5 h-3.5", filterName ? "opacity-100" : "opacity-40")} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-64 p-3" align="start">
                        <div className="space-y-2">
                          <h4 className="font-medium text-sm leading-none">Filtrar por nombre</h4>
                          <Input placeholder="Buscar (separa con comas)..." value={filterName} onChange={e => setFilterName(e.target.value)} className="h-8 text-xs" />
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("suppliers.table.country")}
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className={cn("p-1 hover:bg-muted/50 rounded-md transition-colors", filterCountry && "text-primary")}>
                          <Filter className={cn("w-3.5 h-3.5", filterCountry ? "opacity-100" : "opacity-40")} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-64 p-3" align="start">
                        <div className="space-y-2">
                          <h4 className="font-medium text-sm leading-none">Filtrar por país</h4>
                          <Input placeholder="Buscar (separa con comas)..." value={filterCountry} onChange={e => setFilterCountry(e.target.value)} className="h-8 text-xs" />
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("suppliers.table.phone")}
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className={cn("p-1 hover:bg-muted/50 rounded-md transition-colors", filterPhone && "text-primary")}>
                          <Filter className={cn("w-3.5 h-3.5", filterPhone ? "opacity-100" : "opacity-40")} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-64 p-3" align="start">
                        <div className="space-y-2">
                          <h4 className="font-medium text-sm leading-none">Filtrar por teléfono</h4>
                          <Input placeholder="Buscar (separa con comas)..." value={filterPhone} onChange={e => setFilterPhone(e.target.value)} className="h-8 text-xs" />
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("suppliers.table.email")}
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className={cn("p-1 hover:bg-muted/50 rounded-md transition-colors", filterEmail && "text-primary")}>
                          <Filter className={cn("w-3.5 h-3.5", filterEmail ? "opacity-100" : "opacity-40")} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-64 p-3" align="start">
                        <div className="space-y-2">
                          <h4 className="font-medium text-sm leading-none">Filtrar por email</h4>
                          <Input placeholder="Buscar (separa con comas)..." value={filterEmail} onChange={e => setFilterEmail(e.target.value)} className="h-8 text-xs" />
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    {t("suppliers.table.notes")}
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className={cn("p-1 hover:bg-muted/50 rounded-md transition-colors", filterNotes && "text-primary")}>
                          <Filter className={cn("w-3.5 h-3.5", filterNotes ? "opacity-100" : "opacity-40")} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-64 p-3" align="start">
                        <div className="space-y-2">
                          <h4 className="font-medium text-sm leading-none">Filtrar por notas</h4>
                          <Input placeholder="Buscar (separa con comas)..." value={filterNotes} onChange={e => setFilterNotes(e.target.value)} className="h-8 text-xs" />
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredSuppliers.length > 0 ? (
                filteredSuppliers.map((supplier) => (
                  <tr 
                    key={supplier.id} 
                    className="hover:bg-muted/20 transition-colors group cursor-pointer"
                    onClick={() => handleOpenDialog(supplier)}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <span className="font-semibold text-[14px] text-foreground">{supplier.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {supplier.contacts.map(c => (
                          <div key={c.country} className="flex items-center gap-2 h-5">
                            <MapPin className="w-4 h-4 shrink-0" />
                            <span className="font-medium truncate">{COUNTRY_NAMES[c.country] || c.country}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {supplier.contacts.map(c => (
                          <div key={c.country} className="flex items-center gap-2 h-5">
                            <Phone className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{c.phone || "—"}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {supplier.contacts.map(c => (
                          <div key={c.country} className="flex items-center gap-2 h-5">
                            <Mail className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{c.email || "—"}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground max-w-[300px] truncate" title={supplier.notes}>
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 shrink-0" />
                        <span className="truncate">{supplier.notes || "—"}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={(e) => {
                          e.stopPropagation();
                          setSupplierToDelete(supplier);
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
                  <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                    <Building2 className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p>{t("suppliers.empty")}</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <AlertDialog open={!!supplierToDelete} onOpenChange={(open) => !open && setSupplierToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar proveedor?</AlertDialogTitle>
            <AlertDialogDescription>
              Estás a punto de eliminar a <strong>{supplierToDelete?.name}</strong>. Esta acción no se puede deshacer.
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
