const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');

// The block to replace:
const startChartData = 'const chartData = useMemo(() => {';
const endChartData = '  }, [contract.monthlyQuotas, assignedProjects, contract.id]);';

const startIndex = content.indexOf(startChartData);
const endIndex = content.indexOf(endChartData) + endChartData.length;

if (startIndex === -1 || endIndex === -1) {
  console.error("Could not find chartData block");
  process.exit(1);
}

const newChartData = `const chartData = useMemo(() => {
    // 1. Calculate future monthly demand from assigned projects based on exworksSchedule (Order Intake)
    const demandByMonth = new Map<string, number>();
    
    assignedProjects.forEach(p => {
      if (p.status === "delivered" || p.status === "sourcing_rejected") return;
      
      const assignment = p.contractAssignments.find(a => a.contractId === contract.id);
      if (!assignment || !p.exworksSchedule || p.steelRequiredT === 0) return;
      
      const contractShare = assignment.tonnageAssigned / p.steelRequiredT;
      
      p.exworksSchedule.forEach(ex => {
        // ex.month is "YYYY-MM"
        demandByMonth.set(ex.month, (demandByMonth.get(ex.month) || 0) + (ex.tonnage * contractShare));
      });
    });

    // 2. Sort months chronologically
    const sortedMonths = Array.from(demandByMonth.keys()).sort();
    
    // 3. Build cumulative timeline
    let runningTotal = 0;
    const data = [];
    
    const monthMap: Record<string, string> = {
      "01": "Ene", "02": "Feb", "03": "Mar", "04": "Abr",
      "05": "May", "06": "Jun", "07": "Jul", "08": "Ago",
      "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dic"
    };

    sortedMonths.forEach(monthKey => {
      const demand = demandByMonth.get(monthKey) || 0;
      runningTotal += demand;
      
      const [y, m] = monthKey.split("-");
      const shortName = \`\${monthMap[m]} \${y.slice(2)}\`; // e.g. "Ene 26"
      const fullMonth = \`\${monthMap[m]} \${y}\`; // e.g. "Ene 2026"
      
      data.push({
        name: shortName,
        fullMonth: fullMonth,
        cumulativeConsumed: null, // We only plot predicted for this requirement
        predictedCumulative: runningTotal,
        isPrediction: true
      });
    });
    
    return data;
  }, [assignedProjects, contract.id]);`;

const modified = content.substring(0, startIndex) + newChartData + content.substring(endIndex);

fs.writeFileSync('src/routes/steel/contracts/$id.tsx', modified);
