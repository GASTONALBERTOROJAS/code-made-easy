import { db } from './src/db';
import { 
  dbSteelContracts, 
  dbSteelContractPrices, 
  dbSteelContractManufacturers,
  dbSteelContractGrades,
  dbSteelContractQuotas
} from './src/db/migrations/schema';

async function test() {
  try {
    const data = {
      supplierName: "TestSupplier",
      supplierCountry: "TestCountry",
      status: "draft",
      year: 2026,
      targetVolumeT: 50000,
      consumedVolumeT: 0,
      orderCutOffDate: undefined,
      paymentTerms: undefined,
      productionTimeWeeks: 4,
      validFrom: "2026-07-01",
      validUntil: "2027-06-30",
      globalIncoterm: "FCA",
      additionalConditions: undefined,
      allowedManufacturers: [{ region: "Europe", manufacturerId: "Dongkuk", moq: 500, transitTime: 4, incoterm: "FCA", freightCost: 0 }],
      plateConditions: {
        minThickness: 8, maxThickness: 80, maxWidth: 4000, maxLength: 16000, maxWeight: 32, steelGrades: ["S355M"]
      },
      currencies: [{ type: "Base Price", currency: "EUR", basePrice: 500, conditions: "Test" }],
      monthlyQuotas: []
    };
    
    const id = `CTR-${data.year || new Date().getFullYear()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
  
    await db.insert(dbSteelContracts).values({
      id,
      supplierName: data.supplierName,
      supplierCountry: data.supplierCountry,
      status: data.status || "active",
      year: data.year,
      targetVolumeT: data.targetVolumeT,
      consumedVolumeT: 0,
      orderCutOffDate: data.orderCutOffDate,
      paymentTerms: data.paymentTerms,
      productionTimeWeeks: data.productionTimeWeeks,
      validFrom: data.validFrom,
      validUntil: data.validUntil,
      globalIncoterm: data.globalIncoterm,
      additionalConditions: data.additionalConditions,
      plateMinThickness: data.plateConditions?.minThickness || 0,
      plateMaxThickness: data.plateConditions?.maxThickness || 0,
      plateMaxWidth: data.plateConditions?.maxWidth || 0,
      plateMaxLength: data.plateConditions?.maxLength || 0,
      plateMaxWeight: data.plateConditions?.maxWeight || 0,
    });

    if (data.currencies && data.currencies.length > 0) {
      const pricesToInsert = data.currencies.map((p: any, i: number) => ({
        id: `${id}-P${i}`,
        contractId: id,
        type: p.type,
        currency: p.currency,
        amount: Number(p.basePrice) || 0,
        conditions: p.conditions,
        incoterm: p.incoterm
      }));
      await db.insert(dbSteelContractPrices).values(pricesToInsert);
    }

    if (data.allowedManufacturers && data.allowedManufacturers.length > 0) {
      const mToInsert = data.allowedManufacturers.map((m: any, i: number) => ({
        id: `${id}-M${i}`,
        contractId: id,
        region: m.region,
        manufacturerName: m.manufacturerId,
        incoterm: m.incoterm,
        freightCost: Number(m.freightCost) || 0,
        moq: Number(m.moq) || 0,
        transitTimeWeeks: Number(m.transitTime) || 0
      }));
      await db.insert(dbSteelContractManufacturers).values(mToInsert);
    }

    if (data.plateConditions?.steelGrades && data.plateConditions.steelGrades.length > 0) {
      const gToInsert = data.plateConditions.steelGrades.map((g: string, i: number) => ({
        id: `${id}-G${i}`,
        contractId: id,
        steelGrade: g
      }));
      await db.insert(dbSteelContractGrades).values(gToInsert);
    }

    if (data.monthlyQuotas && data.monthlyQuotas.length > 0) {
      const qToInsert = data.monthlyQuotas.map((q: any, i: number) => ({
        id: `${id}-Q${i}`,
        contractId: id,
        month: q.month,
        maxTonnage: Number(q.maxTonnage) || 0,
        consumed: 0,
        regionScope: q.regionScope
      }));
      await db.insert(dbSteelContractQuotas).values(qToInsert);
    }

    console.log("Success:", id);
  } catch (e) {
    console.error("Test Failed", e);
  }
}
test();
