# Flanges Allocation Rules — Propuesta de Regiones Dinámicas y Feedback Pendiente

> **Estado:** Pendiente de respuesta / validación de la compañera de Procurement.  
> **Palabra clave para retomar:** `ALLOCATION REGIONS FEEDBACK`  
> **Fecha:** 04/09/2026

---

## 1. Contexto y Mensaje Recibido de la Compañera

La compañera planteó la siguiente necesidad para la sección de **Allocation Rules**:
```text
"Regarding the Allocation Rules section, you only need to adjust the regions according to the Supplier Base structure I shared. As long as I can select suppliers and define their allocation sequence within those regions, the logic should work for our process.
For example, instead of the current regional structure, the regions should be:
DE / DK / PL
ES / PT
IT / GR
TUR
APAC
China
Then I can define the supplier priority within each region according to the agreed business rules.
As for Turkey (TUR), you only need to add one additional condition:
If the project is delivered to a European country, it should be treated as an Export project.
If the project is delivered within Turkey, it should be treated as a Domestic project.
Based on that condition, the corresponding supplier allocation rule can be applied.
Regarding the supplier allocation sequence itself, I can see that you have already implemented the priority order functionality, and that should be sufficient for our needs."
```

---

## 2. Análisis Técnico y Principio de Escalabilidad

### ¿Por qué NO debemos "quemar" en código etiquetas como `DE / DK / PL` o `ES / PT`?
1. **Pérdida de flexibilidad:** Si en 6 meses Nordex reorganiza la distribución (por ejemplo, agrupa Dinamarca con Suecia/Noruega, o separa Polonia), una lista fija en código requeriría cambios de programación y despliegues.
2. **La física logística real:** Las bridas se envían **al fabricante de la torre (torrero)**, no directamente al parque eólico. Las regiones que ella menciona representan clústeres donde se ubican las fábricas de torres.

### Solución acordada (Configuración Dinámica en UI):
En lugar de forzar botones estáticos con nombres rígidos:
1. **Selección multi-país y multi-torrero:**
   - La usuaria puede seleccionar directamente los países que componen su grupo (ej. marcar *Alemania, Dinamarca y Polonia* para su clúster `DE / DK / PL`).
   - O seleccionar los torreros específicos de esa zona.
2. **Nombre libre / autogenerado de la regla:**
   - La usuaria puede bautizar la regla con el nombre que prefiera (ej. `"DE / DK / PL Strategy"`, `"Iberia Strategy"`).
3. **Manejo del caso especial de Turquía (`TUR`):**
   - **Domestic:** Fábrica en Turquía + Parque eólico entregado en Turquía (aplica exigencias de contenido local *Yerli Malı* ➔ prioridad a proveedores turcos).
   - **Export:** Fábrica en Turquía + Parque eólico entregado en Europa (régimen DİR de exportación ➔ prioridad a proveedores globales/europeos).
4. **Asignación de prioridades y cuotas:**
   - Para cada regla/bloque, seleccionar los contratos de proveedores, ordenar su prioridad (#1, #2, #3), asignar cupo máximo en sets y lead time.

---

## 3. Mensaje Enviado a la Compañera

Se le remitió la siguiente respuesta para alinear la visión y validar el diseño:

> *"Hi [Name],*  
> *I completely understand the logic you need. However, instead of hardcoding fixed buttons with fixed names like `DE / DK / PL` or `ES / PT` in the code, we’ve designed the tool to give you full flexibility.*  
> *You can create these exact regional groups yourself directly in the UI:*  
> *1. When creating an allocation rule, you can multi-select the countries (e.g., check Germany, Denmark, and Poland) or select the specific tower manufacturers located there.*  
> *2. You can name the rule whatever you prefer (e.g. 'DE / DK / PL Strategy').*  
> *3. For Turkey, you can select Turkey as the manufacturer base and set the Market Type condition to either **Domestic** (wind farms delivered within Turkey) or **Export** (wind farms delivered to Europe).*  
> *4. Finally, you can select the suppliers, assign their priority (#1, #2, #3), set maximum quotas in sets, and adjust lead times.*  
> *This approach gives you the exact same result, but ensures the system remains scalable so you can add, change, or combine countries in the future without needing development changes.*  
> *Let me know if this works for you or if you want to walk through an example together!"*

---

## 4. Tareas Técnicas Pendientes al Recibir Confirmación

* [ ] Eliminar la opción `"Global"` del desplegable de regiones en el bloque de acciones de `src/routes/flanges/rules.tsx`.
* [ ] Asegurar que el filtro `Market Type` (Domestic / Export / Any) esté visible y sea fácilmente seleccionable al configurar reglas específicas como la de Turquía.
* [ ] Validar que el algoritmo de asignación en `src/functions/flanges-contracts.ts` respete esta combinación país-torrero-mercado.
