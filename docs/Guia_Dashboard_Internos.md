# Guía del Dashboard de Internos (Overview)

Esta vista está diseñada como un centro de control gerencial para evaluar rápidamente la salud de la cadena de suministro, los presupuestos y el riesgo dentro del módulo de Internos (*Internals*).

Actualmente, el dashboard se divide en **3 grandes bloques funcionales**:

## 1. Botones de Acción Global (Esquina Superior Derecha)

*   **Catálogo de Componentes:** Abre un panel (Modal) que funciona como la base de datos maestra. Permite ver, crear, editar o eliminar los distintos componentes que luego se asignan a las torres (ej. ascensor, cableado, luces). Muestra su categoría, unidad de medida por defecto (set, kg, etc.) y si su destino final logístico es el Parque o la Fábrica.
*   **Historial:** Despliega un registro de auditoría (*Audit Log*) donde queda grabada cualquier modificación que un usuario o el sistema haga sobre los componentes de la lista de materiales (quién insertó, actualizó o eliminó algo, qué torre afectó y cuándo).

## 2. Panel de KPIs Estratégicos (Fila Superior)

Son 6 indicadores clave (*Key Performance Indicators*) puramente visuales e informativos que dan un pantallazo del estado actual:

1.  **Proyectos (Demanda):** Muestra el número total de proyectos activos. Incluye una barra de progreso visual (verde/roja) que indica cuántos proyectos ya tienen el suministro "Cubierto" frente a los que siguen "Sin Asignar" o en riesgo.
2.  **Towers & BOM:** Muestra el número total de modelos de torres en el sistema. Te alerta mediante un texto inferior si hay alguna torre que todavía "no está configurada" (es decir, que no se le han cargado los componentes internos que lleva).
3.  **Componentes Internos:** Muestra el total de componentes homologados en el catálogo. Su barra de progreso inferior indica la proporción de componentes que deben enviarse a "Fábrica" frente a los que se envían directamente a "Parque".
4.  **Proveedores:** Indica cuántos fabricantes/distribuidores hay dados de alta en el sistema y en cuántos países distintos están operando.
5.  **Contratos Activos:** Muestra la cantidad de contratos firmados y vigentes, indicando con cuántos proveedores distintos estamos trabajando a través de ellos.
6.  **Reglas de Asignación:** Un simple contador del número de reglas geográficas/lógicas que están configuradas operando en el motor de asignación automática.

## 3. Gráficos Analíticos (Fila Inferior)

Son 3 paneles visuales interactivos diseñados para el análisis avanzado:

1.  **Demanda en el Tiempo (Order Intake):**
    *   **Tipo:** Gráfico de barras apiladas.
    *   **Función:** Agrupa los proyectos por mes y año. Cada barra te muestra si para ese mes la demanda está "Cubierta" (verde) o "En Riesgo / Sin Proveedor" (rojo). Permite filtrar la vista por un año específico a través de un desplegable.
2.  **Riesgo de Suministro (Sourcing):**
    *   **Tipo:** Gráfico circular de anillos (*Pie Chart*).
    *   **Función:** Mide la resiliencia de la cadena de suministro. Divide tus proyectos en 3 estados de riesgo: *Múltiples Proveedores* (sano/verde), *Single Sourced* (dependes de 1 solo proveedor, amarillo) y *Sin Proveedor* (crítico, rojo).
3.  **Top 5 Contratos por Volumen Económico (CAPEX):**
    *   **Tipo:** Gráfico de barras horizontales apiladas.
    *   **Función:** Muestra los 5 contratos activos más caros de internos ordenados por presupuesto total. Su principal característica es que divide cada barra en dos colores, permitiendo ver qué proporción de ese coste corresponde puramente al **Costo del Material** y cuánto se gasta en **Flete y Logística**.

---

# Guía de Towers & Components

Esta pestaña está dedicada a la configuración técnica de cada modelo de torre y su lista de materiales (*BOM - Bill of Materials*). Funciona como un visor y editor de la configuración de componentes internos que requiere cada plataforma.

La vista se divide en un diseño de dos columnas interactivas:

## 1. Buscador y Listado de Torres (Columna Izquierda)

*   **Barra de Búsqueda:** Permite filtrar rápidamente el catálogo de torres escribiendo el modelo, la plataforma o la altura.
*   **Listado de Modelos:** Muestra todas las torres disponibles en el sistema agrupadas por modelo y plataforma.
*   **Alertas Visuales:** Si un modelo de torre aparece con un ícono de advertencia (Triángulo amarillo), significa que **no tiene su BOM configurado** (es decir, está vacía y no tiene componentes asignados). Al hacer clic en cualquier torre de la lista, se carga su información detallada en la columna de la derecha.

## 2. Detalle y Lista de Materiales (Columna Derecha)

Muestra la radiografía exacta de los requerimientos internos para el modelo de torre seleccionado en la izquierda.

*   **Cabecera de Resumen:** Indica el nombre de la plataforma y el modelo (Ej. Delta4000 · T032), cuántos tipos de componentes diferentes lleva y la suma total de unidades requeridas.
*   **Botón "Manage BOM":** Abre una ventana interactiva que permite añadir, editar o eliminar manualmente los componentes específicos de esa torre.
*   **Estado Vacío (Warning):** Si la torre es nueva o no tiene componentes, se muestra un mensaje de alerta grande indicando "Sin componentes asignados". Ofrece un botón directo ("Añadir Manualmente") para comenzar a configurarla.
*   **Tabla de Componentes (BOM):** Si la torre ya está configurada, despliega una tabla con el desglose exacto:
    *   **Component:** Nombre técnico del elemento (ej. Service lift 1000kg).
    *   **Categoría:** Tipo de sistema al que pertenece (ej. Access & Safety, Electrical, etc.).
    *   **Qty (Cantidad):** Número de unidades (Sets, Kgs, Unidades) que requiere **una sola torre** de ese modelo.

## 3. Acciones Globales (Barra Superior)

En la parte superior derecha de esta pestaña, encontrarás 4 botones principales para administrar la base de datos a nivel macro:

*   **Catálogo de Componentes:** Abre el panel maestro donde puedes ver, crear, editar o eliminar los tipos de componentes base. Esto alimenta el menú desplegable que usas cuando agregas un componente a una torre.
*   **Historial:** Muestra un registro de auditoría (*Audit Log*) de todas las modificaciones realizadas a las listas de materiales. Permite ver quién añadió, borró o actualizó componentes en cualquier torre y en qué momento.
*   **Export:** Genera y descarga un archivo Excel (`.xlsx`) con la configuración completa del BOM de todas las torres del catálogo. Ideal para compartir reportes o analizar requerimientos fuera del sistema.
*   **Import BOM:** Permite cargar masivamente listas de materiales usando un archivo Excel. El sistema compara el archivo subido con la base de datos actual y te muestra una pantalla de confirmación interactiva resumiendo qué componentes nuevos se van a insertar (verdes), cuáles se actualizarán (amarillos) y cuáles se borrarán (rojos), antes de aplicar los cambios definitivos.
    
    **¿Cómo importar información nueva correctamente?**
    Para que el sistema procese correctamente un archivo Excel (`.xlsx` o `.xls`) con componentes nuevos, el documento debe tener una estructura específica en la primera hoja:
    
    1.  **Formato recomendado:** La forma más segura de hacerlo es usar primero el botón **Export** para descargar la plantilla actual. Esto te dará un archivo con las columnas exactas que el sistema espera.
    2.  **Columnas Obligatorias:** El archivo debe contener los siguientes encabezados (respetando mayúsculas/minúsculas):
        *   `Tower`: El nombre exacto del modelo de torre (ej. *T032* o *Delta4000* según figure en el sistema). **Importante:** La torre debe existir previamente en el sistema, de lo contrario la fila será ignorada.
        *   `Component`: El nombre técnico del componente (ej. *Service lift 1000kg*).
        *   `Category`: Categoría a la que pertenece (ej. *Access & Safety*). Si se deja en blanco, el sistema asignará "General" por defecto.
        *   `Qty`: Cantidad numérica (ej. *1*, *15*). Si está vacío, se asume 1.
        *   `Unit`: Unidad de medida (ej. *Set*, *Kg*, *Piece*). Si está vacío, se asume "Set".
        *   `ID`: **Para componentes totalmente nuevos, esta columna debe dejarse VACÍA.** El sistema reconocerá que no tiene ID y lo tratará como una inserción nueva. Si copias un ID existente, el sistema intentará sobrescribir ese componente (Actualizar) en lugar de crear uno nuevo.

---

# Guía de Demand / Projects

Esta pestaña actúa como el centro de control logístico y de compras. Aquí puedes visualizar y gestionar todos los parques eólicos (proyectos) que demandan componentes internos, y comprobar cómo están siendo abastecidos.

## 1. Controles Superiores

*   **Buscador:** Permite filtrar rápidamente la lista de proyectos por nombre, código interno o país.
*   **Filtro de Asignación:** Un menú desplegable que permite aislar rápidamente los proyectos viendo:
    *   *Todos los proyectos*
    *   *Con contrato asignado* (Tienen suministro cubierto)
    *   *Sin contrato* (Requieren atención por parte de compras)

## 2. Tabla Principal de Demanda

Muestra un desglose completo de la necesidad y el origen de suministro de cada proyecto, con las siguientes columnas clave:

*   **PROJECT / DESTINATION:** Nombre del parque eólico, su código interno y la región geográfica donde será construido (ej. Germany).
*   **TOWERS:** Indica la cantidad de torres que necesita el proyecto y su modelo específico. **Nota:** Si un proyecto es "híbrido" y requiere más de un modelo de torre distinto, el sistema apilará la información verticalmente (ej. mostrará "10x Modelo A" y debajo "5x Modelo B" en la misma celda).
*   **PROV. 1 & CANT. 1:** Muestra qué fabricante proveerá las torres para este parque y cuántas de esas torres fabricará.
*   **PROV. 2 & CANT. 2:** Si el suministro de torres del parque está dividido entre dos proveedores distintos (split sourcing), aquí se muestra el segundo fabricante y su cantidad correspondiente.
*   **INTERNALS REQ.:** Calcula exactamente cuántos *sets* de componentes internos se requieren comprar para cubrir la demanda total de este proyecto.
*   **STATUS:** Muestra el estado del suministro general del proyecto.
*   **CONTRACTS:** Esta es la columna más crítica. Indica qué contrato de suministro específico de componentes internos se le ha asignado a este proyecto para cubrir el "Internals Req.". Si no hay ningún contrato enlazado, aparecerá marcado como *Unassigned* (Sin Asignar).
*   **ACTIONS (Manage):** Un botón que te lleva a la vista detallada del proyecto específico para configurar cómo se está abasteciendo, calcular su BOM exacto y gestionar excepciones logísticas.

---

# Guía de Suppliers & Logistics (Freight Costs)

El sistema soporta una lógica logística avanzada para el cálculo detallado de costos de flete (`freightCosts`). En lugar de tener un único costo fijo global por proveedor, es posible configurar múltiples rutas logísticas (`routes`).

## Configuración Multiruta (`routes`)

Esta funcionalidad permite definir múltiples orígenes y destinos para un mismo proveedor. Esto es especialmente útil para fabricantes globales con distintas plantas de producción que distribuyen a varios mercados.

*   **Definición de Ruta:** Cada objeto dentro del arreglo `routes` especifica un Origen (`origin`), un Destino (`destination`), un costo de flete específico (`freightCost`) y un tiempo de tránsito estimado (`transitTimeWeeks`).
*   **Prioridad Geográfica (Landed Cost):** Cuando el motor de reglas de asignación (Rule Builder) o los cálculos de rentabilidad evalúan a un proveedor para un proyecto, el sistema buscará dinámicamente si el proveedor tiene una ruta cuyo destino coincida con el país del proyecto. Si existe, utilizará ese costo de flete específico en lugar del genérico.
*   **Ruta por Defecto (Fallback):** Si el proyecto se encuentra en un país no especificado explícitamente en el arreglo de rutas del proveedor, el sistema utilizará el costo de flete global definido a nivel raíz del contrato del fabricante.
