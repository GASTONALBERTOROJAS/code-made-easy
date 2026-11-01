# Reglas del Proyecto - ERP Nordex

## 1. Módulos blindados (prohibido modificar)
No modifiques estos módulos sin autorización expresa del usuario:
- `src/routes/flanges/*` y sus funciones asociadas.
- `src/routes/steel/suppliers.tsx` y `src/functions/suppliers.ts`.
- `src/routes/conversion.tsx` y `src/routes/conversion/*`, incluidas sus funciones y componentes.
Si una tarea requiere tocarlos, DETENTE y pide confirmación.

## 2. Arquitectura real
- Framework: React 19 + TypeScript + Vite 7 + TanStack Start.
- Rutas (file-based): `src/routes/`.
- Server Functions: `src/functions/`, siempre con `createServerFn`. No crear endpoints `/api/`.
- Base de datos: PostgreSQL + Drizzle ORM.
  - Cliente: `src/db/index.ts`
  - Esquema: `src/db/migrations/schema.ts`
- Validación Zod: Colocalizada en `src/functions/*.ts` junto a cada Server Function (no existe archivo central validations.ts).
- Estilos: Tailwind CSS v4 en `src/styles.css`.
- Componentes base: `src/components/ui/`.
- Traducciones: `src/lib/i18n.tsx`, hook `useI18n()` (el hook `useLanguage` no existe).

## 3. Reglas de código
- Tipado estricto: no usar `any`. Declara tipos en parámetros, retornos y variables.
- Consultas: Drizzle tipado (`db.query` o `db.select()`). Evita SQL crudo salvo necesidad justificada.
- Edición: cambia solo los bloques necesarios. No reescribas archivos completos.
- Antes de dar un cambio por terminado: ejecuta `npm run typecheck` y verifica que no hay imports rotos.
- Todo dato que el usuario introduzca (input, select, dropdown) debe tener columna en `src/db/migrations/schema.ts`.

## 4. Estilo de respuesta
- Respuestas breves y orientadas a la acción.
- No generes checklists extensas antes de editar.
