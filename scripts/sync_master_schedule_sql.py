"""
Synchronize Nordex Master Schedule from corporate SQL Server ([dbo].[Latest_MS])
into PostgreSQL schemas:
  - 01_ingesta.db_sql_masterschedule
  - 02_procesado.db_master_schedule_cleaned
  - 03_entrega.db_master_schedule (preserves column types and spot_status)

Configuration via environment variables (.env or CLI):
  DATABASE_URL    PostgreSQL connection string (required)
  MSSQL_SERVER    SQL Server hostname (default: ESHSQL03V)
  MSSQL_DATABASE  SQL Server database (default: GPO)
  MSSQL_TABLE     Source table/view (default: [dbo].[Latest_MS])
  MSSQL_DRIVER    ODBC driver name (default: SQL Server)
"""

import argparse
import os
import sys
import urllib.parse
from pathlib import Path

import numpy as np
import pandas as pd
from sqlalchemy import create_engine, text, types


ALLOWED_STATUSES = ["PRE", "SIG", "FO", "CAO"]
ALLOWED_ITEM_CODES = ["04_3_0", "08_2_3"]

COLUMNS_TO_DROP_PROCESSING = [
    "Country_Short",
    "Probability",
    "Scope_of_Supply",
    "Must_Win",
    "Framework_Shipping_Agreement",
    "Sales_Stage",
    "Sourcing_Comment",
    "Voltage_Level",
    "Number_of_Items",
    "Production_Semi_Complete",
    "IFRS15",
    "MS_Date",
    "MS_individual_comment",
    "MS_comment",
]

COLUMNS_TO_DROP_DELIVERY = [
    "Version_ID",
    "Last_Change_Date",
    "Sales_Phase",
    "Order_Intake_Value",
    "Currency",
    "Tower",
    "Frequency",
    "Rated_Power",
    "Rotor",
    "Platform_ID",
    "Changed_by",
    "Nacelle",
    "Hz",
    "Wind_class",
    "Climate",
    "Trafo",
    "OP_Tower_ID",
    "OP_Nacelle_ID",
    "Sales_Division",
]

FACTORY_MAPPING = {
    "Dajin_CHN": ("Dajin", "China"),
    "-": ("-", "-"),
    "CS Wind_TUR": ("CSWind Turkey", "Turkey"),
    "TSP_CHN": ("TSP", "China"),
    "CS Wind ON_PRT": ("CSWIND Portugal ONSHORE", "Portugal"),
    "Gesbey_TUR": ("Gesbey", "Turkey"),
    "CS Wind_USA": ("CSWIND USA", "USA"),
    "Windar_Linares_ESP": ("Windar Lin", "Spain"),
    "GRI Calvino_ARG": ("GRI Calvino", "Argentina"),
    "Emek_GRC": ("Emek", "Greece"),
    "Windar_Asturias_ESP": ("WINDAR AVILES", "Spain"),
    "Arcosa Tulsa_USA": ("Arcosa Tulsa", "USA"),
    "Marmen_CAN": ("Marmen", "Canada"),
    "Marmen_USA": ("Marmen", "USA"),
    "CS Wind_VNM": ("CSWind Vietnam", "Vietnam"),
    "Pugliese_ITA": ("Pugliese", "Italy"),
    "Baltic_POL": ("BALTIC OPERATOR", "Poland"),
    "Windar_POL": ("WINDAR Poland", "Poland"),
    "Siag_CZE": ("Siag Czech Republic", "Czech Rep"),
    "Cimtas_Gölcük_TUR": ("Cimtas Go", "Turkey"),
    "Haizea TecnoAranda_ESP": ("HAIZEA TECNO ARANDA", "Spain"),
    "Siag_DEU": ("SIAG Germany", "Germany"),
    "Arcosa Newton_USA": ("Arcosa Newton", "USA"),
    "SMB_DEU": ("SMB", "Germany"),
    "KGW_DEU": ("KGW", "Germany"),
    "CS Wind_CHN": ("CSWind China", "China"),
    "Kenertec_IDN": ("Kenertec", "Indonesia"),
    "Arcosa Wind_USA": ("Arcosa Tulsa", "USA"),
    "Cimtas_Gemlik_TUR": ("Cimtas Gemlik", "Turkey"),
    "Welcon_DNK": ("WELCON", "Denmark"),
    "Eiffage_ESP": ("EIFFAGE", "Spain"),
    "CS Wind OFF_PRT": ("CSWIND Portugal OFFSHORE", "Portugal"),
    "Ates Celik_TUR": ("Ates Celik", "Turkey"),
}

REGION_MAPPING = {
    "Germany": "Europe",
    "Spain": "Europe",
    "France": "Europe",
    "Denmark": "Europe",
    "Sweden": "Europe",
    "Poland": "Europe",
    "Italy": "Europe",
    "Portugal": "Europe",
    "United Kingdom": "Europe",
    "Netherlands": "Europe",
    "Turkey": "Europe",
    "Belgium": "Europe",
    "Switzerland": "Europe",
    "Austria": "Europe",
    "Finland": "Europe",
    "Norway": "Europe",
    "Ireland": "Europe",
    "Greece": "Europe",
    "Czech Rep": "Europe",
    "Romania": "Europe",
    "Hungary": "Europe",
    "China": "Asia",
    "India": "Asia",
    "South Korea": "Asia",
    "Japan": "Asia",
    "Vietnam": "Asia",
    "Thailand": "Asia",
    "Malaysia": "Asia",
    "Indonesia": "Asia",
    "Philippines": "Asia",
    "Taiwan": "Asia",
    "Singapore": "Asia",
    "Brazil": "LATAM",
    "Argentina": "LATAM",
    "Chile": "LATAM",
    "Mexico": "LATAM",
    "Colombia": "LATAM",
    "Peru": "LATAM",
    "Ecuador": "LATAM",
    "Uruguay": "LATAM",
    "Paraguay": "LATAM",
    "USA": "North America",
    "United States": "North America",
    "Canada": "North America",
    "South Africa": "MEA",
    "Morocco": "MEA",
    "Egypt": "MEA",
    "Saudi Arabia": "MEA",
    "United Arab Emirates": "MEA",
    "Qatar": "MEA",
    "Israel": "MEA",
    "Nigeria": "MEA",
    "Kenya": "MEA",
}


def load_dotenv_file(env_path: Path) -> None:
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def build_pg_url() -> str:
    db_url = os.environ.get("DATABASE_URL")
    if not db_url:
        raise RuntimeError("DATABASE_URL is not set.")
    if db_url.startswith("postgresql://"):
        return db_url.replace("postgresql://", "postgresql+psycopg2://", 1)
    if db_url.startswith("postgres://"):
        return db_url.replace("postgres://", "postgresql+psycopg2://", 1)
    return db_url


def process_dataframe(raw_df: pd.DataFrame) -> tuple[pd.DataFrame, list[str]]:
    df = raw_df.copy()

    if "Project_Status" in df.columns:
        df = df[df["Project_Status"].isin(ALLOWED_STATUSES)]

    if "Item_Code" in df.columns:
        df = df[df["Item_Code"].isin(ALLOWED_ITEM_CODES)]

    drop_cols = [c for c in COLUMNS_TO_DROP_PROCESSING if c in df.columns]
    if drop_cols:
        df = df.drop(columns=drop_cols)

    unmapped_factories: list[str] = []
    if "Factory" in df.columns:
        distinct_factories = sorted(
            str(x) for x in df["Factory"].dropna().unique() if str(x) not in ("", "None", "nan")
        )
        unmapped_factories = [f for f in distinct_factories if f not in FACTORY_MAPPING]
        df["Tower_Manufacturer"] = df["Factory"].map(lambda x: FACTORY_MAPPING.get(x, (x, None))[0])
        df["Tower_Manufacturer_Country"] = df["Factory"].map(
            lambda x: FACTORY_MAPPING.get(x, (None, None))[1]
        )
        df["Tower_Manufacturer_Region"] = df["Tower_Manufacturer_Country"].map(
            lambda x: REGION_MAPPING.get(x, "Global") if x and x != "-" else "Global"
        )
        df = df.drop(columns=["Factory"])

    if "OP_Nacelle_ID" in df.columns:
        df["Nacelle"] = df["OP_Nacelle_ID"].str.extract(r"^(N[^\s]+)", expand=False)
        df["Hz"] = (
            df["OP_Nacelle_ID"]
            .str.extract(r"((?:50|60)\s*[Hh][Zz])", expand=False)
            .str.upper()
            .str.replace(" ", "", regex=False)
        )
        df["Wind_class"] = (
            df["OP_Nacelle_ID"]
            .str.extract(r"(IEC\s*[a-zA-Z0-9]+|DIB[Tt]\s*[a-zA-Z0-9]+)", expand=False)
            .str.upper()
            .str.replace(" ", "", regex=False)
        )
        df["Climate"] = df["OP_Nacelle_ID"].str.extract(r"(NCV|CCV)", expand=False)

    if "OP_Tower_ID" in df.columns:
        df["Trafo"] = df["OP_Tower_ID"].str.extract(r"(TiT|TiN)", expand=False)
        df["OP_Tower_ID"] = (
            df["OP_Tower_ID"]
            .str.replace(r"(NCV|CCV)", "", regex=True)
            .str.replace(r"\s+", " ", regex=True)
            .str.strip()
        )

    df["Full Tower"] = (
        "Tower "
        + df.get("Nacelle", pd.Series("", index=df.index)).fillna("")
        + " "
        + df.get("Wind_class", pd.Series("", index=df.index)).fillna("")
        + " "
        + df.get("Tower", pd.Series("", index=df.index)).fillna("")
        + " "
        + df.get("Trafo", pd.Series("", index=df.index)).fillna("")
        + " "
        + df.get("Hz", pd.Series("", index=df.index)).fillna("")
        + " "
        + df.get("Climate", pd.Series("", index=df.index)).fillna("")
    ).str.replace(r"\s+", " ", regex=True).str.strip()

    if "Item_Code" in df.columns:
        df["Milestone"] = df["Item_Code"].map({"04_3_0": "Exworks", "08_2_3": "Installation"}).fillna(
            "Other"
        )

    cols = list(df.columns)
    cols_to_move = [
        "Nacelle",
        "Hz",
        "Wind_class",
        "Climate",
        "Trafo",
        "Full Tower",
        "Tower_Manufacturer",
        "Tower_Manufacturer_Country",
        "Tower_Manufacturer_Region",
    ]
    for col in cols_to_move:
        if col in cols:
            cols.remove(col)
    if "OP_Tower_ID" in cols:
        idx = cols.index("OP_Tower_ID") + 1
        for i, col in enumerate(cols_to_move):
            if col in df.columns:
                cols.insert(idx + i, col)
        df = df[cols]

    df = df.replace(["None", "nan", "NaT", ""], np.nan)

    for col in ["WTG_Total", "Frequency"]:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").astype("Int64")

    for col in [
        "Order_Intake_Date",
        "AC_Installation_Start",
        "Inst_Hybrid_Tower",
        "Installation_Start_Date",
        "Subst_Compl_Date",
        "Last_Change_Date",
    ]:
        if col in df.columns:
            df[col] = pd.to_datetime(df[col], errors="coerce").dt.date

    if "Order_Intake_Value" in df.columns:
        df["Order_Intake_Value"] = pd.to_numeric(df["Order_Intake_Value"], errors="coerce")

    return df, unmapped_factories


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync Master Schedule from SQL Server to VEGA PostgreSQL.")
    parser.add_argument("--server", default=None, help="SQL Server hostname (default: MSSQL_SERVER or ESHSQL03V)")
    parser.add_argument("--database", default=None, help="SQL Server database (default: MSSQL_DATABASE or GPO)")
    parser.add_argument("--table", default=None, help="Source table/view (default: MSSQL_TABLE or [dbo].[Latest_MS])")
    parser.add_argument("--driver", default=None, help="ODBC driver (default: MSSQL_DRIVER or SQL Server)")
    parser.add_argument("--dry-run", action="store_true", help="Inspect source without writing to PostgreSQL")
    args = parser.parse_args()

    load_dotenv_file(Path.cwd() / ".env")

    server = args.server or os.environ.get("MSSQL_SERVER", "ESHSQL03V")
    database = args.database or os.environ.get("MSSQL_DATABASE", "GPO")
    table = args.table or os.environ.get("MSSQL_TABLE", "[dbo].[Latest_MS]")
    driver = args.driver or os.environ.get("MSSQL_DRIVER", "SQL Server")

    odbc_conn = (
        f"DRIVER={{{driver}}};"
        f"SERVER={server};"
        f"DATABASE={database};"
        f"Trusted_Connection=yes;"
    )
    mssql_engine = create_engine(f"mssql+pyodbc:///?odbc_connect={urllib.parse.quote_plus(odbc_conn)}")
    pg_engine = create_engine(build_pg_url())

    print(f"[1/4] Extracting Master Schedule from {server}.{database}.{table} ...")
    raw_df = pd.read_sql(f"SELECT * FROM {table}", mssql_engine)
    raw_df = raw_df.astype(str)
    versions = sorted(raw_df["Version_ID"].dropna().unique().tolist()) if "Version_ID" in raw_df.columns else []
    print(f"      Extracted {len(raw_df):,} raw rows. Versions: {versions}")

    if raw_df.empty:
        raise RuntimeError("Source table returned 0 rows; aborting to prevent data loss.")

    print("[2/4] Processing Master Schedule transformations ...")
    processed_df, unmapped_factories = process_dataframe(raw_df)
    print(f"      Filtered rows (PRE/SIG/FO/CAO & 04_3_0/08_2_3): {len(processed_df):,}")
    if unmapped_factories:
        print(f"      WARNING: Unmapped factories: {unmapped_factories}")
    else:
        print("      All factories mapped cleanly.")

    delivery_df = processed_df.drop(
        columns=[c for c in COLUMNS_TO_DROP_DELIVERY if c in processed_df.columns]
    ).copy()

    # Snapshot previous PostgreSQL state for audit & spot_status preservation
    with pg_engine.connect() as conn:
        prev_versions = [
            r[0]
            for r in conn.execute(
                text('SELECT DISTINCT "Version_ID" FROM "02_procesado"."db_master_schedule_cleaned"')
            ).fetchall()
        ]
        prev_projects = {
            r[0]: r[1]
            for r in conn.execute(
                text('SELECT DISTINCT "Project_Key", "Project_Name" FROM "03_entrega"."db_master_schedule" WHERE "Project_Key" IS NOT NULL')
            ).fetchall()
        }
        prev_spot_by_key_item = {
            (r[0], r[1]): r[2]
            for r in conn.execute(
                text(
                    'SELECT DISTINCT "Project_Key", "Item_Code", spot_status '
                    'FROM "03_entrega"."db_master_schedule" '
                    'WHERE spot_status IS NOT NULL'
                )
            ).fetchall()
        }
        prev_spot_by_key = {
            r[0]: r[1]
            for r in conn.execute(
                text(
                    'SELECT DISTINCT "Project_Key", spot_status '
                    'FROM "03_entrega"."db_master_schedule" '
                    'WHERE spot_status IS NOT NULL'
                )
            ).fetchall()
        }

    # Preserve spot_status on delivery rows
    delivery_df["spot_status"] = [
        prev_spot_by_key_item.get((pk, ic), prev_spot_by_key.get(pk, None))
        for pk, ic in zip(delivery_df["Project_Key"], delivery_df["Item_Code"])
    ]
    restored_spots = int(delivery_df["spot_status"].notna().sum())

    new_projects_map = {
        pk: pn
        for pk, pn in zip(delivery_df["Project_Key"], delivery_df["Project_Name"])
        if pd.notna(pk)
    }
    added_keys = sorted(set(new_projects_map.keys()) - set(prev_projects.keys()))
    removed_keys = sorted(set(prev_projects.keys()) - set(new_projects_map.keys()))

    print(f"      Previous version: {prev_versions} ({len(prev_projects)} projects)")
    print(f"      New version:      {versions} ({len(new_projects_map)} projects)")
    print(f"      Added projects:   {len(added_keys)} | Removed projects: {len(removed_keys)}")
    print(f"      spot_status rows preserved: {restored_spots}")

    if args.dry_run:
        print("[DRY-RUN] Skipping PostgreSQL writes.")
        return 0

    print("[3/4] Writing 01_ingesta.db_sql_masterschedule and 02_procesado.db_master_schedule_cleaned ...")
    with pg_engine.begin() as conn:
        conn.execute(text('CREATE SCHEMA IF NOT EXISTS "01_ingesta"'))
        conn.execute(text('CREATE SCHEMA IF NOT EXISTS "02_procesado"'))
        conn.execute(text('CREATE SCHEMA IF NOT EXISTS "03_entrega"'))

    raw_df.to_sql(
        name="db_sql_masterschedule",
        con=pg_engine,
        if_exists="replace",
        index=False,
        schema="01_ingesta",
        chunksize=5000,
    )

    processed_dtype_map = {
        "WTG_Total": types.BigInteger(),
        "Frequency": types.Integer(),
        "Order_Intake_Date": types.Date(),
        "AC_Installation_Start": types.Date(),
        "Inst_Hybrid_Tower": types.Date(),
        "Installation_Start_Date": types.Date(),
        "Subst_Compl_Date": types.Date(),
        "Last_Change_Date": types.Date(),
        "Order_Intake_Value": types.Numeric(10, 1),
    }
    processed_df.to_sql(
        name="db_master_schedule_cleaned",
        con=pg_engine,
        if_exists="replace",
        index=False,
        schema="02_procesado",
        dtype=processed_dtype_map,
        chunksize=2000,
    )

    print("[4/4] Updating 03_entrega.db_master_schedule atomically (preserving schema & spot_status) ...")
    delivery_cols = [
        "MS_Index",
        "Offer_ID",
        "Project_Key",
        "Project_ID",
        "Country",
        "Project_Name",
        "WTG_Total",
        "Project_Status",
        "Full Tower",
        "Tower_Manufacturer",
        "Tower_Manufacturer_Country",
        "Tower_Manufacturer_Region",
        "Order_Intake_Date",
        "AC_Installation_Start",
        "Inst_Hybrid_Tower",
        "Installation_Start_Date",
        "Subst_Compl_Date",
        "Item_Code",
        "Milestone",
        "spot_status",
    ]
    delivery_df = delivery_df[delivery_cols]

    with pg_engine.begin() as conn:
        conn.execute(text('DELETE FROM "03_entrega"."db_master_schedule"'))
        delivery_df.to_sql(
            name="db_master_schedule",
            con=conn,
            if_exists="append",
            index=False,
            schema="03_entrega",
            chunksize=2000,
        )

    print("\nSync completed successfully.")
    if added_keys:
        sample = [f"{k} ({new_projects_map[k]})" for k in added_keys[:15]]
        print(f"Sample added projects ({len(added_keys)} total): {', '.join(sample)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
