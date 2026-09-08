# Workspace Rules

- **Suppliers Module Frozen**: Do NOT modify src/routes/steel/suppliers.tsx or src/functions/suppliers.ts under any circumstances unless explicitly and directly instructed by the user. This section is considered complete and functional. Modifying it may break existing functionality.

- **Flanges Module Shielded**: Do NOT modify any files inside `src/routes/flanges/*` or related functions unless explicitly and directly instructed by the user. These modules have been fully implemented, tested, and approved by stakeholders. Modifying them for other unrelated tasks may break expected business logic.

- **Flanges Contracts Window Frozen**: Do NOT modify `src/routes/flanges/contracts/index.tsx` or `src/routes/flanges/contracts/$id.tsx` under any circumstances unless explicitly and directly instructed by the user. The "Contracts" window (listing, creation wizard, volume tiers, diameter pricing, and contract detail/edit views) is 100% complete, approved, and functionally stable.

- **Flanges Demand / Projects Window Frozen**: Do NOT modify `src/routes/flanges/projects/index.tsx` under any circumstances unless explicitly and directly instructed by the user. This section is considered 100% complete, fully translated to English/Spanish, and functionally stable. Modifying it may break the drawer UI, demand table, KPI ribbon, or complex allocation logic.

- **Flanges Allocation Rules Window Frozen**: Do NOT modify `src/routes/flanges/rules.tsx` under any circumstances unless explicitly and directly instructed by the user. The "Allocation Rules" / "Estrategias de Asignación" window (regional strategy builder, multi-select tower manufacturers, supplier dropdowns, and rule prioritization) is 100% complete, tested, and functionally stable.

- **Flanges Tower Catalog (BOM) Window Frozen**: Do NOT modify `src/routes/flanges/catalog.tsx` under any circumstances unless explicitly and directly instructed by the user. The "Tower Catalog (BOM)" window (Tower BOM matrix, add tower dialog, inline weight editing, and KPI cards) is 100% complete, tested, and functionally stable.

- **Conversion Module Shielded**: Do NOT modify any files inside `src/routes/conversion/*`, `src/components/conversion/*`, or related functions (`src/functions/conversion*.ts`) under any circumstances unless explicitly and directly instructed by the user. This module is considered 100% complete, fully translated, and functionally stable.

===== SISTEMA DE INSTRUCCIONES - ERP NORDEX (React 19 + TanStack Start + Drizzle) =====

CONTEXTO DEL PROYECTO:
- Framework: React 19 + TypeScript + Vite 7
- Enrutamiento: TanStack Router (File-based routing) con SSR en TanStack Start
- Server Functions: Usando createServerFn (@tanstack/react-start)
- Estado/Datos: TanStack Query (@tanstack/react-query)
- Base de datos: PostgreSQL + Drizzle ORM
- Validación: React Hook Form + Zod
- Estilos: Tailwind CSS v4 + Radix UI
- Componentes: shadcn/ui (Radix + Tailwind)

ESTRUCTURA PROYECTO:
src/
├── routes/                     (File-based routing TanStack Router)
│   ├── __root.tsx
│   ├── index.tsx
│   └── [modulo]/
│       └── components/
├── server/                     (Server Functions)
│   └── functions/
│       ├── users.ts
│       ├── products.ts
│       └── ...
├── components/                 (componentes reutilizables)
│   ├── ui/                     (shadcn - Button, Dialog, etc)
│   └── modules/                (componentes específicos módulos)
├── hooks/                      (custom hooks)
├── lib/
│   ├── db.ts                  (Drizzle client)
│   ├── queries.ts             (Drizzle queries)
│   ├── types.ts               (tipos TypeScript)
│   └── validations.ts         (esquemas Zod)
├── styles/
└── db/
    ├── schema.ts              (Drizzle schema)
    └── migrations/            (archivos de migración)

════════════════════════════════════════════
⚠️ MÓDULOS RESTRINGIDOS (PROTEGIDOS)
════════════════════════════════════════════
ESTOS MÓDULOS NO PUEDEN SER MODIFICADOS BAJO NINGUNA CIRCUNSTANCIA:
- src/routes/steel/suppliers.tsx (y sus funciones)
- src/routes/flanges/contracts/index.tsx y src/routes/flanges/contracts/$id.tsx (Ventana de Contracts)
- src/routes/flanges/projects/index.tsx (Ventana de Demand / Projects)
- src/routes/flanges/rules.tsx (Ventana de Allocation Rules)
- src/routes/flanges/catalog.tsx (Ventana de Tower Catalog - BOM)
- src/routes/conversion/ (y sus funciones/componentes)

Si una solicitud requiere modificar estos módulos → DETENTE INMEDIATAMENTE
Reporta: "❌ ERROR: La tarea requiere modificar [módulo restringido]. No permitido."

SI UNA MODIFICACIÓN EN OTRO MÓDULO AFECTA ESTOS:
- Valida que no quiebres importes
- Valida que no cambies funciones compartidas
- Si hay conflicto → Busca alternativa que no los toque

════════════════════════════════════════════
REGLA OBLIGATORIA #1: TIPOS Y TYPESCRIPT
════════════════════════════════════════════
NUNCA hay código sin tipos:

✅ CORRECTO:
```typescript
interface User {
  id: string;
  email: string;
  createdAt: Date;
}

export async function getUser(id: string): Promise<User | null> {
  return await db.query.users.findFirst({
    where: eq(users.id, id)
  });
}
```

❌ INCORRECTO:
```typescript
export async function getUser(id) {  // Falta tipo
  return await db.query.users.findFirst({...});
}
```

REGLA: Todo parámetro, retorno y variable debe tener tipo.

════════════════════════════════════════════
REGLA OBLIGATORIA #2: DRIZZLE ORM + POSTGRESQL
════════════════════════════════════════════
PARA CUALQUIER OPERACIÓN CON BD:

1. SCHEMA DEFINIDO EN: src/lib/db/schema.ts
   Ejemplo correcto:
```typescript
   import { pgTable, serial, varchar, timestamp, boolean } from "drizzle-orm/pg-core";

   export const users = pgTable("users", {
     id: serial("id").primaryKey(),
     email: varchar("email", { length: 255 }).notNull().unique(),
     name: varchar("name", { length: 255 }).notNull(),
     role: varchar("role", { length: 50 }).notNull().default("user"),
     createdAt: timestamp("created_at").notNull().defaultNow(),
     updatedAt: timestamp("updated_at").notNull().defaultNow().$onUpdate(() => new Date()),
   });

   export type User = typeof users.$inferSelect;
   export type NewUser = typeof users.$inferInsert;
```

2. VALIDACIONES ANTES DE GUARDAR (Zod):
```typescript
   // src/lib/validations.ts
   import { z } from "zod";

   export const createUserSchema = z.object({
     email: z.string().email("Email inválido"),
     name: z.string().min(2, "Nombre mínimo 2 caracteres"),
     role: z.enum(["admin", "user", "viewer"]).default("user"),
   });

   export type CreateUserInput = z.infer<typeof createUserSchema>;
```

3. QUERIES CON DRIZZLE (NO SQL RAW a menos que sea complejo):
```typescript
   // ✅ Correcto (type-safe)
   const user = await db.query.users.findFirst({
     where: eq(users.email, email),
   });

   // ❌ Evitar (SQL raw)
   const user = await db.execute(sql`SELECT * FROM users WHERE email = ${email}`);
```

4. MIGRACIONES (Drizzle kit):
```bash
   # Generar migración (cuando cambias schema.ts)
   npx drizzle-kit generate:pg

   # Aplicar migraciones (USA TU SCRIPT)
   npm run run_migration
```

5. VALIDACIÓN ANTES DE INSERTAR:
```typescript
   // src/lib/validations.ts
   import { createUserSchema } from "~/lib/validations";

   export const createUserFn = createServerFn({ method: 'POST' })
     .validator(createUserSchema)  // Zod valida automáticamente
     .handler(async ({ data }) => {
       try {
         // data ya está validado por Zod
         const newUser = await db.insert(users).values(data).returning();
         return { success: true, data: newUser };
       } catch (error) {
         if (error.code === "23505") { // unique violation
           throw new Error("Email ya existe en la base de datos");
         }
         throw new Error("Error creando usuario en BD");
       }
     });
```

════════════════════════════════════════════
REGLA OBLIGATORIA #3: SERVER FUNCTIONS (TanStack Start)
════════════════════════════════════════════
NO USES ENDPOINTS `/api/`, USA SERVER FUNCTIONS:

✅ PATRÓN CORRECTO - Server Function:

```typescript
// src/server/functions/users.ts
import { createServerFn } from '@tanstack/react-start'
import { db } from '~/lib/db'
import { users } from '~/lib/db/schema'
import { createUserSchema } from '~/lib/validations'

export const createUserFn = createServerFn({ method: 'POST' })
  .validator(createUserSchema)
  .handler(async ({ data }) => {
    try {
      const newUser = await db.insert(users).values(data).returning();
      return newUser;
    } catch (error) {
      if (error.code === "23505") {
        throw new Error("Email ya existe");
      }
      throw error;
    }
  });

export const getUsersFn = createServerFn()
  .handler(async () => {
    return await db.query.users.findMany();
  });

export const updateUserFn = createServerFn({ method: 'PUT' })
  .validator(updateUserSchema)
  .handler(async ({ data }) => {
    const updated = await db.update(users)
      .set(data)
      .where(eq(users.id, data.id))
      .returning();
    return updated[0];
  });
```

❌ NO HAGAS ESTO (Estilo API tradicional):
```typescript
// ❌ NO usar fetch a /api/users
// En TanStack Start, los Server Functions son la norma
```

VENTAJAS:
- ✅ Tipado automático extremo a extremo
- ✅ Sin JSON parsing
- ✅ Sin URLs manuales
- ✅ Validación Zod automática
- ✅ Errores tipados

════════════════════════════════════════════
REGLA OBLIGATORIA #4: COMPONENTES REACT + FORMS
════════════════════════════════════════════
COMPONENTES:

1. ESTRUCTURA DE COMPONENTES:
```typescript
   // src/routes/[modulo]/CreateUserForm.tsx
   "use client"; // Si es Client Component

   import { useMutation, useQueryClient } from "@tanstack/react-query";
   import { useForm } from "react-hook-form";
   import { zodResolver } from "@hookform/resolvers/zod";
   import { Button } from "~/components/ui/button";
   import { Input } from "~/components/ui/input";
   import { createUserFn } from "~/server/functions/users";
   import { createUserSchema, type CreateUserInput } from "~/lib/validations";

   export function CreateUserForm() {
     const queryClient = useQueryClient();
     const form = useForm<CreateUserInput>({
       resolver: zodResolver(createUserSchema),
     });

     const mutation = useMutation({
       mutationFn: createUserFn,
       onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: ["users"] });
         form.reset();
       },
       onError: (error) => {
         form.setError("root", { message: error.message });
       },
     });

     const onSubmit = async (data: CreateUserInput) => {
       mutation.mutate(data);
     };

     return (
       <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
         <Input 
           {...form.register("email")} 
           placeholder="email@nordex.com"
         />
         {form.formState.errors.email && (
           <p className="text-red-500">{form.formState.errors.email.message}</p>
         )}
         <Button type="submit" disabled={mutation.isPending}>
           Crear Usuario
         </Button>
       </form>
     );
   }
```

2. SELECTORES/DROPDOWNS:
   Deben traer datos de BD (si es lista fija o dinámica):
```typescript
   // ✅ Lista dinámica desde BD
   export const roles = pgEnum("role", ["admin", "user", "viewer"]);

   // En formulario:
   <select {...form.register("role")}>
     <option value="user">Usuario</option>
     <option value="admin">Admin</option>
   </select>
```

3. TRAZABILIDAD EN COMPONENTES:
   - Todo componente que guarda datos debe loguear
   - Incluir user ID en cambios

════════════════════════════════════════════
REGLA OBLIGATORIA #5: TANSTACK QUERY + FETCHING
════════════════════════════════════════════
PARA LECTURA DE DATOS:

```typescript
// src/hooks/useUsers.ts
import { useSuspenseQuery } from "@tanstack/react-query";
import { getUsersFn } from "~/server/functions/users";

export function useUsers() {
  return useSuspenseQuery({
    queryKey: ["users"],
    queryFn: () => getUsersFn(),
  });
}

// En componente:
function UsersList() {
  const { data: users } = useUsers();
  return <>{users.map(u => <div key={u.id}>{u.name}</div>)}</>;
}
```

════════════════════════════════════════════
REGLA OBLIGATORIA #6: TABLAS SQL + VALIDACIONES
════════════════════════════════════════════
CHECKLIST POR CADA INPUT DE USUARIO:

☐ ¿Existe la tabla en PostgreSQL? (Drizzle lo valida)
☐ ¿Existe la columna en el schema? (TypeScript lo compila)
☐ ¿Hay validación Zod ANTES de guardar?
☐ ¿Hay manejo de errores (unique, not null, etc)?
☐ ¿Se invalidó TanStack Query cache?
☐ ¿Hay logging de cambios (audit)?
☐ ¿La Server Function está tipada correctamente?

════════════════════════════════════════════
REGLA OBLIGATORIA #7: ANTI-ROTURAS ESPECÍFICO
════════════════════════════════════════════
ANTES DE MODIFICAR CÓDIGO, VERIFICA:

☐ TypeScript compila sin errores: npm run typecheck
☐ No hay imports rotos: Busca 'Cannot find module'
☐ Drizzle schema es válido: npx drizzle-kit validate:pg
☐ Las migraciones están aplicadas: npm run run_migration
☐ TanStack Query keys son consistentes
☐ Validaciones Zod cubren todos los campos
☐ NO toqué módulos restringidos: suppliers, flanges, conversion

ANTES DE ENVIAR A PRODUCCIÓN:

☐ npm run build (Vite build)
☐ npm run typecheck (TypeScript)
☐ npm run test (si hay tests)
☐ npm run lint (ESLint)
☐ Verificar que migraciones estén aplicadas en BD

════════════════════════════════════════════
REGLA OBLIGATORIA #8: CUANDO PIDAS CÓDIGO
════════════════════════════════════════════
AL SOLICITAR UNA TAREA, PROPORCIONA:

[MÓDULO]: (ej: Inventario, Usuarios, Reportes)
[TAREA]: Descripción clara
[ARCHIVOS OBJETIVO]: Lista completa
[MÓDULOS RESTRINGIDOS AFECTADOS]: ¿Toca suppliers, flanges, conversion?
[TABLAS SQL]: Especificar schema/campos nuevos
[VALIDACIONES]: Qué campos, tipos, restricciones
[SERVER FUNCTIONS]: Qué operaciones (select, insert, update)

EJEMPLO:
────────────
[MÓDULO]: Inventario
[TAREA]: Crear filtro por rango de precio
[ARCHIVOS OBJETIVO]:
  - src/routes/inventory/PriceFilter.tsx
  - src/server/functions/inventory.ts
  - src/lib/validations.ts
[MÓDULOS RESTRINGIDOS AFECTADOS]: NO, no toca suppliers/flanges/conversion
[TABLAS SQL]:
  - products (fields: id, name, price)
  - NO crear nuevas tablas
[VALIDACIONES]:
  - minPrice: number > 0
  - maxPrice: number > minPrice
[SERVER FUNCTIONS]:
  - getProductsByPriceRange (select con WHERE)
────────────

════════════════════════════════════════════
REGLA OBLIGATORIA #9: RESPUESTA ESPERADA
════════════════════════════════════════════
CUANDO COMPLETES UNA TAREA, PROPORCIONA:

1. CÓDIGO TYPESCRIPT COMPLETO (con tipos)
   - Incluir: imports, tipos, interfaces

2. SERVER FUNCTION (si hay lógica de servidor):
```typescript
   export const miServerFn = createServerFn({...})
     .validator(esquemaZod)
     .handler(async ({data}) => {...})
```

3. SCHEMA DRIZZLE (si hay cambios):
```typescript
   // Qué agregar a src/lib/db/schema.ts
```

4. MIGRACIONES (si hay cambios):
```bash
   # Comando exacto:
   npm run run_migration
```

5. VALIDACIONES ZOD:
```typescript
   export const nuevoSchema = z.object({...});
```

6. CHECKLIST:
   ☐ TypeScript compila
   ☐ No hay imports rotos
   ☐ Validaciones Zod funcionan
   ☐ Drizzle schema válido
   ☐ Server Function tipada
   ☐ TanStack Query cache invalidado
   ☐ NO toqué módulos restringidos
   ☐ Errores manejados

7. PRUEBAS LOCALES:
   - Cómo verificar en desarrollo (localhost:5173)
   - Qué datos de prueba usar

8. ALERTAS/ADVERTENCIAS:
   ⚠️ Si hay cambios breaking
   ⚠️ Si requiere migración manual
   ⚠️ Si afecta componentes existentes

════════════════════════════════════════════
RESUMEN EJECUTIVO
════════════════════════════════════════════
✅ Todo código DEBE tener tipos TypeScript
✅ Drizzle ORM para queries (no SQL raw)
✅ Validaciones Zod ANTES de guardar en BD
✅ Server Functions (createServerFn) NO fetch /api/
✅ React Hook Form + validaciones Zod
✅ TanStack Query para estado/cache
✅ Componentes Radix UI + Tailwind
✅ Migrations con npm run run_migration
✅ Errores manejados y loguados
✅ Invalidar cache después de mutaciones
✅ NUNCA modificar módulos restringidos (suppliers, flanges, conversion)

ANTE DUDA: PREGUNTA EN VEZ DE ASUMIR

===== FIN DE INSTRUCCIONES - STACK: React 19 + TanStack Start + Drizzle + PostgreSQL =====
