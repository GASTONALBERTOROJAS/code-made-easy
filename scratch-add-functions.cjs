const fs = require('fs');

let content = fs.readFileSync('src/functions/steel-contracts.ts', 'utf8');

// 1. Add import
content = content.replace(
  'dbSteelContractHistory\n} from "@/db/migrations/schema";',
  'dbSteelContractHistory,\n  dbSteelAllocationRules\n} from "@/db/migrations/schema";'
);

// 2. Add functions
const functionsToAdd = `
export const getAllocationRules = createServerFn({ method: "GET" }).handler(async () => {
  const rules = await db.select().from(dbSteelAllocationRules);
  return rules;
});

export const saveAllocationRules = createServerFn({ method: "POST" })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    // Delete all existing rules
    await db.delete(dbSteelAllocationRules);
    
    // Insert new rules
    if (data && data.length > 0) {
      const toInsert = data.map((r: any) => ({
        id: r.id || crypto.randomUUID(),
        towerManufacturerId: r.towerManufacturerId,
        contractId: r.contractId,
        priority: Number(r.priority)
      }));
      await db.insert(dbSteelAllocationRules).values(toInsert);
    }
    
    return { success: true };
});
`;

if (!content.includes('getAllocationRules')) {
  // append before export const getSteelDemandProjects
  content = content.replace(
    'export const getSteelDemandProjects = createServerFn({ method: "GET" }).handler(async () => {',
    `${functionsToAdd}\n\nexport const getSteelDemandProjects = createServerFn({ method: "GET" }).handler(async () => {`
  );
  fs.writeFileSync('src/functions/steel-contracts.ts', content);
}
