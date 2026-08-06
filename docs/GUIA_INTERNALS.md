# Guía de Usuario: Módulo "Internals"

Bienvenido al submódulo **Internals** del sistema VEGA ERP. Esta guía te ayudará a entender cómo utilizar el panel para gestionar la cadena de suministro, catálogos, demanda y contratos de los componentes internos de las torres.

---

## 1. ¿Qué es el Módulo de Internals?
A diferencia de las torres o aspas (que se manejan como "sets" enteros), los **Componentes Internos** (cables, plataformas, iluminación, elevadores, tornillería, etc.) tienen unidades de medida diversas (kg, metros, unidades). 

Este módulo permite gestionar:
*   **La Ingeniería:** Qué componentes lleva cada torre (BOM - Bill of Materials).
*   **La Demanda:** Qué proyectos necesitan internos y en qué fechas (Order Intake).
*   **El Suministro:** Quiénes son los proveedores homologados y cuáles son los contratos vigentes.
*   **El Riesgo y Costos:** Identificar proyectos sin suministro (sourcing risk) y ver el CAPEX comprometido.

---

## 2. El Dashboard Principal (Overview)
Al entrar al módulo, la vista "Overview" te presenta un resumen ejecutivo en tiempo real:

### Indicadores Clave (KPIs)
*   **Proyectos (Demanda):** Total de proyectos en el sistema. La barra inferior muestra cuántos ya tienen suministro asegurado (verde) y cuántos están en riesgo (rojo).
*   **Towers & BOM:** Cantidad de modelos de torre cargados y si tienen su lista de componentes (BOM) configurada.
*   **Componentes Internos:** Total de piezas en el catálogo. La barra muestra la proporción de componentes que deben enviarse a **Fábrica** (para ensamblar con la torre) vs los que se envían directamente a **Parque**.
*   **Proveedores & Contratos Activos:** El tamaño de tu red de suministro y cuántos acuerdos comerciales están operando.
*   **Reglas de Asignación:** Las reglas automatizadas que el motor utiliza para asignar contratos a proyectos.

### Gráficas de Análisis
1.  **Demanda en el Tiempo:** Muestra el volumen de proyectos requeridos mes a mes y colorea la porción que aún no tiene proveedor asegurado.
2.  **Riesgo de Suministro (Sourcing):** Un gráfico circular que te dice si dependes de un solo proveedor de torres (Single Sourced), de varios (Múltiples), o si estás expuesto (Sin Proveedor).
3.  **Top 5 Contratos (CAPEX):** Los acuerdos que representan la mayor inversión económica, dividiendo el costo puramente de material vs la logística/flete.

---

## 3. Pestaña: Towers & BOM (Ingeniería)
Aquí es donde se define la receta de cada torre.
*   **Catálogo de Componentes (Botón superior):** Te permite dar de alta nuevos componentes, categorizarlos (Eléctrico, Elevación, etc.) y decidir si su destino logístico es la "Fábrica" o el "Parque".
*   **Historial:** Registra quién, cuándo y qué modificó en las listas de materiales por motivos de auditoría.
*   **Importar BOM:** Permite subir un archivo con la configuración masiva en lugar de cargar componente por componente.

---

## 4. Pestaña: Proyectos (Demanda)
Esta vista actúa como el **Master Schedule**. 
*   Enumera los proyectos en curso (Pipeline).
*   Te permite ver los requerimientos de entrega, cantidad de torres y, lo más importante: **Las Asignaciones de Contrato**. Si un proyecto no encuentra un contrato que lo cubra, aparecerá en estado "At Risk" (En riesgo).

---

## 5. Pestaña: Proveedores (Supply Chain)
El corazón de la gestión de compras.
*   Mantén el registro de empresas homologadas, roles (Fabricante o Distribuidor) y sus contactos clave.
*   **Contratos:** Dentro de esta área se cargan los acuerdos que firmamos con los proveedores, definiendo precios base por moneda, Incoterms (quién paga el flete), tiempos de tránsito y cuotas de volumen.

---

## 6. ¿Cómo funciona la asignación (Sourcing Engine)?
El sistema de VEGA no requiere que asignes todo a mano. El **Motor de Sourcing** lee los Proyectos (y las fechas en las que necesitan el material) y busca en la base de Contratos Activos cuáles tienen la capacidad y compatibilidad para suplirlo. Si todo coincide, el sistema cubre la demanda automáticamente y las gráficas del Dashboard se actualizan al instante.
