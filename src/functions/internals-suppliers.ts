import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import {
  dbInternalsSuppliers,
  dbInternalsSupplierContacts,
  dbInternalsContracts,
  dbInternalsCategories,
} from "@/db/migrations/schema";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
  INTERNALS_COMPONENTS,
  type InternalsComponentDef,
  type InternalsLogisticsDestination,
  type Supplier,
} from "@/lib/types";

let internalsCategoriesEnsured = false;

async function ensureInternalsCategoriesSchema(): Promise<void> {
  if (internalsCategoriesEnsured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_categories" (
        "id" text PRIMARY KEY,
        "name" text NOT NULL UNIQUE,
        "destination" text NOT NULL DEFAULT 'Tower Manufacturer',
        "group_name" text NOT NULL DEFAULT 'Custom Internals',
        "default_unit" text NOT NULL DEFAULT 'Set',
        "is_custom" boolean NOT NULL DEFAULT false,
        "created_at" text NOT NULL
      )
    `);

    const countRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(dbInternalsCategories);

    if ((countRows[0]?.count ?? 0) === 0) {
      const now = new Date().toISOString();
      for (const comp of INTERNALS_COMPONENTS) {
        await db
          .insert(dbInternalsCategories)
          .values({
            id: comp.id,
            name: comp.name,
            destination: comp.destination,
            groupName: comp.category,
            defaultUnit: comp.defaultUnit,
            isCustom: false,
            createdAt: now,
          })
          .onConflictDoNothing();
      }
    }

    internalsCategoriesEnsured = true;
  } catch (err: unknown) {
    console.warn("[internals] ensureInternalsCategoriesSchema failed:", err instanceof Error ? err.message : String(err));
  }
}

export const createInternalsCategorySchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters").max(80),
  destination: z.enum(["Tower Manufacturer", "Direct to Site"]).default("Tower Manufacturer"),
  groupName: z.string().trim().min(2).max(60).default("Custom Internals"),
  defaultUnit: z.string().trim().min(1).max(20).default("Set"),
});

export type CreateInternalsCategoryInput = z.infer<typeof createInternalsCategorySchema>;

export const getInternalsCategories = createServerFn({ method: "GET" }).handler(
  async (): Promise<InternalsComponentDef[]> => {
    await ensureInternalsCategoriesSchema();
    try {
      const rows = await db
        .select()
        .from(dbInternalsCategories)
        .orderBy(asc(dbInternalsCategories.isCustom), asc(dbInternalsCategories.createdAt), asc(dbInternalsCategories.name));

      if (rows.length === 0) {
        return [...INTERNALS_COMPONENTS];
      }

      // Preserve canonical order of built-in components first, then custom categories
      const canonicalOrder = new Map<string, number>(
        INTERNALS_COMPONENTS.map((c, idx) => [c.name.toLowerCase(), idx])
      );

      return rows
        .map((r): InternalsComponentDef => ({
          id: r.id,
          name: r.name,
          destination: (r.destination === "Direct to Site"
            ? "Direct to Site"
            : "Tower Manufacturer") as InternalsLogisticsDestination,
          category: r.groupName || "Custom Internals",
          defaultUnit: r.defaultUnit || "Set",
        }))
        .sort((a, b) => {
          const oa = canonicalOrder.get(a.name.toLowerCase()) ?? 999;
          const ob = canonicalOrder.get(b.name.toLowerCase()) ?? 999;
          if (oa !== ob) return oa - ob;
          return a.name.localeCompare(b.name);
        });
    } catch (err: unknown) {
      console.warn("[internals] getInternalsCategories fallback:", err instanceof Error ? err.message : String(err));
      return [...INTERNALS_COMPONENTS];
    }
  }
);

export const createInternalsCategory = createServerFn({ method: "POST" })
  .inputValidator((d: CreateInternalsCategoryInput) => createInternalsCategorySchema.parse(d))
  .handler(async ({ data }): Promise<InternalsComponentDef> => {
    await ensureInternalsCategoriesSchema();
    const cleanName = data.name.trim();
    const existingRows = await db.select().from(dbInternalsCategories);
    const dup = existingRows.find((r) => r.name.toLowerCase() === cleanName.toLowerCase());
    if (dup) {
      throw new Error(`Category "${dup.name}" already exists.`);
    }

    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48);
    const id = `${slug || "custom"}-${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    await db.insert(dbInternalsCategories).values({
      id,
      name: cleanName,
      destination: data.destination,
      groupName: data.groupName || "Custom Internals",
      defaultUnit: data.defaultUnit || "Set",
      isCustom: true,
      createdAt: now,
    });

    return {
      id,
      name: cleanName,
      destination: data.destination,
      category: data.groupName || "Custom Internals",
      defaultUnit: data.defaultUnit || "Set",
    };
  });

// --- VALIDATION SCHEMAS ---
const supplierContactInputSchema = z.object({
  id: z.string().optional(),
  country: z.string().min(1, "Country is required"),
  phone: z.string().optional(),
  email: z.string().optional(),
  role: z.string().optional(),
  name: z.string().optional(),
});

export const addSupplierInputSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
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
