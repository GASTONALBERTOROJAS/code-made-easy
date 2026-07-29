const { execSync } = require('child_process');
const fs = require('fs');

const gitCommand = "git show HEAD:src/routes/steel/contracts/$id.tsx";
const oldFile = execSync(gitCommand, { encoding: 'utf8' });

const startStr = "function AddSurchargeDialog(";
const endStr = "// ============================================================\n// Main Component";

const startIndex = oldFile.indexOf(startStr);
const endIndex = oldFile.indexOf(endStr);

if (startIndex !== -1 && endIndex !== -1) {
  const componentCode = oldFile.substring(startIndex, endIndex);
  
  let currentFile = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');
  
  currentFile = currentFile.replace(
    "// ============================================================\n// Main Component",
    componentCode + "\n// ============================================================\n// Main Component"
  );
  
  fs.writeFileSync('src/routes/steel/contracts/$id.tsx', currentFile);
  console.log("Restored AddSurchargeDialog");
} else {
  console.log("Could not find boundaries.");
}
