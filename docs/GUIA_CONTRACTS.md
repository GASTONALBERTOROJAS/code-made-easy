# Manual Operativo: Módulo "Contratos" (Acero y Bridas/Flanges)

Esta guía explica paso a paso cómo registrar y administrar los acuerdos comerciales, precios y logística dentro del módulo de Contratos del ERP.

## Flujo de Trabajo (Orden de Operación)

El módulo de Contratos funciona como el núcleo comercial del sistema. Para asegurar un correcto funcionamiento del motor de asignación, el registro debe seguir este orden lógico:

1. **Alta del Proveedor (Supplier)**: Antes de crear un contrato, el proveedor debe existir en el sistema.
2. **Información General del Contrato**: Fechas de validez, condiciones de pago y volúmenes objetivo.
3. **Precios y Recargos (Pricing & Surcharges)**: Definición económica por tipo, dimensiones (rangos de diámetros) o fórmulas indexadas.
4. **Logística y Asignación**: Definición de Incoterms, rutas, cuotas mensuales y fabricantes de torres autorizados.
5. **Especificaciones (Specs & Notes)**: Grados de acero o tipos de bridas contemplados en el acuerdo.

---

## 1. Información General (General Information)

Es la carátula del contrato donde se establecen los compromisos principales entre Nordex y el Proveedor.

### Creación de un Nuevo Contrato
1. Navega a la pestaña de **Contracts** y selecciona **Nuevo Contrato**.
2. **Proveedor y Origen**: Selecciona el `Supplier` (proveedor) y especifica el `Supplier Country` (país de origen de la fábrica).
3. **Vigencia**: Define `Valid From` (fecha de inicio) y `End Date` (fecha de término).
4. **Condiciones Financieras**: Especifica el `Payment Terms` (términos de pago).
5. **Compromiso de Volumen**: Ingresa el `Target Volume (t)` para acero o su equivalente en kilogramos/sets para bridas. Este número es vital, ya que el sistema irá descontando de este total a medida que asigne proyectos.
6. **Tiempos Críticos**: Define el `Order Cut-Off Date` (fecha límite de pedido) y el `Production Time (wks)` (tiempo de producción en semanas).

---

## 2. Precios y Recargos (Pricing & Surcharges)

El sistema permite registrar una matriz de precios flexible, ideal para contratos donde el costo varía según las dimensiones de la pieza.

### Registro de Precios por Dimensiones (Múltiples Diámetros)
1. Dentro del contrato, ve a la sección de **Pricing**.
2. Puedes registrar múltiples filas (una por cada rango de dimensión). Para cada fila, completa:
   - **Type**: Ej. "Base Price", "Alloy Surcharge", etc.
   - **Diameter Range**: Define `min_diameter` y `max_diameter`. 
   - **Cost & Currency**: Establece la moneda (`currency`) y el monto (`cost`).
   - **Condition**: Cualquier condición adicional para aplicar ese precio.
3. **Múltiples Diámetros**: Puedes seguir haciendo clic en "Agregar Precio" para registrar tantos rangos de diámetro como requiera el contrato (el sistema los guarda en una tabla relacional independiente).

### Registro de Recargos (Surcharges)
Si el contrato incluye recargos indexados (ej. fluctuaciones del acero o aceite):
- Registra la fórmula o el índice base (`index_source`), la moneda y el monto base.

---

## 3. Logística y Asignación (Logistics & Allocation)

Aquí defines las "reglas de juego" logísticas, indicando quién puede usar este contrato y cómo se moverá el material.

### Configuración Logística
1. **General Incoterm**: Define el término de comercio global aplicable al contrato (ej. FCA, DAP, DDP).
2. **Fabricantes de Torres Permitidos (Tower Manufacturers)**:
   - Debes autorizar explícitamente qué fábricas de torres pueden consumir material de este contrato.
   - Por cada fabricante, puedes definir un costo de flete específico (`freight_cost`), tiempos de tránsito (`transit_time_weeks`) y cantidad mínima de pedido (`moq`).
3. **Definición de Cuotas (Quotas)**:
   - Puedes establecer límites de consumo (`max_tonnage`) agrupados por Mes y por Región.
   - El sistema monitoreará el consumo real contra estas cuotas para evitar que se sobrepase la capacidad mensual del proveedor.
4. **Restricciones y Reglas (Allocation Rules)**: Asigna un nivel de prioridad o un porcentaje específico de suministro hacia ciertos fabricantes de torres.

---

## 4. Especificaciones y Notas (Specs & Notes)

La sección técnica y de control cualitativo del contrato.

### Tipos de Bridas y Grados de Acero
1. **Flange Types / Steel Grades**: Selecciona de la lista los tipos de bridas o grados de acero que este proveedor está homologado para producir bajo este contrato. El sistema guarda cada tipo de manera independiente para cruzarlo posteriormente con los requerimientos técnicos (BOM) de la torre.
2. **Notas Adicionales**: Utiliza este campo de texto libre para documentar acuerdos verbales, advertencias de calidad o particularidades logísticas que el equipo de compras deba tener en cuenta antes de emitir una orden.
