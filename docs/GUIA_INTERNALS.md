# Documentación: Módulo "Internals"

## Objetivo del Módulo
Gestión de la cadena de suministro de los componentes internos de las torres (cables, elevadores, plataformas, tornillería). Dado que estos componentes tienen unidades de medida variadas (kg, metros, unidades), el módulo administra el volumen a nivel individual en lugar de "sets" completos.

El módulo centraliza:
- **Ingeniería**: Lista de materiales (BOM) por modelo de torre.
- **Demanda**: Requerimientos operativos por proyecto.
- **Suministro**: Directorio de proveedores y contratos vigentes.
- **Sourcing**: Asignación automatizada de demanda contra capacidad contratada.

---

## Estructura y Navegación

### 1. Overview (Dashboard Principal)
Resumen de la situación global mediante indicadores clave:
- **Proyectos (Demanda)**: Cantidad total de proyectos y su nivel de cobertura (cubiertos vs sin asignar).
- **Towers & BOM**: Estado de configuración de la lista de materiales por torre.
- **Componentes Internos**: Distribución logística de piezas (envíos a Fábrica vs a Parque).
- **Proveedores y Contratos**: Empresas operativas y acuerdos activos.
- **Gráficas de Análisis**:
  - Evolución de la demanda en el tiempo (Order Intake).
  - Distribución del riesgo de suministro (Single vs Multi-sourced).
  - CAPEX (costo de material y flete) comprometido en los contratos de mayor valor.

### 2. Towers & BOM
Área de ingeniería y definición de componentes:
- Creación y edición del catálogo maestro de piezas.
- Configuración de la receta (BOM) para cada modelo de torre.
- Herramienta para importación masiva de estructuras (archivos Excel/CSV).
- Registro de auditoría (Historial) de modificaciones.

### 3. Proyectos
Visibilidad de la demanda real:
- Listado de parques eólicos en pipeline.
- Fechas de entrega y volúmenes requeridos.
- Estado de cobertura: indica claramente qué proyectos tienen el suministro asegurado y cuáles están en riesgo por falta de contrato disponible.

### 4. Proveedores
Administración comercial:
- Ficha técnica de empresas homologadas y contactos.
- Repositorio de contratos: precios base, cuotas de volumen, Incoterms y condiciones comerciales.

### 5. Reglas y Motor de Asignación
Cruce de datos automatizado:
- El motor evalúa de forma continua los requerimientos de los proyectos frente a los contratos activos.
- Asigna automáticamente capacidad de contrato a los proyectos que lo requieren, generando las alertas de cobertura visibles en el dashboard.
