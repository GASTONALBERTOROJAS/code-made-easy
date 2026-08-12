import { createServerFn } from "@tanstack/react-start";
import { db } from "../db/index";
import { dbConversionManufacturers, dbConversionManufacturerContacts } from "../db/migrations/schema";
import { eq, desc } from "drizzle-orm";

export const getConversionManufacturers = createServerFn({ method: "GET" }).handler(async () => {
  const manufacturers = await db.select().from(dbConversionManufacturers).orderBy(desc(dbConversionManufacturers.createdAt));
  const allContacts = await db.select().from(dbConversionManufacturerContacts);

  return manufacturers.map(m => {
    const contacts = allContacts.filter(c => c.manufacturerId === m.id);
    return {
      id: m.id,
      name: m.name || "",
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
        role: c.role || ""
      }))
    };
  });
});

export const addConversionManufacturer = createServerFn({ method: "POST" })
  .inputValidator((d: any) => d as any)
  .handler(async ({ data }: { data: any }) => {
    const newId = crypto.randomUUID();
    
    await db.insert(dbConversionManufacturers).values({
      id: newId,
      name: data.name,
      region: data.region,
      country: data.country,
      notes: data.notes,
      active: true,
      createdAt: new Date().toISOString(),
    });

    if (data.contacts && data.contacts.length > 0) {
      const contactsToInsert = data.contacts.map((c: any) => ({
        id: crypto.randomUUID(),
        manufacturerId: newId,
        name: c.name,
        country: c.country,
        phone: c.phone,
        email: c.email,
        role: c.role
      }));
      await db.insert(dbConversionManufacturerContacts).values(contactsToInsert);
    }

    return { success: true, id: newId, active: true };
  });

export const updateConversionManufacturer = createServerFn({ method: "POST" })
  .inputValidator((d: any) => d as any)
  .handler(async ({ data }: { data: any }) => {
    // Update main info
    await db.update(dbConversionManufacturers).set({
      name: data.name,
      region: data.region,
      country: data.country,
      notes: data.notes,
      active: data.active
    }).where(eq(dbConversionManufacturers.id, data.id));

    // Delete old contacts and insert new
    await db.delete(dbConversionManufacturerContacts).where(eq(dbConversionManufacturerContacts.manufacturerId, data.id));
    
    if (data.contacts && data.contacts.length > 0) {
      const contactsToInsert = data.contacts.map((c: any) => ({
        id: crypto.randomUUID(),
        manufacturerId: data.id,
        name: c.name,
        country: c.country,
        phone: c.phone,
        email: c.email,
        role: c.role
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
