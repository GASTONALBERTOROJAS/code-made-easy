# Changelog - NORDEX Steel Towers ERP

All notable changes to this project will be documented in this file. This project adheres to the **Strict Non-Regression Principle**: no future modification may alter or break existing functional modules.

---

## [1.0.0] - 2026-05-19

### Added
- **Modulo de Conversión Completo (`src/routes/conversion.tsx`)**:
  - **Pestaña 1: Panel de Control (Dashboard)**:
    - KPIs dinámicos: Total Solicitadas, Tasa de Respuesta (%), Torreros Activos y Cobertura Promedio.
    - Gráfico de barra de motivos de rechazo (*Falta de capacidad*, *Costes elevados*, *Tiempos de entrega*).
    - Distribución geográfica de sedes en tarjetas minimalistas de regiones (*Europa*, *América*, *Asia*, *África*, *Oceanía*).
    - Botones de accesos rápidos (*Generar RFQ*, *Registrar Torrero*).
  - **Pestaña 2: Registro de RFQs (Cotizaciones)**:
    - Tarjetas superiores interactivas (*Total*, *Pendientes*, *Respondidas*) con porcentajes dinámicos y filtrado reactivo de tabla al hacer click.
    - Tabla responsiva con cálculo en tiempo real de días transcurridos desde el envío (*Esperando hace X días* o *Enviado hace X días*).
    - Filtros minimalistas tipo Popover con icono de embudo que se resalta en azul al estar activo para cada columna (ID, Proyecto, Fabricante, Fecha, Capacidad Confirmada, Estado).
    - Ficha de detalle lateral deslizable (Sheet) con datos técnicos modificables, cadena de suministro pre-cargada y tabla de BOM interna con costes logísticos editables.
    - Flujo de creación de RFQ con:
      - Validación de proyectos: autofill para proyectos completos (*Parque Eólico Vientos del Sur*).
      - Alerta visual amarilla con desglose de campos ausentes para proyectos incompletos (*Ampliación Norte*) con botón de envío de recordatorio deshabilitable (*"¡Recordatorio Enviado!"*).
      - Selección múltiple de fabricantes (solo activos).
      - Regla de negocio en cadena de suministro: selección de contratos activos enlazada al proveedor de acero seleccionado, incluyendo comodín SPOT.
  - **Pestaña 3: Base de Datos de Torreros (Fabricantes)**:
    - Registro multisede para el mismo proveedor (diferentes combinaciones de región, país y correo electrónico).
    - Formulario de registro de fabricante tipo Sheet.
    - Switch interactivo para activar o desactivar proveedores que impacta inmediatamente los desplegables de RFQ.
  - **Pestaña 4: Limitaciones Técnicas**:
    - Visualización de capacidad remanente en secciones mediante barras de progreso en porcentaje.
    - Desglose de modelos de torre homologados en badges minimalistas.
    - Formulario flotante interactivo (*"+ Registrar Limitaciones"*) para añadir o modificar la capacidad técnica y los modelos soportados de cualquier proveedor.
- **Localización e Internacionalización (`src/lib/i18n.tsx`)**:
  - Traducción al español e inglés de todo el módulo de conversión y el menú lateral.
- **Navegación (`src/components/app-sidebar.tsx`)**:
  - Incorporación de las subcategorías navegables en la barra lateral (*Dashboard*, *RFQ*, *Fabricantes*, *Limitaciones Técnicas*).
