const fs = require('fs');
const path = require('path');

// 1. Update i18n.tsx
const i18nPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'lib', 'i18n.tsx');
let i18nContent = fs.readFileSync(i18nPath, 'utf8');

const enKeys = `    "flanges.contracts.new.cond.col.type": "Type",
    "flanges.contracts.new.cond.col.diameter": "Diameter Range (m)",
    "flanges.contracts.new.cond.col.currency": "Currency",
    "flanges.contracts.new.cond.col.cost": "Cost",
    "flanges.contracts.new.cond.col.condition": "Condition",`;

const esKeys = `    "flanges.contracts.new.cond.col.type": "Tipo",
    "flanges.contracts.new.cond.col.diameter": "Rango Diámetro (m)",
    "flanges.contracts.new.cond.col.currency": "Moneda",
    "flanges.contracts.new.cond.col.cost": "Coste",
    "flanges.contracts.new.cond.col.condition": "Condición",`;

if (!i18nContent.includes('flanges.contracts.new.cond.col.type')) {
  i18nContent = i18nContent.replace(
    /"flanges\.contracts\.new\.cond\.base": "Base Price",/g,
    `"flanges.contracts.new.cond.base": "Base Price",\n${enKeys}`
  );
  i18nContent = i18nContent.replace(
    /"flanges\.contracts\.new\.cond\.base": "Precio Base",/g,
    `"flanges.contracts.new.cond.base": "Precio Base",\n${esKeys}`
  );
  fs.writeFileSync(i18nPath, i18nContent);
  console.log("Updated i18n");
}

// 2. Update index.tsx
const tsxPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges', 'contracts', 'index.tsx');
let content = fs.readFileSync(tsxPath, 'utf8');

const targetLoop = `{currencies.map((curr, idx) => {`;
const headerRow = `<div className="hidden md:grid grid-cols-[160px_140px_90px_120px_1fr_auto] gap-3 px-3 pb-2 mb-2 border-b border-border/40">
                  <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.type")}</div>
                  <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-center">{t("flanges.contracts.new.cond.col.diameter")}</div>
                  <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.currency")}</div>
                  <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.cost")}</div>
                  <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.condition")}</div>
                  <div className="w-10"></div>
                </div>
                {currencies.map((curr, idx) => {`;

if (!content.includes('flanges.contracts.new.cond.col.type')) {
  content = content.replace(targetLoop, headerRow);
  fs.writeFileSync(tsxPath, content);
  console.log("Updated index.tsx");
}
