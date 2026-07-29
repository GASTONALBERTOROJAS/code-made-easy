const fs = require('fs');

let content = fs.readFileSync('src/db/migrations/schema.ts', 'utf8');

const newTable = `
export const dbSteelAllocationRules = schema03Entrega.table("db_steel_allocation_rules", {
	id: text("id").primaryKey(), // UUID
	towerManufacturerId: text("tower_manufacturer_id"),
	contractId: text("contract_id").references(() => dbSteelContracts.id, { onDelete: "cascade" }),
	priority: bigint("priority", { mode: "number" }),
});
`;

if (!content.includes('db_steel_allocation_rules')) {
  content += newTable;
  fs.writeFileSync('src/db/migrations/schema.ts', content);
}
