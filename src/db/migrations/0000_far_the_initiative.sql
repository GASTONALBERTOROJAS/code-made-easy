CREATE SCHEMA IF NOT EXISTS "03_entrega";
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_allocation_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"tower_manufacturer_id" text,
	"contract_id" text,
	"priority" bigint
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_contract_grades" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"flange_type" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_contract_history" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"date" text,
	"year" bigint,
	"description" text,
	"outcome" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_contract_manufacturers" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"region" text,
	"manufacturer_name" text,
	"incoterm" text,
	"freight_cost" bigint,
	"moq" bigint,
	"route_type" text,
	"transit_time_weeks" bigint
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_contract_prices" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"type" text,
	"min_diameter" real,
	"max_diameter" real,
	"currency" text,
	"amount" bigint,
	"conditions" text,
	"incoterm" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_contract_quotas" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"month" text,
	"max_tonnage" bigint,
	"consumed" bigint DEFAULT 0,
	"region_scope" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_contract_surcharges" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"type" text,
	"description" text,
	"is_indexed" boolean DEFAULT false,
	"currency" text,
	"amount" bigint,
	"index_source" text,
	"formula" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_contracts" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_name" text,
	"supplier_name" text,
	"supplier_country" text,
	"status" text,
	"year" bigint,
	"target_volume_kg" bigint,
	"consumed_volume_kg" bigint,
	"target_volume_sets" bigint,
	"consumed_volume_sets" bigint,
	"order_cut_off_date" bigint,
	"payment_terms" text,
	"production_time_weeks" bigint,
	"valid_from" date,
	"valid_until" date,
	"global_incoterm" text,
	"additional_conditions" text,
	"created_at" date DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_supplier_contacts" (
	"id" text PRIMARY KEY NOT NULL,
	"supplier_id" text,
	"country" text,
	"phone" text,
	"email" text,
	"role" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_suppliers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_allocation_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"tower_manufacturer_id" text,
	"contract_id" text,
	"priority" bigint
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_bom_history" (
	"id" text PRIMARY KEY NOT NULL,
	"action" text NOT NULL,
	"tower_name" text NOT NULL,
	"component_name" text NOT NULL,
	"details" text,
	"created_at" date DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_component_catalog" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"default_unit" text NOT NULL,
	"created_at" date DEFAULT now(),
	CONSTRAINT "db_internals_component_catalog_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_contract_history" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"date" text,
	"year" bigint,
	"description" text,
	"outcome" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_contract_manufacturers" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"region" text,
	"manufacturer_name" text,
	"incoterm" text,
	"freight_cost" bigint,
	"moq" bigint,
	"route_type" text,
	"transit_time_weeks" bigint
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_contract_models" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"model_name" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_contract_prices" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"type" text,
	"component_category" text,
	"component_name" text,
	"currency" text,
	"amount" bigint,
	"conditions" text,
	"incoterm" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_contract_quotas" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"month" text,
	"max_tonnage" bigint,
	"consumed" bigint DEFAULT 0,
	"region_scope" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_contract_surcharges" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"type" text,
	"description" text,
	"is_indexed" boolean DEFAULT false,
	"currency" text,
	"amount" bigint,
	"index_source" text,
	"formula" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_contracts" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_name" text,
	"supplier_name" text,
	"supplier_country" text,
	"status" text,
	"year" bigint,
	"target_volume_kg" bigint,
	"consumed_volume_kg" bigint,
	"target_volume_sets" bigint,
	"consumed_volume_sets" bigint,
	"order_cut_off_date" bigint,
	"payment_terms" text,
	"production_time_weeks" bigint,
	"valid_from" date,
	"valid_until" date,
	"global_incoterm" text,
	"additional_conditions" text,
	"created_at" date DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_supplier_contacts" (
	"id" text PRIMARY KEY NOT NULL,
	"supplier_id" text,
	"country" text,
	"phone" text,
	"email" text,
	"role" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_suppliers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_tower_components" (
	"id" text PRIMARY KEY NOT NULL,
	"tower_id" text,
	"name" text NOT NULL,
	"category" text,
	"qty" real,
	"unit" text,
	"created_at" date DEFAULT now(),
	CONSTRAINT "db_internals_tower_components_tower_id_name_unique" UNIQUE("tower_id","name")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_towers" (
	"id" text PRIMARY KEY NOT NULL,
	"model" text NOT NULL,
	"platform" text,
	"height" text,
	"created_at" date DEFAULT now(),
	CONSTRAINT "db_internals_towers_model_unique" UNIQUE("model")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_master_schedule" (
	"MS_Index" text,
	"Offer_ID" text,
	"Project_Key" text,
	"Project_ID" text,
	"Country" text,
	"Project_Name" text,
	"WTG_Total" bigint,
	"Project_Status" text,
	"Full Tower" text,
	"Tower_Manufacturer" text,
	"Tower_Manufacturer_Country" text,
	"Tower_Manufacturer_Region" text,
	"Order_Intake_Date" date,
	"AC_Installation_Start" date,
	"Inst_Hybrid_Tower" date,
	"Installation_Start_Date" date,
	"Subst_Compl_Date" date,
	"Item_Code" text,
	"Milestone" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_allocation_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"tower_manufacturer_id" text,
	"contract_id" text,
	"priority" bigint
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contract_grades" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"steel_grade" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contract_history" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"date" text,
	"year" bigint,
	"description" text,
	"outcome" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contract_manufacturers" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"region" text,
	"manufacturer_name" text,
	"incoterm" text,
	"freight_cost" bigint,
	"moq" bigint,
	"transit_time_weeks" bigint
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contract_prices" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"type" text,
	"currency" text,
	"amount" bigint,
	"conditions" text,
	"incoterm" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contract_quotas" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"month" text,
	"max_tonnage" bigint,
	"consumed" bigint DEFAULT 0,
	"region_scope" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contract_surcharges" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"type" text,
	"description" text,
	"is_indexed" boolean DEFAULT false,
	"currency" text,
	"amount" bigint,
	"index_source" text,
	"formula" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contracts" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_name" text,
	"supplier_name" text,
	"supplier_country" text,
	"status" text,
	"year" bigint,
	"target_volume_t" bigint,
	"consumed_volume_t" bigint,
	"order_cut_off_date" bigint,
	"payment_terms" text,
	"production_time_weeks" bigint,
	"valid_from" date,
	"valid_until" date,
	"global_incoterm" text,
	"additional_conditions" text,
	"plate_min_thickness" bigint,
	"plate_max_thickness" bigint,
	"plate_max_width" bigint,
	"plate_max_length" bigint,
	"plate_max_weight" bigint,
	"created_at" date DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_supplier_contacts" (
	"id" text PRIMARY KEY NOT NULL,
	"supplier_id" text,
	"country" text,
	"phone" text,
	"email" text,
	"role" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_suppliers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"notes" text
);
--> statement-breakpoint
ALTER TABLE "03_entrega"."db_flanges_allocation_rules" ADD CONSTRAINT "db_flanges_allocation_rules_contract_id_db_flanges_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_flanges_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_flanges_contract_grades" ADD CONSTRAINT "db_flanges_contract_grades_contract_id_db_flanges_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_flanges_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_flanges_contract_history" ADD CONSTRAINT "db_flanges_contract_history_contract_id_db_flanges_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_flanges_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_flanges_contract_manufacturers" ADD CONSTRAINT "db_flanges_contract_manufacturers_contract_id_db_flanges_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_flanges_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_flanges_contract_prices" ADD CONSTRAINT "db_flanges_contract_prices_contract_id_db_flanges_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_flanges_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_flanges_contract_quotas" ADD CONSTRAINT "db_flanges_contract_quotas_contract_id_db_flanges_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_flanges_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_flanges_contract_surcharges" ADD CONSTRAINT "db_flanges_contract_surcharges_contract_id_db_flanges_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_flanges_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_flanges_supplier_contacts" ADD CONSTRAINT "db_flanges_supplier_contacts_supplier_id_db_flanges_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "03_entrega"."db_flanges_suppliers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_internals_allocation_rules" ADD CONSTRAINT "db_internals_allocation_rules_contract_id_db_internals_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_internals_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_internals_contract_history" ADD CONSTRAINT "db_internals_contract_history_contract_id_db_internals_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_internals_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_internals_contract_manufacturers" ADD CONSTRAINT "db_internals_contract_manufacturers_contract_id_db_internals_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_internals_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_internals_contract_models" ADD CONSTRAINT "db_internals_contract_models_contract_id_db_internals_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_internals_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_internals_contract_prices" ADD CONSTRAINT "db_internals_contract_prices_contract_id_db_internals_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_internals_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_internals_contract_quotas" ADD CONSTRAINT "db_internals_contract_quotas_contract_id_db_internals_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_internals_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_internals_contract_surcharges" ADD CONSTRAINT "db_internals_contract_surcharges_contract_id_db_internals_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_internals_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_internals_supplier_contacts" ADD CONSTRAINT "db_internals_supplier_contacts_supplier_id_db_internals_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "03_entrega"."db_internals_suppliers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_internals_tower_components" ADD CONSTRAINT "db_internals_tower_components_tower_id_db_internals_towers_id_fk" FOREIGN KEY ("tower_id") REFERENCES "03_entrega"."db_internals_towers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_steel_allocation_rules" ADD CONSTRAINT "db_steel_allocation_rules_contract_id_db_steel_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_steel_contract_grades" ADD CONSTRAINT "db_steel_contract_grades_contract_id_db_steel_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_steel_contract_history" ADD CONSTRAINT "db_steel_contract_history_contract_id_db_steel_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_steel_contract_manufacturers" ADD CONSTRAINT "db_steel_contract_manufacturers_contract_id_db_steel_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_steel_contract_prices" ADD CONSTRAINT "db_steel_contract_prices_contract_id_db_steel_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_steel_contract_quotas" ADD CONSTRAINT "db_steel_contract_quotas_contract_id_db_steel_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_steel_contract_surcharges" ADD CONSTRAINT "db_steel_contract_surcharges_contract_id_db_steel_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "03_entrega"."db_steel_supplier_contacts" ADD CONSTRAINT "db_steel_supplier_contacts_supplier_id_db_steel_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "03_entrega"."db_steel_suppliers"("id") ON DELETE cascade ON UPDATE no action;