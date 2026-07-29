import xlsx from 'xlsx';

const excelPath = "C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step17.xlsx";
const workbook = xlsx.readFile(excelPath);
console.log("Sheet names:", workbook.SheetNames);
const sheet = workbook.Sheets["Matches"];
if (sheet) {
  const excelData = xlsx.utils.sheet_to_json<any>(sheet);
  console.log("Length:", excelData.length);
  if (excelData.length > 0) {
    console.log("Columns:", Object.keys(excelData[0]));
    console.log("First row example:", excelData[0]);
  }
} else {
  console.log("Matches sheet not found.");
}
