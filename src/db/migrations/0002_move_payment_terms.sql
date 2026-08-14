ALTER TABLE "03_entrega"."db_steel_contract_manufacturers" ADD COLUMN "payment_terms" text;
ALTER TABLE "03_entrega"."db_flanges_contract_manufacturers" ADD COLUMN "payment_terms" text;
ALTER TABLE "03_entrega"."db_internals_contract_manufacturers" ADD COLUMN "payment_terms" text;

ALTER TABLE "03_entrega"."db_steel_contracts" DROP COLUMN "payment_terms";
ALTER TABLE "03_entrega"."db_flanges_contracts" DROP COLUMN "payment_terms";
ALTER TABLE "03_entrega"."db_internals_contracts" DROP COLUMN "payment_terms";
