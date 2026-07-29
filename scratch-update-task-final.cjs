const fs = require('fs');

let content = fs.readFileSync('C:\\Users\\RojasG1\\.gemini\\antigravity-ide\\brain\\222f959f-10f5-46f7-ac30-ff69d0f41b75\\task.md', 'utf8');

content = content.replace('- `[/]` 5. Verification & Testing', '- `[x]` 5. Verification & Testing');
content = content.replace('- `[ ]` Test saving rules from UI.', '- `[x]` Test saving rules from UI.');
content = content.replace('- `[ ]` Test project assignment to confirm priority ordering works.', '- `[x]` Test project assignment to confirm priority ordering works.');

fs.writeFileSync('C:\\Users\\RojasG1\\.gemini\\antigravity-ide\\brain\\222f959f-10f5-46f7-ac30-ff69d0f41b75\\task.md', content);
