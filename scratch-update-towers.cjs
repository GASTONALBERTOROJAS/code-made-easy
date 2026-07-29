const fs = require('fs');

let content = fs.readFileSync('src/functions/projects.ts', 'utf8');

const oldFunc = `export const getTowerManufacturers = createServerFn({ method: "GET" }).handler(async () => {
  const data = await db
    .select({
      name: dbMasterSchedule.towerManufacturer,
      country: dbMasterSchedule.towerManufacturerCountry,
    })
    .from(dbMasterSchedule)
    .where(isNotNull(dbMasterSchedule.towerManufacturer));

  const unique = new Map<string, { id: string, name: string, country: string }>();
  
  for (const row of data) {
    if (!row.name || row.name === "Sin Asignar") continue;
    const key = \`\${row.name}-\${row.country || "XX"}\`;
    if (!unique.has(key)) {
      unique.set(key, {
        id: key,
        name: row.name,
        country: row.country || "XX"
      });
    }
  }

  return Array.from(unique.values());
});`;

const newFunc = `export const getTowerManufacturers = createServerFn({ method: "GET" }).handler(async () => {
  const data = await db
    .select({
      name: dbMasterSchedule.towerManufacturer,
      country: dbMasterSchedule.towerManufacturerCountry,
      region: dbMasterSchedule.towerManufacturerRegion,
    })
    .from(dbMasterSchedule)
    .where(isNotNull(dbMasterSchedule.towerManufacturer));

  const unique = new Map<string, { id: string, name: string, country: string, region: string }>();
  
  for (const row of data) {
    if (!row.name || row.name === "Sin Asignar") continue;
    const key = \`\${row.name}-\${row.country || "XX"}\`;
    if (!unique.has(key)) {
      unique.set(key, {
        id: key,
        name: row.name,
        country: row.country || "XX",
        region: row.region || "Global"
      });
    }
  }

  return Array.from(unique.values());
});`;

content = content.replace(oldFunc, newFunc);
fs.writeFileSync('src/functions/projects.ts', content);
