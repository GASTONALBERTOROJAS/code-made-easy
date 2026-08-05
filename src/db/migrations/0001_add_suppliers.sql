ALTER TABLE "db_internals_component_catalog" ADD COLUMN IF NOT EXISTS "is_to_park" boolean DEFAULT false;

ALTER TABLE "db_internals_suppliers" ADD COLUMN IF NOT EXISTS "email" text DEFAULT '';
ALTER TABLE "db_internals_suppliers" ADD COLUMN IF NOT EXISTS "country" text DEFAULT '';
ALTER TABLE "db_internals_suppliers" ADD COLUMN IF NOT EXISTS "region" text DEFAULT '';
ALTER TABLE "db_internals_suppliers" ADD COLUMN IF NOT EXISTS "incoterm" text DEFAULT '';
ALTER TABLE "db_internals_suppliers" ADD COLUMN IF NOT EXISTS "role" text DEFAULT '';
ALTER TABLE "db_internals_suppliers" ADD COLUMN IF NOT EXISTS "active" boolean DEFAULT true;
ALTER TABLE "db_internals_suppliers" ADD COLUMN IF NOT EXISTS "created_at" date DEFAULT now();

CREATE TABLE IF NOT EXISTS "db_internals_supplier_components" (
	"id" text PRIMARY KEY NOT NULL,
	"supplier_id" text,
	"component_name" text NOT NULL
);

CREATE TABLE IF NOT EXISTS "db_internals_supplier_discounts" (
	"id" text PRIMARY KEY NOT NULL,
	"supplier_id" text,
	"min_qty" bigint,
	"discount_percentage" real
);

DO $$ BEGIN
 ALTER TABLE "db_internals_supplier_components" ADD CONSTRAINT "db_internals_supplier_components_supplier_id_db_internals_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."db_internals_suppliers"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "db_internals_supplier_discounts" ADD CONSTRAINT "db_internals_supplier_discounts_supplier_id_db_internals_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."db_internals_suppliers"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "db_internals_supplier_contacts" ADD COLUMN IF NOT EXISTS "name" text DEFAULT '';
