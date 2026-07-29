const fs = require('fs');

const path = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\NDX\\code-made-easy\\src\\db\\migrations\\schema.ts';
let content = fs.readFileSync(path, 'utf8');

const flangesIndex = content.indexOf('// --- FLANGES TABLES ---');
if (flangesIndex === -1) {
  console.log("Could not find flanges tables section");
  process.exit(1);
}

let topPart = content.substring(0, flangesIndex);
let flangesPart = content.substring(flangesIndex);

// 1. dbFlangesContracts modifications
flangesPart = flangesPart.replace(/\tplateMinThickness: bigint\("plate_min_thickness", { mode: "number" }\),\r?\n/g, '');
flangesPart = flangesPart.replace(/\tplateMaxThickness: bigint\("plate_max_thickness", { mode: "number" }\),\r?\n/g, '');
flangesPart = flangesPart.replace(/\tplateMaxWidth: bigint\("plate_max_width", { mode: "number" }\),\r?\n/g, '');
flangesPart = flangesPart.replace(/\tplateMaxLength: bigint\("plate_max_length", { mode: "number" }\),\r?\n/g, '');
flangesPart = flangesPart.replace(/\tplateMaxWeight: bigint\("plate_max_weight", { mode: "number" }\),\r?\n/g, '');

flangesPart = flangesPart.replace(
	/\ttargetVolumeT: bigint\("target_volume_t", { mode: "number" }\),/g,
	'\ttargetVolumeKg: bigint("target_volume_kg", { mode: "number" }),\n\tdiameterClass: text("diameter_class"),'
);

flangesPart = flangesPart.replace(
	/\tconsumedVolumeT: bigint\("consumed_volume_t", { mode: "number" }\),/g,
	'\tconsumedVolumeKg: bigint("consumed_volume_kg", { mode: "number" }),'
);

// 2. dbFlangesContractManufacturers
flangesPart = flangesPart.replace(
	/\ttransitTimeWeeks: bigint\("transit_time_weeks", { mode: "number" }\),/g,
	'\trouteType: text("route_type"),\n\ttransitTimeWeeks: bigint("transit_time_weeks", { mode: "number" }),'
);

// 3. dbFlangesContractGrades
flangesPart = flangesPart.replace(
	/\tsteelGrade: text\("steel_grade"\),/g,
	'\tflangeType: text("flange_type"),'
);

fs.writeFileSync(path, topPart + flangesPart);
console.log("Refactored flanges tables");
