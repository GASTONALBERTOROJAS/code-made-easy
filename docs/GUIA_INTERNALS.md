# Manual Operativo: Módulo "Internals"

Esta guía explica paso a paso cómo utilizar la interfaz del ERP para ejecutar las operaciones diarias del módulo de Componentes Internos.

## Flujo de Trabajo (Orden de Operación)
Para que el motor automático funcione, los módulos dependen unos de otros. Este es el **orden correcto** en el que se debe alimentar el sistema:

1. **Proveedores**: Es el primer paso. Debes dar de alta a las empresas suministradoras. No puedes crear contratos si no existen los proveedores.
2. **Towers & BOM (Ingeniería)**: Define el catálogo de componentes y la receta de cada torre. Esto le dirá al sistema *qué* material requiere cada proyecto.
3. **Contratos**: Con los proveedores y componentes creados, ahora puedes registrar los acuerdos comerciales (precios, volúmenes e incoterms).
4. **Reglas de Asignación**: Actúa como el "cerebro" logístico. Tomas los contratos activos y decides en qué regiones o países pueden operar.
5. **Proyectos (Demanda)**: Es el resultado final. El sistema junta la información de los 4 pasos anteriores y automáticamente cruza la demanda (Proyectos + BOM) contra el suministro (Contratos + Reglas).

---

## 1. Gestión de Proveedores
Cómo registrar y administrar la red de empresas suministradoras.

### Crear un Nuevo Proveedor
1. Navega a la pestaña **Proveedores** (haciendo clic en la navegación superior).
2. Haz clic en el botón **"Nuevo Proveedor"** o **"Añadir Proveedor"** en la parte superior derecha.
3. Completa los datos generales de la empresa (Nombre, Notas, País).
4. En la sección inferior de contactos, haz clic en **"Añadir Contacto"** para registrar a los representantes clave (Email, Teléfono).
5. Haz clic en **Guardar** para dar de alta al proveedor.

### Editar o Eliminar Proveedores
- **Modificar:** En la lista de proveedores, localiza a la empresa y haz clic en el ícono del **Lápiz (Editar)**. Podrás actualizar sus datos o cambiar su estado a inactivo.
- **Eliminar:** Haz clic en el ícono de **Papelera (Eliminar)** en la misma fila.

---

## 2. Gestión de Contratos
Cómo cargar los acuerdos y volúmenes pactados con tus proveedores.

### Crear o Editar un Contrato
1. Ve a la pestaña **Proveedores**.
2. Haz clic sobre el nombre de un proveedor existente para expandir su ficha de detalles.
3. Dentro de su información, localiza la sección de contratos y haz clic en **"Añadir Contrato"** (o edita uno existente).
4. El formulario de contratos se divide en tres secciones clave:

#### A. Información Básica
Define el marco general del acuerdo comercial. Aquí deberás completar:
- **Proveedor y País de Origen**: A quién le compras y de dónde viene el material.
- **Válido Desde / Hasta**: Vigencia del acuerdo.
- **Términos de Pago**: Condición de pago acordada (ej. a 60 días, contra entrega).
- **Notas y Condiciones Adicionales**: Cualquier cláusula especial que deba tenerse en cuenta.

#### B. Condiciones y Precios
Define exactamente qué estás comprando y a qué costo.
- **Agregar Componentes**: Selecciona las piezas exactas del catálogo que este proveedor va a suministrar bajo este contrato.
- **Precios**: Asigna el **precio base** para cada componente.
- **Adicionales**: Posibilidad de añadir recargos extras, indexación de precios u otras variables de costo asociadas a los componentes.

#### C. Logística y Asignación (Mapeo de Fabricantes)
Crucial para el motor de sourcing, ya que define quién puede consumir este contrato y cómo se envía.
- **Incoterm General o Individual**: Puedes definir un Incoterm general para todo el contrato o especificar uno distinto por cada línea de asignación.
- **Fabricantes de Torres Permitidos**: Debes especificar expresamente qué fabricantes de torres (Manufacturers) están autorizados a usar este proveedor.
- Para cada fabricante autorizado, debes detallar: **País**, el **Manufacturer** específico, el **Tiempo de Tránsito** (semanas/días) y el **Tipo de Incoterm** aplicado a esa ruta.
5. Haz clic en **Guardar** para activar el contrato en el motor de asignación.

---

## 3. Catálogo de Componentes Internos
Cómo ver, dar de alta o ajustar las piezas disponibles en el ERP.

### Visualizar y Gestionar el Catálogo
1. Ve a la pestaña **Towers & BOM** (o desde la vista Overview).
2. Haz clic en el botón superior **"Catálogo de Componentes"** (ícono de libro).
3. Se abrirá una ventana modal mostrando todo el inventario de piezas homologadas.

### Operaciones Disponibles en el Catálogo
Dentro de la ventana del catálogo, dispones de las siguientes herramientas:
- **Destino del Componente:** Fundamental para la logística. Al crear o editar, debes definir si el componente va a **Parque** (se envía directo a la obra) o a **Fábrica** (para ensamblaje previo).
- **Importar / Exportar:** Utiliza los botones de **Importar** para subir un Excel con nuevos componentes de forma masiva, o **Exportar** para descargar tu catálogo actual y trabajarlo fuera del sistema.
- **Añadir Nuevos Componentes:** En la fila superior, llena los campos: Nombre, Categoría y Destino, y presiona el ícono **+ (Añadir)**.
- **Modificar Datos Existentes:** Haz clic en el ícono de **Lápiz** junto a cualquier componente para corregir su nombre, categoría o cambiar su destino logístico.
- **Eliminar Componentes:** Haz clic en el ícono de **Papelera** para remover piezas obsoletas (siempre y cuando no estén en uso activo en una BOM).

---

## 4. Torres y Lista de Materiales (BOM)
Cómo definir los componentes que lleva cada estructura.

### Importar BOM Masivamente (Recomendado)
1. En la pestaña **Towers & BOM**, haz clic en el botón **"Importar Excel/CSV"**.
2. Selecciona tu archivo desde la computadora.
3. El sistema procesará el archivo y te mostrará una **vista previa** indicando cuántas inserciones, actualizaciones o eliminaciones se detectaron.
4. Confirma la importación. Todos los modelos de torres se actualizarán automáticamente.

### Ver Configuración y Auditar Cambios
- **Inspeccionar Torre:** En la tabla de **Towers & BOM**, despliega cualquier modelo de torre para ver exactamente qué componentes y cantidades tiene asignados.
- **Ver Historial:** Haz clic en el botón **"Historial"** (ícono de reloj) en la parte superior para ver un registro detallado de quién añadió o eliminó componentes en cada fecha (Auditoría).

---

## 5. Proyectos y Reglas de Asignación
Cómo utilizar el ERP para saber qué proyectos tienen riesgo de suministro.

### Visualizar el Master Schedule
1. Ve a la pestaña **Proyectos (Demanda)**.
2. Verás la lista de todos los parques eólicos en construcción, con sus fechas de entrega y el cálculo automático de requerimientos.
3. **Semáforo de Cobertura:** Revisa la columna de asignaciones. Si el ERP encontró un contrato activo compatible, el proyecto estará en verde ("On Track"). Si no hay contrato para cubrir esa torre, aparecerá en rojo ("At Risk").

### Configurar Reglas de Asignación
Para que el motor automático funcione correctamente, el comprador (usuario) debe definir las reglas operativas:
1. Navega a la pestaña de **Reglas de Asignación**.
2. Verás que la pantalla está dividida y estructurada lógicamente **por Regiones y por Países**, permitiéndote tener estrategias distintas según la geografía del proyecto.
3. **Agregar Reglas:** Para cada país o región, debes seleccionar los **Contratos** específicos que deseas habilitar en esa área.
4. **Definir la Cuota (Split):** Al agregar los contratos, debes establecer cómo se divide la demanda (las reglas se definen por **cantidad de proyectos** o porcentaje de volumen que cada contrato absorberá en esa región).

### Cómo Opera el Motor Automático
El usuario no necesita enlazar los contratos manualmente a cada proyecto; el motor lee las reglas configuradas:
1. Evalúa el país del proyecto y busca las **Reglas de Asignación** que creaste para esa región.
2. Identifica los contratos permitidos según tu configuración de cantidades/cuotas.
3. Descuenta el requerimiento de ese parque eólico del **Volumen Objetivo** del contrato. Si el contrato se agota, el sistema marca el proyecto como "Sin Proveedor" alertándote en el Dashboard principal.
