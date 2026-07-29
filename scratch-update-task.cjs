const fs = require('fs');

let content = fs.readFileSync('C:\\Users\\RojasG1\\.gemini\\antigravity-ide\\brain\\222f959f-10f5-46f7-ac30-ff69d0f41b75\\task.md', 'utf8');

content = content.replace('- `[/]` 1. Modify Database Schema', '- `[x]` 1. Modify Database Schema');
content = content.replace('- `[ ]` Add `dbSteelAllocationRules`', '- `[x]` Add `dbSteelAllocationRules`');
content = content.replace('- `[ ]` Run `npm run db:generate`', '- `[x]` Run `npm run db:generate`');

content = content.replace('- `[ ]` 2. Backend Functions for Allocation Rules', '- `[/]` 2. Backend Functions for Allocation Rules');

fs.writeFileSync('C:\\Users\\RojasG1\\.gemini\\antigravity-ide\\brain\\222f959f-10f5-46f7-ac30-ff69d0f41b75\\task.md', content);
