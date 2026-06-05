import { useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, Plus, Building2, MapPin, Phone, Mail, FileText, Check, ChevronsUpDown } from "lucide-react";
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
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { MOCK_SUPPLIERS, type Supplier } from "@/lib/mock-data/suppliers-data";
import { COUNTRY_NAMES } from "@/lib/mock-data/steel-data";

export const Route = createFileRoute("/steel/suppliers")({
  component: SuppliersPage,
});

function SuppliersPage() {
  const { t } = useI18n();
  const [searchTerm, setSearchTerm] = useState("");
  const [suppliers, setSuppliers] = useState<Supplier[]>(MOCK_SUPPLIERS);

  // Filtered suppliers
  const filteredSuppliers = useMemo(() => {
    return suppliers.filter(s => {
      const q = searchTerm.toLowerCase();
      const cName = COUNTRY_NAMES[s.country] || s.country;
      return (
        s.name.toLowerCase().includes(q) ||
        cName.toLowerCase().includes(q) ||
        s.notes.toLowerCase().includes(q)
      );
    });
  }, [suppliers, searchTerm]);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCountry, setNewCountry] = useState("");
  const [countryOpen, setCountryOpen] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newNotes, setNewNotes] = useState("");

  const handleSave = () => {
    if (!newName || !newCountry) return;
    const newSupplier: Supplier = {
      id: `S-${Date.now()}`,
      name: newName,
      country: newCountry,
      phone: newPhone,
      email: newEmail,
      notes: newNotes,
    };
    setSuppliers([...suppliers, newSupplier]);
    setDialogOpen(false);
    setNewName("");
    setNewCountry("");
    setNewPhone("");
    setNewEmail("");
    setNewNotes("");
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
          <DialogTrigger asChild>
            <Button className="bg-primary text-primary-foreground gap-2 h-10 px-4 shadow-sm font-medium whitespace-nowrap">
              <Plus className="w-4 h-4" /> {t("suppliers.new")}
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[600px]">
            <DialogHeader className="mb-4">
              <DialogTitle className="text-xl">{t("suppliers.dialog.title")}</DialogTitle>
              <DialogDescription className="text-muted-foreground">{t("suppliers.dialog.desc")}</DialogDescription>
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
                        className="w-full justify-between h-9 text-[13px] font-normal"
                      >
                        {newCountry ? COUNTRY_NAMES[newCountry] : "Seleccionar país..."}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[280px] p-0">
                      <Command>
                        <CommandInput placeholder="Buscar país..." />
                        <CommandList>
                          <CommandEmpty>No se encontró.</CommandEmpty>
                          <CommandGroup>
                            {Object.entries(COUNTRY_NAMES).sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) => (
                              <CommandItem
                                key={code}
                                value={name}
                                onSelect={() => {
                                  setNewCountry(code === newCountry ? "" : code);
                                  setCountryOpen(false);
                                }}
                              >
                                <Check className={cn("mr-2 h-4 w-4", newCountry === code ? "opacity-100" : "opacity-0")} />
                                {name}
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">{t("suppliers.table.phone")}</Label>
                  <Input maxLength={30} value={newPhone} onChange={e => setNewPhone(e.target.value)} className="h-9" placeholder="+34 600 000 000" />
                </div>
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">{t("suppliers.table.email")}</Label>
                  <Input maxLength={100} value={newEmail} onChange={e => setNewEmail(e.target.value)} className="h-9" placeholder="contacto@empresa.com" />
                </div>
              </div>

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
              <Button onClick={handleSave} disabled={!newName || !newCountry}>{t("suppliers.dialog.save")}</Button>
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
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">{t("suppliers.table.name")}</th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">{t("suppliers.table.country")}</th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">{t("suppliers.table.phone")}</th>
                <th className="px-6 py-4 font-semibold text-muted-foreground whitespace-nowrap">{t("suppliers.table.email")}</th>
                <th className="px-6 py-4 font-semibold text-muted-foreground">{t("suppliers.table.notes")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredSuppliers.length > 0 ? (
                filteredSuppliers.map((supplier) => (
                  <tr key={supplier.id} className="hover:bg-muted/20 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <span className="font-semibold text-[14px] text-foreground">{supplier.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <MapPin className="w-4 h-4" />
                        <span className="font-medium">{COUNTRY_NAMES[supplier.country] || supplier.country}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Phone className="w-4 h-4" />
                        <span>{supplier.phone || "—"}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Mail className="w-4 h-4" />
                        <span>{supplier.email || "—"}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground max-w-[300px] truncate" title={supplier.notes}>
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 shrink-0" />
                        <span className="truncate">{supplier.notes || "—"}</span>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                    <Building2 className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p>{t("suppliers.empty")}</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </PageShell>
  );
}
