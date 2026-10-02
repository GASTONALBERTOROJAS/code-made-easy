import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { dbInternalsSuppliers, dbInternalsSupplierContacts, dbInternalsContracts } from "@/db/migrations/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { type Supplier, type SupplierContact } from "@/lib/types";

// --- VALIDATION SCHEMAS ---
const supplierContactInputSchema = z.object({
  id: z.string().optional(),
  country: z.string().min(1, "El país es obligatorio"),
  phone: z.string().optional(),
  email: z.string().optional(),
  role: z.string().optional(),
  name: z.string().optional(),
});

export const addSupplierInputSchema = z.object({
  name: z.string().min(2, "El nombre debe tener al menos 2 caracteres"),
  notes: z.string().optional(),
  country: z.string().optional(),
  incoterm: z.string().optional(),
  status: z.string().optional(),
  categories: z.array(z.string()).optional(),
  contacts: z.array(supplierContactInputSchema).optional(),
});

export const updateSupplierInputSchema = addSupplierInputSchema.extend({
  id: z.string(),
});

export const deleteSupplierInputSchema = z.object({
  id: z.string(),
});

// --- SERVER FUNCTIONS ---
export const getInternalsSuppliers = createServerFn({ method: "GET" }).handler(async (): Promise<Supplier[]> => {
  try {
    const suppliers = await db.select().from(dbInternalsSuppliers);
    const allContacts = await db.select().from(dbInternalsSupplierContacts);
    const allContracts = await db
      .select({ supplierName: dbInternalsContracts.supplierName, status: dbInternalsContracts.status })
      .from(dbInternalsContracts);

    return suppliers.map(s => {
      const contacts = allContacts.filter(c => c.supplierId === s.id);
      const activeContracts = allContracts.filter(c => c.supplierName === s.name && c.status === "Active").length;
      
      let parsedCategories: string[] = [];
      if (s.categories) {
        try {
          parsedCategories = JSON.parse(s.categories);
        } catch {
          parsedCategories = s.categories.split(",").map(c => c.trim()).filter(Boolean);
        }
      }

      return {
        id: s.id,
        name: s.name || "",
        notes: s.notes || "",
        country: s.country || "",
        incoterm: s.incoterm || "EXW",
        status: s.status || "active",
        categories: parsedCategories,
        contacts: contacts.map(c => ({
          id: c.id,
          country: c.country || "XX",
          phone: c.phone || "",
          email: c.email || "",
          role: c.role || "",
          name: c.name || ""
        })),
        activeContracts
      };
    });
  } catch (error) {
    console.error("Database query failed, returning empty suppliers list:", error);
    return [];
  }
});

export const getInternalsSuppliersByCategory = createServerFn({ method: "GET" })
  .inputValidator((d: { category: string }) => z.object({ category: z.string() }).parse(d))
  .handler(async ({ data }): Promise<Supplier[]> => {
    const all = await getInternalsSuppliers();
    return all.filter(s => s.categories && s.categories.includes(data.category));
  });

export const addInternalsSupplier = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof addSupplierInputSchema>) => addSupplierInputSchema.parse(d))
  .handler(async ({ data }) => {
    const newId = `S-${Date.now()}`;
    
    await db.insert(dbInternalsSuppliers).values({
      id: newId,
      name: data.name,
      notes: data.notes || "",
      country: data.country || "",
      incoterm: data.incoterm || "EXW",
      status: data.status || "active",
      categories: JSON.stringify(data.categories || []),
    });

    if (data.contacts && data.contacts.length > 0) {
      const contactsToInsert = data.contacts.map((c, i) => ({
        id: `${newId}-C${i}`,
        supplierId: newId,
        country: c.country,
        phone: c.phone || "",
        email: c.email || "",
        role: c.role || "",
        name: c.name || "",
      }));
      await db.insert(dbInternalsSupplierContacts).values(contactsToInsert);
    }

    return { success: true, id: newId };
  });

export const updateInternalsSupplier = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof updateSupplierInputSchema>) => updateSupplierInputSchema.parse(d))
  .handler(async ({ data }) => {
    await db.update(dbInternalsSuppliers).set({
      name: data.name,
      notes: data.notes || "",
      country: data.country || "",
      incoterm: data.incoterm || "EXW",
      status: data.status || "active",
      categories: JSON.stringify(data.categories || []),
    }).where(eq(dbInternalsSuppliers.id, data.id));

    await db.delete(dbInternalsSupplierContacts).where(eq(dbInternalsSupplierContacts.supplierId, data.id));
    
    if (data.contacts && data.contacts.length > 0) {
      const contactsToInsert = data.contacts.map((c, i) => ({
        id: c.id || `${data.id}-C${Date.now()}-${i}`,
        supplierId: data.id,
        country: c.country,
        phone: c.phone || "",
        email: c.email || "",
        role: c.role || "",
        name: c.name || "",
      }));
      await db.insert(dbInternalsSupplierContacts).values(contactsToInsert);
    }

    return { success: true };
  });

export const deleteInternalsSupplier = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof deleteSupplierInputSchema>) => deleteSupplierInputSchema.parse(d))
  .handler(async ({ data }) => {
    await db.delete(dbInternalsSuppliers).where(eq(dbInternalsSuppliers.id, data.id));
    return { success: true };
  });
