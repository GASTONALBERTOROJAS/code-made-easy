import { db } from "./src/db/index";
import { sql } from "drizzle-orm";

async function seedSuppliers() {
  console.log("Seeding Internals Suppliers with Categories...");

  const suppliers = [
    {
      id: "S-PRYSMIAN",
      name: "Prysmian",
      country: "IT",
      incoterm: "EXW",
      status: "active",
      categories: ["LV-Cables", "MV-Cables"],
      notes: "Proveedor estratégico Tier 1 para cables de baja y media tensión (Europa/Global).",
      contacts: [
        { id: "S-PRYSMIAN-C1", country: "IT", name: "Marco Rossi", role: "Key Account Manager", email: "marco.rossi@prysmian.com", phone: "+39 02 6449 1" },
        { id: "S-PRYSMIAN-C2", country: "DE", name: "Hans Weber", role: "Technical Sales", email: "hans.weber@prysmian.com", phone: "+49 30 123456" },
      ]
    },
    {
      id: "S-LYNXEO",
      name: "Lynxeo",
      country: "DE",
      incoterm: "EXW",
      status: "active",
      categories: ["LV-Cables", "MV-Cables"],
      notes: "Fabricante europeo de cableado para energía eólica, plantas en Alemania y Francia.",
      contacts: [
        { id: "S-LYNXEO-C1", country: "DE", name: "Stefan Müller", role: "Director de Cuentas", email: "stefan.mueller@lynxeo.com", phone: "+49 89 987654" }
      ]
    },
    {
      id: "S-FAREAST",
      name: "Far East",
      country: "CN",
      incoterm: "EXW",
      status: "active",
      categories: ["LV-Cables", "MV-Cables"],
      notes: "Principal fabricante chino de cables de potencia. Alta capacidad y costes competitivos.",
      contacts: [
        { id: "S-FAREAST-C1", country: "CN", name: "Wei Zhang", role: "Export Manager", email: "wei.zhang@fe-cable.com", phone: "+86 510 8724" }
      ]
    },
    {
      id: "S-BAOSHENG",
      name: "Baosheng",
      country: "CN",
      incoterm: "EXW",
      status: "active",
      categories: ["LV-Cables", "MV-Cables"],
      notes: "Fabricante de cables de potencia en China, cotización 2027.",
      contacts: [
        { id: "S-BAOSHENG-C1", country: "CN", name: "Chen Li", role: "Sales Specialist", email: "chen.li@baosheng.com", phone: "+86 514 8824" }
      ]
    },
    {
      id: "S-HENGTONG",
      name: "Hengtong",
      country: "CN",
      incoterm: "EXW",
      status: "active",
      categories: ["LV-Cables", "MV-Cables"],
      notes: "Grupo fabricante chino de cables y fibra óptica, cotización 2027.",
      contacts: [
        { id: "S-HENGTONG-C1", country: "CN", name: "Jian Wang", role: "Account Lead", email: "jian.wang@hengtong.com", phone: "+86 512 6395" }
      ]
    },
    {
      id: "S-CAMERON",
      name: "Cameron Wire",
      country: "US",
      incoterm: "EXW",
      status: "active",
      categories: ["LV-Cables"],
      notes: "Proveedor estadounidense homologado para proyectos con estándar UL/CSA.",
      contacts: [
        { id: "S-CAMERON-C1", country: "US", name: "John Davis", role: "VP Sales North America", email: "jdavis@cameronwire.com", phone: "+1 501 555 0199" }
      ]
    },
    {
      id: "S-ZERBST",
      name: "Zerbst",
      country: "DE",
      incoterm: "DAP",
      status: "active",
      categories: ["Tower Bolts"],
      notes: "Fabricante alemán líder en pernos de alta resistencia (HV-sets M36 a M64) para torres eólicas.",
      contacts: [
        { id: "S-ZERBST-C1", country: "DE", name: "Klaus Schmidt", role: "Head of Wind Fasteners", email: "klaus.schmidt@zerbst-fasteners.de", phone: "+49 3923 760" }
      ]
    },
    {
      id: "S-HITEN",
      name: "Hiten / SC",
      country: "CN",
      incoterm: "EXW",
      status: "active",
      categories: ["Tower Bolts"],
      notes: "Proveedor de tornillería pesada y pernos de torre en Asia.",
      contacts: [
        { id: "S-HITEN-C1", country: "CN", name: "Lin Zhao", role: "Global Accounts", email: "lin.zhao@hitensc.com", phone: "+86 21 6888 1234" }
      ]
    },
    {
      id: "S-AVANTI",
      name: "Avanti Wind Systems",
      country: "DK",
      incoterm: "DAP",
      status: "active",
      categories: ["Ladders & Lifts", "Internal Platforms"],
      notes: "Sistemas de elevación, escaleras con línea de vida y plataformas internas.",
      contacts: [
        { id: "S-AVANTI-C1", country: "DK", name: "Lars Jensen", role: "Key Account Manager", email: "lars.jensen@avanti-online.com", phone: "+45 48 24 90 24" }
      ]
    },
    {
      id: "S-SCHNEIDER",
      name: "Schneider Electric / Rittal",
      country: "DE",
      incoterm: "DAP",
      status: "active",
      categories: ["Busbars", "Electrical & Lighting"],
      notes: "Cuadros auxiliares, iluminación LED de torre y sistemas de distribución eléctrica.",
      contacts: [
        { id: "S-SCHNEIDER-C1", country: "DE", name: "Michael Braun", role: "Energy & Wind Sales", email: "michael.braun@se.com", phone: "+49 2102 4040" }
      ]
    }
  ];

  for (const s of suppliers) {
    await db.execute(sql`
      INSERT INTO "03_entrega"."db_internals_suppliers" ("id", "name", "country", "incoterm", "status", "categories", "notes")
      VALUES (${s.id}, ${s.name}, ${s.country}, ${s.incoterm}, ${s.status}, ${JSON.stringify(s.categories)}, ${s.notes})
      ON CONFLICT ("id") DO UPDATE SET 
        "name" = ${s.name},
        "country" = ${s.country},
        "incoterm" = ${s.incoterm},
        "status" = ${s.status},
        "categories" = ${JSON.stringify(s.categories)},
        "notes" = ${s.notes};
    `);

    // Clean old contacts
    await db.execute(sql`DELETE FROM "03_entrega"."db_internals_supplier_contacts" WHERE "supplier_id" = ${s.id}`);

    for (const c of s.contacts) {
      await db.execute(sql`
        INSERT INTO "03_entrega"."db_internals_supplier_contacts" ("id", "supplier_id", "country", "name", "role", "email", "phone")
        VALUES (${c.id}, ${s.id}, ${c.country}, ${c.name}, ${c.role}, ${c.email}, ${c.phone});
      `);
    }

    console.log(`Seeded supplier: ${s.name} (${s.categories.join(", ")})`);
  }

  console.log("Suppliers seeding completed successfully!");
  process.exit(0);
}

seedSuppliers().catch(e => {
  console.error("Failed to seed suppliers:", e);
  process.exit(1);
});
