import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { dbInternalsSuppliers, dbInternalsSupplierContacts } from "@/db/migrations/schema";
import { eq } from "drizzle-orm";

export const getInternalsSuppliers = createServerFn({ method: "GET" }).handler(async () => {
  const suppliers = await db.select().from(dbInternalsSuppliers);
  const allContacts = await db.select().from(dbInternalsSupplierContacts);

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

export const addInternalsSupplier = createServerFn({ method: "POST" }).handler(async ({ data }: { data: any }) => {
  const newId = `S-${Date.now()}`;
  
  await db.insert(dbInternalsSuppliers).values({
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
    await db.insert(dbInternalsSupplierContacts).values(contactsToInsert);
  }

  return { success: true, id: newId };
});

export const updateInternalsSupplier = createServerFn({ method: "POST" }).handler(async ({ data }: { data: any }) => {
  // Update main info
  await db.update(dbInternalsSuppliers).set({
    name: data.name,
    notes: data.notes
  }).where(eq(dbInternalsSuppliers.id, data.id));

  // For contacts, simply delete old and insert new (simpler since it's a small list)
  await db.delete(dbInternalsSupplierContacts).where(eq(dbInternalsSupplierContacts.supplierId, data.id));
  
  if (data.contacts && data.contacts.length > 0) {
    const contactsToInsert = data.contacts.map((c: any, i: number) => ({
      id: c.id || `${data.id}-C${Date.now()}-${i}`,
      supplierId: data.id,
      country: c.country,
      phone: c.phone,
      email: c.email,
      role: c.role
    }));
    await db.insert(dbInternalsSupplierContacts).values(contactsToInsert);
  }

  return { success: true };
});

export const deleteInternalsSupplier = createServerFn({ method: "POST" }).handler(async ({ data }: { data: { id: string } }) => {
  await db.delete(dbInternalsSuppliers).where(eq(dbInternalsSuppliers.id, data.id));
  return { success: true };
});
