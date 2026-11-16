import { useState, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, Plus, Building2, MapPin, Phone, Mail, FileText, Check, ChevronsUpDown, Trash2, Filter, Briefcase, Factory, Hash } from "lucide-react";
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
import { COUNTRY_NAMES } from "@/lib/constants";
import { 
  addConversionManufacturer, 
  updateConversionManufacturer, 
  deleteConversionManufacturer,
  type ConversionManufacturerData,
  type ConversionManufacturerContact
} from "@/functions/conversion-manufacturers";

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
  manufacturers: ConversionManufacturerData[],
  setManufacturers: React.Dispatch<React.SetStateAction<any[]>>
}) {
  const { t } = useI18n();
  const [searchTerm, setSearchTerm] = useState("");

  const [filterName, setFilterName] = useState<string[]>([]);
  const [filterSap, setFilterSap] = useState<string[]>([]);
  const [filterNotes, setFilterNotes] = useState<string[]>([]);

  // Calculate unique options
  const uniqueNames = useMemo(() => Array.from(new Set(manufacturers.map(m => m.name))).filter(Boolean).sort(), [manufacturers]);
  const uniqueSaps = useMemo(() => Array.from(new Set(manufacturers.map(m => m.sapVendorNumber).filter(Boolean) as string[])).sort(), [manufacturers]);
  const uniqueNotes = useMemo(() => Array.from(new Set(manufacturers.map(m => m.notes).filter(Boolean) as string[])).sort(), [manufacturers]);

  // Filtered manufacturers
  const filteredManufacturers = useMemo(() => {
    const checkTerms = (selected: string[], texts: string[]) => {
      if (!selected || selected.length === 0) return true;
      return selected.some(term => texts.some(text => text === term));
    };

    return manufacturers.filter(m => {
      // Global search
      const q = searchTerm.toLowerCase();
      const matchContactsGlobal = m.contacts?.some((c) => {
        const cName = COUNTRY_NAMES[c.country] || c.country;
        return (
          (c.name || "").toLowerCase().includes(q) ||
          cName.toLowerCase().includes(q) ||
          c.phone?.toLowerCase().includes(q) ||
          c.email?.toLowerCase().includes(q) ||
          (c.role || "").toLowerCase().includes(q)
        );
      });
      const matchesGlobal = !q || (
        m.name?.toLowerCase().includes(q) ||
        (m.sapVendorNumber || "").toLowerCase().includes(q) ||
        (m.companyAddress || "").toLowerCase().includes(q) ||
        (m.facilitiesAddress || "").toLowerCase().includes(q) ||
        matchContactsGlobal ||
        (m.notes || "").toLowerCase().includes(q)
      );

      // Column filters
      const matchesName = checkTerms(filterName, [m.name]);
      const matchesSap = checkTerms(filterSap, [m.sapVendorNumber || ""]);
      const matchesNotes = checkTerms(filterNotes, [m.notes || ""]);

      return matchesGlobal && matchesName && matchesSap && matchesNotes;
    });
  }, [manufacturers, searchTerm, filterName, filterSap, filterNotes]);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSapVendorNumber, setNewSapVendorNumber] = useState("");
  const [newCompanyAddress, setNewCompanyAddress] = useState("");
  const [newFacilitiesAddress, setNewFacilitiesAddress] = useState("");
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [newContacts, setNewContacts] = useState<ConversionManufacturerContact[]>([]);
  const [countryOpen, setCountryOpen] = useState(false);
  const [newNotes, setNewNotes] = useState("");
  const [manufacturerToDelete, setManufacturerToDelete] = useState<ConversionManufacturerData | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleOpenDialog = (manufacturer?: ConversionManufacturerData) => {
    if (manufacturer) {
      setEditingId(manufacturer.id || null);
      setNewName(manufacturer.name || "");
      setNewSapVendorNumber(manufacturer.sapVendorNumber || "");
      setNewCompanyAddress(manufacturer.companyAddress || "");
      setNewFacilitiesAddress(manufacturer.facilitiesAddress || "");
      const uniqueCountries = Array.from(new Set(manufacturer.contacts?.map((c) => c.country).filter(Boolean) || [])) as string[];
      if (manufacturer.country && !uniqueCountries.includes(manufacturer.country)) {
          uniqueCountries.unshift(manufacturer.country);
      }
      setSelectedCountries(uniqueCountries);
      setNewContacts(manufacturer.contacts?.map((c) => ({ ...c, receivesRfq: c.receivesRfq ?? true })) || []);
      setNewNotes(manufacturer.notes || "");
    } else {
      setEditingId(null);
      setNewName("");
      setNewSapVendorNumber("");
      setNewCompanyAddress("");
      setNewFacilitiesAddress("");
      setSelectedCountries([]);
      setNewContacts([]);
      setNewNotes("");
    }
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (manufacturerToDelete && manufacturerToDelete.id) {
      setManufacturers(prev => prev.filter(m => m.id !== manufacturerToDelete.id));
      await deleteConversionManufacturer({ data: { id: manufacturerToDelete.id } });
      setManufacturerToDelete(null);
    }
  };

  const handleSave = async () => {
    if (!newName.trim() || selectedCountries.length === 0) return;
    
    const payload: ConversionManufacturerData = {
      name: newName.trim(),
      sapVendorNumber: newSapVendorNumber.trim() || undefined,
      companyAddress: newCompanyAddress.trim() || undefined,
      facilitiesAddress: newFacilitiesAddress.trim() || undefined,
      contacts: newContacts,
      notes: newNotes.trim() || undefined,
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

  const isFormValid = newName.trim().length >= 2 && selectedCountries.length > 0 &&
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
            <Plus className="w-4 h-4" /> {t("conversion.manu.addBtn")}
          </Button>
          <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto">
            <DialogHeader className="mb-2">
              <DialogTitle className="text-xl">
                {editingId ? t("conversion.manu.edit") : t("conversion.manu.add")}
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                {editingId ? t("conversion.manu.desc.edit") : t("conversion.manu.desc.add")}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {/* Row 1: Company Name & SAP Vendor Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label className="text-[12px] font-semibold">{t("conversion.manu.col.name")} <span className="text-danger">*</span></Label>
                  <Input maxLength={100} value={newName} onChange={e => setNewName(e.target.value)} className="h-9 text-[13px]" placeholder="e.g. CS Wind, KGW, Welcon..." />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-[12px] font-semibold flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-muted-foreground" />
                    {t("conversion.manu.col.sap")}
                  </Label>
                  <Input maxLength={50} value={newSapVendorNumber} onChange={e => setNewSapVendorNumber(e.target.value)} className="h-9 font-mono text-[13px]" placeholder="e.g. 104829, V-9021..." />
                </div>
              </div>

              {/* Row 2: Company Address & Facilities Address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label className="text-[12px] font-semibold flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                    {t("conversion.manu.col.companyAddress")}
                  </Label>
                  <Input value={newCompanyAddress} onChange={e => setNewCompanyAddress(e.target.value)} className="h-9 text-[13px]" placeholder="e.g. Hafenstraße 12, 18069 Rostock, Germany" />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-[12px] font-semibold flex items-center gap-1.5">
                    <Factory className="w-3.5 h-3.5 text-muted-foreground" />
                    {t("conversion.manu.col.facilitiesAddress")}
                  </Label>
                  <Input value={newFacilitiesAddress} onChange={e => setNewFacilitiesAddress(e.target.value)} className="h-9 text-[13px]" placeholder="e.g. Pier 3, Port of Bilbao, Spain" />
                </div>
              </div>

              {/* Row 3: Operating Countries */}
              <div className="grid gap-1.5">
                <Label className="text-[12px] font-semibold">{t("conversion.manu.col.country")} <span className="text-danger">*</span></Label>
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
                  <PopoverContent className="w-[300px] p-0">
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
                                    setNewContacts(prev => [...prev, { country: code, phone: "", email: "", role: "", name: "", receivesRfq: true }]);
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

              {/* Row 4: Main Contacts Section */}
              <div className="grid gap-3 p-4 bg-muted/20 rounded-lg border border-border">
                <div className="flex items-center justify-between mb-1">
                  <div>
                    <Label className="text-[12.5px] font-semibold">{t("conversion.manu.col.mainContacts")}</Label>
                    <p className="text-[11px] text-muted-foreground">Primary operational and commercial points of contact</p>
                  </div>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => {
                      const initialCountry = selectedCountries.length === 1 ? selectedCountries[0] : "";
                      setNewContacts([...newContacts, { country: initialCountry, phone: "", email: "", role: "", name: "", receivesRfq: true }]);
                    }}
                    className="h-7 text-[11px] px-2.5 gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t("conversion.manu.addContact")}
                  </Button>
                </div>
                
                {newContacts.length === 0 ? (
                  <p className="text-[12px] text-muted-foreground text-center py-4 italic">No contacts defined. Add one using the button above.</p>
                ) : (
                  newContacts.map((contact, idx) => (
                    <div key={idx} className="relative group p-3 rounded-lg border bg-background flex flex-col gap-2.5">
                      <button 
                        type="button"
                        onClick={() => {
                          const updated = [...newContacts];
                          updated.splice(idx, 1);
                          setNewContacts(updated);
                        }} 
                        className="absolute right-2 top-2 p-1 rounded-md text-muted-foreground hover:text-danger hover:bg-danger/10 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Delete contact"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr_1fr] gap-2.5 pr-6">
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Country</Label>
                          <select 
                            value={contact.country}
                            onChange={(e) => {
                              const updated = [...newContacts];
                              updated[idx].country = e.target.value;
                              setNewContacts(updated);
                            }}
                            className="flex h-8 w-full items-center justify-between rounded-md border border-input bg-background px-2 py-1 text-[12px] shadow-sm"
                          >
                            <option value="">Select...</option>
                            {selectedCountries.map(code => (
                              <option key={code} value={code}>{COUNTRY_NAMES[code] || code}</option>
                            ))}
                          </select>
                        </div>
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Contact Name</Label>
                          <Input 
                            placeholder="e.g. John Doe" 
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
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Role / Title</Label>
                          <Input 
                            placeholder="e.g. Key Account Manager" 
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
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pr-6">
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Email</Label>
                          <Input 
                            placeholder="contact@company.com" 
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
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Phone</Label>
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

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 pr-6">
                        <div className="flex flex-col">
                          <span className="text-[11px] font-semibold text-foreground">
                            Receive RFQ Quotation Requests?
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {contact.receivesRfq !== false
                              ? "This contact will receive official RFQ invitation emails and portal links."
                              : "Executive / Escalation contact only — excluded from RFQ dispatches."}
                          </span>
                        </div>
                        <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-muted border border-border text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              const updated = [...newContacts];
                              updated[idx].receivesRfq = true;
                              setNewContacts(updated);
                            }}
                            className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                              contact.receivesRfq !== false
                                ? "bg-emerald-600 text-white shadow-2xs"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            Yes · Receives RFQs
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const updated = [...newContacts];
                              updated[idx].receivesRfq = false;
                              setNewContacts(updated);
                            }}
                            className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                              contact.receivesRfq === false
                                ? "bg-amber-600 text-white shadow-2xs"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            No · Contact Only
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Row 5: Notes */}
              <div className="grid gap-1.5">
                <Label className="text-[12px] font-semibold">{t("conversion.manu.col.notes")}</Label>
                <Textarea 
                  value={newNotes} 
                  onChange={e => setNewNotes(e.target.value)} 
                  className="min-h-[70px] resize-none text-[13px]" 
                  placeholder="Additional notes about qualifications, capabilities, or agreements..." 
                />
              </div>
            </div>

            <DialogFooter className="mt-6 border-t pt-4">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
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
                {/* 1. Company Name */}
                <th className="px-5 py-4 font-semibold text-muted-foreground whitespace-nowrap min-w-[200px]">
                  <div className="flex items-center gap-1.5">
                    {t("conversion.manu.col.name")}
                    <TableFacetedFilter title={t("conversion.manu.filter.name")} options={uniqueNames} selectedValues={filterName} onSelectedChange={setFilterName} />
                  </div>
                </th>
                {/* 2. SAP Vendor No. */}
                <th className="px-4 py-4 font-semibold text-muted-foreground whitespace-nowrap min-w-[130px]">
                  <div className="flex items-center gap-1.5">
                    {t("conversion.manu.col.sap")}
                    {uniqueSaps.length > 0 && (
                      <TableFacetedFilter title={t("conversion.manu.filter.sap" as any)} options={uniqueSaps} selectedValues={filterSap} onSelectedChange={setFilterSap} />
                    )}
                  </div>
                </th>
                {/* 3. Company Address */}
                <th className="px-4 py-4 font-semibold text-muted-foreground min-w-[170px]">
                  <div className="flex items-center gap-1.5">
                    {t("conversion.manu.col.companyAddress")}
                  </div>
                </th>
                {/* 4. Facilities Address */}
                <th className="px-4 py-4 font-semibold text-muted-foreground min-w-[170px]">
                  <div className="flex items-center gap-1.5">
                    {t("conversion.manu.col.facilitiesAddress")}
                  </div>
                </th>
                {/* 5. Main Contacts */}
                <th className="px-5 py-4 font-semibold text-muted-foreground min-w-[280px]">
                  <div className="flex items-center gap-1.5">
                    {t("conversion.manu.col.mainContacts")}
                  </div>
                </th>
                {/* 6. Notes */}
                <th className="px-4 py-4 font-semibold text-muted-foreground min-w-[180px]">
                  <div className="flex items-center gap-1.5">
                    {t("conversion.manu.col.notes")}
                    <TableFacetedFilter title={t("conversion.manu.filter.notes")} options={uniqueNotes} selectedValues={filterNotes} onSelectedChange={setFilterNotes} />
                  </div>
                </th>
                {/* 7. Action */}
                <th className="px-3 py-4 font-semibold text-muted-foreground text-right w-12"></th>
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
                    {/* 1. Company Name */}
                    <td className="px-5 py-3.5 align-top">
                      <div className="flex items-start gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="flex flex-col">
                          <span className="font-semibold text-[13.5px] text-foreground leading-snug">{manufacturer.name}</span>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            {manufacturer.country && (
                              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                                <MapPin className="w-3 h-3 opacity-60" />
                                {COUNTRY_NAMES[manufacturer.country] || manufacturer.country}
                              </span>
                            )}
                            {(manufacturer as any).activeContracts !== undefined && (manufacturer as any).activeContracts > 0 && (
                              <Badge variant="default" className="text-[9.5px] px-1.5 py-0 h-4 bg-blue-500/15 text-blue-700 hover:bg-blue-500/25 border-0">
                                {(manufacturer as any).activeContracts} {((manufacturer as any).activeContracts === 1) ? 'contract' : 'contracts'}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* 2. SAP Vendor Number */}
                    <td className="px-4 py-3.5 align-top">
                      {manufacturer.sapVendorNumber ? (
                        <Badge variant="secondary" className="font-mono text-[11px] px-2 py-0.5 bg-muted/60 text-foreground border border-border/70">
                          {manufacturer.sapVendorNumber}
                        </Badge>
                      ) : (
                        <span className="text-[12px] text-muted-foreground/60 italic">—</span>
                      )}
                    </td>

                    {/* 3. Company Address */}
                    <td className="px-4 py-3.5 align-top text-[12px] text-muted-foreground max-w-[200px]">
                      {manufacturer.companyAddress ? (
                        <div className="flex items-start gap-1.5">
                          <Building2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-muted-foreground/60" />
                          <span className="line-clamp-2" title={manufacturer.companyAddress}>{manufacturer.companyAddress}</span>
                        </div>
                      ) : (
                        <span className="italic text-muted-foreground/60">—</span>
                      )}
                    </td>

                    {/* 4. Facilities Address */}
                    <td className="px-4 py-3.5 align-top text-[12px] text-muted-foreground max-w-[200px]">
                      {manufacturer.facilitiesAddress ? (
                        <div className="flex items-start gap-1.5">
                          <Factory className="w-3.5 h-3.5 shrink-0 mt-0.5 text-muted-foreground/60" />
                          <span className="line-clamp-2" title={manufacturer.facilitiesAddress}>{manufacturer.facilitiesAddress}</span>
                        </div>
                      ) : (
                        <span className="italic text-muted-foreground/60">—</span>
                      )}
                    </td>

                    {/* 5. Main Contacts */}
                    <td className="px-5 py-3.5 align-top">
                      {manufacturer.contacts && manufacturer.contacts.length > 0 ? (
                        <div className="flex flex-col gap-2">
                          {manufacturer.contacts.map((c, i) => (
                            <div key={i} className="text-[12px] space-y-0.5">
                              <div className="flex items-center gap-1.5 font-medium text-foreground flex-wrap">
                                <span className="font-semibold">{c.name || "Contact"}</span>
                                {c.role && (
                                  <Badge variant="outline" className="text-[9.5px] px-1.5 py-0 h-4 bg-muted/40 font-normal border-border/70">
                                    {c.role}
                                  </Badge>
                                )}
                                {c.receivesRfq !== false ? (
                                  <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 font-semibold">
                                    RFQ Recipient
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 font-semibold">
                                    No RFQ
                                  </Badge>
                                )}
                                {c.country && (
                                  <span className="text-[10px] text-muted-foreground font-normal">
                                    ({COUNTRY_NAMES[c.country] || c.country})
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
                                {c.email && (
                                  <span className="flex items-center gap-1 hover:text-foreground">
                                    <Mail className="w-3 h-3 opacity-60" />
                                    <span>{c.email}</span>
                                  </span>
                                )}
                                {c.phone && (
                                  <span className="flex items-center gap-1 hover:text-foreground">
                                    <Phone className="w-3 h-3 opacity-60" />
                                    <span>{c.phone}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[12px] text-muted-foreground/60 italic">—</span>
                      )}
                    </td>

                    {/* 6. Notes */}
                    <td className="px-4 py-3.5 align-top text-muted-foreground max-w-[240px]">
                      {manufacturer.notes ? (
                        <div className="flex items-start gap-1.5 text-[12px]" title={manufacturer.notes}>
                          <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-60" />
                          <span className="line-clamp-2 leading-relaxed">{manufacturer.notes}</span>
                        </div>
                      ) : (
                        <span className="text-[12px] text-muted-foreground/60 italic">—</span>
                      )}
                    </td>

                    {/* 7. Delete Action */}
                    <td className="px-3 py-3.5 align-top text-right">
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
                    <p>{t("conversion.manu.notfound")}</p>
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
            <AlertDialogTitle>Delete fabricator?</AlertDialogTitle>
            <AlertDialogDescription>
              You are about to delete <strong>{manufacturerToDelete?.name}</strong>. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-danger hover:bg-danger/90 text-white">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
