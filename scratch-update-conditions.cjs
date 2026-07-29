const fs = require('fs');
const path = require('path');

// 1. Update i18n.tsx
const i18nPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'lib', 'i18n.tsx');
let i18nContent = fs.readFileSync(i18nPath, 'utf8');

const esAdditions = `    "flanges.contracts.new.cond.machining": "Mecanizado",
    "flanges.contracts.new.cond.drilling": "Taladrado",
    "flanges.contracts.new.cond.surfaceTreatment": "Tratamiento Superficial / Recubrimiento",`;

const enAdditions = `    "flanges.contracts.new.cond.machining": "Machining",
    "flanges.contracts.new.cond.drilling": "Drilling",
    "flanges.contracts.new.cond.surfaceTreatment": "Surface Treatment / Coating",`;

if (!i18nContent.includes('flanges.contracts.new.cond.machining')) {
  i18nContent = i18nContent.replace(
    /"flanges\.contracts\.new\.cond\.base": "Precio Base",/g,
    `"flanges.contracts.new.cond.base": "Precio Base",\n${esAdditions}`
  );
  i18nContent = i18nContent.replace(
    /"flanges\.contracts\.new\.cond\.base": "Base Price",/g,
    `"flanges.contracts.new.cond.base": "Base Price",\n${enAdditions}`
  );
  fs.writeFileSync(i18nPath, i18nContent);
  console.log("Updated i18n");
}

// 2. Update index.tsx
const tsxPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges', 'contracts', 'index.tsx');
let content = fs.readFileSync(tsxPath, 'utf8');

// Replace PREDEFINED_CONDITIONS array
content = content.replace(
  /const PREDEFINED_CONDITIONS = \[\s*"Base Price",\s*"Thickness",\s*"Weight",\s*"Length",\s*"Z-Testing",\s*"Base Metal Surcharge",\s*"Alloy Surcharge",\s*"Quality Grade",\s*"Custom\.\.\."\s*\];/g,
  `const PREDEFINED_CONDITIONS = [
  "Base Price",
  "Machining",
  "Drilling",
  "Surface Treatment / Coating",
  "Weight",
  "Base Metal Surcharge",
  "Alloy Surcharge",
  "Quality Grade",
  "Custom..."
];`
);

// Replace the getConditionLabel cases
content = content.replace(
  /case "Thickness": return t\("flanges\.contracts\.new\.cond\.thickness"\);\s*case "Weight": return t\("flanges\.contracts\.new\.cond\.weight"\);\s*case "Length": return t\("flanges\.contracts\.new\.cond\.length"\);\s*case "Z-Testing": return t\("flanges\.contracts\.new\.cond\.ztest"\);/g,
  `case "Machining": return t("flanges.contracts.new.cond.machining");
                              case "Drilling": return t("flanges.contracts.new.cond.drilling");
                              case "Surface Treatment / Coating": return t("flanges.contracts.new.cond.surfaceTreatment");
                              case "Weight": return t("flanges.contracts.new.cond.weight");`
);

// Replace getPlaceholder cases
content = content.replace(
  /case "Thickness": return t\("flanges\.contracts\.new\.cond\.placeholder\.thickness"\);\s*case "Weight": return t\("flanges\.contracts\.new\.cond\.placeholder\.weight"\);\s*case "Length": return t\("flanges\.contracts\.new\.cond\.placeholder\.length"\);/g,
  `case "Machining": return t("flanges.contracts.new.cond.placeholder.other");
                              case "Drilling": return t("flanges.contracts.new.cond.placeholder.other");
                              case "Surface Treatment / Coating": return t("flanges.contracts.new.cond.placeholder.other");
                              case "Weight": return t("flanges.contracts.new.cond.placeholder.weight");`
);

fs.writeFileSync(tsxPath, content);
console.log("Updated index.tsx");
