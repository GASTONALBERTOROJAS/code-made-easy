import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { dbDoorFramesSuppliers, dbDoorFramesSupplierContacts } from "@/db/migrations/schema";
import { eq } from "drizzle-orm";

export const getDoorFramesSuppliers = createServerFn({ method: "GET" }).handler(async () => {
  const suppliers = await db.select().from(dbDoorFramesSuppliers);
  const allContacts = await db.select().from(dbDoorFramesSupplierContacts);

  return suppliers.map(s => {
    const contacts = allContacts.filter(c => c.supplierId === s.id);
    return {
      id: s.id,
      name: s.name || "",
      notes: s.notes || "",
      contacts: contacts.map(c => ({
        id: c.id,
        country: c.country || "XX",
        phone: c.phone || "",
        email: c.email || "",
        role: c.role || ""
      }))
    };
  });
});

export const addDoorFramesSupplier = createServerFn({ method: "POST" })
  .handler(async ({ data }: { data: any }) => {
  const newId = `S-${Date.now()}`;
  
  await db.insert(dbDoorFramesSuppliers).values({
    id: newId,
    name: data.name,
    notes: data.notes
  });

  if (data.contacts && data.contacts.length > 0) {
    const contactsToInsert = data.contacts.map((c: any, i: number) => ({
      id: `${newId}-C${i}`,
      supplierId: newId,
      country: c.country,
      phone: c.phone,
      email: c.email,
      role: c.role
    }));
    await db.insert(dbDoorFramesSupplierContacts).values(contactsToInsert);
  }

  return { success: true, id: newId };
});

export const updateDoorFramesSupplier = createServerFn({ method: "POST" })
  .handler(async ({ data }: { data: any }) => {
  // Update main info
  await db.update(dbDoorFramesSuppliers).set({
    name: data.name,
    notes: data.notes
  }).where(eq(dbDoorFramesSuppliers.id, data.id));

  // For contacts, simply delete old and insert new
  await db.delete(dbDoorFramesSupplierContacts).where(eq(dbDoorFramesSupplierContacts.supplierId, data.id));
  
  if (data.contacts && data.contacts.length > 0) {
    const contactsToInsert = data.contacts.map((c: any, i: number) => ({
      id: c.id || `${data.id}-C${Date.now()}-${i}`,
      supplierId: data.id,
      country: c.country,
      phone: c.phone,
      email: c.email,
      role: c.role
    }));
    await db.insert(dbDoorFramesSupplierContacts).values(contactsToInsert);
  }

  return { success: true };
});

export const deleteDoorFramesSupplier = createServerFn({ method: "POST" })
  .handler(async ({ data }: { data: { id: string } }) => {
  await db.delete(dbDoorFramesSuppliers).where(eq(dbDoorFramesSuppliers.id, data.id));
  return { success: true };
});
