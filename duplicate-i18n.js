import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const filePath = path.join(__dirname, 'src/lib/i18n.tsx');

let content = fs.readFileSync(filePath, 'utf8');

// We want to find the English block and the Spanish block.
// Instead of complex AST, we can just process line by line.

const lines = content.split('\n');
const newLines = [];
let i = 0;

while (i < lines.length) {
  newLines.push(lines[i]);
  
  // If the line defines a flanges key
  if (lines[i].includes('"flanges.contracts.') || lines[i].includes('"flanges.rules.') || lines[i].includes('"flanges.projects.') || lines[i].includes('"flanges.suppliers.')) {
    // Collect the whole entry if it spans multiple lines (wait, JSON-like object keys are usually single line, but values might span if using template literals, but i18n is using standard strings).
    // Luckily, the i18n file uses standard string literals on single lines for most flanges keys.
    let doorframesLine = lines[i].replace(/"flanges\./g, '"doorframes.');
    
    // Replace the english and spanish words inside the value
    doorframesLine = doorframesLine.replace(/Flanges/g, 'Door Frames');
    doorframesLine = doorframesLine.replace(/flanges/g, 'door frames');
    doorframesLine = doorframesLine.replace(/Bridas/g, 'Marcos de Puerta');
    doorframesLine = doorframesLine.replace(/bridas/g, 'marcos de puerta');
    
    // Some values might have "kg" or "t" that might need changing to "sets" but we can do that later if needed.
    
    // Insert the new line right after the flanges line (or we can append it at the end of the flanges block)
    // Actually, it's safer to just push it right after.
    newLines.push(doorframesLine);
  }
  
  i++;
}

fs.writeFileSync(filePath, newLines.join('\n'), 'utf8');
console.log('Duplicated flanges keys for doorframes in i18n.tsx');
