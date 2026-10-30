import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { dbFlangesSuppliers, dbFlangesSupplierContacts } from "@/db/migrations/schema";
import { eq } from "drizzle-orm";

export const getFlangesSuppliers = createServerFn({ method: "GET" }).handler(async () => {
  const suppliers = await db.select().from(dbFlangesSuppliers);
  const allContacts = await db.select().from(dbFlangesSupplierContacts);

  return suppliers.map(s => {
    const contacts = allContacts.filter(c => c.supplierId === s.id);
    return {
      id: s.id,
      name: s.name || "",
      notes: s.notes || "",
      componentType: s.componentType || "flanges",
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

export const addFlangesSupplier = createServerFn({ method: "POST" })
  .inputValidator((d: any) => d as any)
  .handler(async ({ data }: { data: any }) => {
  const newId = `S-${Date.now()}`;
  
  await db.insert(dbFlangesSuppliers).values({
    id: newId,
    name: data.name,
    notes: data.notes,
    componentType: data.componentType || "flanges"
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
    await db.insert(dbFlangesSupplierContacts).values(contactsToInsert);
  }

  return { success: true, id: newId };
});

export const updateFlangesSupplier = createServerFn({ method: "POST" })
  .inputValidator((d: any) => d as any)
  .handler(async ({ data }: { data: any }) => {
  // Update main info
  await db.update(dbFlangesSuppliers).set({
    name: data.name,
    notes: data.notes,
    componentType: data.componentType || "flanges"
  }).where(eq(dbFlangesSuppliers.id, data.id));

  // For contacts, simply delete old and insert new
  await db.delete(dbFlangesSupplierContacts).where(eq(dbFlangesSupplierContacts.supplierId, data.id));
  
  if (data.contacts && data.contacts.length > 0) {
    const contactsToInsert = data.contacts.map((c: any, i: number) => ({
      id: c.id || `${data.id}-C${Date.now()}-${i}`,
      supplierId: data.id,
      country: c.country,
      phone: c.phone,
      email: c.email,
      role: c.role
    }));
    await db.insert(dbFlangesSupplierContacts).values(contactsToInsert);
  }

  return { success: true };
});

export const deleteFlangesSupplier = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data }: { data: { id: string } }) => {
  await db.delete(dbFlangesSuppliers).where(eq(dbFlangesSuppliers.id, data.id));
  return { success: true };
});
