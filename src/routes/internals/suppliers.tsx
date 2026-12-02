import { useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Search,
  Plus,
  Building2,
  MapPin,
  Phone,
  Mail,
  FileText,
  Check,
  ChevronsUpDown,
  Trash2,
  Filter,
  Briefcase,
  Layers,
  Truck,
  ShieldCheck,
} from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import {
  INTERNALS_COMPONENTS,
  type InternalsComponentDef,
  type InternalsLogisticsDestination,
  type Supplier,
  type SupplierContact,
} from "@/lib/types";
import { COUNTRY_NAMES } from "@/lib/constants";
import {
  getInternalsSuppliers,
  addInternalsSupplier,
  updateInternalsSupplier,
  deleteInternalsSupplier,
  getInternalsCategories,
  createInternalsCategory,
} from "@/functions/internals-suppliers";
import { toast } from "sonner";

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
            <CommandEmpty>{t("suppliers.filter.empty" as any)}</CommandEmpty>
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
                    {t("suppliers.filter.clear" as any)}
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

export const Route = createFileRoute("/internals/suppliers")({
  loader: async () => {
    const [suppliersData, categoriesData] = await Promise.all([
      getInternalsSuppliers(),
      getInternalsCategories().catch(() => [...INTERNALS_COMPONENTS]),
    ]);
    return { suppliers: suppliersData, categories: categoriesData };
  },
  component: SuppliersPage,
});

function SuppliersPage() {
  const { suppliers: loadedSuppliers, categories: loadedCategories } = Route.useLoaderData();
  const { t } = useI18n();
  const [searchTerm, setSearchTerm] = useState("");
  const [suppliers, setSuppliers] = useState<Supplier[]>(loadedSuppliers);
  const [availableCategories, setAvailableCategories] = useState<InternalsComponentDef[]>(
    loadedCategories.length > 0 ? loadedCategories : [...INTERNALS_COMPONENTS]
  );

  // Inline "New Category / Internal" form state
  const [showNewCategoryForm, setShowNewCategoryForm] = useState(false);
  const [customCatName, setCustomCatName] = useState("");
  const [customCatDestination, setCustomCatDestination] = useState<InternalsLogisticsDestination>("Tower Manufacturer");
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);

  // Column filter states
  const [filterName, setFilterName] = useState<string[]>([]);
  const [filterCategory, setFilterCategory] = useState<string[]>([]);
  const [filterCountry, setFilterCountry] = useState<string[]>([]);
  const [filterIncoterm, setFilterIncoterm] = useState<string[]>([]);
  const [filterStatus, setFilterStatus] = useState<string[]>([]);
  const [filterPhone, setFilterPhone] = useState<string[]>([]);
  const [filterEmail, setFilterEmail] = useState<string[]>([]);
  const [filterNotes, setFilterNotes] = useState<string[]>([]);

  // Calculate unique options
  const uniqueNames = useMemo(() => Array.from(new Set(suppliers.map(s => s.name))).sort(), [suppliers]);
  const uniqueCategories = useMemo(() => Array.from(new Set(suppliers.flatMap(s => s.categories || []))).sort(), [suppliers]);
  const uniqueCountries = useMemo(() => {
    const allC = suppliers.map(s => COUNTRY_NAMES[s.country || ""] || s.country || "").filter(Boolean);
    return Array.from(new Set(allC)).sort();
  }, [suppliers]);
  const uniqueIncoterms = useMemo(() => Array.from(new Set(suppliers.map(s => s.incoterm || "EXW"))).sort(), [suppliers]);
  const uniqueStatuses = useMemo(() => Array.from(new Set(suppliers.map(s => s.status || "active"))).sort(), [suppliers]);
  const uniquePhones = useMemo(() => Array.from(new Set(suppliers.flatMap(s => s.contacts.map(c => c.phone)))).filter(Boolean).sort(), [suppliers]);
  const uniqueEmails = useMemo(() => Array.from(new Set(suppliers.flatMap(s => s.contacts.map(c => c.email)))).filter(Boolean).sort(), [suppliers]);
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
          (c.role || "").toLowerCase().includes(q) ||
          (c.name || "").toLowerCase().includes(q)
        );
      });
      const matchCategoriesGlobal = (s.categories || []).some(cat => cat.toLowerCase().includes(q));
      const sCountryName = COUNTRY_NAMES[s.country || ""] || s.country || "";

      const matchesGlobal = !q || (
        s.name.toLowerCase().includes(q) ||
        sCountryName.toLowerCase().includes(q) ||
        (s.incoterm || "").toLowerCase().includes(q) ||
        matchCategoriesGlobal ||
        matchContactsGlobal ||
        s.notes.toLowerCase().includes(q)
      );

      // Column filters
      const matchesName = checkTerms(filterName, [s.name]);
      const matchesCategory = filterCategory.length === 0 || filterCategory.some(cat => (s.categories || []).includes(cat));
      const matchesCountry = checkTerms(filterCountry, [sCountryName]);
      const matchesIncoterm = checkTerms(filterIncoterm, [s.incoterm || "EXW"]);
      const matchesStatus = checkTerms(filterStatus, [s.status || "active"]);
      const matchesNotes = checkTerms(filterNotes, [s.notes]);
      const matchesPhone = checkTerms(filterPhone, s.contacts.map(c => c.phone));
      const matchesEmail = checkTerms(filterEmail, s.contacts.map(c => c.email));

      return matchesGlobal && matchesName && matchesCategory && matchesCountry && matchesIncoterm && matchesStatus && matchesNotes && matchesPhone && matchesEmail;
    });
  }, [suppliers, searchTerm, filterName, filterCategory, filterCountry, filterIncoterm, filterStatus, filterPhone, filterEmail, filterNotes]);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategories, setNewCategories] = useState<string[]>([]);
  const [newCountry, setNewCountry] = useState<string>("");
  const [newIncoterm, setNewIncoterm] = useState<string>("EXW");
  const [newStatus, setNewStatus] = useState<string>("active");
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [newContacts, setNewContacts] = useState<SupplierContact[]>([]);
  const [countryOpen, setCountryOpen] = useState(false);
  const [newNotes, setNewNotes] = useState("");
  const [supplierToDelete, setSupplierToDelete] = useState<Supplier | null>(null);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);

  const handleOpenDialog = (supplier?: Supplier) => {
    if (supplier) {
      setEditingSupplierId(supplier.id);
      setNewName(supplier.name);
      setNewCategories(supplier.categories || []);
      setNewCountry(supplier.country || "");
      setNewIncoterm(supplier.incoterm || "EXW");
      setNewStatus(supplier.status || "active");
      const uniqueContactCountries = Array.from(new Set(supplier.contacts.map(c => c.country).filter(Boolean)));
      setSelectedCountries(uniqueContactCountries);
      setNewContacts(supplier.contacts.map(c => ({ ...c })));
      setNewNotes(supplier.notes);
    } else {
      setEditingSupplierId(null);
      setNewName("");
      setNewCategories(["Supply Cable (LV)"]);
      setNewCountry("");
      setNewIncoterm("EXW");
      setNewStatus("active");
      setSelectedCountries([]);
      setNewContacts([]);
      setNewNotes("");
    }
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (supplierToDelete) {
      setSuppliers(prev => prev.filter(s => s.id !== supplierToDelete.id));
      await deleteInternalsSupplier({ data: { id: supplierToDelete.id } });
      setSupplierToDelete(null);
    }
  };

  const handleSave = async () => {
    if (!newName.trim() || newCategories.length === 0) return;

    const payload = {
      name: newName.trim(),
      notes: newNotes,
      country: newCountry || selectedCountries[0] || "",
      incoterm: newIncoterm,
      status: newStatus,
      categories: newCategories,
      contacts: newContacts,
    };

    if (editingSupplierId) {
      const updated: Supplier = { id: editingSupplierId, ...payload };
      setSuppliers(prev => prev.map(s => s.id === editingSupplierId ? updated : s));
      await updateInternalsSupplier({ data: { id: editingSupplierId, ...payload } });
    } else {
      const tempId = `S-${Date.now()}`;
      const newSupplier: Supplier = { id: tempId, ...payload };
      setSuppliers(prev => [...prev, newSupplier]);
      const res = await addInternalsSupplier({ data: payload });
      setSuppliers(prev => prev.map(s => s.id === tempId ? { ...s, id: res.id } : s));
    }
    setDialogOpen(false);
  };

  const isFormValid =
    newName.trim().length >= 2 &&
    newCategories.length > 0 &&
    (newContacts.length === 0 ||
      newContacts.every(
        c =>
          c.country.trim() !== "" &&
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())
      ));

  return (
    <PageShell
      title="Suppliers — Internals"
      subtitle="Centralized database of internals suppliers and their qualified components/categories."
    >
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, country, category, or contact..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="pl-9 h-10 shadow-sm text-xs"
          />
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <Button
            onClick={() => handleOpenDialog()}
            className="bg-primary text-primary-foreground gap-2 h-10 px-4 shadow-sm font-medium whitespace-nowrap text-xs"
          >
            <Plus className="w-4 h-4" /> Register Supplier
          </Button>

          <DialogContent className="sm:max-w-[650px] max-h-[90vh] overflow-y-auto">
            <DialogHeader className="mb-2">
              <DialogTitle className="text-xl">
                {editingSupplierId ? "Edit Internals Supplier" : "Register New Supplier"}
              </DialogTitle>
              <DialogDescription className="text-muted-foreground text-xs">
                Register supplier profile, origin country, default Incoterm, and supplied component categories.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {/* Name & Origin Country */}
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label className="text-[12px] font-semibold">
                    Supplier Name <span className="text-danger">*</span>
                  </Label>
                  <Input
                    maxLength={100}
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    className="h-9 text-xs"
                    placeholder="E.g. Prysmian, Lynxeo, Zerbst..."
                  />
                </div>

                <div className="grid gap-1.5">
                  <Label className="text-[12px] font-semibold">Headquarters / Manufacturing Country</Label>
                  <Select value={newCountry} onValueChange={setNewCountry}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Select country" />
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
                      {Object.entries(COUNTRY_NAMES)
                        .sort((a, b) => a[1].localeCompare(b[1]))
                        .map(([code, name]) => (
                          <SelectItem key={code} value={code} className="text-xs">
                            {name} ({code})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Incoterm & Status */}
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label className="text-[12px] font-semibold">Default Incoterm</Label>
                  <Select value={newIncoterm} onValueChange={setNewIncoterm}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EXW" className="text-xs">EXW — Ex Works (Factory)</SelectItem>
                      <SelectItem value="FCA" className="text-xs">FCA — Free Carrier</SelectItem>
                      <SelectItem value="DAP" className="text-xs">DAP — Delivered at Place</SelectItem>
                      <SelectItem value="DDP" className="text-xs">DDP — Delivered Duty Paid</SelectItem>
                      <SelectItem value="CIF" className="text-xs">CIF — Cost, Insurance & Freight</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-1.5">
                  <Label className="text-[12px] font-semibold">Qualification Status</Label>
                  <Select value={newStatus} onValueChange={setNewStatus}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active" className="text-xs">Active / Qualified</SelectItem>
                      <SelectItem value="qualified" className="text-xs">Under Qualification / Audit</SelectItem>
                      <SelectItem value="inactive" className="text-xs">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* INTERNALS CATEGORIES (PILLS SELECTOR) */}
              <div className="grid gap-2 p-3 bg-muted/30 rounded-lg border border-border">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <Label className="text-[12px] font-semibold flex items-center gap-1.5 text-foreground">
                    <Layers className="w-3.5 h-3.5 text-primary" />
                    Supplied Internals Categories <span className="text-danger">*</span>
                  </Label>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      {newCategories.length} selected
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowNewCategoryForm((prev) => !prev)}
                      className="h-6 px-2 text-[11px] font-semibold border-primary/40 text-primary hover:bg-primary/10"
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      New Category
                    </Button>
                  </div>
                </div>

                {showNewCategoryForm && (
                  <div className="rounded-md border border-primary/30 bg-background p-2.5 space-y-2">
                    <div className="text-[11px] font-semibold text-foreground">
                      Register New Internal Category
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_175px_auto] gap-2 items-center">
                      <Input
                        value={customCatName}
                        onChange={(e) => setCustomCatName(e.target.value)}
                        placeholder="e.g. Busbar System, Grounding Kit..."
                        className="h-8 text-xs"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void (async () => {
                              const trimmed = customCatName.trim();
                              if (trimmed.length < 2 || isCreatingCategory) return;
                              setIsCreatingCategory(true);
                              try {
                                const created = await createInternalsCategory({
                                  data: {
                                    name: trimmed,
                                    destination: customCatDestination,
                                    groupName: "Custom Internals",
                                    defaultUnit: "Set",
                                  },
                                });
                                setAvailableCategories((prev) => [...prev, created]);
                                setNewCategories((prev) =>
                                  prev.includes(created.name) ? prev : [...prev, created.name]
                                );
                                setCustomCatName("");
                                setShowNewCategoryForm(false);
                                toast.success(`New internal category "${created.name}" registered.`);
                              } catch (err: unknown) {
                                toast.error(err instanceof Error ? err.message : "Could not register category.");
                              } finally {
                                setIsCreatingCategory(false);
                              }
                            })();
                          }
                        }}
                      />
                      <Select
                        value={customCatDestination}
                        onValueChange={(v) => setCustomCatDestination(v as InternalsLogisticsDestination)}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Tower Manufacturer" className="text-xs">
                            Tower Manufacturer
                          </SelectItem>
                          <SelectItem value="Direct to Site" className="text-xs">
                            Direct to Site
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isCreatingCategory || customCatName.trim().length < 2}
                          onClick={async () => {
                            const trimmed = customCatName.trim();
                            if (trimmed.length < 2) return;
                            setIsCreatingCategory(true);
                            try {
                              const created = await createInternalsCategory({
                                data: {
                                  name: trimmed,
                                  destination: customCatDestination,
                                  groupName: "Custom Internals",
                                  defaultUnit: "Set",
                                },
                              });
                              setAvailableCategories((prev) => [...prev, created]);
                              setNewCategories((prev) =>
                                prev.includes(created.name) ? prev : [...prev, created.name]
                              );
                              setCustomCatName("");
                              setShowNewCategoryForm(false);
                              toast.success(`New internal category "${created.name}" registered.`);
                            } catch (err: unknown) {
                              toast.error(err instanceof Error ? err.message : "Could not register category.");
                            } finally {
                              setIsCreatingCategory(false);
                            }
                          }}
                          className="h-8 px-3 text-xs font-semibold"
                        >
                          {isCreatingCategory ? "Saving..." : "Save"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setShowNewCategoryForm(false);
                            setCustomCatName("");
                          }}
                          className="h-8 px-2 text-xs text-muted-foreground"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {availableCategories.map((comp) => {
                    const cat = comp.name;
                    const isSelected = newCategories.includes(cat);
                    return (
                      <Badge
                        key={comp.id}
                        variant={isSelected ? "default" : "outline"}
                        className={cn(
                          "cursor-pointer text-[11px] py-1 px-2.5 transition-all select-none",
                          isSelected
                            ? "bg-primary text-primary-foreground font-semibold shadow-xs hover:bg-primary/90"
                            : "text-muted-foreground hover:bg-muted"
                        )}
                        onClick={() => {
                          if (isSelected) {
                            if (newCategories.length > 1) {
                              setNewCategories(newCategories.filter((c) => c !== cat));
                            }
                          } else {
                            setNewCategories([...newCategories, cat]);
                          }
                        }}
                      >
                        {isSelected && <Check className="w-3 h-3 mr-1 inline" />}
                        {cat}
                      </Badge>
                    );
                  })}
                </div>
                <p className="text-[11px] text-muted-foreground italic">
                  * This supplier will only appear in Price Lists for selected categories.
                </p>
              </div>

              {/* Contacts Section */}
              <div className="grid gap-3 p-3 bg-muted/20 rounded-md border border-border">
                <div className="flex items-center justify-between mb-0.5">
                  <Label className="text-[12px] font-semibold">Supplier Contacts</Label>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setNewContacts([
                        ...newContacts,
                        { country: newCountry || "DE", phone: "", email: "", role: "", name: "" },
                      ]);
                    }}
                    className="h-7 text-[11px] px-2"
                  >
                    <Plus className="w-3 h-3 mr-1" /> Add Contact
                  </Button>
                </div>

                {newContacts.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground text-center py-3 italic">
                    No commercial contacts assigned yet.
                  </p>
                ) : (
                  newContacts.map((contact, idx) => (
                    <div key={idx} className="relative group p-2.5 rounded-lg border bg-background flex flex-col gap-2">
                      <button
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

                      <div className="grid grid-cols-3 gap-2 pr-6">
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase text-muted-foreground">Name</Label>
                          <Input
                            placeholder="Full Name"
                            value={contact.name || ""}
                            onChange={e => {
                              const updated = [...newContacts];
                              updated[idx].name = e.target.value;
                              setNewContacts(updated);
                            }}
                            className="h-7 text-[11px]"
                          />
                        </div>
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase text-muted-foreground">Role / Title</Label>
                          <Input
                            placeholder="E.g. KAM, Sales Lead"
                            value={contact.role || ""}
                            onChange={e => {
                              const updated = [...newContacts];
                              updated[idx].role = e.target.value;
                              setNewContacts(updated);
                            }}
                            className="h-7 text-[11px]"
                          />
                        </div>
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase text-muted-foreground">Country</Label>
                          <select
                            value={contact.country}
                            onChange={e => {
                              const updated = [...newContacts];
                              updated[idx].country = e.target.value;
                              setNewContacts(updated);
                            }}
                            className="h-7 text-[11px] rounded-md border border-input bg-background px-2"
                          >
                            {Object.entries(COUNTRY_NAMES).map(([code, name]) => (
                              <option key={code} value={code}>{name}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pr-6">
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase text-muted-foreground">Email</Label>
                          <Input
                            placeholder="contact@supplier.com"
                            value={contact.email}
                            onChange={e => {
                              const updated = [...newContacts];
                              updated[idx].email = e.target.value;
                              setNewContacts(updated);
                            }}
                            className="h-7 text-[11px]"
                          />
                        </div>
                        <div className="grid gap-1">
                          <Label className="text-[10px] uppercase text-muted-foreground">Phone</Label>
                          <Input
                            placeholder="+34 600 000 000"
                            value={contact.phone}
                            onChange={e => {
                              const updated = [...newContacts];
                              updated[idx].phone = e.target.value;
                              setNewContacts(updated);
                            }}
                            className="h-7 text-[11px]"
                          />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Notes */}
              <div className="grid gap-1.5">
                <Label className="text-[12px] font-semibold">Notes & Observations</Label>
                <Textarea
                  value={newNotes}
                  onChange={e => setNewNotes(e.target.value)}
                  className="min-h-[70px] resize-none text-[12px]"
                  placeholder="Information about facilities, framework agreements, or special terms..."
                />
              </div>
            </div>

            <DialogFooter className="mt-4 border-t pt-3">
              <Button variant="outline" size="sm" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleSave} disabled={!isFormValid}>
                Save Supplier
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Main Table Content */}
      <Card className="overflow-hidden border-border shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] text-left">
            <thead className="bg-muted/40">
              <tr className="border-b border-border">
                <th className="px-5 py-3.5 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    Supplier
                    <TableFacetedFilter
                      title="Filter Supplier"
                      options={uniqueNames}
                      selectedValues={filterName}
                      onSelectedChange={setFilterName}
                    />
                  </div>
                </th>
                <th className="px-5 py-3.5 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    Assigned Categories
                    <TableFacetedFilter
                      title="Filter Category"
                      options={uniqueCategories}
                      selectedValues={filterCategory}
                      onSelectedChange={setFilterCategory}
                    />
                  </div>
                </th>
                <th className="px-5 py-3.5 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    HQ / Country
                    <TableFacetedFilter
                      title="Filter Country"
                      options={uniqueCountries}
                      selectedValues={filterCountry}
                      onSelectedChange={setFilterCountry}
                    />
                  </div>
                </th>
                <th className="px-5 py-3.5 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    Incoterm
                    <TableFacetedFilter
                      title="Filter Incoterm"
                      options={uniqueIncoterms}
                      selectedValues={filterIncoterm}
                      onSelectedChange={setFilterIncoterm}
                    />
                  </div>
                </th>
                <th className="px-5 py-3.5 font-semibold text-muted-foreground whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    Status
                    <TableFacetedFilter
                      title="Filter Status"
                      options={uniqueStatuses}
                      selectedValues={filterStatus}
                      onSelectedChange={setFilterStatus}
                    />
                  </div>
                </th>
                <th className="px-5 py-3.5 font-semibold text-muted-foreground whitespace-nowrap">
                  Contacts
                </th>
                <th className="px-5 py-3.5 font-semibold text-muted-foreground">
                  Notes
                </th>
                <th className="px-5 py-3.5 font-semibold text-muted-foreground text-right w-16"></th>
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
                    {/* Name */}
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-bold text-[13px] text-foreground flex items-center gap-1.5">
                            {supplier.name}
                            {supplier.activeContracts !== undefined && supplier.activeContracts > 0 && (
                              <Badge variant="secondary" className="text-[10px] px-1 py-0 h-4 bg-blue-500/15 text-blue-700">
                                {supplier.activeContracts} contract(s)
                              </Badge>
                            )}
                          </div>
                          <span className="text-[11px] text-muted-foreground">{supplier.id}</span>
                        </div>
                      </div>
                    </td>

                    {/* Categories */}
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1 max-w-[260px]">
                        {supplier.categories && supplier.categories.length > 0 ? (
                          supplier.categories.map((cat) => (
                            <Badge
                              key={cat}
                              variant="outline"
                              className={cn(
                                "text-[10px] font-medium px-1.5 py-0 h-5",
                                cat === "LV-Cables" && "border-amber-400/40 text-amber-700 bg-amber-50/50 dark:bg-amber-950/20",
                                cat === "MV-Cables" && "border-blue-400/40 text-blue-700 bg-blue-50/50 dark:bg-blue-950/20",
                                cat === "Tower Bolts" && "border-emerald-400/40 text-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/20",
                                cat === "Busbars" && "border-purple-400/40 text-purple-700 bg-purple-50/50 dark:bg-purple-950/20"
                              )}
                            >
                              {cat}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-muted-foreground text-[11px] italic">No categories</span>
                        )}
                      </div>
                    </td>

                    {/* Country */}
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
                        <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span>{COUNTRY_NAMES[supplier.country || ""] || supplier.country || "—"}</span>
                      </div>
                    </td>

                    {/* Incoterm */}
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Badge variant="secondary" className="text-[10px] font-bold font-mono">
                        {supplier.incoterm || "EXW"}
                      </Badge>
                    </td>

                    {/* Status */}
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] font-medium",
                          supplier.status === "active" && "border-emerald-500/30 text-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20",
                          supplier.status === "qualified" && "border-blue-500/30 text-blue-600 bg-blue-50/50 dark:bg-blue-950/20",
                          supplier.status === "inactive" && "border-gray-500/30 text-gray-500"
                        )}
                      >
                        {supplier.status === "active" ? "Active" : supplier.status === "qualified" ? "Qualified" : "Inactive"}
                      </Badge>
                    </td>

                    {/* Contacts */}
                    <td className="px-5 py-3.5">
                      <div className="flex flex-col gap-1 text-[11px] text-muted-foreground max-w-[200px]">
                        {supplier.contacts && supplier.contacts.length > 0 ? (
                          supplier.contacts.slice(0, 2).map((c, i) => (
                            <div key={i} className="truncate">
                              <span className="font-semibold text-foreground">{c.name || c.role || "Contact"}</span>
                              {c.email && <span className="ml-1 opacity-70">({c.email})</span>}
                            </div>
                          ))
                        ) : (
                          <span className="italic opacity-50">—</span>
                        )}
                        {supplier.contacts && supplier.contacts.length > 2 && (
                          <span className="text-[10px] text-primary">+{supplier.contacts.length - 2} more...</span>
                        )}
                      </div>
                    </td>

                    {/* Notes */}
                    <td className="px-5 py-3.5 text-muted-foreground max-w-[220px] truncate" title={supplier.notes}>
                      <span className="text-[11px]">{supplier.notes || "—"}</span>
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-3.5 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSupplierToDelete(supplier);
                        }}
                        className="text-muted-foreground hover:text-danger hover:bg-danger/10 h-8 w-8"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-muted-foreground">
                    <Building2 className="w-10 h-10 mx-auto mb-2 opacity-20" />
                    <p className="text-sm font-medium">No suppliers found</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Try adjusting filters or register a new supplier.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Delete Confirmation */}
      <AlertDialog open={!!supplierToDelete} onOpenChange={(open) => !open && setSupplierToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete supplier?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              You are about to delete <strong>{supplierToDelete?.name}</strong>. This action cannot be undone and will remove the supplier from the internals catalog.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-danger hover:bg-danger/90 text-white">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}
