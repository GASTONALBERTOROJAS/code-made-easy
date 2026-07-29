import * as XLSX from "xlsx";
import * as fs from "fs";

function check() {
  const file = fs.readFileSync("C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step17.xlsx");
  const wb = XLSX.read(file, { type: "buffer" });
  const ws = wb.Sheets["Matches"] || wb.Sheets["matches"];
  if (!ws) {
    console.log("Available sheets:", wb.SheetNames);
    return;
  }
  const data = XLSX.utils.sheet_to_json(ws).slice(0, 5);
  console.log(data);
}
check();
