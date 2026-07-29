const { Client } = require('pg');

const sql = `
CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contracts" (
	"id" text PRIMARY KEY NOT NULL,
	"supplier_name" text,
	"supplier_country" text,
	"status" text,
	"year" bigint,
	"target_volume_t" bigint,
	"consumed_volume_t" bigint,
	"order_cut_off_date" date,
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

CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contract_prices" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE cascade ON UPDATE no action,
	"type" text,
	"currency" text,
	"amount" bigint,
	"conditions" text,
	"incoterm" text
);

CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contract_manufacturers" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE cascade ON UPDATE no action,
	"region" text,
	"manufacturer_name" text,
	"incoterm" text,
	"freight_cost" bigint,
	"moq" bigint,
	"transit_time_weeks" bigint
);

CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contract_grades" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE cascade ON UPDATE no action,
	"steel_grade" text
);

CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_contract_quotas" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE cascade ON UPDATE no action,
	"month" text,
	"max_tonnage" bigint,
	"consumed" bigint DEFAULT 0,
	"region_scope" text
);
`;

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL || "postgresql://admin_master:admin_master@localhost:5432/vega" });
  await c.connect();
  try {
    await c.query(sql);
    console.log("Tables created successfully");
  } catch (e) {
    console.error("Error creating tables", e);
    process.exit(1);
  } finally {
    await c.end();
  }
}

main();
