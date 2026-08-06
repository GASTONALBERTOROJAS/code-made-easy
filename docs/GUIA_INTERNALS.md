# Manual Operativo: Módulo "Internals"

Esta guía explica paso a paso cómo utilizar la interfaz del ERP para ejecutar las operaciones diarias del módulo de Componentes Internos.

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

### Visualizar el Catálogo
1. Ve a la pestaña **Towers & BOM** (o desde la vista Overview).
2. Haz clic en el botón superior **"Catálogo de Componentes"** (ícono de libro).
3. Se abrirá una ventana modal mostrando todo el inventario de piezas homologadas.

### Añadir o Modificar un Componente
- **Crear Nuevo:** En la parte superior de la ventana del catálogo, llena los campos: Nombre del componente, Categoría (ej. Elevación, Eléctrico), Unidad de medida, y su Destino Logístico (Fábrica o Parque). Haz clic en el ícono de **+ (Añadir)**.
- **Editar:** Haz clic en el ícono de **Lápiz** junto al componente que deseas cambiar para actualizar su categoría o destino.
- **Eliminar:** Haz clic en el ícono de **Papelera**.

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

### Sobre las Reglas de Asignación
El usuario **no necesita enlazar los contratos manualmente a cada proyecto**. 
1. El motor del ERP (Reglas de Asignación) opera automáticamente en segundo plano.
2. Lee las fechas de los proyectos y busca qué **Contratos Activos** existen en el sistema.
3. El ERP descuenta el requerimiento del proyecto del **Volumen Objetivo** del contrato hasta agotarlo. Si se agota, el siguiente proyecto quedará "Sin Proveedor" alertándote en el Dashboard principal.
