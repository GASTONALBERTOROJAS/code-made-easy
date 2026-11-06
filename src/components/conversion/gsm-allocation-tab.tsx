import { useState, useMemo } from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  User,
  Plus,
  X,
  Save,
  Loader2,
  Search,
  Check,
  Globe,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { updateConversionGsmRules, COUNTRY_REGIONS, normalizeCountryName } from "@/functions/conversion-rules";
import { REAL_USERS, type UserProfile } from "@/lib/role";

export interface GsmRuleRecord {
  id: string;
  gsmId: string;
  gsmName: string;
  country: string;
  region?: string | null;
}

export interface CountryStatRecord {
  country: string | null;
  projectCount: number;
  wtgCount: number;
}

interface GsmAllocationTabProps {
  initialGsmRules: GsmRuleRecord[];
  destinationCountries: string[];
  countryStats: CountryStatRecord[];
}

export function GsmAllocationTab({
  initialGsmRules,
  destinationCountries,
  countryStats,
}: GsmAllocationTabProps) {
  // Conversion team members (5 GSMs)
  const gsmMembers: UserProfile[] = useMemo(() => {
    return REAL_USERS.filter((u) => u.roleId === "conversion");
  }, []);

  // Country -> Stats map
  const statsMap = useMemo(() => {
    const map = new Map<string, { projects: number; wtgs: number }>();
    for (const s of countryStats) {
      if (s.country) {
        const norm = normalizeCountryName(s.country).toLowerCase();
        const existing = map.get(norm);
        if (existing) {
          existing.projects += s.projectCount || 0;
          existing.wtgs += s.wtgCount || 0;
        } else {
          map.set(norm, {
            projects: s.projectCount || 0,
            wtgs: s.wtgCount || 0,
          });
        }
      }
    }
    return map;
  }, [countryStats]);

  // Clean, sorted list of all unique countries in Master Schedule
  const allCountries = useMemo(() => {
    const set = new Set<string>();
    destinationCountries.forEach((c) => {
      const norm = normalizeCountryName(c);
      if (norm) set.add(norm);
    });
    countryStats.forEach((s) => {
      const norm = normalizeCountryName(s.country);
      if (norm) set.add(norm);
    });
    Object.keys(COUNTRY_REGIONS).forEach((c) => {
      const norm = normalizeCountryName(c);
      if (norm) set.add(norm);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [destinationCountries, countryStats]);

  // State: Record of gsmId -> array of country names
  const [allocations, setAllocations] = useState<Record<string, string[]>>(() => {
    const initial: Record<string, string[]> = {};
    for (const gsm of gsmMembers) {
      initial[gsm.id] = [];
    }
    for (const rule of initialGsmRules) {
      if (initial[rule.gsmId]) {
        const normCountry = normalizeCountryName(rule.country);
        if (normCountry && !initial[rule.gsmId].includes(normCountry)) {
          initial[rule.gsmId].push(normCountry);
        }
      }
    }
    // Sort assigned countries for each GSM
    for (const gsmId of Object.keys(initial)) {
      initial[gsmId].sort((a, b) => a.localeCompare(b));
    }
    return initial;
  });

  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Modal state for adding countries / regions to a specific GSM
  const [selectedGsmForModal, setSelectedGsmForModal] = useState<UserProfile | null>(null);
  const [modalSearchQuery, setModalSearchQuery] = useState("");
  const [tempSelectedCountries, setTempSelectedCountries] = useState<string[]>([]);

  // Mapping of which country is currently assigned to which GSM (excluding the currently edited GSM)
  const countryToAssignedGsm = useMemo(() => {
    const map = new Map<string, { gsmId: string; gsmName: string }>();
    for (const [gsmId, countries] of Object.entries(allocations)) {
      const gsm = gsmMembers.find((m) => m.id === gsmId);
      const name = gsm ? gsm.name : gsmId;
      for (const country of countries) {
        map.set(country.toLowerCase(), { gsmId, gsmName: name });
      }
    }
    return map;
  }, [allocations, gsmMembers]);

  // Group all countries by Region
  const countriesByRegion = useMemo(() => {
    const grouped: Record<string, string[]> = {
      "European Union": [],
      "Non-EU Europe": [],
      "North America": [],
      LATAM: [],
      "Asia & APAC": [],
      MEA: [],
    };

    for (const country of allCountries) {
      const region = COUNTRY_REGIONS[country];
      if (region && grouped[region]) {
        grouped[region].push(country);
      } else if (region) {
        if (!grouped[region]) grouped[region] = [];
        grouped[region].push(country);
      } else {
        if (!grouped["Other"]) grouped["Other"] = [];
        grouped["Other"].push(country);
      }
    }

    // Sort each region's countries
    for (const region of Object.keys(grouped)) {
      grouped[region].sort((a, b) => a.localeCompare(b));
    }

    return grouped;
  }, [allCountries]);

  // Remove a single country from a GSM
  const handleRemoveCountry = (gsmId: string, countryToRemove: string) => {
    setAllocations((prev) => ({
      ...prev,
      [gsmId]: (prev[gsmId] || []).filter((c) => c !== countryToRemove),
    }));
    setHasChanges(true);
  };

  // Open modal for a specific GSM
  const handleOpenModal = (gsm: UserProfile) => {
    setSelectedGsmForModal(gsm);
    setTempSelectedCountries([...(allocations[gsm.id] || [])]);
    setModalSearchQuery("");
  };

  // Toggle single country in modal
  const handleToggleCountry = (country: string) => {
    setTempSelectedCountries((prev) => {
      if (prev.includes(country)) {
        return prev.filter((c) => c !== country);
      } else {
        return [...prev, country];
      }
    });
  };

  // Select all countries in a region
  const handleSelectAllInRegion = (regionCountries: string[]) => {
    setTempSelectedCountries((prev) => {
      const set = new Set(prev);
      regionCountries.forEach((c) => set.add(c));
      return Array.from(set);
    });
  };

  // Deselect all countries in a region
  const handleDeselectAllInRegion = (regionCountries: string[]) => {
    setTempSelectedCountries((prev) => {
      return prev.filter((c) => !regionCountries.includes(c));
    });
  };

  // Apply modal selection
  const handleApplyModalSelection = () => {
    if (!selectedGsmForModal) return;
    const targetGsmId = selectedGsmForModal.id;
    const newCountriesForGsm = [...tempSelectedCountries].sort((a, b) => a.localeCompare(b));

    setAllocations((prev) => {
      const next: Record<string, string[]> = {};
      // 1. Remove these newly selected countries from any other GSM
      for (const [gsmId, countries] of Object.entries(prev)) {
        if (gsmId === targetGsmId) {
          next[gsmId] = newCountriesForGsm;
        } else {
          next[gsmId] = countries.filter((c) => !newCountriesForGsm.includes(c));
        }
      }
      return next;
    });

    setHasChanges(true);
    setSelectedGsmForModal(null);
  };

  // Reset to initial state
  const handleReset = () => {
    const initial: Record<string, string[]> = {};
    for (const gsm of gsmMembers) {
      initial[gsm.id] = [];
    }
    for (const rule of initialGsmRules) {
      if (initial[rule.gsmId]) {
        const normCountry = normalizeCountryName(rule.country);
        if (normCountry && !initial[rule.gsmId].includes(normCountry)) {
          initial[rule.gsmId].push(normCountry);
        }
      }
    }
    for (const gsmId of Object.keys(initial)) {
      initial[gsmId].sort((a, b) => a.localeCompare(b));
    }
    setAllocations(initial);
    setHasChanges(false);
  };

  // Save rules to server
  const handleSave = async () => {
    try {
      setIsSaving(true);
      const rulesToSave: {
        gsmId: string;
        gsmName: string;
        country: string;
        region?: string;
      }[] = [];

      for (const gsm of gsmMembers) {
        const countries = allocations[gsm.id] || [];
        for (const country of countries) {
          rulesToSave.push({
            gsmId: gsm.id,
            gsmName: gsm.name,
            country,
            region: COUNTRY_REGIONS[country] || undefined,
          });
        }
      }

      await updateConversionGsmRules({ data: rulesToSave });
      setHasChanges(false);
      toast.success("GSM allocation rules saved successfully", {
        description: `Updated demand country assignments across ${rulesToSave.length} country rules.`,
      });
    } catch (err) {
      console.error("Error saving GSM rules:", err);
      toast.error("Failed to save GSM allocation rules");
    } finally {
      setIsSaving(false);
    }
  };

  // Total countries assigned across all GSMs
  const totalAssignedCountries = useMemo(() => {
    const set = new Set<string>();
    for (const countries of Object.values(allocations)) {
      countries.forEach((c) => set.add(c));
    }
    return set.size;
  }, [allocations]);

  // Unassigned countries list
  const unassignedCountries = useMemo(() => {
    const assignedSet = new Set<string>();
    for (const countries of Object.values(allocations)) {
      countries.forEach((c) => assignedSet.add(c.toLowerCase()));
    }
    return allCountries.filter((c) => !assignedSet.has(c.toLowerCase()));
  }, [allCountries, allocations]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Control Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl border border-border/60 bg-muted/20 backdrop-blur-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-base text-foreground flex items-center gap-2">
              <Globe className="h-4 w-4 text-primary" />
              Demand Country Allocation Rules
            </h3>
            <Badge variant="outline" className="text-xs font-medium">
              {totalAssignedCountries} of {allCountries.length} Countries Assigned
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Allocate a responsible Global Sourcing Manager (GSM) per project based on Demand Country.
            GSMs will appear in the Conversion Dashboard and can be overruled manually per project.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasChanges && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleReset}
              disabled={isSaving}
              className="h-8.5 text-xs text-muted-foreground hover:text-foreground gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}

          <Button
            size="sm"
            onClick={handleSave}
            disabled={!hasChanges || isSaving}
            className="h-8.5 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-xs"
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save Allocation Rules
          </Button>
        </div>
      </div>

      {/* Unassigned Warning Banner (if any) */}
      {unassignedCountries.length > 0 && (
        <div className="p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/5 text-xs flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
            <span className="font-medium">
              {unassignedCountries.length} countries without assigned GSM:
            </span>
            <span className="text-muted-foreground">
              {unassignedCountries.slice(0, 8).join(", ")}
              {unassignedCountries.length > 8 ? ` +${unassignedCountries.length - 8} more` : ""}
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Projects in these countries will remain unassigned until assigned.
          </span>
        </div>
      )}

      {/* The 5 GSM Cards (Option 1) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {gsmMembers.map((gsm) => {
          const assignedCountries = allocations[gsm.id] || [];

          // Compute total projects and WTGs for this GSM
          let totalProjects = 0;
          let totalWtgs = 0;
          for (const country of assignedCountries) {
            const stat = statsMap.get(country.toLowerCase());
            if (stat) {
              totalProjects += stat.projects;
              totalWtgs += stat.wtgs;
            }
          }

          return (
            <Card
              key={gsm.id}
              className="border border-border/60 bg-card/60 backdrop-blur-sm shadow-xs flex flex-col justify-between overflow-hidden"
            >
              <div>
                {/* Card Header */}
                <CardHeader className="pb-3 border-b border-border/40 bg-muted/10">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-sm text-primary">
                        {gsm.initials}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <CardTitle className="text-base font-semibold">{gsm.name}</CardTitle>
                          {gsm.isLead && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 bg-primary/5 text-primary border-primary/20"
                            >
                              Lead
                            </Badge>
                          )}
                        </div>
                        <CardDescription className="text-xs text-muted-foreground">
                          {gsm.roleTitle}
                        </CardDescription>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs font-semibold text-foreground">
                        {totalProjects} {totalProjects === 1 ? "Project" : "Projects"}
                      </div>
                    </div>
                  </div>
                </CardHeader>

                {/* Card Content: Assigned Countries */}
                <CardContent className="pt-4 pb-4">
                  <div className="mb-2.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Assigned Demand Countries ({assignedCountries.length})
                    </span>
                  </div>

                  {assignedCountries.length === 0 ? (
                    <div
                      onClick={() => handleOpenModal(gsm)}
                      className="border border-dashed border-border/70 rounded-lg p-5 text-center cursor-pointer hover:bg-muted/20 transition-colors"
                    >
                      <User className="h-6 w-6 mx-auto mb-1 text-muted-foreground/40" />
                      <p className="text-xs text-muted-foreground">
                        No countries assigned yet.
                      </p>
                      <p className="text-[11px] text-primary mt-1 font-medium">
                        + Click to assign countries or entire regions
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 min-h-[50px] max-h-[160px] overflow-y-auto pr-1">
                      {assignedCountries.map((country) => {
                        const stat = statsMap.get(country.toLowerCase());
                        const projCount = stat?.projects || 0;

                        return (
                          <Badge
                            key={country}
                            variant="secondary"
                            className="pl-2.5 pr-1.5 py-1 text-xs font-normal bg-background hover:bg-muted/50 border border-border/70 flex items-center gap-1.5 rounded-md shadow-2xs group"
                          >
                            <span className="font-medium text-foreground">{country}</span>
                            {projCount > 0 && (
                              <span className="text-[10px] text-muted-foreground font-mono">
                                ({projCount})
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveCountry(gsm.id, country)}
                              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded p-0.5 ml-0.5 transition-colors"
                              title={`Remove ${country}`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </div>

              {/* Card Footer Quick Button */}
              <div className="px-6 py-2.5 bg-muted/10 border-t border-border/30 flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {assignedCountries.length > 0
                    ? `Managing projects in ${assignedCountries.length} countries`
                    : "Unassigned"}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenModal(gsm)}
                  className="h-6.5 text-[11px] px-2"
                >
                  Edit Scope
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Regional Country Selection Modal */}
      <Dialog
        open={!!selectedGsmForModal}
        onOpenChange={(open) => !open && setSelectedGsmForModal(null)}
      >
        <DialogContent className="sm:max-w-[700px] max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="p-6 pb-4 border-b border-border/60">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-sm text-primary">
                {selectedGsmForModal?.initials}
              </div>
              <div>
                <DialogTitle className="text-lg">
                  Assign Countries to {selectedGsmForModal?.name}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Select individual countries or use one-click buttons to select entire regions.
                  Countries already assigned to another GSM will be reassigned to {selectedGsmForModal?.name}.
                </DialogDescription>
              </div>
            </div>

            {/* Modal Search Bar */}
            <div className="relative mt-4">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search countries by name..."
                className="pl-8 text-xs h-9 bg-background"
                value={modalSearchQuery}
                onChange={(e) => setModalSearchQuery(e.target.value)}
              />
            </div>
          </DialogHeader>

          {/* Modal Body: Regions & Countries */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {Object.entries(countriesByRegion).map(([region, countries]) => {
              // Filter countries based on modal search query
              const filtered = countries.filter((c) =>
                c.toLowerCase().includes(modalSearchQuery.toLowerCase())
              );

              if (filtered.length === 0) return null;

              const anyInRegionSelected = filtered.some((c) =>
                tempSelectedCountries.includes(c)
              );

              return (
                <div
                  key={region}
                  className="rounded-xl border border-border/60 p-4 bg-muted/10 space-y-3"
                >
                  {/* Region Header */}
                  <div className="flex items-center justify-between border-b border-border/40 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">{region}</span>
                      <Badge variant="outline" className="text-[10px] h-5 px-1.5 font-mono">
                        {filtered.length} {filtered.length === 1 ? "country" : "countries"}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2">
                      {anyInRegionSelected ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeselectAllInRegion(filtered)}
                          className="h-6.5 text-[11px] text-muted-foreground hover:text-destructive px-2"
                        >
                          Deselect all
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleSelectAllInRegion(filtered)}
                          className="h-6.5 text-[11px] text-primary border-primary/30 hover:bg-primary/10 px-2"
                        >
                          Select all
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Countries Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-1">
                    {filtered.map((country) => {
                      const isChecked = tempSelectedCountries.includes(country);
                      const currentAssignee = countryToAssignedGsm.get(country.toLowerCase());
                      const isAssignedToOther =
                        currentAssignee &&
                        currentAssignee.gsmId !== selectedGsmForModal?.id;
                      const stat = statsMap.get(country.toLowerCase());
                      const projCount = stat?.projects || 0;

                      return (
                        <label
                          key={country}
                          className={`flex items-start gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition-colors select-none ${
                            isChecked
                              ? "bg-primary/5 border-primary/40 text-foreground font-medium"
                              : "bg-background/80 border-border/50 hover:bg-muted/40 text-muted-foreground"
                          }`}
                        >
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => handleToggleCountry(country)}
                            className="mt-0.5"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate">{country}</span>
                              {projCount > 0 && (
                                <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                                  {projCount} p.
                                </span>
                              )}
                            </div>
                            {isAssignedToOther && !isChecked && (
                              <p className="text-[10px] text-amber-600 dark:text-amber-400 truncate mt-0.5">
                                Assigned to {currentAssignee.gsmName.split(" ")[0]}
                              </p>
                            )}
                            {isAssignedToOther && isChecked && (
                              <p className="text-[10px] text-primary truncate mt-0.5">
                                Reassigning from {currentAssignee.gsmName.split(" ")[0]}
                              </p>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Modal Footer */}
          <DialogFooter className="p-4 border-t border-border/60 bg-muted/20 flex items-center justify-between sm:justify-between">
            <div className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">
                {tempSelectedCountries.length}
              </span>{" "}
              countries selected for {selectedGsmForModal?.name}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedGsmForModal(null)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleApplyModalSelection}
                className="h-8 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
              >
                <Check className="h-3.5 w-3.5" />
                Apply Selection
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

