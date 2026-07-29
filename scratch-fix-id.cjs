const fs = require('fs');
const path = require('path');

const filePath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges', 'contracts', '$id.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// 1. Remove plate dimensions states
content = content.replace(/const \[draftMinThick[\s\S]*?draftMaxWeight[^;]+;/g, '');

// 2. Fix draftSteelGrades initialization
content = content.replace(
  /const \[draftSteelGrades, setDraftSteelGrades\] = useState<string\[\]>\(contract\?\.plateConditions\?\.flangeTypes \|\| \[\]\);/g,
  'const [draftSteelGrades, setDraftSteelGrades] = useState<string[]>(contract?.flangeTypes || []);'
);

// 3. Remove setDraftMinThick etc inside startEditingDetails
content = content.replace(/setDraftMinThick\([\s\S]*?setDraftMaxWeight[^;]+;/g, '');
content = content.replace(/setDraftSteelGrades\(contract\.plateConditions\.flangeTypes \|\| \[\]\);/g, 'setDraftSteelGrades(contract.flangeTypes || []);');

// 4. Remove plateConditions from updatedContract inside saveDetails
content = content.replace(/plateConditions:\s*\{[\s\S]*?maxWeight:\s*parseInt\(draftMaxWeight\)\s*\|\|\s*0,\s*\}/g, 'flangeTypes: draftSteelGrades');

// 5. Replace the UI block for plate conditions with just Flange Types
const startMarker = '<div className="col-span-2 md:col-span-5 pt-4 border-t border-muted/20">';
const endMarker = '</div>\n\n              </div>\n            </Card>';
const startIndex = content.indexOf(startMarker);
const endIndex = content.indexOf(endMarker, startIndex);

if (startIndex !== -1 && endIndex !== -1) {
  const newUI = `<div className="col-span-2 md:col-span-5 pt-4 border-t border-muted/20">
                  <div className="bg-muted/10 p-3 rounded-lg border border-border">
                    <p className="text-[11px] text-muted-foreground mb-1.5">{t("flanges.contracts.details.general.grades")}</p>
                    {isEditingDetails ? (
                      <div className="flex flex-col gap-2">
                        <Input 
                          placeholder="Press enter to add..." 
                          value={newGradeInput} 
                          onChange={e => setNewGradeInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' && newGradeInput.trim()) {
                              e.preventDefault();
                              const g = newGradeInput.trim().toUpperCase();
                              if (!draftSteelGrades.includes(g)) setDraftSteelGrades([...draftSteelGrades, g]);
                              setNewGradeInput("");
                            }
                          }}
                          className="h-7 text-[11px] px-2 bg-white" 
                        />
                        <div className="flex flex-wrap gap-1">
                          {draftSteelGrades.map((g: string) => (
                            <Badge key={g} variant="secondary" className="text-[10px] py-0.5">{g}<button onClick={() => setDraftSteelGrades(draftSteelGrades.filter((x: string) => x !== g))} className="ml-1 leading-none hover:text-danger">×</button></Badge>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {contract.flangeTypes?.map((g: string) => (
                          <span key={g} className="px-1.5 py-0.5 bg-primary/10 text-primary-dark rounded text-[10px] font-medium">{g}</span>
                        )) || <span className="text-[11px] italic text-muted-foreground">N/A</span>}
                      </div>
                    )}
                  </div>
                </div>`;
  content = content.substring(0, startIndex) + newUI + content.substring(endIndex);
}

fs.writeFileSync(filePath, content);
console.log("Fixed $id.tsx plate conditions issue");
