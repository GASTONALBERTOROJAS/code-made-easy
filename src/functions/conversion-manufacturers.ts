import { createServerFn } from "@tanstack/react-start";
import { db } from "../db/index";
import { dbConversionManufacturers, dbConversionManufacturerContacts } from "../db/migrations/schema";
import { eq, desc } from "drizzle-orm";

export interface ConversionManufacturerContact {
  id?: string;
  name: string;
  country: string;
  phone: string;
  email: string;
  role: string;
  receivesRfq?: boolean;
}

export interface ConversionManufacturerData {
  id?: string;
  name: string;
  sapVendorNumber?: string;
  companyAddress?: string;
  facilitiesAddress?: string;
  region?: string;
  country?: string;
  notes?: string;
  active?: boolean;
  contacts?: ConversionManufacturerContact[];
}

export const getConversionManufacturers = createServerFn({ method: "GET" }).handler(async () => {
  const manufacturers = await db.select().from(dbConversionManufacturers).orderBy(desc(dbConversionManufacturers.createdAt));
  const allContacts = await db.select().from(dbConversionManufacturerContacts);

  return manufacturers.map(m => {
    const contacts = allContacts.filter(c => c.manufacturerId === m.id);
    return {
      id: m.id,
      name: m.name || "",
      sapVendorNumber: m.sapVendorNumber || "",
      companyAddress: m.companyAddress || "",
      facilitiesAddress: m.facilitiesAddress || "",
      region: m.region || "",
      country: m.country || "",
      notes: m.notes || "",
      active: m.active ?? true,
      createdAt: m.createdAt,
      contacts: contacts.map(c => ({
        id: c.id,
        name: c.name || "",
        country: c.country || "XX",
        phone: c.phone || "",
        email: c.email || "",
        role: c.role || "",
        receivesRfq: c.receivesRfq ?? true,
      }))
    };
  });
});

export const addConversionManufacturer = createServerFn({ method: "POST" })
  .inputValidator((d: ConversionManufacturerData) => d)
  .handler(async ({ data }) => {
    const newId = crypto.randomUUID();
    
    await db.insert(dbConversionManufacturers).values({
      id: newId,
      name: data.name,
      sapVendorNumber: data.sapVendorNumber || null,
      companyAddress: data.companyAddress || null,
      facilitiesAddress: data.facilitiesAddress || null,
      region: data.region || "",
      country: data.country || "",
      notes: data.notes || null,
      active: true,
      createdAt: new Date().toISOString(),
    });

    if (data.contacts && data.contacts.length > 0) {
      const contactsToInsert = data.contacts.map((c) => ({
        id: crypto.randomUUID(),
        manufacturerId: newId,
        name: c.name,
        country: c.country,
        phone: c.phone,
        email: c.email,
        role: c.role,
        receivesRfq: c.receivesRfq ?? true,
      }));
      await db.insert(dbConversionManufacturerContacts).values(contactsToInsert);
    }

    return { success: true, id: newId, active: true };
  });

export const updateConversionManufacturer = createServerFn({ method: "POST" })
  .inputValidator((d: ConversionManufacturerData & { id: string }) => d)
  .handler(async ({ data }) => {
    // Update main info
    await db.update(dbConversionManufacturers).set({
      name: data.name,
      sapVendorNumber: data.sapVendorNumber || null,
      companyAddress: data.companyAddress || null,
      facilitiesAddress: data.facilitiesAddress || null,
      region: data.region || "",
      country: data.country || "",
      notes: data.notes || null,
      active: data.active
    }).where(eq(dbConversionManufacturers.id, data.id));

    // Delete old contacts and insert new
    await db.delete(dbConversionManufacturerContacts).where(eq(dbConversionManufacturerContacts.manufacturerId, data.id));
    
    if (data.contacts && data.contacts.length > 0) {
      const contactsToInsert = data.contacts.map((c) => ({
        id: crypto.randomUUID(),
        manufacturerId: data.id,
        name: c.name,
        country: c.country,
        phone: c.phone,
        email: c.email,
        role: c.role,
        receivesRfq: c.receivesRfq ?? true,
      }));
      await db.insert(dbConversionManufacturerContacts).values(contactsToInsert);
    }

    return { success: true };
  });

export const toggleConversionManufacturerActive = createServerFn({ method: "POST" })
  .inputValidator((data: { id: string; active: boolean }) => data)
  .handler(async ({ data }) => {
    await db
      .update(dbConversionManufacturers)
      .set({ active: data.active })
      .where(eq(dbConversionManufacturers.id, data.id));
      
    return { success: true };
  });

export const deleteConversionManufacturer = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => d as { id: string })
  .handler(async ({ data }) => {
    await db.delete(dbConversionManufacturers).where(eq(dbConversionManufacturers.id, data.id));
    return { success: true };
  });
