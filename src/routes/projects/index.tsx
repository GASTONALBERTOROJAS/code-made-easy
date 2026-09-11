import { createFileRoute, Link } from "@tanstack/react-router";
import { getGlobalProjects } from "@/functions/global-projects";
import { PageShell } from "@/components/page-shell";
import { FolderGit2, MapPin, Search, ArrowUpDown, ArrowUp, ArrowDown, Filter, Check, ChevronRight } from "lucide-react";
import { useState, useMemo } from "react";
import { COUNTRY_NAMES } from "@/lib/constants";
import { useI18n } from "@/lib/i18n";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/projects/")({
  loader: () => getGlobalProjects(),
  component: GlobalProjectsPage,
});

function GlobalProjectsPage() {
  const projects = Route.useLoaderData();
  const [search, setSearch] = useState("");
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);
  const [open, setOpen] = useState(false);
  const [marketTypeFilter, setMarketTypeFilter] = useState<"all" | "domestic" | "export">("all");
  const { t } = useI18n();

  const handleSort = (key: string) => {
    setSortConfig(prev => {
      if (prev?.key === key) {
        if (prev.direction === 'asc') return { key, direction: 'desc' };
        return null; // toggle off
      }
      return { key, direction: 'asc' };
    });
  };

  const filtered = useMemo(() => {
    let result = projects.filter((p: any) => {
      const matchesSearch = p.country.toLowerCase().includes(search.toLowerCase()) ||
                            p.id.toLowerCase().includes(search.toLowerCase()) || 
                            p.name.toLowerCase().includes(search.toLowerCase());
      
      const matchesSelected = selectedProjects.length === 0 || selectedProjects.includes(p.id);

      const matchesMarket = marketTypeFilter === "all" || p.marketType === marketTypeFilter;

      return matchesSearch && matchesSelected && matchesMarket;
    });

    if (sortConfig) {
      result = [...result].sort((a: any, b: any) => {
        let valA = a[sortConfig.key];
        let valB = b[sortConfig.key];
        
        if (valA === null || valA === undefined) valA = '';
        if (valB === null || valB === undefined) valB = '';

        if (typeof valA === 'string') valA = valA.toLowerCase();
        if (typeof valB === 'string') valB = valB.toLowerCase();
        
        if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
        if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return result;
  }, [projects, search, selectedProjects, sortConfig]);

  const SortableHeader = ({ label, sortKey, align = 'left', px = 'px-4' }: { label: string, sortKey: string, align?: 'left' | 'right', px?: string }) => {
    const isActive = sortConfig?.key === sortKey;
    return (
      <th 
        className={`${px} py-4 font-semibold cursor-pointer hover:bg-muted/50 transition-colors select-none group`}
        onClick={() => handleSort(sortKey)}
      >
        <div className={`flex items-center gap-1.5 ${align === 'right' ? 'justify-end' : ''}`}>
          {label}
          <div className={`flex flex-col ${isActive ? 'text-foreground' : 'text-muted-foreground/30 group-hover:text-muted-foreground'}`}>
            {isActive ? (
              sortConfig.direction === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />
            ) : (
              <ArrowUpDown className="h-3.5 w-3.5" />
            )}
          </div>
        </div>
      </th>
    );
  };

  return (
    <PageShell
      title={t("global.index.title" as any)}
      subtitle={t("global.index.desc" as any)}
    >
      <div className="flex flex-col h-full gap-6">
        {/* Toolbar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative w-[250px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder={t("global.index.search" as any)}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-9 pl-9 pr-4 rounded-md border border-input bg-background/50 focus:bg-background transition-colors text-sm"
              />
            </div>
            
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="h-9 border-dashed text-sm">
                  <Filter className="mr-2 h-4 w-4" />
                  {t("global.index.col.project" as any)}
                  {selectedProjects.length > 0 && (
                    <>
                      <Separator orientation="vertical" className="mx-2 h-4" />
                      <Badge variant="secondary" className="rounded-sm px-1 font-normal lg:hidden">
                        {selectedProjects.length}
                      </Badge>
                      <div className="hidden space-x-1 lg:flex">
                        {selectedProjects.length > 2 ? (
                          <Badge variant="secondary" className="rounded-sm px-1 font-normal">
                            {selectedProjects.length} sel.
                          </Badge>
                        ) : (
                          projects.filter((p: any) => selectedProjects.includes(p.id)).map((p: any) => (
                            <Badge variant="secondary" key={p.id} className="rounded-sm px-1 font-normal max-w-[120px] truncate block">
                              {p.name}
                            </Badge>
                          ))
                        )}
                      </div>
                    </>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[320px] p-0" align="start">
                <Command>
                  <CommandInput placeholder="Buscar proyecto..." />
                  <CommandList>
                    <CommandEmpty>No se encontraron resultados.</CommandEmpty>
                    <CommandGroup>
                      {projects.map((p: any) => {
                        const isSelected = selectedProjects.includes(p.id);
                        return (
                          <CommandItem
                            key={p.id}
                            value={p.name}
                            onSelect={() => {
                              setSelectedProjects(prev => 
                                isSelected ? prev.filter(id => id !== p.id) : [...prev, p.id]
                              )
                            }}
                          >
                            <div className={`mr-2 flex h-4 w-4 items-center justify-center rounded-sm border ${isSelected ? 'bg-primary border-primary text-primary-foreground' : 'border-input opacity-50 [&_svg]:invisible'}`}>
                              <Check className="h-3 w-3" />
                            </div>
                            <span className="truncate">{p.name}</span>
                            <span className="ml-auto text-xs text-muted-foreground font-mono">{p.id}</span>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            {selectedProjects.length > 0 && (
              <Button 
                variant="ghost" 
                onClick={() => setSelectedProjects([])}
                className="h-9 px-2 text-xs text-muted-foreground"
              >
                Limpiar filtros
              </Button>
            )}

            {/* Domestic / Export filter */}
            <div className="flex items-center gap-1 rounded-md border border-input bg-background/50 h-9 px-1">
              {(["all", "domestic", "export"] as const).map(opt => (
                <button
                  key={opt}
                  onClick={() => setMarketTypeFilter(opt)}
                  className={`h-7 px-3 rounded text-xs font-semibold transition-colors ${
                    marketTypeFilter === opt
                      ? opt === "domestic"
                        ? "bg-emerald-500 text-white shadow-sm"
                        : opt === "export"
                          ? "bg-blue-500 text-white shadow-sm"
                          : "bg-foreground text-background shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt === "all" ? "All" : opt === "domestic" ? "Domestic" : "Export"}
                </button>
              ))}
            </div>
          </div>
          <div className="text-sm text-muted-foreground font-medium">
            {filtered.length} {t("global.index.found" as any)}
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 bg-card rounded-lg border border-border shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 border-b border-border">
                <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <SortableHeader px="px-6" label={t("global.index.col.project" as any)} sortKey="name" />
                  <SortableHeader label={t("global.index.col.country" as any)} sortKey="country" />
                  <SortableHeader label="Classification" sortKey="domesticExportClassification" />
                  <SortableHeader label={t("global.index.col.tower" as any)} sortKey="fullTower" />
                  <SortableHeader align="right" label={t("global.index.col.wtg" as any)} sortKey="wtgTotal" />
                  <SortableHeader label={t("global.index.col.prov1" as any)} sortKey="supplier1Name" />
                  <SortableHeader label={t("global.index.col.cant1" as any)} sortKey="supplier1Count" />
                  <SortableHeader label={t("global.index.col.prov2" as any)} sortKey="supplier2Name" />
                  <SortableHeader label={t("global.index.col.cant2" as any)} sortKey="supplier2Count" />
                  <SortableHeader label={t("global.index.col.status" as any)} sortKey="status" />
                  <SortableHeader label={t("global.index.col.date" as any)} sortKey="orderIntakeDate" />
                  <th className="px-6 py-4 font-semibold text-right">{t("global.index.col.action" as any)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((p: any) => (
                  <tr key={p.id} className="hover:bg-muted/10 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-foreground">{p.name}</div>
                      <div className="text-[11px] font-mono text-muted-foreground mt-1 bg-muted/30 inline-block px-1.5 py-0.5 rounded">
                        {p.id}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <MapPin className="h-4 w-4" />
                        <span className="font-medium text-foreground">{COUNTRY_NAMES[p.country] || p.country}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      {p.domesticExportClassification && p.domesticExportClassification !== 'Unknown' ? (
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide border ${
                          p.marketType === 'domestic'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full inline-block ${
                            p.marketType === 'domestic' ? 'bg-emerald-500' : 'bg-blue-500'
                          }`} />
                          {p.domesticExportClassification}
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-4 max-w-[200px] truncate">
                      <span className="text-muted-foreground" title={p.fullTower}>
                        {p.towerModels?.length > 1 ? `${p.towerModels.length} ${t("global.projects.models" as any)}` : (p.fullTower || '-')}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right font-medium">
                      {p.wtgTotal > 0 ? `${p.wtgTotal}x` : '-'}
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-[12.5px] text-foreground font-semibold">
                        {p.supplier1Name === '-' ? t("global.index.unassigned" as any) : p.supplier1Name}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      {p.supplier1Count > 0 ? (
                        <div className="text-[11px] font-mono text-muted-foreground bg-muted/20 px-2 py-1 rounded inline-block">
                          {p.supplier1Count}x
                        </div>
                      ) : <span className="text-foreground font-bold">-</span>}
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-[12.5px] text-foreground font-semibold">
                        {p.supplier2Name === '-' ? t("global.index.unassigned" as any) : p.supplier2Name}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      {p.supplier2Count > 0 ? (
                        <div className="text-[11px] font-mono text-muted-foreground bg-muted/20 px-2 py-1 rounded inline-block">
                          {p.supplier2Count}x
                        </div>
                      ) : <span className="text-foreground font-bold">-</span>}
                    </td>
                    <td className="px-4 py-4">
                      <span className="px-2.5 py-1 text-xs font-medium bg-secondary text-secondary-foreground rounded-full capitalize">
                        {p.status || 'Desconocido'}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-muted-foreground">
                      {p.orderIntakeDate ? new Date(p.orderIntakeDate).toLocaleDateString() : '-'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link 
                        to="/projects/$id" 
                        params={{ id: p.id }}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold bg-primary/10 text-primary hover:bg-primary/20 px-3 py-1.5 rounded-full transition-colors"
                      >
                        {t("global.index.btn.view" as any)}
                        <ChevronRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
                
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={12} className="px-6 py-12 text-center text-muted-foreground">
                      No se encontraron proyectos.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
