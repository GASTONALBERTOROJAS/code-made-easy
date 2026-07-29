const fs = require('fs');

let content = fs.readFileSync('C:\\Users\\RojasG1\\.gemini\\antigravity-ide\\brain\\222f959f-10f5-46f7-ac30-ff69d0f41b75\\task.md', 'utf8');

content = content.replace('- `[/]` 2. Backend Functions for Allocation Rules', '- `[x]` 2. Backend Functions for Allocation Rules');
content = content.replace('- `[ ]` Implement `getAllocationRules`', '- `[x]` Implement `getAllocationRules`');
content = content.replace('- `[ ]` Implement `saveAllocationRules`', '- `[x]` Implement `saveAllocationRules`');

content = content.replace('- `[ ]` 3. UI Persistence (`rules.tsx`)', '- `[x]` 3. UI Persistence (`rules.tsx`)');
content = content.replace('- `[ ]` Update loader to fetch saved rules', '- `[x]` Update loader to fetch saved rules');
content = content.replace('- `[ ]` Initialize state from fetched rules.', '- `[x]` Initialize state from fetched rules.');
content = content.replace('- `[ ]` Add "Save Changes" button.', '- `[x]` Add "Save Changes" button.');
content = content.replace('- `[ ]` Add `isSaving` state', '- `[x]` Add `isSaving` state');

content = content.replace('- `[ ]` 4. Assignment Algorithm (`getSteelDemandProjects`)', '- `[x]` 4. Assignment Algorithm (`getSteelDemandProjects`)');
content = content.replace('- `[ ]` Fetch rules inside `getSteelDemandProjects`.', '- `[x]` Fetch rules inside `getSteelDemandProjects`.');
content = content.replace('- `[ ]` Overhaul the assignment loop', '- `[x]` Overhaul the assignment loop');
content = content.replace('- `[ ]` Ensure it handles multiple priorities gracefully', '- `[x]` Ensure it handles multiple priorities gracefully');

content = content.replace('- `[ ]` 5. Verification & Testing', '- `[/]` 5. Verification & Testing');

fs.writeFileSync('C:\\Users\\RojasG1\\.gemini\\antigravity-ide\\brain\\222f959f-10f5-46f7-ac30-ff69d0f41b75\\task.md', content);
