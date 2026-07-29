const fs = require('fs');

let content = fs.readFileSync('C:\\Users\\RojasG1\\.gemini\\antigravity-ide\\brain\\222f959f-10f5-46f7-ac30-ff69d0f41b75\\task.md', 'utf8');

content = content.replace('- `[ ]` 1. Database schema: Clone `db_steel_*` to `db_flanges_*` in `schema.ts`.', '- `[x]` 1. Database schema: Clone `db_steel_*` to `db_flanges_*` in `schema.ts`.');
content = content.replace('- `[ ]` 2. Database migration: Run `npx drizzle-kit push`.', '- `[x]` 2. Database migration: Run `npx drizzle-kit push`.');
content = content.replace('- `[ ]` 3. Backend logic: Duplicate `steel-data.ts` to `flanges-data.ts`.', '- `[/]` 3. Backend logic: Duplicate `steel-data.ts` to `flanges-data.ts`.');

fs.writeFileSync('C:\\Users\\RojasG1\\.gemini\\antigravity-ide\\brain\\222f959f-10f5-46f7-ac30-ff69d0f41b75\\task.md', content);
