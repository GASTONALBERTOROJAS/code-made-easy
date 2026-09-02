# Propuesta de Arquitectura: Gestión de Costes por Torre y Proveedor (Internals)

> **Estado:** En espera de feedback de usuarios / stakeholders (Procurement / Engineering).  
> **Fecha:** 2 de Septiembre, 2026.

---

## 1. Contexto y Problema Técnico
- En el módulo de **Internals**, los costes de los componentes varían por modelo de torre (ej. `DELTA4000 N163 CCV` vs `DELTA4000 N163 NCV`).
- Para cada modelo de torre, existen diferentes proveedores especializados homologados (Avanti, Hailo, Niedax, etc.), cada uno con sus propios precios, monedas e Incoterms.
- **Riesgo evitado:** No mezclar la lista técnica de materiales (*BOM*) en `Towers & Components` con múltiples columnas comerciales por proveedor para evitar inconsistencias en base de datos e interfaz.

---

## 2. Opciones Planteadas a los Usuarios

### Opción 1: Tarifas en Contratos + Matriz Comparativa en la Torre (Recomendada / Estándar ERP)
- **Base de Datos:** Añadir `tower_model` a `db_internals_contract_prices`.
- **Contratos (`/internals/contracts/$id`):** Los precios se asignan vinculados al modelo de torre correspondiente.
- **Torres (`/internals` -> Towers & Components):** Se mantiene el BOM técnico limpio y se añade una pestaña de lectura **"Cost Benchmark"** que compara dinámicamente qué proveedor ofrece la mejor tarifa para cada componente de esa torre.

### Opción 2: Coste Objetivo (Target Cost) en la Torre + Tarifas Reales en Contratos
- **Torres:** Cada componente del BOM incluye un único campo numérico de referencia interna: `Target / Budget Cost`.
- **Contratos:** Los precios reales cotizados viven en cada contrato de proveedor.
- **Proyectos / Dashboard:** Se calcula la desviación presupuestaria (*Budget vs. Actual*).

### Opción 3: Tarifario Maestro Centralizado (*Price Book*)
- **Nueva Vista:** Pestaña dedicada exclusivamente a compras y precios dentro de Internals.
- Filtros por Torre y por Proveedor con exportación/importación masiva mediante Excel.

---

## 3. Preguntas Enviadas al Equipo
1. *Which of these three options fits your day-to-day workflow best?*
2. *Who will usually maintain these prices in the system—Procurement or Engineering?*

---

## 4. Instrucción para Retomar
Cuando el usuario o el equipo responda, simplemente indicar:
> *"Ya me respondieron sobre la propuesta de costes de torres: eligieron la Opción [1 / 2 / 3]"*
El agente consultará este documento y procederá con la implementación técnica siguiendo el estándar del proyecto.
