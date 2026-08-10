# Guía de Usuario: Módulo de Steel & Plates (Acero)

El registro de datos en el módulo de Acero debe realizarse en el siguiente orden secuencial para que el motor de asignación funcione correctamente:

---

## PASO 1: Crear el Proveedor (La Acería)
*Regla de oro: No puedes crear un contrato si la acería no existe en el ERP.*

1. Ve al menú principal y haz clic en la pestaña **Suppliers (Proveedores)** dentro del módulo de Steel.
2. Presiona el botón **Añadir Proveedor**.
3. **Completa la ficha de la empresa:**
   - **Name:** Escribe el nombre de la acería (ej. ArcelorMittal, NLMK).
   - **Notes:** Agrega notas internas si lo deseas.
4. **Registra los Contactos:** Desplázate hacia abajo y haz clic en "Añadir Contacto" para guardar el País, Email, Teléfono y Cargo de tu contraparte comercial.
5. Haz clic en **Guardar**.

---

## PASO 2: Crear el Contrato Marco y Restricciones de Planchas
*Aquí registrarás el volumen pactado y, muy importante, los límites técnicos de las planchas de acero que puede fabricar esta acería.*

1. Ve a la pestaña **Contracts (Contratos)** y presiona **Nuevo Contrato**.
2. **Llena la Información General:**
   - Selecciona el **Supplier Name** que creaste en el Paso 1.
   - Define el **Supplier Country** (País de origen).
   - Establece la vigencia con **Valid From** (Fecha inicio) y **Valid Until** (Fecha fin).
   - Define el **Target Volume (Ton)**. Escribe el tonelaje acordado; el ERP irá descontando material de aquí.
   - Llena los tiempos clave: **Production Time (Weeks)** (Semanas de producción) y **Order Cut-Off Date** (Fecha límite calendario para ordenar).
   - Define el **Global Incoterm** y las **Payment Terms**.
3. **Restricciones Técnicas (Plate Limits):**
   - El acero tiene límites de fabricación. Completa el espesor mínimo/máximo (`Min/Max Thickness`), ancho máximo (`Max Width`), largo máximo (`Max Length`) y peso máximo (`Max Weight`) por plancha.
4. Haz clic en **Guardar Borrador** o "Siguiente".

---

## PASO 3: Registrar Precios, Recargos y Grados de Acero
*Debes decirle al ERP cuánto cuesta el acero base y qué aleaciones (Grades) pueden suministrar.*

1. Dentro de tu contrato, ve a la sección **Prices (Precios)**.
2. Haz clic en **Añadir Precio** para registrar el "Base Price" por tonelada y la Moneda (Currency).
3. **Recargos (Surcharges):** El acero suele tener alta volatilidad. 
   - Haz clic en "Añadir Recargo", activa la casilla **Is Indexed** y escribe el nombre del índice oficial (Index Source) y la fórmula aplicable (ej. Alloy Surcharge o Scrap Surcharge).
4. **Grados de Acero (Contract Grades):** 
   - Añade uno a uno los grados de acero autorizados. Selecciona de la lista si esta acería nos surtirá "S355", "S460", etc.

---

## PASO 4: Definir Logística y Fabricantes Permitidos
*¿A qué fábricas de torres le tiene permitido enviar planchas de acero esta acería?*

1. Todavía dentro de tu contrato, ve a la sección **Contract Manufacturers**.
2. Haz clic en **Añadir Fabricante**.
3. Elige al fabricante de torres (ej. CS Wind Turquía, Windar España).
4. Completa las reglas logísticas para esa ruta:
   - **Transit Time (Weeks):** Semanas de viaje desde la acería hasta el fabricante.
   - **Route Type:** Marítimo, Terrestre, Ferroviario.
   - **Freight Cost:** Costo del flete logístico.
   - **MOQ:** Cantidad Mínima de Orden.
5. (Opcional) En la sección **Quotas (Cuotas)** define el **Max Tonnage** (Tonelaje Máximo) que puedes pedirle a la acería en un mes específico para no saturar su capacidad.

---

## PASO 5: Crear las Reglas de Asignación (Desempate)
*Decide qué acería tiene prioridad de suministro para cada fabricante de torres.*

1. Sal del contrato y navega a la pestaña principal **Allocation Rules (Reglas de Asignación)**.
2. Haz clic en **Añadir Regla**.
3. Selecciona a un Fabricante de Torres y asócialo a uno de los Contratos de Acero vigentes.
4. **Define su Prioridad:** Escribe "1" si quieres que el ERP consuma todo el volumen de esta acería primero. Si agregas otra acería como respaldo para el mismo fabricante, ponle prioridad "2".

---

## PASO 6: Dejar que el Master Schedule asigne (Demanda)
*¡Terminaste la configuración!*

1. El módulo de **Proyectos (Master Schedule)** leerá los parques eólicos en construcción.
2. Identificará el tonelaje y el grado de acero (S355/S460) que requiere cada torre.
3. Buscará las reglas de asignación (Paso 5) y filtrará si la acería puede fabricar planchas con esas dimensiones (Paso 2).
4. Cruzará la demanda contra el **Target Volume (Ton)** del Contrato.
5. Lanzará alertas automáticas si el volumen se agota o si las dimensiones de la torre exceden la capacidad de la acería.
