-- Migration: 0003_flange_price_countries.sql
-- Adds the price-country association table for flanges contracts

CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_contract_price_countries" (
  "id"       text PRIMARY KEY,
  "price_id" text REFERENCES "03_entrega"."db_flanges_contract_prices"("id") ON DELETE CASCADE,
  "country"  text
);
