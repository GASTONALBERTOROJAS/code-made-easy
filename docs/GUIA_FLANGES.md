# Guía de Usuario: Módulo de Flanges & Door Frames

El registro de datos en el módulo debe realizarse en el siguiente orden secuencial:

---

## PASO 1: Crear el Proveedor (La Forja)
*Regla de oro: No puedes crear un contrato si el proveedor no existe en el ERP.*

1. Ve al menú principal y haz clic en la pestaña **Suppliers (Proveedores)**.
2. Presiona el botón **Añadir Proveedor**.
3. **Completa la ficha de la empresa:**
   - **Name:** Escribe el nombre de la forja (ej. Iraeta, Euskal Forging).
   - **Notes:** Agrega notas internas si lo deseas.
4. **Registra los Contactos:** Desplázate hacia abajo y haz clic en "Añadir Contacto" para guardar el País, Email, Teléfono y Cargo de tu contraparte en la forja.
5. Haz clic en **Guardar**.

---

## PASO 2: Crear el Contrato Marco
*Ahora que el proveedor existe, vas a registrar los compromisos volumétricos del acuerdo comercial.*

1. Ve a la pestaña **Contracts (Contratos)** y presiona **Nuevo Contrato**.
2. **Lo primero que debes llenar es la Información General:**
   - Selecciona en la lista desplegable al **Supplier Name** que creaste en el Paso 1.
   - Define el **Supplier Country** (País de origen).
   - Establece la vigencia con **Valid From** (Fecha inicio) y **Valid Until** (Fecha fin).
   - **¡Muy importante!** Define el compromiso volumétrico pactado. Escribe el número en **Target Volume (Kg)** o **Target Volume (Sets)** según cómo hayas negociado. De esta "bolsa", el ERP irá descontando material.
   - Llena los tiempos clave: **Production Time (Weeks)** (Semanas de producción) y **Order Cut-Off Date** (Fecha límite calendario para ordenar).
   - Define el **Global Incoterm** (ej. FCA, DAP) y las Condiciones de Pago (**Payment Terms**).
3. Haz clic en **Guardar Borrador** o "Siguiente" para habilitar las secciones interiores del contrato.

---

## PASO 3: Registrar la Matriz de Precios y Piezas
*No puedes cerrar un contrato sin decirle al ERP qué piezas te venden y cuánto cuestan según su tamaño.*

1. Dentro de tu contrato recién creado, ve a la sección **Prices (Precios)**.
2. Haz clic en **Añadir Precio**.
3. Como las bridas cambian de precio según su tamaño, llena un renglón por cada rango acordado:
   - **Min Diameter / Max Diameter:** Define el diámetro desde y hasta el cual aplica el costo.
   - **Type:** Selecciona "Base Price".
   - **Currency y Amount:** Selecciona la moneda y el costo acordado para ese rango.
4. (Opcional) Si la forja cobra recargos indexados al mercado, ve a la sección **Surcharges**, haz clic en "Añadir Recargo", activa la casilla **Is Indexed** y escribe la fórmula/índice aplicable.
5. Ve a la sección **Contract Grades (Especificaciones)** y añade uno a uno los tipos de piezas autorizadas: selecciona si pueden hacer "Tower Base Flange", "Section Flange" o "Door Frame" (Marco de puerta).

---

## PASO 4: Definir Logística y Fabricantes Permitidos
*¿A qué fábricas de torres le tiene permitido enviar material esta forja?*

1. Todavía dentro de tu contrato, ve a la sección **Contract Manufacturers (Fabricantes Permitidos)**.
2. Haz clic en **Añadir Fabricante**.
3. Elige de la lista al fabricante de torres (ej. CS Wind Turquía, Windar España).
4. Completa las reglas logísticas para esa ruta en específico:
   - **Transit Time (Weeks):** ¿Cuántas semanas toma el viaje desde la forja hasta esa fábrica?
   - **Route Type:** Marítimo, Terrestre, etc.
   - **Freight Cost:** El costo del flete.
   - **MOQ:** Cantidad Mínima de Orden. El ERP agrupará la demanda hasta llegar a este número.
5. (Opcional) Si el proveedor tiene una capacidad limitada, ve a **Quotas (Cuotas)** y define el **Max Tonnage (Tonelaje Máximo)** que puedes pedirle en un Mes específico.

---

## PASO 5: Crear las Reglas de Asignación (Desempate)
*¿Qué pasa si una fábrica de torres tiene habilitados contratos con dos forjas distintas? Tú debes decirle al ERP cómo desempatar.*

1. Sal del contrato y navega a la pestaña principal **Allocation Rules (Reglas de Asignación)**.
2. Verás una lista de Fabricantes de Torres. Haz clic en **Añadir Regla**.
3. Selecciona al Fabricante de Torres y asócialo a uno de los Contratos de Flanges vigentes.
4. **Define su Prioridad:** Escribe "1" si quieres que el ERP consuma todo el volumen de este contrato primero. Si agregas otro contrato para el mismo fabricante, ponle prioridad "2" (se usará como respaldo cuando el primero se agote).

---

## PASO 6: Dejar que el Master Schedule trabaje (Demanda)
*¡Terminaste la configuración! El resto es automático.*

1. El módulo de **Proyectos (Master Schedule)** leerá los parques eólicos en construcción.
2. Identificará qué tipo de bridas y marcos de puerta necesita cada torre.
3. Buscará las reglas de asignación (Paso 5) y los fabricantes autorizados (Paso 4).
4. Cruzará la demanda contra el **Target Volume** de tu Contrato (Paso 2).
5. Si detecta que no tienes contrato suficiente, o no hay una regla logística configurada para el país del proyecto, te lanzará una **Alerta de Riesgo de Suministro** en rojo en el dashboard.
