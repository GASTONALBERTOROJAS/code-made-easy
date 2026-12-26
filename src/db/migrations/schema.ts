import { pgTable, pgSchema, text, bigint, integer, date, boolean, real, doublePrecision, unique, timestamp, jsonb, numeric } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"
import type { RfqQuoteVersionSnapshot } from "../../lib/rfq-quote-versions"
import type {
  CostDeviationFinancialSnapshot,
  DeviationGsmReviewEntry,
} from "../../lib/cost-deviations"

export const schema03Entrega = pgSchema("03_entrega");
export const schema02Procesado = pgSchema("02_procesado");

export const dbCommercialSalesProjectsCostsCleaned = schema02Procesado.table("commercialsales_projects_costs_cleaned", {
	calculationId: bigint("Calculation_ID", { mode: "number" }),
	projectId: bigint("Project_ID", { mode: "number" }),
	projectName: text("Project_Name"),
	gateType: text("Gate_Type"),
	configurationId: doublePrecision("Configuration_ID"),
	itemCode: text("Item_Code"),
	component: text("Component"),
	specs: text("Specs"),
	specsNormalized: text("Specs_Normalized"),
	modificationAuthor: text("Modification_Author"),
	modificationDate: text("Modification_Date"),
	projectType: text("Project_Type"),
	unit: text("Unit"),
	totalCostEur: doublePrecision("Total_Cost_EUR"),
	unitaryCostEur: doublePrecision("Unitary_Cost_Eur"),
	towerType: text("Tower_Type"),
	towerSupplierI: text("Tower_Supplier_I"),
	towerSupplierIYear: text("Tower_Supplier_I_Year"),
	towerSupplierIQty: bigint("Tower_Supplier_I_Qty", { mode: "number" }),
	fechaRegistro: date("fecha_registro"),
});

export const dbSalesCalculationTowerMaterials = schema02Procesado.table("sales_calculation_tower_materials", {
	id: integer("id").primaryKey(),
	towerKey: text("tower_key").notNull(),
	componentCategory: text("component_category"),
	component: text("component").notNull(),
	platform: text("platform"),
	brand: text("brand"),
	yearProduction: integer("year_production").notNull(),
	region: text("region").notNull(),
	costEur: doublePrecision("cost_eur"),
	costUsd: doublePrecision("cost_usd"),
});

export const dbPbiTowerMaterials = schema03Entrega.table("tower_materials", {
	key: text("Key"),
	componentCategory: text("Component_Category"),
	component: text("Component"),
	platform: text("Platform"),
	brand: text("Brand"),
	yearProduction: integer("Year_Production"),
	region: text("Region"),
	costCurrency1: numeric("Cost_Currency1"),
	costCurrency2: numeric("Cost_Currency2"),
});


export const dbMasterSchedule03Entrega = schema03Entrega.table("db_master_schedule", {
	msIndex: text("MS_Index"),
	offerId: text("Offer_ID"),
	projectKey: text("Project_Key"),
	projectId: text("Project_ID"),
	country: text("Country"),
	projectName: text("Project_Name"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	wtgTotal: bigint("WTG_Total", { mode: "number" }),
	projectStatus: text("Project_Status"),
	fullTower: text("Full Tower"),
	towerManufacturer: text("Tower_Manufacturer"),
	towerManufacturerCountry: text("Tower_Manufacturer_Country"),
	towerManufacturerRegion: text("Tower_Manufacturer_Region"),
	orderIntakeDate: date("Order_Intake_Date"),
	acInstallationStart: date("AC_Installation_Start"),
	instHybridTower: date("Inst_Hybrid_Tower"),
	installationStartDate: date("Installation_Start_Date"),
	substComplDate: date("Subst_Compl_Date"),
	itemCode: text("Item_Code"),
	milestone: text("Milestone"),
	spotStatus: text("spot_status"), // "pending_conversion" or "manual_pricing"
});

export const dbProjectCbamCosts = schema03Entrega.table("db_project_cbam_costs", {
	projectKey: text("project_key").primaryKey(), // References dbMasterSchedule03Entrega.projectKey
	steelCbamCost: real("steel_cbam_cost"),
	conversionCbamCost: real("conversion_cbam_cost"),
	updatedAt: timestamp("updated_at").defaultNow(),
});

export const dbSteelContracts = schema03Entrega.table("db_steel_contracts", {
	id: text("id").primaryKey(), // Using UUIDs or unique strings like "CTR-2026-..."
	contractName: text("contract_name"),
	supplierName: text("supplier_name"),
	supplierCountry: text("supplier_country"),
	status: text("status"),
	year: bigint("year", { mode: "number" }),
	targetVolumeT: bigint("target_volume_t", { mode: "number" }),
	consumedVolumeT: bigint("consumed_volume_t", { mode: "number" }),
	orderCutOffDate: bigint("order_cut_off_date", { mode: "number" }),
	productionTimeWeeks: bigint("production_time_weeks", { mode: "number" }),
	validFrom: date("valid_from"),
	validUntil: date("valid_until"),
	globalIncoterm: text("global_incoterm"),
	portOfDestination: text("port_of_destination"),
	handlingFeeRate: real("handling_fee_rate").default(0.02),
	exchangeRate: real("exchange_rate").default(1.0),
	additionalConditions: text("additional_conditions"),
	plateMinThickness: bigint("plate_min_thickness", { mode: "number" }),
	plateMaxThickness: bigint("plate_max_thickness", { mode: "number" }),
	plateMaxWidth: bigint("plate_max_width", { mode: "number" }),
	plateMaxLength: bigint("plate_max_length", { mode: "number" }),
	plateMaxWeight: bigint("plate_max_weight", { mode: "number" }),
	createdAt: date("created_at").defaultNow(),
});

export const dbSteelContractPrices = schema03Entrega.table("db_steel_contract_prices", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbSteelContracts.id, { onDelete: "cascade" }),
	type: text("type"), // e.g. "Base Price", "Alloy Surcharge"
	currency: text("currency"),
	amount: bigint("amount", { mode: "number" }),
	conditions: text("conditions"),
	incoterm: text("incoterm"), // if specific
});

export const dbSteelContractManufacturers = schema03Entrega.table("db_steel_contract_manufacturers", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbSteelContracts.id, { onDelete: "cascade" }),
	region: text("region"),
	manufacturerName: text("manufacturer_name"),
	paymentTerms: text("payment_terms"),
	incoterm: text("incoterm"),
	freightCost: bigint("freight_cost", { mode: "number" }),
	moq: bigint("moq", { mode: "number" }),
	transitTimeWeeks: bigint("transit_time_weeks", { mode: "number" }),
});

export const dbSteelContractGrades = schema03Entrega.table("db_steel_contract_grades", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbSteelContracts.id, { onDelete: "cascade" }),
	steelGrade: text("steel_grade"),
});

export const dbSteelContractQuotas = schema03Entrega.table("db_steel_contract_quotas", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbSteelContracts.id, { onDelete: "cascade" }),
	month: text("month"), // e.g. "2026-01"
	maxTonnage: bigint("max_tonnage", { mode: "number" }),
	consumed: bigint("consumed", { mode: "number" }).default(0),
	regionScope: text("region_scope"),
});

export const dbSteelContractSurcharges = schema03Entrega.table("db_steel_contract_surcharges", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbSteelContracts.id, { onDelete: "cascade" }),
	type: text("type"),
	description: text("description"),
	isIndexed: boolean("is_indexed").default(false),
	currency: text("currency"),
	amount: bigint("amount", { mode: "number" }),
	indexSource: text("index_source"),
	formula: text("formula"),
});

export const dbSteelContractHistory = schema03Entrega.table("db_steel_contract_history", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbSteelContracts.id, { onDelete: "cascade" }),
	date: text("date"), // Storing as YYYY-MM-DD or formatted string
	year: bigint("year", { mode: "number" }),
	description: text("description"),
	outcome: text("outcome"), // "approved", "rejected", "pending"
});

export const dbSteelSuppliers = schema03Entrega.table("db_steel_suppliers", {
	id: text("id").primaryKey(), // UUID
	name: text("name"),
	notes: text("notes"),
});

export const dbSteelSupplierContacts = schema03Entrega.table("db_steel_supplier_contacts", {
	id: text("id").primaryKey(), // UUID
	supplierId: text("supplier_id").references(() => dbSteelSuppliers.id, { onDelete: "cascade" }),
	country: text("country"),
	phone: text("phone"),
	email: text("email"),
	role: text("role"),
});

export const dbSteelAllocationRules = schema03Entrega.table("db_steel_allocation_rules", {
	id: text("id").primaryKey(), // UUID
	towerManufacturerId: text("tower_manufacturer_id"),
	contractId: text("contract_id").references(() => dbSteelContracts.id, { onDelete: "cascade" }),
	priority: bigint("priority", { mode: "number" }),
});
export const dbSteelProjectAssignments = schema03Entrega.table("db_steel_project_assignments", {
	id: text("id").primaryKey(), // UUID
	projectKey: text("project_key").notNull(),
	towerModel: text("tower_model"),
	towerManufacturer: text("tower_manufacturer"),
	towerManufacturerCountry: text("tower_manufacturer_country"),
	contractId: text("contract_id").references(() => dbSteelContracts.id, { onDelete: "cascade" }),
	numTowersAssigned: bigint("num_towers_assigned", { mode: "number" }),
	allocationType: text("allocation_type").notNull().default("contract"), // 'contract' | 'spot'
	cbamApplies: boolean("cbam_applies").default(false),
	cbamCost: real("cbam_cost"),
});

// --- FLANGES TABLES ---
export const dbFlangesContracts = schema03Entrega.table("db_flanges_contracts", {
	id: text("id").primaryKey(), // Using UUIDs or unique strings like "CTR-2026-..."
	contractName: text("contract_name"),
	supplierName: text("supplier_name"),
	supplierCountry: text("supplier_country"),
	status: text("status"),
	year: bigint("year", { mode: "number" }),
	targetVolumeKg: bigint("target_volume_kg", { mode: "number" }),
	consumedVolumeKg: bigint("consumed_volume_kg", { mode: "number" }),
	targetVolumeSets: bigint("target_volume_sets", { mode: "number" }),
	consumedVolumeSets: bigint("consumed_volume_sets", { mode: "number" }),
	componentType: text("component_type").default("flanges"), // "flanges" or "door_frames"
	orderCutOffDate: bigint("order_cut_off_date", { mode: "number" }),
	productionTimeWeeks: bigint("production_time_weeks", { mode: "number" }),
	validFrom: date("valid_from"),
	validUntil: date("valid_until"),
	globalIncoterm: text("global_incoterm"),
	additionalConditions: text("additional_conditions"),
	createdAt: date("created_at").defaultNow(),
});

export const dbFlangesContractPrices = schema03Entrega.table("db_flanges_contract_prices", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbFlangesContracts.id, { onDelete: "cascade" }),
	type: text("type"), // e.g. "Base Price", "Alloy Surcharge"
	minDiameter: real("min_diameter"),
	maxDiameter: real("max_diameter"),
	currency: text("currency"),
	amount: real("amount"),
	conditions: text("conditions"),
	incoterm: text("incoterm"), // if specific
	thresholdSets: real("threshold_sets"), // up to X sets for Tier 1, null for remaining/flat
	tierLabel: text("tier_label"), // e.g. "Tier 1 (≤ 100 sets)", "Tier 2 (> 100 sets)" or "Base Price"
});

// Países a los que aplica una fila de precio concreta.
// Si no hay filas para un priceId → el precio aplica globalmente.
export const dbFlangesContractPriceCountries = schema03Entrega.table("db_flanges_contract_price_countries", {
	id:      text("id").primaryKey(),
	priceId: text("price_id").references(() => dbFlangesContractPrices.id, { onDelete: "cascade" }),
	country: text("country"), // Código ISO2: "TR", "DE", "ES"...
});

export const dbFlangesContractManufacturers = schema03Entrega.table("db_flanges_contract_manufacturers", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbFlangesContracts.id, { onDelete: "cascade" }),
	region: text("region"),
	manufacturerName: text("manufacturer_name"),
	paymentTerms: text("payment_terms"),
	incoterm: text("incoterm"),
	freightCost: real("freight_cost"),
	moq: bigint("moq", { mode: "number" }),
	routeType: text("route_type"),
	transitTimeWeeks: bigint("transit_time_weeks", { mode: "number" }),
});

export const dbFlangesContractFreightCosts = schema03Entrega.table("db_flanges_freight_costs", {
	id: text("id").primaryKey(), // UUID
	manufacturerId: text("manufacturer_id").references(() => dbFlangesContractManufacturers.id, { onDelete: "cascade" }),
	minDiameter: real("min_diameter"),
	maxDiameter: real("max_diameter"),
	cost: real("cost"),
	dapCost: real("dap_cost"),
	exwCost: real("exw_cost"),
});

export const dbFlangesContractGrades = schema03Entrega.table("db_flanges_contract_grades", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbFlangesContracts.id, { onDelete: "cascade" }),
	flangeType: text("flange_type"),
});

export const dbFlangesContractQuotas = schema03Entrega.table("db_flanges_contract_quotas", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbFlangesContracts.id, { onDelete: "cascade" }),
	month: text("month"), // e.g. "2026-01"
	maxTonnage: bigint("max_tonnage", { mode: "number" }),
	consumed: bigint("consumed", { mode: "number" }).default(0),
	regionScope: text("region_scope"),
});

export const dbFlangesContractSurcharges = schema03Entrega.table("db_flanges_contract_surcharges", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbFlangesContracts.id, { onDelete: "cascade" }),
	type: text("type"),
	description: text("description"),
	isIndexed: boolean("is_indexed").default(false),
	currency: text("currency"),
	amount: bigint("amount", { mode: "number" }),
	indexSource: text("index_source"),
	formula: text("formula"),
});

export const dbFlangesContractHistory = schema03Entrega.table("db_flanges_contract_history", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbFlangesContracts.id, { onDelete: "cascade" }),
	date: text("date"), // Storing as YYYY-MM-DD or formatted string
	year: bigint("year", { mode: "number" }),
	description: text("description"),
	outcome: text("outcome"), // "approved", "rejected", "pending"
});

export const dbFlangesSuppliers = schema03Entrega.table("db_flanges_suppliers", {
	id: text("id").primaryKey(), // UUID
	name: text("name"),
	notes: text("notes"),
	componentType: text("component_type").default("flanges"), // "flanges" or "door_frames"
});

export const dbFlangesSupplierContacts = schema03Entrega.table("db_flanges_supplier_contacts", {
	id: text("id").primaryKey(), // UUID
	supplierId: text("supplier_id").references(() => dbFlangesSuppliers.id, { onDelete: "cascade" }),
	country: text("country"),
	phone: text("phone"),
	email: text("email"),
	role: text("role"),
});

export const dbFlangesAllocationRules = schema03Entrega.table("db_flanges_allocation_rules", {
	id: text("id").primaryKey(), // UUID
	towerManufacturerId: text("tower_manufacturer_id"),
	contractId: text("contract_id").references(() => dbFlangesContracts.id, { onDelete: "cascade" }),
	priority: bigint("priority", { mode: "number" }),
});

// Manual project-level flange contract assignments (per tower model)
export const dbFlangesProjectAssignments = schema03Entrega.table("db_flanges_project_assignments", {
	id: text("id").primaryKey(), // UUID
	projectKey: text("project_key").notNull(), // e.g. "NUS-PRAI-05"
	towerModel: text("tower_model").notNull(), // e.g. "N175/6.0-STE-4.1"
	towerManufacturer: text("tower_manufacturer").notNull(), // e.g. "Kenertec"
	towerManufacturerCountry: text("tower_manufacturer_country"), // ISO2, e.g. "ID"
	contractId: text("contract_id").references(() => dbFlangesContracts.id, { onDelete: "cascade" }),
	numTowersAssigned: bigint("num_towers_assigned", { mode: "number" }).notNull(), // partial assignments allowed
	cbamApplies: boolean("cbam_applies").default(false), // computed: supplier outside EU + manufacturer inside EU
	cbamCost: real("cbam_cost"), // declared cost in €
	createdAt: timestamp("created_at").defaultNow(),
});

export const dbAdvancedAllocationRules = schema03Entrega.table("db_advanced_allocation_rules", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	componentType: text("component_type").default("flanges"),
	projectCountry: text("project_country"),
	towerManufacturers: text("tower_manufacturers"),
	marketType: text("market_type"),
	countryGroupings: text("country_groupings"),
	minDiameter: real("min_diameter"),
	maxDiameter: real("max_diameter"),
	isActive: boolean("is_active").default(true),
});

export const dbAdvancedAllocationActions = schema03Entrega.table("db_advanced_allocation_actions", {
	id: text("id").primaryKey(),
	ruleId: text("rule_id").references(() => dbAdvancedAllocationRules.id, { onDelete: "cascade" }),
	region: text("region"),
	contractId: text("contract_id").notNull(),
	priority: bigint("priority", { mode: "number" }).notNull(),
	quotaSets: bigint("quota_sets", { mode: "number" }),
	leadTimeWeeks: bigint("lead_time_weeks", { mode: "number" }),
});


// --- INTERNALS TABLES ---
export const dbInternalsTowers = schema03Entrega.table("db_internals_towers", {
	id: text("id").primaryKey(), // UUID
	model: text("model").notNull().unique(),
	platform: text("platform"),
	height: text("height"),
	createdAt: date("created_at").defaultNow(),
});

export const dbInternalsTowerComponents = schema03Entrega.table("db_internals_tower_components", {
	id: text("id").primaryKey(), // UUID
	towerId: text("tower_id").references(() => dbInternalsTowers.id, { onDelete: "cascade" }),
	name: text("name").notNull(),
	category: text("category"),
	qty: real("qty"),
	unit: text("unit"),
	createdAt: date("created_at").defaultNow(),
}, (t) => ({
	unq: unique().on(t.towerId, t.name)
}));

export const dbInternalsBomHistory = schema03Entrega.table("db_internals_bom_history", {
	id: text("id").primaryKey(), // UUID
	action: text("action").notNull(), // INSERT, UPDATE, DELETE
	towerName: text("tower_name").notNull(),
	componentName: text("component_name").notNull(),
	details: text("details"),
	createdAt: date("created_at").defaultNow(),
});

export const dbInternalsComponentCatalog = schema03Entrega.table("db_internals_component_catalog", {
	id: text("id").primaryKey(), // UUID
	name: text("name").notNull().unique(),
	category: text("category").notNull(),
	defaultUnit: text("default_unit").notNull(),
	destination: text("destination").default("Fábrica").notNull(),
	createdAt: date("created_at").defaultNow(),
});

export const dbInternalsContracts = schema03Entrega.table("db_internals_contracts", {
	id: text("id").primaryKey(), // Using UUIDs or unique strings like "CTR-2026-..."
	contractName: text("contract_name"),
	supplierName: text("supplier_name"),
	supplierCountry: text("supplier_country"),
	status: text("status"),
	year: bigint("year", { mode: "number" }),
	targetVolumeKg: bigint("target_volume_kg", { mode: "number" }),
	consumedVolumeKg: bigint("consumed_volume_kg", { mode: "number" }),
	targetVolumeSets: bigint("target_volume_sets", { mode: "number" }),
	consumedVolumeSets: bigint("consumed_volume_sets", { mode: "number" }),
	orderCutOffDate: bigint("order_cut_off_date", { mode: "number" }),
	productionTimeWeeks: bigint("production_time_weeks", { mode: "number" }),
	validFrom: date("valid_from"),
	validUntil: date("valid_until"),
	globalIncoterm: text("global_incoterm"),
	additionalConditions: text("additional_conditions"),
	createdAt: date("created_at").defaultNow(),
});

export const dbInternalsContractPrices = schema03Entrega.table("db_internals_contract_prices", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbInternalsContracts.id, { onDelete: "cascade" }),
	type: text("type"), // e.g. "Base Price", "Oil Surcharge"
	componentCategory: text("component_category"),
	componentName: text("component_name"),
	currency: text("currency"),
	amount: bigint("amount", { mode: "number" }),
	conditions: text("conditions"),
	incoterm: text("incoterm"), // if specific
});

export const dbInternalsContractManufacturers = schema03Entrega.table("db_internals_contract_manufacturers", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbInternalsContracts.id, { onDelete: "cascade" }),
	region: text("region"),
	manufacturerName: text("manufacturer_name"),
	paymentTerms: text("payment_terms"),
	incoterms: text("incoterms"), // JSON string mapping component_id -> incoterm
	freightCosts: text("freight_costs"), // JSON string mapping component_id -> cost
	moq: bigint("moq", { mode: "number" }),
	routeType: text("route_type"),
	transitTimeWeeks: bigint("transit_time_weeks", { mode: "number" }),
});

export const dbInternalsContractModels = schema03Entrega.table("db_internals_contract_models", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbInternalsContracts.id, { onDelete: "cascade" }),
	modelName: text("model_name"),
});

export const dbInternalsContractQuotas = schema03Entrega.table("db_internals_contract_quotas", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbInternalsContracts.id, { onDelete: "cascade" }),
	month: text("month"), // e.g. "2026-01"
	maxTonnage: bigint("max_tonnage", { mode: "number" }),
	consumed: bigint("consumed", { mode: "number" }).default(0),
	regionScope: text("region_scope"),
});

export const dbInternalsContractSurcharges = schema03Entrega.table("db_internals_contract_surcharges", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbInternalsContracts.id, { onDelete: "cascade" }),
	type: text("type"),
	description: text("description"),
	isIndexed: boolean("is_indexed").default(false),
	currency: text("currency"),
	amount: bigint("amount", { mode: "number" }),
	indexSource: text("index_source"),
	formula: text("formula"),
});

export const dbInternalsContractHistory = schema03Entrega.table("db_internals_contract_history", {
	id: text("id").primaryKey(), // UUID
	contractId: text("contract_id").references(() => dbInternalsContracts.id, { onDelete: "cascade" }),
	date: text("date"), // Storing as YYYY-MM-DD or formatted string
	year: bigint("year", { mode: "number" }),
	description: text("description"),
	outcome: text("outcome"), // "approved", "rejected", "pending"
});

export const dbInternalsSuppliers = schema03Entrega.table("db_internals_suppliers", {
	id: text("id").primaryKey(), // UUID
	name: text("name"),
	notes: text("notes"),
	categories: text("categories"), // JSON string array of categories e.g. '["LV-Cables", "MV-Cables"]'
	country: text("country"), // ISO 2-letter country code
	incoterm: text("incoterm").default("EXW"),
	status: text("status").default("active"), // "active" | "qualified" | "inactive"
});

export const dbInternalsSupplierContacts = schema03Entrega.table("db_internals_supplier_contacts", {
	id: text("id").primaryKey(), // UUID
	supplierId: text("supplier_id").references(() => dbInternalsSuppliers.id, { onDelete: "cascade" }),
	name: text("name"),
	country: text("country"),
	phone: text("phone"),
	email: text("email"),
	role: text("role"),
});

export const dbInternalsAllocationRules = schema03Entrega.table("db_internals_allocation_rules", {
	id: text("id").primaryKey(), // UUID
	towerManufacturerId: text("tower_manufacturer_id"),
	contractId: text("contract_id").references(() => dbInternalsContracts.id, { onDelete: "cascade" }),
	percentage: bigint("percentage", { mode: "number" }),
});

export const dbInternalsSettings = schema03Entrega.table("db_internals_settings", {
	key: text("key").primaryKey(),
	value: text("value").notNull(),
	updatedAt: date("updated_at").defaultNow(),
});

export const dbInternalsProjectAssignments = schema03Entrega.table("db_internals_project_assignments", {
	id: text("id").primaryKey(), // UUID
	projectId: text("project_id").notNull(),
	contractId: text("contract_id").references(() => dbInternalsContracts.id, { onDelete: "cascade" }),
	towerModel: text("tower_model"),
	setsAssigned: bigint("sets_assigned", { mode: "number" }).notNull(),
	status: text("status").notNull().default("validated"), // 'draft' | 'validated'
	source: text("source").notNull().default("manual"), // 'manual' | 'auto'
	createdAt: date("created_at").defaultNow(),
});

export const dbInternalsComponentAssignments = schema03Entrega.table("db_internals_component_assignments", {
	id: text("id").primaryKey(),
	projectId: text("project_id").notNull(),
	towerModel: text("tower_model").notNull(),
	componentName: text("component_name").notNull(),
	category: text("category").notNull(),
	deliveryDestination: text("delivery_destination").notNull().default("Tower Manufacturer"),
	pricelistId: text("pricelist_id").notNull(),
	supplierName: text("supplier_name").notNull(),
	incoterm: text("incoterm").default("FCA"),
	setsAssigned: bigint("sets_assigned", { mode: "number" }).notNull(),
	materialCostPerSet: real("material_cost_per_set").notNull().default(0),
	logisticsContractId: text("logistics_contract_id"),
	logisticsProvider: text("logistics_provider"),
	logisticsDestination: text("logistics_destination"),
	logisticsTierLabel: text("logistics_tier_label"),
	logisticsCostPerSet: real("logistics_cost_per_set").notNull().default(0),
	hasLogisticsAgreement: boolean("has_logistics_agreement").notNull().default(false),
	confirmedWithoutLogistics: boolean("confirmed_without_logistics").notNull().default(false),
	totalUnitCost: real("total_unit_cost").notNull().default(0),
	totalLotCost: real("total_lot_cost").notNull().default(0),
	currency: text("currency").notNull().default("EUR"),
	status: text("status").notNull().default("validated"),
	createdAt: timestamp("created_at").defaultNow(),
	updatedAt: timestamp("updated_at").defaultNow(),
});

export const dbInternalsTowerBomItems = schema03Entrega.table("db_internals_tower_bom_items", {
	id: text("id").primaryKey(), // UUID or BOM-LV-..., BOM-MV-..., BOM-BOLT-...
	towerModel: text("tower_model").notNull(), // e.g. "TCS164B-00 (N20)", "TS105-04", "TS78-00"
	towerModelNormalized: text("tower_model_normalized").notNull(), // normalized to match db_tower_bom.mappedFromKey e.g. "TCS164-00", "TS105-04"
	fullTowerName: text("full_tower_name"), // Full canonical Nordex tower name e.g. "Tower N155/5.X IECS TS105-04 TiN 50HZ NCV"
	category: text("category").notNull(), // "LV-Cables" | "MV-Cables" | "Tower Bolts"
	subCategory: text("sub_category"), // "D4K-Supply", "D4K-MV", "Flange Set"
	componentName: text("component_name").notNull(), // "D4k_TS78_Supply", "HV-set M36x200"
	sapCode: text("sap_code"), // "8039973-00", "26804"
	nxDoc: text("nx_doc"), // "2029790IN", "E0003872351"
	norm: text("norm").default("IEC"), // "IEC" | "UL" | "Universal"
	flangeLocation: text("flange_location"), // "Flange 2", "Flange 3", "Foot Flange", null
	quantity: real("quantity").default(1), // 1 for cable set, 120, 116 for bolts
	lengthM: real("length_m").default(0), // Length in meters for cables
	cuContentKg: real("cu_content_kg").default(0), // Copper weight kg for cables
	totalWeightKg: real("total_weight_kg").default(0), // Total weight kg for bolts
	capMaterialName: text("cap_material_name"), // "protective cap SW70-2-G140-M45-PE Black"
	capSapCode: text("cap_sap_code"), // "41615"
	capNxDoc: text("cap_nx_doc"), // "E0003888803"
	platform: text("platform").default("Delta 4000"),
	voltageClassKv: text("voltage_class_kv"), // "30"
	crossSectionMm2: text("cross_section_mm2"), // "3x70"
	comments: text("comments"),
	createdAt: timestamp("created_at").defaultNow(),
});

export const dbInternalsPricelists = schema03Entrega.table("db_internals_pricelists", {
	id: text("id").primaryKey(), // UUID or PL-2027-...
	supplierId: text("supplier_id"),
	supplierName: text("supplier_name").notNull(),
	supplierCountry: text("supplier_country"),
	category: text("category").notNull().default("LV-Cables"),
	year: bigint("year", { mode: "number" }).notNull().default(2027),
	round: text("round").notNull().default("Round 1"), // "Round 1", "Round 2", "Final / Awarded"
	currency: text("currency").notNull().default("EUR"),
	status: text("status").notNull().default("active"), // "draft", "negotiation", "approved", "active"
	isAwarded: boolean("is_awarded").default(false),
	awardedSow: real("awarded_sow").default(0), // Share of wallet e.g. 0.46, 0.54
	notes: text("notes"),
	manufacturingSite: text("manufacturing_site"),
	incoterm: text("incoterm"),
	platform: text("platform"),
	productionTimeWeeks: bigint("production_time_weeks", { mode: "number" }),
	productionTimeLabel: text("production_time_label"),
	createdAt: timestamp("created_at").defaultNow(),
	updatedAt: timestamp("updated_at").defaultNow(),
});

export const dbInternalsPricelistItems = schema03Entrega.table("db_internals_pricelist_items", {
	id: text("id").primaryKey(), // UUID
	pricelistId: text("pricelist_id").references(() => dbInternalsPricelists.id, { onDelete: "cascade" }),
	towerModel: text("tower_model").notNull(), // e.g. "TS78-00", "TS105-01", "TCS164B-01"
	fullTowerName: text("full_tower_name"), // e.g. "Tower N155/5.X IECS TS105-04 TiN 50HZ NCV"
	componentName: text("component_name").notNull(), // e.g. "D4k_TS78_Supply"
	sapCode: text("sap_code"), // e.g. "8039973-00"
	nxDoc: text("nx_doc"), // e.g. "2029790IN"
	norm: text("norm").default("IEC"), // "IEC" | "UL/CSA"
	cuContentKg: real("cu_content_kg").default(0), // Weight in kg of pure copper
	hollowPrice: real("hollow_price").notNull().default(0), // Manufacturing / Hollow price in currency
	unitPriceExw: real("unit_price_exw"), // Hollow + Copper at reference rate
	freightCost: real("freight_cost").default(0), // Estimated freight per unit
	tariffRate: real("tariff_rate").default(0), // Tariff percentage (e.g. 0.037)
	quantity: real("quantity").default(1),
	flangeLocation: text("flange_location"),
	hollowPriceDapGermany: real("hollow_price_dap_germany"),
	hollowPriceDapTurkey: real("hollow_price_dap_turkey"),
	hollowPriceDapChina: real("hollow_price_dap_china"),
	hollowPriceDapSpain: real("hollow_price_dap_spain"),
	salesPriceDapGermany: real("sales_price_dap_germany"),
	salesPriceDapTurkey: real("sales_price_dap_turkey"),
	salesPriceDapChina: real("sales_price_dap_china"),
	salesPriceDapSpain: real("sales_price_dap_spain"),
	fcaPrice: real("fca_price"),
	weightKg: real("weight_kg"),
	pricePerKgEur: real("price_per_kg_eur"),
	pricePerKgUsd: real("price_per_kg_usd"),
	pricePerKgCny: real("price_per_kg_cny"),
	unitPriceUsd: real("unit_price_usd"),
	unitPriceCny: real("unit_price_cny"),
	capsIncluded: text("caps_included"),
	manufacturingSite: text("manufacturing_site"),
	incoterm: text("incoterm"),
	platform: text("platform"),
	comments: text("comments"),
	countryPrices: jsonb("country_prices").$type<Record<string, { price: number; incoterm: string }>>(),
	liftPrices: jsonb("lift_prices").$type<{
		baseStandard: number | null;
		baseEn8144: number | null;
		signalingAndSound: number | null;
		emergencyPullCord: number | null;
		callFunction: number | null;
	}>(),
	fireSystemPrices: jsonb("fire_system_prices").$type<{
		detectionSapNo: string | null;
		detectionPriceEur: number | null;
		extinctionSapNo: string | null;
		extinctionPriceEur: number | null;
	}>(),
	lightingPrices: jsonb("lighting_prices").$type<{
		exwEur: number | null;
		tiers: {
			lt5: Record<
				string,
				{
					priceEur: number;
					incoterm: string;
					leadTimeDays: number | null;
					currency?: string;
					originalPrice?: number | null;
					surchargePct?: number | null;
				}
			>;
			gte5: Record<
				string,
				{
					priceEur: number;
					incoterm: string;
					leadTimeDays: number | null;
					currency?: string;
					originalPrice?: number | null;
					surchargePct?: number | null;
				}
			>;
			gte10?: Record<
				string,
				{
					priceEur: number;
					incoterm: string;
					leadTimeDays: number | null;
					currency?: string;
					originalPrice?: number | null;
					surchargePct?: number | null;
				}
			>;
		};
	}>(),
	productionTimeMinWeeks: integer("production_time_min_weeks"),
	productionTimeMaxWeeks: integer("production_time_max_weeks"),
	createdAt: timestamp("created_at").defaultNow(),
});

export const dbInternalsAnchorCageFetMap = schema03Entrega.table("db_internals_anchor_cage_fet_map", {
	id: text("id").primaryKey(),
	towerModel: text("tower_model").notNull(), // e.g. "TS105-01", "TS100-00", "TCS164-00"
	fullTowerName: text("full_tower_name"), // e.g. "Tower N149/5.X IECS TS105-01 TiN 50HZ CCV"
	fetTypeInt: text("fet_type_int"), // Rest of the World (IEC), e.g. "FET 39 INT"
	fetTypeNat: text("fet_type_nat"), // Germany & Austria (DIBt), e.g. "FET 23 NAT"
	weightIntKg: real("weight_int_kg"),
	weightNatKg: real("weight_nat_kg"),
	scopeStatus: text("scope_status").notNull().default("required"), // "required" | "not_required_tcs" | "customer_scope_us" | "pending"
	platform: text("platform"),
	norm: text("norm"),
	createdAt: timestamp("created_at").defaultNow(),
	updatedAt: timestamp("updated_at").defaultNow(),
});

export const dbInternalsMarketIndices = schema03Entrega.table("db_internals_market_indices", {
	id: text("id").primaryKey(), // "copper_lme", "eur_rmb", "usd_eur"
	name: text("name").notNull(), // e.g. "Copper LME Cash", "EUR/RMB", "USD/EUR"
	rate: real("rate").notNull(), // e.g. 1245.55
	unit: text("unit").notNull(), // "EUR/100kg", "EUR/RMB", "USD/EUR"
	source: text("source"), // "LME", "Oanda"
	updatedAt: timestamp("updated_at").defaultNow(),
});

export const dbInternalsTariffs = schema03Entrega.table("db_internals_tariffs", {
	id: text("id").primaryKey(), // UUID
	originCountry: text("origin_country").notNull(), // "CN", "PL", "DE", "US"
	destinationRegion: text("destination_region").notNull(), // "DEU/DNK", "ESP/PRT", "TUR", "CHN", "APAC", "US"
	tariffRate: real("tariff_rate").notNull().default(0), // e.g. 0.037 (3.7%)
	antidumpingRate: real("antidumping_rate").notNull().default(0), // e.g. 0.12 (12%)
	customsFeesRate: real("customs_fees_rate").notNull().default(0), // e.g. 0.015 (1.5%)
	componentCategory: text("component_category"), // "All", "LV-Cables", "MV-Cables", "Tower Bolts", etc.
	commodityCode: text("commodity_code").default("8544.49"),
	notes: text("notes"),
});

export const dbInternalsLogisticsContracts = schema03Entrega.table("db_internals_logistics_contracts", {
	id: text("id").primaryKey(), // e.g. "LOG-2026-LYNXEO-DEU" or UUID
	supplyContractId: text("supply_contract_id").references(() => dbInternalsContracts.id, { onDelete: "cascade" }),
	supplierId: text("supplier_id").references(() => dbInternalsSuppliers.id, { onDelete: "set null" }),
	supplierName: text("supplier_name").notNull(),
	category: text("category"), // Strict component isolation (e.g. "Supply Cable (LV)", "Tower Door")
	logisticsProvider: text("logistics_provider").notNull(), // e.g. "DHL Global Forwarding", "Kuehne+Nagel", "Supplier Direct", "Nordex Logistics"
	incoterm: text("incoterm").notNull().default("EXW"), // "EXW", "DAP", "FCA", "DDP"
	deliveryDestinationType: text("delivery_destination_type").notNull().default("to_tower_manufacturer"), // "to_tower_manufacturer" | "direct_to_site"
	destinationName: text("destination_name").notNull(), // Manufacturer Name (e.g. "Haizea", "Kintech") or Wind Farm / Region (e.g. "Spain Wind Farm Site")
	originCountry: text("origin_country"),
	destinationCountry: text("destination_country"),
	transitTimeWeeks: bigint("transit_time_weeks", { mode: "number" }).default(2),
	currency: text("currency").notNull().default("EUR"),
	exchangeRate: real("exchange_rate").default(1.0),
	status: text("status").notNull().default("active"), // "active", "draft", "expired"
	notes: text("notes"),
	createdAt: timestamp("created_at").defaultNow(),
	updatedAt: timestamp("updated_at").defaultNow(),
});

export const dbInternalsLogisticsTiers = schema03Entrega.table("db_internals_logistics_tiers", {
	id: text("id").primaryKey(), // UUID
	logisticsContractId: text("logistics_contract_id").references(() => dbInternalsLogisticsContracts.id, { onDelete: "cascade" }),
	minQuantity: bigint("min_quantity", { mode: "number" }).notNull(), // e.g. 1, 6, 16
	maxQuantity: bigint("max_quantity", { mode: "number" }), // e.g. 5, 15, null for 16+
	costPerSet: real("cost_per_set").notNull(), // e.g. 12000, 9500, 7800
	currency: text("currency").notNull().default("EUR"),
	notes: text("notes"),
	createdAt: timestamp("created_at").defaultNow(),
});

// --- CONVERSION TABLES ---
export const dbConversionManufacturers = schema03Entrega.table("db_conversion_manufacturers", {
	id: text("id").primaryKey(), // UUID
	name: text("name"),
	sapVendorNumber: text("sap_vendor_number"),
	companyAddress: text("company_address"),
	facilitiesAddress: text("facilities_address"),
	region: text("region"),
	country: text("country"),
	notes: text("notes"),
	active: boolean("active").default(true),
	createdAt: date("created_at").defaultNow(),
});

export const dbConversionManufacturerContacts = schema03Entrega.table("db_conversion_manufacturer_contacts", {
	id: text("id").primaryKey(), // UUID
	manufacturerId: text("manufacturer_id").references(() => dbConversionManufacturers.id, { onDelete: "cascade" }),
	name: text("name"),
	country: text("country"),
	phone: text("phone"),
	email: text("email"),
	role: text("role"),
	receivesRfq: boolean("receives_rfq").default(true),
});

export const dbConversionRfqs = schema03Entrega.table("db_conversion_rfqs", {
	id: text("id").primaryKey(), // UUID
	project: text("project"),
	manufacturerId: text("manufacturer_id").references(() => dbConversionManufacturers.id, { onDelete: "set null" }),
	manufacturerName: text("manufacturer_name"), // Denormalized cache for fast display
	status: text("status").default("Pendiente"), // 'Cotizado', 'Pendiente', 'Rechazado', 'En Re-negociación'
	capable: boolean("capable"),
	date: date("date").defaultNow(),
	rejectionReason: text("rejection_reason"),
	model: text("model"),
	qty: bigint("qty", { mode: "number" }),
	steelTonnage: bigint("steel_tonnage", { mode: "number" }),
	grossSteelTonnage: bigint("gross_steel_tonnage", { mode: "number" }),
	flangesTonnage: bigint("flanges_tonnage", { mode: "number" }),
	flangeCurrency: text("flange_currency").default("EUR"),
	flangeExchangeRate: real("flange_exchange_rate").default(1.0),
	steelProvider: text("steel_provider"),
	steelContract: text("steel_contract"),
	steelContracts: jsonb("steel_contracts"),
	flangesProvider: text("flanges_provider"),
	flangesContract: text("flanges_contract"),
	flangesContracts: jsonb("flanges_contracts"),
	doorFramesProvider: text("door_frames_provider"),
	doorFramesContract: text("door_frames_contract"),
	doorFramesContracts: jsonb("door_frames_contracts"),
	internalsProvider: text("internals_provider"),
	internalsContract: text("internals_contract"),
	internalsContracts: jsonb("internals_contracts"),
	conversionContract: text("conversion_contract").default("SPOT"),
	conversionCurrency: text("conversion_currency").default("EUR"),
	conversionTargetCurrency: text("conversion_target_currency").default("EUR"),
	conversionExchangeRate: real("conversion_exchange_rate").default(1.0),
	steelPortOfEntry: text("steel_port_of_entry").default("Rotterdam / Bilbao Port"),
	steelExchangeRate: real("steel_exchange_rate").default(1.0),
	steelLogisticCost: real("steel_logistic_cost").default(200.0),
	steelIncoterm: text("steel_incoterm").default("FCA"),
	steelHandlingFeeRate: real("steel_handling_fee_rate").default(0.02),
	steelAntiDumping: real("steel_anti_dumping").default(0.0),
	steelTariff: text("steel_tariff").default("0.0%"),
	logisticsCostLadder: bigint("logistics_cost_ladder", { mode: "number" }).default(0),
	logisticsCostPlatform: bigint("logistics_cost_platform", { mode: "number" }).default(0),
	logisticsCostLift: bigint("logistics_cost_lift", { mode: "number" }).default(0),
	handlingFeeRate: real("handling_fee_rate").default(0.02),
	handlingFeeAmount: real("handling_fee_amount").default(0),
	towerTransportCost: real("tower_transport_cost").default(0),
	destinationPort: text("destination_port"),
	offeredIncoterm: text("offered_incoterm").default("EXW"),
	discountTerms: text("discount_terms"),
	hasDiscount: boolean("has_discount").default(false),
	paintingSystem: text("painting_system").default("C4"),
	partialScopeNotes: text("partial_scope_notes"),
	towerCost: real("tower_cost").default(0),
	totalLandedCost: real("total_landed_cost").default(0),
	variantLabel: text("variant_label"),
	variantGroupId: text("variant_group_id"),
	prefillMatchTier: text("prefill_match_tier"),
	prefillSourceRfqId: text("prefill_source_rfq_id"),
	prefillSourceProject: text("prefill_source_project"),
	prefillSourceDate: text("prefill_source_date"),
	accessToken: text("access_token"),
	tokenExpiresAt: timestamp("token_expires_at", { mode: "string" }),
	extensionRequestedAt: timestamp("extension_requested_at", { mode: "string" }),
	extensionRequestedDays: integer("extension_requested_days"),
	extensionRequestReason: text("extension_request_reason"),
	extensionRequestStatus: text("extension_request_status"), // 'pending' | 'approved' | 'rejected'
	submittedAt: timestamp("submitted_at", { mode: "string" }),
	draftSavedAt: timestamp("draft_saved_at", { mode: "string" }),
	supplierErpRef: text("supplier_erp_ref"),
	modelQuotes: jsonb("model_quotes"),
	proposedSchedule: jsonb("proposed_schedule"),
	dispatchedToEmail: text("dispatched_to_email"),
	submittedCopyEmail: text("submitted_copy_email"),
	quoteValidityDays: integer("quote_validity_days"),
	quoteValidUntil: text("quote_valid_until"),
	additionalCosts: jsonb("additional_costs").$type<Array<{ id: string; itemNumber: number; category?: "logistics" | "other"; description: string; costPerTower: number; notes?: string }>>(),
	tcoSnapshot: jsonb("tco_snapshot"),
	drawingSnapshot: jsonb("drawing_snapshot").$type<{
		capturedAt: string;
		models: Array<{
			modelName: string;
			towerCode: string;
			drawingNoIec: string | null;
			drawingNoDibt: string | null;
			drawingRevision: string | null;
			statusCode: string | null;
			statusLabel: string | null;
			anchorCageDrawing: string | null;
			sourceFile?: string | null;
			companionFile?: string | null;
			documentDate?: string | null;
			sourceType?: string | null;
			maturityStage?: string | null;
		}>;
	} | null>(),
	activeDeviationId: text("active_deviation_id"),
	unlockedEditScopes: jsonb("unlocked_edit_scopes").$type<string[] | null>(),
	includeLogistics: boolean("include_logistics").notNull().default(true),
	createdAt: date("created_at").defaultNow(),
});

export const dbConversionProjects = schema03Entrega.table("db_conversion_projects", {
	id: text("id").primaryKey(), // UUID
	projectName: text("project_name"),
	towerModel: text("tower_model"),
	location: text("location"),
	installationCountry: text("installation_country"),
	handlingFeeRate: real("handling_fee_rate").default(0.02),
	towerTransportCost: real("tower_transport_cost").default(0),
	destinationPort: text("destination_port"),
	paintingSystem: text("painting_system").default("C4"),
	qtyTowers: bigint("qty_towers", { mode: "number" }),
	steelRequiredT: bigint("steel_required_t", { mode: "number" }),
	flangesRequiredSets: bigint("flanges_required_sets", { mode: "number" }),
	doorFramesRequiredSets: bigint("door_frames_required_sets", { mode: "number" }),
	internalsRequiredSets: bigint("internals_required_sets", { mode: "number" }),
	steelStatus: text("steel_status"),
	flangesStatus: text("flanges_status"),
	doorFramesStatus: text("door_frames_status"),
	internalsStatus: text("internals_status"),
	lastSyncAt: timestamp("last_sync_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	assignedGsm: text("assigned_gsm"),
	gsmManualOverride: boolean("gsm_manual_override").default(false),
});

export const dbConversionProjectAssignments = schema03Entrega.table("db_conversion_project_assignments", {
	id: text("id").primaryKey(), // UUID
	conversionProjectId: text("conversion_project_id").references(() => dbConversionProjects.id, { onDelete: "cascade" }),
	moduleType: text("module_type"), // 'steel', 'flanges', 'internals'
	supplierName: text("supplier_name"),
	contractId: text("contract_id"),
	assignedQty: bigint("assigned_qty", { mode: "number" }), // tons or sets
});

export const dbConversionGsmRules = schema03Entrega.table("db_conversion_gsm_rules", {
	id: text("id").primaryKey(),
	gsmId: text("gsm_id").notNull(),
	gsmName: text("gsm_name").notNull(),
	country: text("country").notNull(),
	region: text("region"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
});

export const dbConversionAllocationRules = schema03Entrega.table("db_conversion_allocation_rules", {
  id: text("id").primaryKey(),
  towerManufacturerId: text("tower_manufacturer_id"),
  destinationCountry: text("destination_country"),
  priority: bigint("priority", { mode: "number" }),
});

export const dbConversionManufacturerCapacity = schema03Entrega.table("db_conversion_manufacturer_capacity", {
  id: text("id").primaryKey(),
  manufacturerId: text("manufacturer_id").notNull(),
  
  // CRÍTICOS
  sectionsPerYear: bigint("sections_per_year", { mode: "number" }),
  sectionsPerWeek: bigint("sections_per_week", { mode: "number" }),
  maxThicknessH1500: bigint("max_thickness_h1500", { mode: "number" }),
  maxThicknessH2000: bigint("max_thickness_h2000", { mode: "number" }),
  maxThicknessH2500: bigint("max_thickness_h2500", { mode: "number" }),
  maxThicknessH2700: bigint("max_thickness_h2700", { mode: "number" }),
  maxThicknessH2970: bigint("max_thickness_h2970", { mode: "number" }),
  maxTonnageTon: bigint("max_tonnage_ton", { mode: "number" }),
  maxDiameterM: real("max_diameter_m"),
  roadMaxWeightTon: bigint("road_max_weight_ton", { mode: "number" }),
  roadMaxDiameterMm: bigint("road_max_diameter_mm", { mode: "number" }),
  roadMaxLengthM: real("road_max_length_m"),
  canWeldS355Plus: boolean("can_weld_s355_plus"),
  
  // ALTOS
  transportToPort: text("transport_to_port"),
  distanceToPortKm: real("distance_to_port_km"),
  maxTransportLengthBottomM: real("max_transport_length_bottom_m"),
  maxTransportLengthTopMm: bigint("max_transport_length_top_mm", { mode: "number" }),
  
  // MEDIOS
  cuttingTablesQty: bigint("cutting_tables_qty", { mode: "number" }),
  plasmaCuttingRangeMm: bigint("plasma_cutting_range_mm", { mode: "number" }),
  bendingMachinesQty: bigint("bending_machines_qty", { mode: "number" }),
  blastingCabinsQty: bigint("blasting_cabins_qty", { mode: "number" }),
  paintingCabinsQty: bigint("painting_cabins_qty", { mode: "number" }),

  currentLoad: bigint("current_load", { mode: "number" }).default(0),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow()
});



export const dbConversionManufacturerLogisticsRoutes = schema03Entrega.table('db_conversion_manufacturer_logistics_routes', {
  id: text('id').primaryKey(),
  manufacturerId: text('manufacturer_id').notNull(),
  transportMethod: text('transport_method').notNull(),
  distanceKm: real('distance_km'),
  maxLengthBottomM: real('max_length_bottom_m'),
  maxLengthTopMm: bigint('max_length_top_mm', { mode: 'number' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow()
});

// Relational: BOM line items per RFQ (steel, flanges, internals, doorframes)
export const dbConversionRfqBomItems = schema03Entrega.table("db_conversion_rfq_bom_items", {
  id: text("id").primaryKey(),
  rfqId: text("rfq_id").notNull().references(() => dbConversionRfqs.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: text("type").notNull(), // 'steel' | 'flanges' | 'doorframes' | 'internals' | 'extra'
  qty: real("qty"),
  unitPrice: real("unit_price").default(0),
  totalPrice: real("total_price").default(0),
  currency: text("currency").default("EUR"),
  assignedContractId: text("assigned_contract_id"), // E.g., CTR-STEEL-001
  sortOrder: bigint("sort_order", { mode: "number" }).default(0),
});

// Relational: Conversion/quote line items per RFQ (filled by tower manufacturer via portal)
export const dbConversionRfqConversionItems = schema03Entrega.table("db_conversion_rfq_conversion_items", {
  id: text("id").primaryKey(),
  rfqId: text("rfq_id").notNull().references(() => dbConversionRfqs.id, { onDelete: "cascade" }),
  name: text("name").notNull(), // e.g. "Labour: Rolling"
  cost: real("cost").default(0), // Filled by supplier via portal
  comments: text("comments"), // Free-text notes or justifications
  sortOrder: bigint("sort_order", { mode: "number" }).default(0),
});

// Relational: Audit log for RFQ edits, especially after being locked (Adjudicado)
export const dbConversionRfqAuditLog = schema03Entrega.table("db_conversion_rfq_audit_log", {
  id: text("id").primaryKey(), // UUID
  rfqId: text("rfq_id").notNull().references(() => dbConversionRfqs.id, { onDelete: "cascade" }),
  action: text("action").notNull(), // e.g. 'Status Change', 'Quantity Edit'
  previousValue: text("previous_value"),
  newValue: text("new_value"),
  justification: text("justification").notNull(), // Required reason for changing a locked RFQ
  userName: text("user_name").default("System"), // Could be mapped to a real user later
  timestamp: timestamp("timestamp", { mode: "string" }).defaultNow(),
});

// Relational: Immutable submitted quotation versions (v1, v2, ...) per RFQ.
// Created strictly upon official quotation submission; dispatches and drafts never create rows.
export const dbConversionRfqQuoteVersions = schema03Entrega.table("db_conversion_rfq_quote_versions", {
  id: text("id").primaryKey(),
  rfqId: text("rfq_id").notNull().references(() => dbConversionRfqs.id, { onDelete: "cascade" }),
  versionNumber: integer("version_number").notNull(),
  isLatest: boolean("is_latest").notNull().default(true),
  submittedAt: timestamp("submitted_at", { mode: "string" }).defaultNow().notNull(),
  submittedBy: text("submitted_by"),
  submissionSource: text("submission_source").notNull().default("supplier_portal"),
  revisionNote: text("revision_note"),
  supplierErpRef: text("supplier_erp_ref"),
  offeredIncoterm: text("offered_incoterm"),
  conversionCurrency: text("conversion_currency").default("EUR"),
  conversionTargetCurrency: text("conversion_target_currency").default("EUR"),
  conversionExchangeRate: real("conversion_exchange_rate").default(1.0),
  flangeCurrency: text("flange_currency").default("EUR"),
  flangeExchangeRate: real("flange_exchange_rate").default(1.0),
  quoteValidityDays: integer("quote_validity_days"),
  quoteValidUntil: text("quote_valid_until"),
  directBuyTotal: real("direct_buy_total").notNull().default(0),
  handlingFeeAmount: real("handling_fee_amount").notNull().default(0),
  conversionTotal: real("conversion_total").notNull().default(0),
  additionalCostsTotal: real("additional_costs_total").notNull().default(0),
  towerCost: real("tower_cost").notNull().default(0),
  totalLandedCost: real("total_landed_cost").notNull().default(0),
  snapshot: jsonb("snapshot").$type<RfqQuoteVersionSnapshot>().notNull(),
});

// Relational: Governed Scoped Cost Deviations (Pre-Award & Post-Award VP Approval workflow)
export const dbRfqCostDeviations = schema03Entrega.table("db_rfq_cost_deviations", {
  id: text("id").primaryKey(),
  rfqId: text("rfq_id").notNull().references(() => dbConversionRfqs.id, { onDelete: "cascade" }),
  projectKey: text("project_key"),
  projectName: text("project_name").notNull(),
  manufacturerName: text("manufacturer_name").notNull(),
  towerModel: text("tower_model"),
  wtgQty: integer("wtg_qty").notNull().default(1),
  isPostAward: boolean("is_post_award").notNull().default(false),
  status: text("status").notNull().default("pending_vp_unlock"),
  unlockedScopes: jsonb("unlocked_scopes").$type<string[]>().notNull(),
  conversionJustification: text("conversion_justification").notNull(),
  requestedBy: text("requested_by").notNull(),
  requestedAt: timestamp("requested_at", { mode: "string" }).defaultNow().notNull(),
  vpUnlockBy: text("vp_unlock_by"),
  vpUnlockAt: timestamp("vp_unlock_at", { mode: "string" }),
  vpUnlockNotes: text("vp_unlock_notes"),
  baselineSnapshot: jsonb("baseline_snapshot").$type<CostDeviationFinancialSnapshot>().notNull(),
  revisedSnapshot: jsonb("revised_snapshot").$type<CostDeviationFinancialSnapshot | null>(),
  tmSubmittedAt: timestamp("tm_submitted_at", { mode: "string" }),
  tmVersionNumber: integer("tm_version_number"),
  tmNotes: text("tm_notes"),
  gsmReviews: jsonb("gsm_reviews").$type<DeviationGsmReviewEntry[]>().notNull(),
  vpFinalBy: text("vp_final_by"),
  vpFinalAt: timestamp("vp_final_at", { mode: "string" }),
  vpFinalNotes: text("vp_final_notes"),
  updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow().notNull(),
});

// Master Data: Tower BOM (Bill of Materials) for Flanges and Door Frames
export const dbTowerBOM = schema03Entrega.table("db_tower_bom", {
  id: text("id").primaryKey(), // UUID
  towerType: text("tower_type").notNull().unique(), // Corresponds exactly to db_master_schedule.fullTower
  flangesWeightKg: real("flanges_weight_kg"), // Nullable initially until user configures it
  doorFrameWeightKg: real("door_frame_weight_kg"), // Nullable initially
  mappedFromKey: text("mapped_from_key"), // To track which short key it was mapped from (e.g. "TCS164-00")
  updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow(),
});

// Executive Awarding: Executive Sign-off and Committee Decision Matrix
export const dbAwardingDecisions = schema03Entrega.table("db_awarding_decisions", {
  id: text("id").primaryKey(),
  projectKey: text("project_key").notNull().unique(),
  projectName: text("project_name").notNull(),
  status: text("status").notNull().default("pending"), // 'pending' | 'ready_for_sb' | 'pending_vp_approval' | 'awarded' | 'awarded_conditional' | 'rejected'
  approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at", { mode: "string" }),
  awardedByUserId: text("awarded_by_user_id"),
  awardedByName: text("awarded_by_name"),
  awardedByRole: text("awarded_by_role"),
  awardedAt: timestamp("awarded_at", { mode: "string" }),
  vpStatus: text("vp_status"), // 'pending_vp' | 'vp_approved' | 'vp_rejected'
  vpApprovedByUserId: text("vp_approved_by_user_id"),
  vpApprovedByName: text("vp_approved_by_name"),
  vpApprovedAt: timestamp("vp_approved_at", { mode: "string" }),
  vpNotes: text("vp_notes"),
  targetBudgetEur: real("target_budget_eur"),
  finalAwardedEur: real("final_awarded_eur"),
  awardedManufacturer: text("awarded_manufacturer"),
  cbamForecastYear: integer("cbam_forecast_year"),
  cbamForecastEtsPriceEur: real("cbam_forecast_ets_price_eur"),
  cbamForecastFactor: real("cbam_forecast_factor"),
  cbamForecastTco2: real("cbam_forecast_tco2"),
  cbamForecastEur: real("cbam_forecast_eur"),
  cbamForecastSteelEur: real("cbam_forecast_steel_eur"),
  cbamForecastFlangeEur: real("cbam_forecast_flange_eur"),
  cbamForecastTowerEur: real("cbam_forecast_tower_eur"),
  rationale: text("rationale"),
  executiveNotes: text("executive_notes"),
  supplierNotifiedAt: timestamp("supplier_notified_at", { mode: "string" }),
  supplierNotifiedBy: text("supplier_notified_by"),
  supplierNotifiedEmails: text("supplier_notified_emails"),
  supplierNotificationStatus: text("supplier_notification_status"), // 'sent' | 'no_recipients' | 'failed'
  supplierNotificationPreviewUrl: text("supplier_notification_preview_url"),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow(),
});

export const dbAwardingAuditLog = schema03Entrega.table("db_awarding_audit_log", {
  id: text("id").primaryKey(),
  projectKey: text("project_key").notNull(),
  projectName: text("project_name").notNull(),
  action: text("action").notNull(),
  actorUserId: text("actor_user_id").notNull(),
  actorName: text("actor_name").notNull(),
  actorRole: text("actor_role").notNull(),
  previousStatus: text("previous_status"),
  newStatus: text("new_status").notNull(),
  details: text("details"),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow(),
});

export const dbAwardingAllocations = schema03Entrega.table("db_awarding_allocations", {
  id: text("id").primaryKey(),
  projectKey: text("project_key").notNull(),
  projectName: text("project_name").notNull(),
  supplierName: text("supplier_name").notNull(),
  towerModel: text("tower_model").notNull().default("All"),
  wtgCount: integer("wtg_count").notNull().default(0),
  unitCostEur: real("unit_cost_eur").notNull().default(0),
  totalCostEur: real("total_cost_eur").notNull().default(0),
  sharePercent: real("share_percent").notNull().default(0),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow(),
});

export const dbAwardingComments = schema03Entrega.table("db_awarding_comments", {
  id: text("id").primaryKey(),
  projectKey: text("project_key").notNull(),
  projectName: text("project_name").notNull(),
  authorId: text("author_id").notNull(),
  authorName: text("author_name").notNull(),
  authorRole: text("author_role").notNull(),
  content: text("content").notNull(),
  mentionedUserIds: text("mentioned_user_ids"), // JSON array of user IDs
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow(),
});

export const dbUserNotifications = schema03Entrega.table("db_user_notifications", {
  id: text("id").primaryKey(),
  recipientUserId: text("recipient_user_id").notNull(),
  recipientRoleId: text("recipient_role_id").notNull(),
  authorName: text("author_name").notNull(),
  authorRole: text("author_role").notNull(),
  projectKey: text("project_key").notNull(),
  projectName: text("project_name").notNull(),
  commentContent: text("comment_content").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow(),
});

export const dbDirectBuyPriceRequests = schema03Entrega.table("db_direct_buy_price_requests", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  projectName: text("project_name").notNull(),
  rfqId: text("rfq_id"),
  towerModel: text("tower_model").notNull(),
  moduleType: text("module_type").notNull(), // 'steel' | 'flanges' | 'door_frames' | 'internals'
  targetRoleId: text("target_role_id").notNull(), // 'steel' | 'flanges' | 'internals'
  missingItems: jsonb("missing_items").$type<string[]>().notNull(),
  urgencyLevel: text("urgency_level").notNull().default("standard"),
  slaDays: integer("sla_days").notNull().default(2),
  dueAt: timestamp("due_at", { mode: "string" }).notNull(),
  status: text("status").notNull().default("pending"), // 'pending' | 'resolved'
  requestedBy: text("requested_by").notNull(),
  requestedByRole: text("requested_by_role"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at", { mode: "string" }),
  resolvedBy: text("resolved_by"),
});

// Conversion Settings (Auto-rules, Handling Fee defaults, etc.)
export const dbConversionSettings = schema03Entrega.table("db_conversion_settings", {
  key: text("key").primaryKey(),
  value: text("value"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

// Audit & Governance: Contract Override Notifications
export const dbContractOverrideNotifications = schema03Entrega.table("db_contract_override_notifications", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  projectName: text("project_name"),
  rfqId: text("rfq_id"),
  manufacturerName: text("manufacturer_name"),
  componentType: text("component_type").notNull(), // 'steel' | 'flanges' | 'door_frames' | 'internals'
  originalContractId: text("original_contract_id"),
  overriddenContractId: text("overridden_contract_id").notNull(),
  changeSummary: text("change_summary"),
  status: text("status").default("pending"), // 'pending' | 'approved' | 'rejected'
  changedBy: text("changed_by").default("Conversion User"),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedBy: text("reviewed_by"),
});

// Logistics: Project Evaluation Template & Costs per Supplier (from example logistics template.xlsx)
export const dbProjectLogisticsEvaluations = schema03Entrega.table("db_project_logistics_evaluations", {
  id: text("id").primaryKey(), // UUID
  projectId: text("project_id"),
  projectCode: text("project_code"),
  projectName: text("project_name"),
  projectSize: bigint("project_size", { mode: "number" }).default(1),
  towerType: text("tower_type"),
  qtySections: bigint("qty_sections", { mode: "number" }).default(1),
  towerSize: text("tower_size").default("Standard"),
  currency: text("currency").default("EUR"),
  exchangeRateToEur: real("exchange_rate_to_eur").default(1.0),
  quarter: text("quarter"),
  towerCategory: text("tower_category"),
  status: text("status").default("Pendiente"), // 'Pendiente' | 'Completado'
  requestedBy: text("requested_by"),
  requestNotes: text("request_notes"),
  requestSource: text("request_source"), // 'logistics_only' | 'tm_and_logistics'
  notifiedAt: timestamp("notified_at", { mode: "string" }),
  completedAt: timestamp("completed_at", { mode: "string" }),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow(),
});

export const dbProjectLogisticsItems = schema03Entrega.table("db_project_logistics_items", {
  id: text("id").primaryKey(), // UUID
  evaluationId: text("evaluation_id").notNull().references(() => dbProjectLogisticsEvaluations.id, { onDelete: "cascade" }),
  supplierName: text("supplier_name").notNull(),
  pol: text("pol"),
  transportMode: text("transport_mode").default("Single"),
  comment: text("comment"),
  preRun: real("pre_run").default(0),
  portOpsOrigin: real("port_ops_origin").default(0),
  mainRun: real("main_run").default(0),
  co2Tax: real("co2_tax").default(0),
  bunkerHedging: real("bunker_hedging").default(0),
  demurrage: real("demurrage").default(0),
  extrasCogh: real("extras_cogh").default(0),
  vesselDischarge: real("vessel_discharge").default(0),
  finalRun: real("final_run").default(0),
  pod: text("pod"),
  pricePerTower: real("price_per_tower").default(0),
  projectTotal: real("project_total").default(0),
  sortOrder: bigint("sort_order", { mode: "number" }).default(0),
});

export const dbProjectTowerProductionSchedules = schema03Entrega.table("db_project_tower_production_schedules", {
  id: text("id").primaryKey(), // UUID
  projectKey: text("project_key"),
  projectId: text("project_id"), // SAP Project ID
  projectName: text("project_name").notNull(),
  pspElement: text("psp_element"), // Col M
  towerModel: text("tower_model"), // Col L
  supplierName: text("supplier_name").notNull(), // Normalized to master schedule / ERP
  firstExwDate: text("first_exw_date"), // YYYY-MM-DD
  totalWtg: real("total_wtg").default(0), // Col X
  sectionsPerTower: real("sections_per_tower").default(0), // Col Y
  totalSections: real("total_sections").default(0), // Col Z
  ordered: text("ordered"), // Col S ("no", or supplier name)
  awards: text("awards"), // Col AC ("awarded", "reallocated", etc.)
  isAwarded: boolean("is_awarded").default(false),
  isActive: boolean("is_active").default(true),
  weeklySchedule: jsonb("weekly_schedule").$type<Array<{ col: string; cw: number; date: string; sections: number }>>(), // Cols AH to II
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).defaultNow(),
});

export const dbTowerModels = schema03Entrega.table("db_tower_models", {
  towerModel: text("tower_model").primaryKey(), // e.g. TS113-00, TS114
  sectionsCount: real("sections_count").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).defaultNow(),
});

// =============================================================================
// Enterprise Auth & RBAC (Microsoft Entra ID / Azure AD SSO)
// =============================================================================

export const dbUsers = schema03Entrega.table("db_users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  roleId: text("role_id").notNull(), // 'director' | 'steel' | 'flanges' | 'internals' | 'conversion' | 'awarding' | 'financial'
  roleTitle: text("role_title").notNull(),
  department: text("department").notNull(),
  initials: text("initials").notNull(),
  isLead: boolean("is_lead").notNull().default(false),
  isVp: boolean("is_vp").notNull().default(false),
  isAdmin: boolean("is_admin").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  azureOid: text("azure_oid"), // Populated automatically on first Microsoft Entra ID sign-in
  lastLoginAt: text("last_login_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const dbUserSessions = schema03Entrega.table("db_user_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  authProvider: text("auth_provider").notNull().default("entra_id"), // 'entra_id' | 'azure_easy_auth' | 'local_dev'
  expiresAt: text("expires_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: text("created_at").notNull(),
});

export const dbAuthOauthStates = schema03Entrega.table("db_auth_oauth_states", {
  state: text("state").primaryKey(),
  codeVerifier: text("code_verifier").notNull(),
  redirectTo: text("redirect_to").notNull().default("/dashboard"),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
});

// =============================================================================
// CBAM Master Configuration (Official EU Commission Formula Parameters & ETS Prices)
// =============================================================================

export const dbCbamParameters = schema03Entrega.table("db_cbam_parameters", {
  id: text("id").primaryKey(),
  hsCode: text("hs_code").notNull(), // '7208' | '7308' | '73082000' | '73269098' | '76169990'
  materialLabel: text("material_label").notNull(),
  countryCode: text("country_code").notNull(), // ISO2 ('KR', 'CN', 'TR', 'VN', 'DEFAULT')
  specificEmbeddedEmissions: real("specific_embedded_emissions").notNull(), // tCO2e / tonne
  euBenchmark: real("eu_benchmark").notNull(), // EU ETS benchmark tCO2e / tonne
  foreignCarbonPriceEur: real("foreign_carbon_price_eur").notNull().default(0), // €/tCO2 paid abroad
  sourceNote: text("source_note"),
  isActive: boolean("is_active").notNull().default(true),
  updatedAt: text("updated_at").notNull(),
});

export const dbCbamEtsPrices = schema03Entrega.table("db_cbam_ets_prices", {
  periodKey: text("period_key").primaryKey(), // '2026-Q1' | '2026-Q2' | '2026-Q3' | '2026-Q4' | '2027-FORECAST'
  year: integer("year").notNull(),
  periodType: text("period_type").notNull(), // 'quarterly' | 'weekly' | 'forecast'
  priceEurPerTco2: real("price_eur_per_tco2").notNull(),
  cbamFactor: real("cbam_factor").notNull(), // 0.975 (2026), 0.95 (2027), ..., 0.0 (2034)
  sourceNote: text("source_note"),
  updatedAt: text("updated_at").notNull(),
});

export const dbCbamCustomsImports = schema03Entrega.table("db_cbam_customs_imports", {
  id: text("id").primaryKey(),
  referenceNo: text("reference_no").notNull(), // Customs MRN / Reference number
  towerManufacturer: text("tower_manufacturer").notNull(), // e.g. 'WELCON', 'CSWind PT'
  importDate: text("import_date"), // YYYY-MM-DD (optional)
  importMonth: text("import_month").notNull(), // 'January'..'December'
  importQuarter: text("import_quarter").notNull(), // '2026-Q1', '2027-Q1'
  importYear: integer("import_year").notNull(),
  materialSupplier: text("material_supplier").notNull(),
  hsCodeFull: text("hs_code_full").notNull(),
  hsCodeCalc: text("hs_code_calc").notNull(),
  countryCode: text("country_code").notNull(),
  totalMassKg: real("total_mass_kg").notNull(),
  specificEe: real("specific_ee").notNull(),
  euBenchmark: real("eu_benchmark").notNull(),
  cbamFactor: real("cbam_factor").notNull(),
  netFactorTco2PerTonne: real("net_factor_tco2_per_tonne").notNull(),
  foreignCarbonPriceEur: real("foreign_carbon_price_eur").notNull().default(0),
  etsPriceEur: real("ets_price_eur").notNull(),
  totalTco2: real("total_tco2").notNull(),
  totalCostEur: real("total_cost_eur").notNull(),
  documentNote: text("document_note"),
  sourceBatch: text("source_batch"),
  uploadedBy: text("uploaded_by"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const dbCbamImportAllocations = schema03Entrega.table("db_cbam_import_allocations", {
  id: text("id").primaryKey(),
  importId: text("import_id").notNull(),
  projectKey: text("project_key"),
  projectName: text("project_name").notNull(),
  manufacturerProjectCode: text("manufacturer_project_code"), // e.g. 'P2357'
  poNumbers: text("po_numbers"), // Comma-separated SAP PO numbers
  allocatedMassKg: real("allocated_mass_kg").notNull(),
  allocatedSharePct: real("allocated_share_pct").notNull(),
  allocatedTco2: real("allocated_tco2").notNull(),
  allocatedCostEur: real("allocated_cost_eur").notNull(),
  createdAt: text("created_at").notNull(),
});

export const dbCbamCertificatePurchases = schema03Entrega.table("db_cbam_certificate_purchases", {
  id: text("id").primaryKey(),
  purchaseDate: text("purchase_date").notNull(), // YYYY-MM-DD
  year: integer("year").notNull(),
  quarter: text("quarter").notNull(), // '2026-Q1', '2027-Q1'
  towerManufacturer: text("tower_manufacturer").notNull().default("All / Nordex Consolidated"),
  certificatesTco2: real("certificates_tco2").notNull(),
  unitPriceEur: real("unit_price_eur").notNull(),
  totalCostEur: real("total_cost_eur").notNull(),
  referenceNo: text("reference_no"),
  notes: text("notes"),
  recordedBy: text("recorded_by"),
  createdAt: text("created_at").notNull(),
});

// Internals Master Categories (Built-in + User-Registered Internal Component Categories)
export const dbInternalsCategories = schema03Entrega.table("db_internals_categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  destination: text("destination").notNull().default("Tower Manufacturer"), // 'Tower Manufacturer' | 'Direct to Site'
  groupName: text("group_name").notNull().default("Custom Internals"),
  defaultUnit: text("default_unit").notNull().default("Set"),
  isCustom: boolean("is_custom").notNull().default(false),
  createdAt: text("created_at").notNull(),
});

// =============================================================================
// MTF Tower Engineering Master Catalog (PDF Drawings & For Procurement Excels)
// =============================================================================

export interface TowerEngineeringExtraMetadata {
  total_files_in_folder?: number;
  sheets_read?: string[];
  pdf_info?: Record<string, string | number | boolean | null | string[] | Record<string, string>>;
}

export const dbTowerEngineeringMaster = schema03Entrega.table("db_tower_engineering_master", {
  id: text("id").primaryKey(), // Deterministic: "<TOWER_CODE_NORM>::<DESIGN_NORM>"
  towerCode: text("tower_code").notNull(), // e.g. "TS105-04", "TCS164B-00 (N20)", "TS999-75"
  folderName: text("folder_name").notNull(),
  towerFamily: text("tower_family").notNull(), // 'TS' | 'TCS' | 'TC' | 'Other'
  designNorm: text("design_norm").notNull().default("IEC"), // 'IEC' | 'DIBt'
  platform: text("platform"), // e.g. "Delta4000", "Delta", "NXT10"
  turbineModels: text("turbine_models"), // e.g. "N155/5.X, N163/6.X"
  drawingNumber: text("drawing_number"), // Official drawing no (e.g. "01430-E0005740380", "9027681")
  drawingRevision: text("drawing_revision"),
  statusCode: text("status_code").notNull(), // '50' | '40' | '25' | 'FINAL_PDF' | 'PREDESIGN_FINAL' | 'PROC_FINAL' | 'PROC' | 'DEV' | 'MLC_ONLY' | 'EMPTY' | 'OTHER'
  statusLabel: text("status_label").notNull(), // e.g. "Status 50: Serial production", "Status 40: First wind farm 0-series", "Status 25: Prototype"
  maturityStage: text("maturity_stage").notNull(),
  sourceType: text("source_type").notNull(), // 'FINAL_PDF' | 'PROCUREMENT_EXCEL' | 'PROCUREMENT_EXCEL_ARCHIVED' | 'MLC_EXCEL' | 'NONE'
  sourceFile: text("source_file"),
  companionFile: text("companion_file"),
  documentDate: text("document_date"),
  sectionsCount: integer("sections_count"),
  hubHeightM: real("hub_height_m"),
  tipHeightM: real("tip_height_m"),
  towerTotalLengthM: real("tower_total_length_m"),
  maxOuterDiameterM: real("max_outer_diameter_m"),
  topOuterDiameterM: real("top_outer_diameter_m"),
  bottomOuterDiameterM: real("bottom_outer_diameter_m"),
  maxSectionLengthM: real("max_section_length_m"),
  maxSectionLengthTopM: real("max_section_length_top_m"),
  maxSectionLengthMidBotM: real("max_section_length_mid_bot_m"),
  maxSectionWeightT: real("max_section_weight_t"),
  maxPlateThicknessMm: real("max_plate_thickness_mm"),
  minPlateThicknessMm: real("min_plate_thickness_mm"),
  steelWeightNetT: real("steel_weight_net_t"),
  steelWeightWithTolT: real("steel_weight_with_tol_t"),
  flangesWeightKg: real("flanges_weight_kg"),
  flangesWeightGrossKg: real("flanges_weight_gross_kg"),
  paintingWeightT: real("painting_weight_t"),
  internalsWeightT: real("internals_weight_t"),
  totalWeightWithIntTolT: real("total_weight_with_int_tol_t"),
  totalSurfaceM2: real("total_surface_m2"),
  totalWeldingLengthM: real("total_welding_length_m"),
  steelGrades: text("steel_grades"),
  notchClass: text("notch_class"),
  eigenfrequencyElasticHz: real("eigenfrequency_elastic_hz"),
  eigenfrequencyRigidHz: real("eigenfrequency_rigid_hz"),
  damper2Ef: text("damper_2_ef"),
  rnaMassKg: real("rna_mass_kg"),
  anchorCageDrawing: text("anchor_cage_drawing"),
  loadsNote: text("loads_note"),
  platesCount: integer("plates_count").default(0),
  flangesCount: integer("flanges_count").default(0),
  extraMetadata: jsonb("extra_metadata").$type<TowerEngineeringExtraMetadata>(),
  extractedAt: timestamp("extracted_at", { withTimezone: true, mode: "string" }).defaultNow(),
});

export const dbTowerEngineeringSections = schema03Entrega.table("db_tower_engineering_sections", {
  id: text("id").primaryKey(), // "<towerMasterId>::S<sectionNumber>"
  towerMasterId: text("tower_master_id")
    .notNull()
    .references(() => dbTowerEngineeringMaster.id, { onDelete: "cascade" }),
  sectionNumber: integer("section_number").notNull(),
  sectionLabel: text("section_label").notNull(),
  lengthM: real("length_m"),
  weightNetT: real("weight_net_t"),
  weightWithTolT: real("weight_with_tol_t"),
  paintingWeightT: real("painting_weight_t"),
  internalsWeightT: real("internals_weight_t"),
  totalWeightT: real("total_weight_t"),
  surfaceM2: real("surface_m2"),
  maxOuterDiameterMm: real("max_outer_diameter_mm"),
  minOuterDiameterMm: real("min_outer_diameter_mm"),
  maxThicknessMm: real("max_thickness_mm"),
  platesCount: integer("plates_count").default(0),
});

export const dbTowerEngineeringFlanges = schema03Entrega.table("db_tower_engineering_flanges", {
  id: text("id").primaryKey(), // "<towerMasterId>::F<flangeIndex>"
  towerMasterId: text("tower_master_id")
    .notNull()
    .references(() => dbTowerEngineeringMaster.id, { onDelete: "cascade" }),
  flangeIndex: integer("flange_index").notNull(),
  flangeName: text("flange_name").notNull(),
  boltCount: integer("bolt_count"),
  boltSize: text("bolt_size"),
  boltCircleDiameterMm: real("bolt_circle_diameter_mm"),
  flangeHeightMm: real("flange_height_mm"),
  flangeWidthMm: real("flange_width_mm"),
  outerDiameterMm: real("outer_diameter_mm"),
  middleDiameterMm: real("middle_diameter_mm"),
  weightGrossKg: real("weight_gross_kg"),
  weightNetKg: real("weight_net_kg"),
  steelGrade: text("steel_grade"),
  drawingNumber: text("drawing_number"),
});

export const dbTowerEngineeringShells = schema03Entrega.table("db_tower_engineering_shells", {
  id: text("id").primaryKey(), // "<towerMasterId>::P<ringOrder>"
  towerMasterId: text("tower_master_id")
    .notNull()
    .references(() => dbTowerEngineeringMaster.id, { onDelete: "cascade" }),
  ringOrder: integer("ring_order").notNull(),
  sectionNumber: integer("section_number"),
  itemLabel: text("item_label").notNull(),
  itemType: text("item_type").notNull(), // 'plate' | 'flange' | 'flange_neck'
  heightMm: real("height_mm"),
  thicknessMm: real("thickness_mm"),
  thicknessTopTolMm: real("thickness_top_tol_mm"),
  thicknessBotTolMm: real("thickness_bot_tol_mm"),
  middleDiameterMm: real("middle_diameter_mm"),
  outerDiameterMm: real("outer_diameter_mm"),
  elevationTopMm: real("elevation_top_mm"),
  steelGrade: text("steel_grade"),
  surfaceM2: real("surface_m2"),
  weldingLengthM: real("welding_length_m"),
  weightKg: real("weight_kg"),
  weightNetKg: real("weight_net_kg"),
});

// ============================================================
// STEEL VOLUME ASSESSMENT (MONTHLY MASTER SCHEDULE + CRA BALANCE)
// ============================================================

export const dbSteelVolumeSnapshots = schema03Entrega.table("db_steel_volume_snapshots", {
  id: text("id").primaryKey(), // e.g. "2027::MS11"
  planYear: integer("plan_year").notNull(),
  msVersion: text("ms_version").notNull(), // e.g. "MS 11"
  previousMsVersion: text("previous_ms_version"), // e.g. "MS 10"
  sourceFile: text("source_file"),
  totalWtgs: real("total_wtgs").notNull().default(0),
  totalMt: real("total_mt").notNull().default(0),
  notAwardedMt: real("not_awarded_mt").notNull().default(0),
  previousTotalMt: real("previous_total_mt"),
  previousRegionTotals: jsonb("previous_region_totals").$type<Record<string, number>>(),
  uploadedBy: text("uploaded_by"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).defaultNow(),
});

export const dbSteelVolumeLines = schema03Entrega.table("db_steel_volume_lines", {
  id: text("id").primaryKey(), // "<snapshotId>::R<rowIndex>"
  snapshotId: text("snapshot_id")
    .notNull()
    .references(() => dbSteelVolumeSnapshots.id, { onDelete: "cascade" }),
  rowIndex: integer("row_index").notNull(),
  projectKey: text("project_key"),
  countryShort: text("country_short"),
  projectName: text("project_name").notNull(),
  wtgTotal: real("wtg_total").default(0),
  platform: text("platform"),
  towerModel: text("tower_model"),
  orderIntakeDate: text("order_intake_date"),
  item: text("item"),
  milestone: text("milestone"),
  factory: text("factory"),
  towerWeightMt: real("tower_weight_mt").notNull().default(0),
  msRegion: text("ms_region"),
  steelRegion: text("steel_region").notNull(),
  orderedOrAwarded: text("ordered_or_awarded"),
  isAwarded: boolean("is_awarded").notNull().default(false),
  wtgsMonthly: jsonb("wtgs_monthly").$type<number[]>().notNull(),
  mtMonthly: jsonb("mt_monthly").$type<number[]>().notNull(),
  totalWtgs: real("total_wtgs").notNull().default(0),
  totalMt: real("total_mt").notNull().default(0),
});

export const dbSteelVolumeCras = schema03Entrega.table("db_steel_volume_cras", {
  id: text("id").primaryKey(),
  snapshotId: text("snapshot_id")
    .notNull()
    .references(() => dbSteelVolumeSnapshots.id, { onDelete: "cascade" }),
  sortOrder: integer("sort_order").notNull().default(0),
  craRegion: text("cra_region").notNull(), // 'CN' | 'KR(TUR)' | 'KR(EU)' | 'EU' | 'US' | 'TUR_YEKA'
  contractName: text("contract_name").notNull(),
  linkedSteelContractId: text("linked_steel_contract_id"),
  volumeForYearMt: real("volume_for_year_mt").notNull().default(0),
  spotAllocationMt: real("spot_allocation_mt").notNull().default(0),
  consumedBeforeMt: real("consumed_before_mt").notNull().default(0),
  consumedCurrentMonthMt: real("consumed_current_month_mt").notNull().default(0),
  totalConsumedMt: real("total_consumed_mt").notNull().default(0),
  remainingMt: real("remaining_mt").notNull().default(0),
  lastShipmentDate: text("last_shipment_date"),
  projectExwCoveredDate: text("project_exw_covered_date"),
  notes: text("notes"),
});

// Weekly Direct Buy & TOWER LOG Assignment Escalations (100% in-app reminders + >2w GSM/Director escalation)
export const dbAssignmentEscalationRuns = schema03Entrega.table("db_assignment_escalation_runs", {
  id: text("id").primaryKey(),
  weekKey: text("week_key").notNull(),
  triggerMode: text("trigger_mode").notNull().default("automatic"), // 'automatic' | 'manual'
  triggeredBy: text("triggered_by").notNull(),
  projectsEvaluated: integer("projects_evaluated").notNull().default(0),
  pendingProjectsCount: integer("pending_projects_count").notNull().default(0),
  escalatedProjectsCount: integer("escalated_projects_count").notNull().default(0),
  pendingByModule: jsonb("pending_by_module").$type<Record<string, number>>().notNull().default({}),
  notifiedUsersCount: integer("notified_users_count").notNull().default(0),
  escalatedUsersCount: integer("escalated_users_count").notNull().default(0),
  summaryPayload: jsonb("summary_payload").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow().notNull(),
});

export const dbAssignmentEscalationTracker = schema03Entrega.table("db_assignment_escalation_tracker", {
  id: text("id").primaryKey(),
  projectKey: text("project_key").notNull(),
  projectName: text("project_name").notNull(),
  moduleType: text("module_type").notNull(), // 'steel' | 'flanges' | 'internals' | 'logistics'
  firstDetectedAt: timestamp("first_detected_at", { mode: "string" }).defaultNow().notNull(),
  lastRemindedAt: timestamp("last_reminded_at", { mode: "string" }),
  reminderCount: integer("reminder_count").notNull().default(0),
  escalatedAt: timestamp("escalated_at", { mode: "string" }),
  resolvedAt: timestamp("resolved_at", { mode: "string" }),
  updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow().notNull(),
});



