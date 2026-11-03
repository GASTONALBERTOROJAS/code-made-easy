-- Migration Draft: Add supplier_id to db_internals_logistics_contracts
-- Schema: 03_entrega
-- Target Table: "03_entrega".db_internals_logistics_contracts
-- Referenced Table: "03_entrega".db_internals_suppliers

ALTER TABLE "03_entrega".db_internals_logistics_contracts
  ADD COLUMN IF NOT EXISTS supplier_id text
  REFERENCES "03_entrega".db_internals_suppliers(id) ON DELETE SET NULL;
