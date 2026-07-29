const fs = require('fs');

let content = fs.readFileSync('src/functions/steel-contracts.ts', 'utf8');

// 1. Fetch rules at the start
content = content.replace(
  `  const projects = await getMasterScheduleProjects();
  const contracts = await getSteelContracts();

  // Assignment logic`,
  `  const projects = await getMasterScheduleProjects();
  const contracts = await getSteelContracts();
  const rules = await db.select().from(dbSteelAllocationRules);

  // Assignment logic`
);

// 2. Sort matchingContracts by priority
content = content.replace(
  `        const matchingContracts = contracts.filter(c => 
          c.status === "active" && 
          c.allowedManufacturers.some(m => m.manufacturerId.toLowerCase() === mName.toLowerCase())
        );

        for (const contract of matchingContracts) {`,
  `        const matchingContracts = contracts.filter(c => 
          c.status === "active" && 
          c.allowedManufacturers.some(m => m.manufacturerId.toLowerCase() === mName.toLowerCase())
        );

        const mRules = rules.filter(r => r.towerManufacturerId.toLowerCase() === mName.toLowerCase());
        
        matchingContracts.sort((a, b) => {
          const ruleA = mRules.find(r => r.contractId === a.id);
          const ruleB = mRules.find(r => r.contractId === b.id);
          const priorityA = ruleA ? ruleA.priority : 999;
          const priorityB = ruleB ? ruleB.priority : 999;
          return priorityA - priorityB;
        });

        for (const contract of matchingContracts) {`
);

fs.writeFileSync('src/functions/steel-contracts.ts', content);
