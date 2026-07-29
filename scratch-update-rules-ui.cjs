const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/rules.tsx', 'utf8');

// 1. imports
content = content.replace(
  'import { getSteelContracts } from "@/functions/steel-contracts";',
  'import { getSteelContracts, getAllocationRules, saveAllocationRules } from "@/functions/steel-contracts";'
);
content = content.replace(
  'import { Earth, Factory, X, ChevronLeft, ChevronRight, Globe2, MapPin } from "lucide-react";',
  'import { Earth, Factory, X, ChevronLeft, ChevronRight, Globe2, MapPin, Save, Loader2 } from "lucide-react";'
);

// 2. loader
content = content.replace(
  `    const [manufacturers, contracts] = await Promise.all([
      getTowerManufacturers(),
      getSteelContracts()
    ]);
    return { manufacturers, contracts };`,
  `    const [manufacturers, contracts, dbRules] = await Promise.all([
      getTowerManufacturers(),
      getSteelContracts(),
      getAllocationRules()
    ]);
    return { manufacturers, contracts, dbRules };`
);

// 3. state init
content = content.replace(
  `  const { manufacturers, contracts } = Route.useLoaderData();

  const [rules, setRules] = useState<AllocationRule[]>(() => {
    return manufacturers.map(m => {
      return { id: \`AR-\${m.id}\`, towerManufacturerId: m.id, prioritizedContractIds: [] };
    });
  });`,
  `  const { manufacturers, contracts, dbRules } = Route.useLoaderData();

  const [rules, setRules] = useState<AllocationRule[]>(() => {
    return manufacturers.map(m => {
      // Find rules for this manufacturer in DB and sort by priority
      const mRules = dbRules
        .filter(r => r.towerManufacturerId === m.id)
        .sort((a, b) => a.priority - b.priority);
      
      const prioritizedContractIds = mRules.map(r => r.contractId);
      
      return { id: \`AR-\${m.id}\`, towerManufacturerId: m.id, prioritizedContractIds };
    });
  });
  
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  const handleSave = async () => {
    try {
      setIsSaving(true);
      const rulesToSave = rules.flatMap(r => 
        r.prioritizedContractIds.map((cId, i) => ({
          towerManufacturerId: r.towerManufacturerId,
          contractId: cId,
          priority: i + 1
        }))
      );
      
      await saveAllocationRules({ data: rulesToSave });
      setHasChanges(false);
      toast.success(t("common.saved" as never) || "Saved successfully");
    } catch (e) {
      toast.error(t("common.error" as never) || "Error saving");
    } finally {
      setIsSaving(false);
    }
  };`
);

// Add setHasChanges to all modifiers
content = content.replace(
  `  const handleAddContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => 
      r.id === ruleId 
        ? { ...r, prioritizedContractIds: [...r.prioritizedContractIds, contractId] } 
        : r
    ));
  };`,
  `  const handleAddContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => 
      r.id === ruleId 
        ? { ...r, prioritizedContractIds: [...r.prioritizedContractIds, contractId] } 
        : r
    ));
    setHasChanges(true);
  };`
);

content = content.replace(
  `  const handleRemoveContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => 
      r.id === ruleId 
        ? { ...r, prioritizedContractIds: r.prioritizedContractIds.filter(id => id !== contractId) } 
        : r
    ));
  };`,
  `  const handleRemoveContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => 
      r.id === ruleId 
        ? { ...r, prioritizedContractIds: r.prioritizedContractIds.filter(id => id !== contractId) } 
        : r
    ));
    setHasChanges(true);
  };`
);

content = content.replace(
  `      return { ...r, prioritizedContractIds: newIds };
    }));
  };`,
  `      return { ...r, prioritizedContractIds: newIds };
    }));
    setHasChanges(true);
  };`
);

// 4. Button UI
content = content.replace(
  `          <h3 className="text-[16px] font-semibold text-foreground mb-2 flex items-center gap-2">
            <Earth className="h-5 w-5 text-primary" />
            {t("steel.rules.title" as never)}
          </h3>`,
  `          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[16px] font-semibold text-foreground flex items-center gap-2">
              <Earth className="h-5 w-5 text-primary" />
              {t("steel.rules.title" as never)}
            </h3>
            {hasChanges && (
              <Button onClick={handleSave} disabled={isSaving} className="bg-primary hover:bg-primary/90 text-white shadow-md animate-in fade-in zoom-in duration-300">
                {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                {t("common.save" as never) || "Save Changes"}
              </Button>
            )}
          </div>`
);

fs.writeFileSync('src/routes/steel/rules.tsx', content);
