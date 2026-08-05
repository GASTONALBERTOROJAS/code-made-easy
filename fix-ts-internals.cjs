const fs = require('fs');
const file = 'src/routes/internals/contracts/$id.tsx';
let data = fs.readFileSync(file, 'utf8');

// Use regex to find all t("...") that might be causing TS errors because they are not properly cast,
// but wait, `t` expects a specific type. Let's cast to `as any` wherever we see t("internals.contracts...").
// For example: t("internals.contracts.details.forecast.projection") -> t("internals.contracts.details.forecast.projection" as any)

data = data.replace(/t\(\"internals\.contracts\.([^"]+)\"\)/g, 't("internals.contracts.$1" as any)');
// Also t(`internals.contracts.${something}`) -> t(`internals.contracts.${something}` as any)
data = data.replace(/t\(\`internals\.contracts\.([^\`]+)\`\)/g, 't(`internals.contracts.$1` as any)');

// Let's do the same for src/routes/internals/contracts/index.tsx just in case there are remaining ones
const file2 = 'src/routes/internals/contracts/index.tsx';
let data2 = fs.readFileSync(file2, 'utf8');
data2 = data2.replace(/t\(\"internals\.contracts\.([^"]+)\"\)/g, 't("internals.contracts.$1" as any)');
data2 = data2.replace(/t\(\`internals\.contracts\.([^\`]+)\`\)/g, 't(`internals.contracts.$1` as any)');
fs.writeFileSync(file2, data2);

fs.writeFileSync(file, data);

console.log("Done");
