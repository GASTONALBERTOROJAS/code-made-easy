import { db } from './src/db/db.js';
import { dbConversionRfqs, dbConversionRfqBomItems, dbConversionRfqConversionItems } from './src/db/migrations/schema.js';
import { eq } from 'drizzle-orm';
import { v4 as uuidv4 } from 'uuid';

async function seedMocks() {
  const projectId = 'MOCK-PROJECT';
  const dummyBOM = [
    { name: 'Tower Steel S355', type: 'steel', qty: 250, unitPrice: 1200, totalPrice: 300000 },
    { name: 'Flange Set', type: 'flanges', qty: 4, unitPrice: 8500, totalPrice: 34000 },
    { name: 'Internals Set', type: 'internals', qty: 1, unitPrice: 15000, totalPrice: 15000 },
    { name: 'Doorframe', type: 'doorframes', qty: 1, unitPrice: 3500, totalPrice: 3500 }
  ];
  
  const BASE_CONVERSION_ITEMS = [
    'Material: Ventilation Frame', 'Material: Oil Platform', 'Material: Bushings & Brackets', 'Material: Welding Consumables', 'Material: Painting',
    'Labour: Cutting & Bevelling', 'Labour: Rolling', 'Labour: Blasting', 'Labour: Specialized Cleaning (NC 112)', 'Labour: Painting',
    'Welding: Longitudinal', 'Welding: Circumferential (Inside)', 'Welding: Circumferential (Outside)', 'Welding: Bushing TIG Dressing',
    'Assembly: Can & Flange', 'Assembly: Bushings', 'Assembly: Door Frame', 'Assembly: Ventilation Frame', 'Assembly: Oil Platform', 'Assembly: Tower Internals',
    'QC: Measurement & Final Inspection', 'Logistics: Transport Tools Mounting', 'Logistics: Factory to Wind Farm Freight', 'Overhead: Financial Costs', 'Overhead: Mark-up & Profit'
  ];

  const manus = ['GRI (Mock)', 'Windar (Mock)', 'CS Wind (Mock)'];
  
  for (let i = 0; i < 3; i++) {
    const rfqId = 'MOCK-RFQ-' + i;
    await db.insert(dbConversionRfqs).values({
      id: rfqId,
      project: 'Proyecto de Prueba Mock',
      manufacturer: manus[i],
      status: 'Cotizado',
      capable: true,
      qty: 100, // Total project towers
      date: new Date().toISOString().split('T')[0]
    });
    
    for (const bom of dummyBOM) {
      await db.insert(dbConversionRfqBomItems).values({
        id: uuidv4(),
        rfqId: rfqId,
        name: bom.name,
        type: bom.type,
        qty: bom.qty,
        unitPrice: bom.unitPrice,
        totalPrice: bom.totalPrice
      });
    }
    
    for (const item of BASE_CONVERSION_ITEMS) {
      await db.insert(dbConversionRfqConversionItems).values({
        id: uuidv4(),
        rfqId: rfqId,
        name: item,
        cost: Math.floor(Math.random() * (3500 - 800) + 800)
      });
    }
  }
  console.log('Mock RFQs inserted successfully.');
  process.exit(0);
}

seedMocks().catch(console.error);
