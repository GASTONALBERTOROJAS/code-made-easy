import { useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Earth, Copy, Building2, Plus, Phone, Search, Trash2, Mail, Users, Check, ExternalLink, Factory, MapPin, FileText, ChevronsUpDown, Filter, Briefcase } from "lucide-react";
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
import { type Supplier, type SupplierContact } from "@/lib/types";
import { COUNTRY_NAMES } from "@/lib/constants";
import { getFlangesSuppliers, addFlangesSupplier, updateFlangesSupplier, deleteFlangesSupplier } from "@/functions/flanges-suppliers";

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
            <CommandEmpty>{t("suppliers.filter.empty")}</CommandEmpty>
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
                    {t("suppliers.filter.clear")}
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

export const Route = createFileRoute("/flanges/suppliers")({
  loader: async () => {
    const data = await getFlangesSuppliers();
    return data;
  },
  component: SuppliersPage,
});

function SuppliersPage() {
  const loadedSuppliers = Route.useLoaderData();
  const { t, lang } = useI18n();
  const [searchTerm, setSearchTerm] = useState("");
  const [suppliers, setSuppliers] = useState<Supplier[]>(loadedSuppliers);

  const [filterName, setFilterName] = useState<string[]>([]);
  const [filterCountry, setFilterCountry] = useState<string[]>([]);
  const [filterPhone, setFilterPhone] = useState<string[]>([]);
  const [filterEmail, setFilterEmail] = useState<string[]>([]);
  const [filterRole, setFilterRole] = useState<string[]>([]);
  const [filterNotes, setFilterNotes] = useState<string[]>([]);

  // Calculate unique options
  const uniqueNames = useMemo(() => Array.from(new Set(suppliers.map(s => s.name))).sort(), [suppliers]);
  const uniqueCountries = useMemo(() => Array.from(new Set(suppliers.flatMap(s => s.contacts.map(c => COUNTRY_NAMES[c.country] || c.country)))).sort(), [suppliers]);
  const uniquePhones = useMemo(() => Array.from(new Set(suppliers.flatMap(s => s.contacts.map(c => c.phone)))).sort(), [suppliers]);
  const uniqueEmails = useMemo(() => Array.from(new Set(suppliers.flatMap(s => s.contacts.map(c => c.email)))).sort(), [suppliers]);
  const uniqueRoles = useMemo(() => Array.from(new Set(suppliers.flatMap(s => s.contacts.map(c => c.role || "")))).filter(Boolean).sort(), [suppliers]);
  const uniqueNotes = useMemo(() => Array.from(new Set(suppliers.map(s => s.notes).filter(Boolean))).sort(), [suppliers]);

  // Filtered suppliers
  const filteredSuppliers = useMemo(() => {
    const checkTerms = (selected: string[], texts: string[]) => {
      if (!selected || selected.length === 0) return true;
      return selected.some(term => texts.some(text => text === term));
    };

    return suppliers.filter(s => {
      // Global search
      const q = searchTerm.toLowerCase();
      const matchContactsGlobal = s.contacts.some(c => {
        const cName = COUNTRY_NAMES[c.country] || c.country;
        return (
          cName.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          (c.role || "").toLowerCase().includes(q)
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
      const matchesRole = checkTerms(filterRole, s.contacts.map(c => c.role || ""));

      return matchesGlobal && matchesName && matchesNotes && matchesCountry && matchesPhone && matchesEmail && matchesRole;
    });
  }, [suppliers, searchTerm, filterName, filterCountry, filterPhone, filterEmail, filterRole, filterNotes]);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [newContacts, setNewContacts] = useState<SupplierContact[]>([]);
  const [countryOpen, setCountryOpen] = useState(false);
  const [newNotes, setNewNotes] = useState("");
  const [newComponentType, setNewComponentType] = useState("flanges");
  const [supplierToDelete, setSupplierToDelete] = useState<Supplier | null>(null);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);

  const handleOpenDialog = (supplier?: Supplier) => {
    if (supplier) {
      setEditingSupplierId(supplier.id);
      setNewName(supplier.name);
      const uniqueCountries = Array.from(new Set(supplier.contacts.map(c => c.country).filter(Boolean)));
      setSelectedCountries(uniqueCountries);
      setNewContacts(supplier.contacts.map(c => ({...c})));
      setNewNotes(supplier.notes);
      setNewComponentType(supplier.componentType || "flanges");
    } else {
      setEditingSupplierId(null);
      setNewName("");
      setSelectedCountries([]);
      setNewContacts([]);
      setNewNotes("");
      setNewComponentType("flanges");
    }
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (supplierToDelete) {
      setSuppliers(prev => prev.filter(s => s.id !== supplierToDelete.id));
      await (deleteFlangesSupplier as any)({ data: { id: supplierToDelete.id } });
      setSupplierToDelete(null);
    }
  };

  const handleSave = async () => {
    if (!newName || newContacts.length === 0) return;
    
    if (editingSupplierId) {
      const updated = { id: editingSupplierId, name: newName, componentType: newComponentType, contacts: newContacts, notes: newNotes };
      setSuppliers(prev => prev.map(s => 
        s.id === editingSupplierId ? updated : s
      ));
      await (updateFlangesSupplier as any)({ data: updated });
    } else {
      const newSupplier: Supplier = {
        id: `S-${Date.now()}`, // Temporary local ID
        name: newName,
        componentType: newComponentType,
        contacts: newContacts,
        notes: newNotes,
      };
      setSuppliers([...suppliers, newSupplier]);
      const res = await (addFlangesSupplier as any)({ data: newSupplier });
      // Update with real ID from server
      setSuppliers(prev => prev.map(s => s.id === newSupplier.id ? { ...s, id: res.id } : s));
    }
    setDialogOpen(false);
  };

  const isFormValid = newName.trim().length >= 3 && 
    selectedCountries.length > 0 && 
    (newContacts.length === 0 || newContacts.every(c => 
      c.country.trim() !== "" &&
      c.phone.trim() !== "" && 
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim()) && 
      (c.role || "").trim() !== ""
    ));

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
          <DialogTrigger asChild>
            <Button onClick={() => handleOpenDialog()} className="bg-primary text-primary-foreground gap-2 h-10 px-4 shadow-sm font-medium whitespace-nowrap">
              <Plus className="w-4 h-4" /> {t("suppliers.new")}
            </Button>
          </DialogTrigger>
          <DialogContent 
            className="sm:max-w-[600px]"
            onInteractOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => e.preventDefault()}
          >
            <DialogHeader className="mb-4">
              <DialogTitle className="text-xl">
                {editingSupplierId ? t("suppliers.dialog.editTitle") : t("suppliers.dialog.title")}
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                {editingSupplierId ? t("suppliers.dialog.editDesc") : t("suppliers.dialog.desc")}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">{t("suppliers.table.name")} <span className="text-danger">*</span></Label>
                  <Input maxLength={100} value={newName} onChange={e => setNewName(e.target.value)} className="h-9" placeholder={t("suppliers.dialog.namePlaceholder")} />
                </div>
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">{t("suppliers.table.componentType")} <span className="text-danger">*</span></Label>
                  <select
                    value={newComponentType}
                    onChange={(e) => setNewComponentType(e.target.value)}
                    className="flex h-9 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-[13px] ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="flanges">{lang === "es" ? "Bridas" : "Flanges"}</option>
                    <option value="door_frames">{lang === "es" ? "Marcos de Puerta" : "Door Frames"}</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4">
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">{t("suppliers.dialog.countries")} <span className="text-danger">*</span></Label>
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
                            : t("suppliers.dialog.countriesPlaceholder")}
                        </div>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[280px] p-0">
                      <Command>
                        <CommandInput placeholder={t("suppliers.dialog.countriesSearch")} />
                        <CommandList>
                          <CommandEmpty>{t("suppliers.dialog.countriesEmpty")}</CommandEmpty>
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
                  <Label className="text-[12px] font-semibold">{t("suppliers.dialog.contacts")}</Label>
                  <div className="flex gap-2">
                    <Button 
                      variant="outline" 
                      size="sm"
                      disabled={newContacts.length === 0 || selectedCountries.length <= 1}
                      onClick={() => {
                        const firstContact = newContacts[0];
                        if (!firstContact) return;
                        const existingCountries = new Set(newContacts.map(c => c.country));
                        const countriesToAdd = selectedCountries.filter(c => !existingCountries.has(c));
                        const addedContacts = countriesToAdd.map(country => ({
                           ...firstContact,
                           country
                        }));
                        setNewContacts([...newContacts, ...addedContacts]);
                      }}
                      className="h-7 text-[11px] px-2"
                    >
                      <Copy className="w-3 h-3 mr-1" />
                      {t("suppliers.dialog.contactsCopyAll")}
                    </Button>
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
                      {t("suppliers.dialog.contactsAdd")}
                    </Button>
                  </div>
                </div>
                
                {newContacts.length === 0 ? (
                  <p className="text-[12px] text-muted-foreground text-center py-4 italic">{t("suppliers.dialog.contactsEmpty")}</p>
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
                        title={t("suppliers.dialog.contactDelete")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      <div className="grid grid-cols-[150px_1fr_1fr] gap-3 pr-8">
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">{t("suppliers.table.country")}</Label>
                          <select 
                            value={contact.country}
                            onChange={(e) => {
                              const updated = [...newContacts];
                              updated[idx].country = e.target.value;
                              setNewContacts(updated);
                            }}
                            className="flex h-8 w-full items-center justify-between rounded-md border border-input bg-background px-2 py-1 text-[12px] shadow-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <option value="">{t("suppliers.dialog.contactSelect")}</option>
                            {selectedCountries.map(code => (
                              <option key={code} value={code}>{COUNTRY_NAMES[code] || code}</option>
                            ))}
                          </select>
                        </div>
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">{t("suppliers.dialog.contactName")}</Label>
                          <Input 
                            placeholder={t("suppliers.dialog.contactName")} 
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
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">{t("suppliers.dialog.contactRole")}</Label>
                          <Input 
                            placeholder={lang === "es" ? "Ej. KAM" : "e.g. KAM"} 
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
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">{t("suppliers.dialog.contactEmail")}</Label>
                          <Input 
                            placeholder={lang === "es" ? "correo@ejemplo.com" : "email@example.com"} 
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
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">{t("suppliers.dialog.contactPhone")}</Label>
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
                <Label className="text-[12px] font-semibold">{t("suppliers.table.notes")}</Label>
                <Textarea 
                  value={newNotes} 
                  onChange={e => setNewNotes(e.target.value)} 
                  className="min-h-[80px] resize-none text-[13px]" 
                  placeholder={t("suppliers.dialog.notesPlaceholder")} 
                />
              </div>
            </div>

            <DialogFooter className="mt-6 border-t pt-4">
              <Button variant="outline" onClick={() => {
                if (newName || newNotes || newContacts.length > 0) {
                  if (window.confirm(t("suppliers.dialog.confirmCancel"))) {
                    setDialogOpen(false);
                  }
                } else {
                  setDialogOpen(false);
                }
              }}>{t("suppliers.dialog.cancel")}</Button>
              <Button onClick={handleSave} disabled={!isFormValid}>{t("suppliers.dialog.save")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="overflow-hidden border-border shadow-[var(--shadow-sm)]">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] text-left">
            <thead className="bg-muted/30">
              <tr className="border-b border-border">
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("suppliers.table.name")}
                    <TableFacetedFilter title={t("suppliers.filter.name")} options={uniqueNames} selectedValues={filterName} onSelectedChange={setFilterName} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("suppliers.table.country")}
                    <TableFacetedFilter title={t("suppliers.filter.country")} options={uniqueCountries} selectedValues={filterCountry} onSelectedChange={setFilterCountry} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("suppliers.table.phone")}
                    <TableFacetedFilter title={t("suppliers.filter.phone")} options={uniquePhones} selectedValues={filterPhone} onSelectedChange={setFilterPhone} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("suppliers.table.email")}
                    <TableFacetedFilter title={t("suppliers.filter.email")} options={uniqueEmails} selectedValues={filterEmail} onSelectedChange={setFilterEmail} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {t("suppliers.table.role")}
                    <TableFacetedFilter title={t("suppliers.filter.role")} options={uniqueRoles} selectedValues={filterRole} onSelectedChange={setFilterRole} />
                  </div>
                </th>
                <th className="px-6 py-4 font-semibold text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    {t("suppliers.table.notes")}
                    <TableFacetedFilter title={t("suppliers.filter.notes")} options={uniqueNotes} selectedValues={filterNotes} onSelectedChange={setFilterNotes} />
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
                          <div className="flex flex-col gap-1">
                            <span className="font-semibold text-[14px] text-foreground">{supplier.name}</span>
                            <Badge variant="outline" className={cn(
                              "w-fit text-[9px] uppercase tracking-wider",
                              supplier.componentType === "door_frames" ? "bg-chart-2/10 text-chart-2 border-chart-2/20" : "bg-chart-4/10 text-chart-4 border-chart-4/20"
                            )}>
                              {supplier.componentType === "door_frames" 
                                ? (lang === "es" ? "Marco de Puerta" : "Door Frame") 
                                : (lang === "es" ? "Brida" : "Flange")}
                            </Badge>
                          </div>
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
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-2 text-muted-foreground">
                        {supplier.contacts.map(c => (
                          <div key={c.country} className="flex items-center gap-2 h-5">
                            <Briefcase className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{c.role || "—"}</span>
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
                  <td colSpan={7} className="px-6 py-12 text-center text-muted-foreground">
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
            <AlertDialogTitle>{t("suppliers.dialog.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("suppliers.dialog.deleteDesc").replace("{{name}}", supplierToDelete?.name ?? "")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-danger hover:bg-danger/90 text-white">{t("common.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </PageShell>
  );
}
