const xlsx = require('xlsx');

const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis.xlsx';
const wb = xlsx.readFile(inputFile);
const ws = wb.Sheets[wb.SheetNames[0]];
const data = xlsx.utils.sheet_to_json(ws);

if (data.length > 0) {
  console.log("Keys of the first row:");
  console.log(Object.keys(data[0]));
} else {
  console.log("No data found.");
}
