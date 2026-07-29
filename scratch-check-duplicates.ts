import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();

  try {
    const res = await client.query(`
      SELECT *
      FROM "02_procesado".db_master_schedule_cleaned
      WHERE "Project_Name" ILIKE '%MacIntyre%'
      -- Let's just look at one Version_ID to see if there are duplicates within it
      AND "Version_ID" = 'MS_2026-07_Final'
      AND "Item_Code" = '04_3_0'
    `);
    
    if (res.rows.length > 0) {
      console.log(`Found ${res.rows.length} rows for MacIntyre (Version MS_2026-07_Final, Item 04_3_0).`);
      
      const columns = Object.keys(res.rows[0]);
      
      // Group by distinct rows
      const distinctRows = [];
      const duplicateCounts = [];

      for (const row of res.rows) {
        let foundMatch = false;
        for (let i = 0; i < distinctRows.length; i++) {
          const dRow = distinctRows[i];
          let isIdentical = true;
          for (const col of columns) {
            let val1 = row[col];
            let val2 = dRow[col];
            if (val1 instanceof Date) val1 = val1.getTime();
            if (val2 instanceof Date) val2 = val2.getTime();
            
            if (val1 !== val2) {
              isIdentical = false;
              break;
            }
          }
          if (isIdentical) {
            duplicateCounts[i]++;
            foundMatch = true;
            break;
          }
        }
        
        if (!foundMatch) {
          distinctRows.push(row);
          duplicateCounts.push(1);
        }
      }

      console.log(`\nOf these ${res.rows.length} rows, there are only ${distinctRows.length} DISTINCT rows.`);
      
      for (let i = 0; i < distinctRows.length; i++) {
        console.log(`\n--- Distinct Row ${i + 1} appears ${duplicateCounts[i]} times exactly identical ---`);
        console.log(`Factory: ${distinctRows[i].Factory}`);
        console.log(`Number_of_Items: ${distinctRows[i].Number_of_Items}`);
      }

      if (distinctRows.length > 1) {
        console.log("\n--- Differences between Distinct Row 1 and 2 ---");
        for (const col of columns) {
          if (distinctRows[0][col] !== distinctRows[1][col]) {
            console.log(`Column '${col}': [Row 1: ${distinctRows[0][col]}] vs [Row 2: ${distinctRows[1][col]}]`);
          }
        }
      }
      
    } else {
      console.log("No records found.");
    }
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
