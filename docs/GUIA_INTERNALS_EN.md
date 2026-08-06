# Operational Manual: "Internals" Module

This guide explains step by step how to use the ERP interface to execute the daily operations of the Internal Components module.

## Workflow (Order of Operations)
For the automated engine to work, the modules depend on each other. This is the **correct order** in which the system must be fed:

1. **Suppliers**: This is the first step. You must register the supply companies. You cannot create contracts if the suppliers do not exist.
2. **Towers & BOM (Engineering)**: Define the component catalog and the recipe for each tower. This tells the system *what* material each project requires.
3. **Contracts**: With the suppliers and components created, you can now register the commercial agreements (prices, volumes, and incoterms).
4. **Allocation Rules**: Acts as the logistics "brain". You take the active contracts and decide in which regions or countries they can operate.
5. **Projects (Demand)**: This is the final result. The system brings together the information from the 4 previous steps and automatically cross-references the demand (Projects + BOM) against the supply (Contracts + Rules).

---

## 1. Supplier Management
How to register and manage the network of supply companies.

### Create a New Supplier
1. Navigate to the **Suppliers** tab (by clicking on the top navigation).
2. Click on the **"New Supplier"** or **"Add Supplier"** button in the top right corner.
3. Fill in the general data of the company (Name, Notes, Country).
4. In the bottom contacts section, click on **"Add Contact"** to register the key representatives (Email, Phone).
5. Click **Save** to register the supplier.

### Edit or Delete Suppliers
- **Modify:** In the supplier list, locate the company and click the **Pencil (Edit)** icon. You can update their details or change their status to inactive.
- **Delete:** Click the **Trash Can (Delete)** icon in the same row.

---

## 2. Contract Management
How to load the agreements and volumes negotiated with your suppliers.

### Create or Edit a Contract
1. Go to the **Suppliers** tab.
2. Click on the name of an existing supplier to expand their detail record.
3. Inside their information, locate the contracts section and click on **"Add Contract"** (or edit an existing one).
4. The contracts form is divided into three key sections:

#### A. Basic Information
Defines the general framework of the commercial agreement. Here you must complete:
- **Supplier and Country of Origin**: Who you buy from and where the material comes from.
- **Valid From / To**: Validity of the agreement.
- **Payment Terms**: Agreed payment condition (e.g., 60 days, cash on delivery).
- **Notes and Additional Conditions**: Any special clauses that must be taken into account.

#### B. Conditions and Prices
Defines exactly what you are buying and at what cost.
- **Add Components**: Select the exact parts from the catalog that this supplier will provide under this contract.
- **Prices**: Assign the **base price** for each component.
- **Additional**: Possibility to add extra surcharges, price indexing, or other cost variables associated with the components.

#### C. Logistics and Allocation (Manufacturer Mapping)
Crucial for the sourcing engine, as it defines who can consume this contract and how it is shipped.
- **General or Individual Incoterm**: You can define a general Incoterm for the whole contract or specify a different one for each allocation line.
- **Allowed Tower Manufacturers**: You must expressly specify which tower manufacturers are authorized to use this supplier.
- For each authorized manufacturer, you must detail: **Country**, the specific **Manufacturer**, the **Transit Time** (weeks/days), and the **Incoterm Type** applied to that route.
5. Click **Save** to activate the contract in the allocation engine.

---

## 3. Internal Components Catalog
How to view, add, or adjust the available parts in the ERP.

### View and Manage the Catalog
1. Go to the **Towers & BOM** tab (or from the Overview view).
2. Click on the top **"Component Catalog"** button (book icon).
3. A modal window will open showing the entire inventory of approved parts.

### Operations Available in the Catalog
Inside the catalog window, you have the following tools available:
- **Component Destination:** Fundamental for logistics. When creating or editing, you must define whether the component goes to the **Park** (shipped directly to the site) or to the **Factory** (for pre-assembly).
- **Import / Export:** Use the **Import** buttons to mass upload an Excel file with new components, or **Export** to download your current catalog and work on it outside the system.
- **Add New Components:** In the top row, fill in the fields: Name, Category, and Destination, and press the **+ (Add)** icon.
- **Modify Existing Data:** Click the **Pencil** icon next to any component to correct its name, category, or change its logistical destination.
- **Delete Components:** Click the **Trash Can** icon to remove obsolete parts (as long as they are not in active use in a BOM).

---

## 4. Towers and Bill of Materials (BOM)
How to define the components that each structure carries.

### Mass Import BOM (Recommended)
1. On the **Towers & BOM** tab, click the **"Import Excel/CSV"** button.
2. Select your file from the computer.
3. The system will process the file and show you a **preview** indicating how many insertions, updates, or deletions were detected.
4. Confirm the import. All tower models will be updated automatically.

### View Configuration and Audit Changes
- **Inspect Tower:** In the **Towers & BOM** table, expand any tower model to see exactly what components and quantities are assigned to it.
- **View History:** Click on the **"History"** button (clock icon) at the top to see a detailed record of who added or removed components on each date (Audit).

---

## 5. Projects and Allocation Rules
How to use the ERP to know which projects have a supply risk.

### View the Master Schedule
1. Go to the **Projects (Demand)** tab.
2. You will see the list of all wind farms under construction, with their delivery dates and the automatic calculation of requirements.
3. **Coverage Traffic Light:** Check the allocations column. If the ERP found a compatible active contract, the project will be in green ("On Track"). If there is no contract to cover that tower, it will appear in red ("At Risk").

### Configure Allocation Rules
For the automated engine to work correctly, the buyer (user) must define the operational rules:
1. Navigate to the **Allocation Rules** tab.
2. You will see that the screen is divided and logically structured **by Regions and by Countries**, allowing you to have different strategies according to the project's geography.
3. **Add Rules:** For each country or region, you must select the specific **Contracts** you want to enable in that area.
4. **Define the Split:** When adding the contracts, you must establish how the demand is divided (rules are defined by **number of projects** or percentage of volume that each contract will absorb in that region).

### How the Automated Engine Operates
The user does not need to manually link the contracts to each project; the engine reads the configured rules:
1. Evaluates the project's country and looks for the **Allocation Rules** you created for that region.
2. Identifies the allowed contracts according to your configuration of quantities/splits.
3. Deducts the requirement of that wind farm from the **Target Volume** of the contract. If the contract runs out, the system marks the project as "Without Supplier", alerting you on the main Dashboard.
