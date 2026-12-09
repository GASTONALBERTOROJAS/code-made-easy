"""
VEGA ERP - MTF Tower Development Repository ETL Extractor
---------------------------------------------------------
Traverses the MTF Tower Development outbound directory provided via CLI arg
or MTF_ROOT_DIR environment variable.

Priority per (Tower Folder, Design Norm [IEC | DIBt]):
  1. Final Tower Drawing PDF (plus companion For Procurement Excel when available)
  2. For Procurement Excel (*_for_Procurement.xlsm / *_an_Einkauf.xlsm)
  3. Fallback Engineering Excel (*_for_MLC.xlsx / *_an_TLC.xlsx) when neither PDF nor Procurement Excel exists

Status classification:
  - Status 50: Serial production
  - Status 40: First wind farm 0-series
  - Status 25: Prototype
  - Plus development/maturity states (Final Drawing PDF, Final Pre-design, For Procurement Final,
    For Procurement, Development / Concept [999/XXX], Reference Only, Empty / No Data)

Outputs consolidated JSON ready for idempotent loading into VEGA PostgreSQL.
"""

from __future__ import annotations

import json
import math
import os
import re
import sys
import warnings
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any

import openpyxl
import pymupdf

warnings.filterwarnings("ignore", category=UserWarning, module="openpyxl")

DEFAULT_MTF_ROOT = os.environ.get("MTF_ROOT_DIR", "")
DEFAULT_OUTPUT_JSON = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "mtf_towers_extracted.json")

META_FOLDERS = {
    "00 Tower Overview-Excel",
    "General",
    "Maximum section weight",
    "Tower Data - Overview",
}

EXCLUDE_DIR_TOKENS = (
    "archive",
    "archived",
    "obsolete",
    "obselete",
    "do not use",
    "do no use",
    "not in use",
    "not certified",
    "emailmessages",
    "backup",
)


def to_float(val: Any) -> float | None:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        if math.isnan(val) or math.isinf(val):
            return None
        return float(val)
    s = str(val).strip()
    if not s or s.startswith("#") or s in ("-", "—", "n/a", "N/A"):
        return None
    s = s.replace("\u00a0", "").replace(" ", "")
    # Handle European decimal comma
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        s = s.replace(",", ".")
    m = re.search(r"-?\d+(?:\.\d+)?", s)
    if not m:
        return None
    try:
        num = float(m.group(0))
        return None if (math.isnan(num) or math.isinf(num)) else num
    except ValueError:
        return None


def to_int(val: Any) -> int | None:
    f = to_float(val)
    if f is None:
        return None
    return int(round(f))


def clean_str(val: Any) -> str | None:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.strftime("%Y-%m-%d")
    s = str(val).strip()
    if not s or s.startswith("#") or s in ("-", "—"):
        return None
    return re.sub(r"\s+", " ", s)


def is_excluded_path(rel_path: str) -> bool:
    parts = [p.lower() for p in rel_path.replace("\\", "/").split("/")]
    for part in parts[:-1]:
        if any(tok in part for tok in EXCLUDE_DIR_TOKENS):
            return True
    fn = parts[-1]
    if fn.startswith("~$") or fn.startswith("old_"):
        return True
    return False


def classify_norm(rel_path: str) -> str:
    low = rel_path.lower()
    has_dibt = any(k in low for k in ("dibt", "germany", "deutschland", "_de_", "-de.", "austria", "_nat"))
    has_iec = any(k in low for k in ("iec", "international", "_int"))
    if has_dibt and not has_iec:
        return "DIBt"
    return "IEC"


def extract_revision_tuple(rel_path: str) -> tuple[int, int, int, int, str]:
    fn = os.path.basename(rel_path)
    low = fn.lower()
    is_final = 1 if ("final" in low and "predesign" not in low) else 0
    pairs = re.findall(r"[_\s-](\d{2})[_\s-](\d{2})(?=[_\s.+-]|$)", fn)
    rev_pair = (int(pairs[-1][0]), int(pairs[-1][1])) if pairs else (0, 0)
    rev_num = re.findall(r"(?:rev|r)[_\s-]?(\d+)", low)
    rev_single = int(rev_num[-1]) if rev_num else 0
    return (is_final, rev_pair[0], rev_pair[1], rev_single, fn)


def is_final_drawing_pdf(rel_path: str) -> bool:
    fn = os.path.basename(rel_path).lower()
    if not fn.endswith(".pdf"):
        return False
    if any(
        k in fn
        for k in (
            "tho",
            "handover",
            "structural_analysis",
            "anchoring",
            "anchor_cage",
            "load_comparision",
            "request for",
            "ttc export",
            "overview",
        )
    ):
        return False
    return any(k in fn for k in ("turm", "drawing", "tubular tower", "dwg", "cgm", "01430-"))


def is_procurement_excel(rel_path: str) -> bool:
    low = rel_path.lower()
    fn = os.path.basename(low)
    if not fn.endswith((".xlsm", ".xlsx")):
        return False
    if any(
        k in fn
        for k in (
            "_for_mlc",
            "_an_mlc",
            "for mlc",
            "_mlc",
            "geometry_bladed",
            "fgr",
            "consolidated",
            "reliability",
            "loadscomparison",
            "for_overview",
            "_an_tlc",
            "handover",
        )
    ):
        return False
    return any(k in low for k in ("for_procurement", "for procurement", "an_einkauf", "einkauf", "procurement"))


def is_mlc_excel(rel_path: str) -> bool:
    low = rel_path.lower()
    fn = os.path.basename(low)
    if not fn.endswith((".xlsm", ".xlsx")):
        return False
    if any(k in fn for k in ("geometry_bladed", "fgr", "consolidated", "reliability", "loadscomparison", "handover")):
        return False
    return any(k in fn for k in ("for_mlc", "for mlc", "an_mlc", "_mlc", "an_tlc"))


def detect_status_from_text(text: str) -> tuple[str, str, str] | None:
    low = text.lower()
    if re.search(r"(?:status[\s:_-]*50|st[\s:_-]*50\b|serial[\s_-]*production)", low):
        return ("50", "Status 50: Serial production", "Serial Production")
    if re.search(r"(?:status[\s:_-]*40|st[\s:_-]*40\b|0[\s_-]*series|first[\s_-]*wind[\s_-]*farm)", low):
        return ("40", "Status 40: First wind farm 0-series", "0-Series")
    if re.search(r"(?:status[\s:_-]*25|st[\s:_-]*25\b|prototype)", low):
        return ("25", "Status 25: Prototype", "Prototype")
    return None


def classify_tower_status(
    folder_name: str,
    all_rel_paths: list[str],
    source_type: str,
    pdf_text_status: tuple[str, str, str] | None = None,
) -> tuple[str, str, str]:
    # 1. Explicit Status 25 / 40 / 50 from folder/file naming first
    explicit = detect_status_from_text(folder_name + " " + " ".join(all_rel_paths))
    if explicit:
        return explicit
    # 2. Explicit Status 25 / 40 / 50 from PDF title block
    if pdf_text_status:
        return pdf_text_status

    fn_upper = folder_name.upper().strip()
    if re.search(r"(?:999|XXX|1XX|12X)", fn_upper):
        return ("DEV", "Development / Concept", "Concept / Pre-design")

    if source_type == "FINAL_PDF":
        return ("FINAL_PDF", "Final Drawing (PDF)", "Final Design")

    if any(
        k in p.lower()
        for p in all_rel_paths
        for k in ("final predesign", "predesign_final", "final pre-design", "finalpredesign")
    ):
        return ("PREDESIGN_FINAL", "Final Pre-design", "Final Pre-design")

    if source_type in ("PROCUREMENT_EXCEL", "PROCUREMENT_EXCEL_ARCHIVED"):
        if any("final" in os.path.basename(p).lower() for p in all_rel_paths if is_procurement_excel(p)):
            return ("PROC_FINAL", "For Procurement (Final)", "Pre-release / For Procurement")
        return ("PROC", "For Procurement", "Design / For Procurement")

    if source_type == "MLC_EXCEL":
        return ("MLC_ONLY", "Engineering Loads / MLC Only", "Reference / Pre-design")

    if not all_rel_paths:
        return ("EMPTY", "Empty / No Data", "No Data")

    return ("OTHER", "Reference Only", "Reference Only")


def parse_tower_family(folder_name: str) -> str:
    compact = re.sub(r"\s+", "", folder_name.upper())
    if compact.startswith("TCS"):
        return "TCS"
    if compact.startswith("TC"):
        return "TC"
    if compact.startswith("TS"):
        return "TS"
    return "Other"


def extract_platform_and_turbines(text: str) -> tuple[str | None, str | None]:
    plat = None
    if re.search(r"delta\s*4000|d4k", text, re.I):
        plat = "Delta4000"
    elif re.search(r"delta[\s_-]*3", text, re.I):
        plat = "Delta"
    elif re.search(r"aw\s*3000", text, re.I):
        plat = "AW3000"
    elif re.search(r"nxt\s*10", text, re.I):
        plat = "NXT10"

    turbines = re.findall(r"\bN\d{2,3}(?:[/_\s-]*(?:\d\.X|\d\.\d|\d{4}))?", text, re.I)
    cleaned_t = []
    seen = set()
    for t in turbines:
        norm = re.sub(r"[\s_]+", "/", t.upper()).strip("/")
        if norm not in seen and not norm.startswith("N20") and not norm.startswith("N21") and not norm.startswith("N23") and not norm.startswith("N24") and not norm.startswith("N30"):
            seen.add(norm)
            cleaned_t.append(norm)
    return plat, (", ".join(cleaned_t) if cleaned_t else None)


def parse_pdf_drawing(pdf_path: str) -> dict[str, Any]:
    out: dict[str, Any] = {
        "drawing_number": None,
        "drawing_revision": None,
        "pdf_status": None,
        "hub_height_m": None,
        "anchor_cage_drawing": None,
        "flange_drawings": {},
        "steel_grades": [],
        "section_labels": [],
        "pdf_pages": 0,
        "pdf_has_text": False,
    }

    fn = os.path.basename(pdf_path)
    # Extract drawing number & revision from filename
    m_01430 = re.search(r"(01430-[Ee]\d+)(?:[_\s-]+(\d+|[Rr]\d+))?", fn)
    m_90 = re.search(r"\b(9\d{6})(?:[_\s-]+(\d+|[Rr]\d+))?", fn)
    if m_01430:
        out["drawing_number"] = m_01430.group(1).upper()
        if m_01430.group(2):
            out["drawing_revision"] = m_01430.group(2)
    elif m_90:
        out["drawing_number"] = m_90.group(1)
        if m_90.group(2):
            out["drawing_revision"] = m_90.group(2)

    try:
        doc = pymupdf.open(pdf_path)
        out["pdf_pages"] = len(doc)
        all_lines: list[str] = []
        for page in doc:
            txt = page.get_text("text") or ""
            for l in txt.splitlines():
                s = l.strip()
                if s:
                    all_lines.append(s)
        doc.close()

        full_text = "\n".join(all_lines)
        out["pdf_has_text"] = len(all_lines) > 20

        # Check explicit status 25/40/50 in PDF text
        st = detect_status_from_text(full_text)
        if not st:
            # Check standalone 25/40/50 immediately near "drawing status" / "Zeichnungsstatus"
            for idx, line in enumerate(all_lines):
                if "drawing status" in line.lower() or "zeichnungsstatus" in line.lower():
                    window = " ".join(all_lines[max(0, idx - 3) : min(len(all_lines), idx + 8)])
                    m_st = re.search(r"\b(25|40|50)\b", window)
                    if m_st:
                        code = m_st.group(1)
                        st = detect_status_from_text(f"status {code}")
                        break
        out["pdf_status"] = st

        # Drawing number in text
        if not out["drawing_number"]:
            m_txt = re.search(r"(01430-[Ee]\d+)", full_text)
            if m_txt:
                out["drawing_number"] = m_txt.group(1).upper()

        # Hub height
        m_hh = re.search(r"(\d{2,3}[.,]\d{1,3})\s*m\s*(?:Nabenhöhe|hub\s*height)", full_text, re.I)
        if m_hh:
            out["hub_height_m"] = to_float(m_hh.group(1))

        # Anchor cage drawing
        m_ac = re.search(r"(?:Ankerkorb|anchor\s*cage)[^:\n]*:\s*([A-Za-z0-9_-]+)", full_text, re.I)
        if m_ac:
            out["anchor_cage_drawing"] = m_ac.group(1).strip()

        # Flange drawings
        for idx, line in enumerate(all_lines):
            m_fl = re.match(r"Flansch\s*(\d+)\s*/\s*flange\s*\d+", line, re.I)
            if m_fl:
                fnum = f"Flange{m_fl.group(1)}"
                window = " ".join(all_lines[idx : min(len(all_lines), idx + 5)])
                m_fdrw = re.search(r"(02300-[Ee]\d+|\b9\d{6}\b)", window)
                if m_fdrw:
                    out["flange_drawings"][fnum] = m_fdrw.group(1).upper()

        # Steel grades
        grades = sorted(set(re.findall(r"\bS\d{3}[A-Z0-9+_-]*\b", full_text)))
        out["steel_grades"] = [g for g in grades if len(g) >= 5]

        # Section labels
        secs = []
        for l in all_lines:
            if re.match(r"tower section (?:top|mid\s*\d+|bottom)", l, re.I):
                if l not in secs:
                    secs.append(l)
        out["section_labels"] = secs
    except Exception as exc:
        out["pdf_error"] = str(exc)

    return out


def parse_procurement_excel(excel_path: str) -> dict[str, Any]:
    wb = openpyxl.load_workbook(excel_path, data_only=True, read_only=True)
    sheet_names = wb.sheetnames
    result: dict[str, Any] = {
        "sheets": sheet_names,
        "drawing_number": None,
        "drawing_revision": None,
        "document_date": None,
        "platform": None,
        "turbine_models": None,
        "hub_height_m": None,
        "tip_height_m": None,
        "tower_total_length_m": None,
        "max_outer_diameter_m": None,
        "max_section_length_top_m": None,
        "max_section_length_mid_bot_m": None,
        "max_section_weight_t": None,
        "steel_weight_net_t": None,
        "steel_weight_with_tol_t": None,
        "painting_weight_t": None,
        "internals_weight_t": None,
        "total_weight_with_int_tol_t": None,
        "total_surface_m2": None,
        "notch_class": None,
        "eigenfrequency_elastic_hz": None,
        "eigenfrequency_rigid_hz": None,
        "damper_2_ef": None,
        "rna_mass_kg": None,
        "loads_note": None,
        "sections": [],
        "flanges": [],
        "shells": [],
    }

    # --- 1. Parse Constraints sheet ---
    constraints_sheet = next((s for s in sheet_names if s.lower() == "constraints"), None)
    section_map: dict[int, dict[str, Any]] = {}

    if constraints_sheet:
        rows = list(wb[constraints_sheet].iter_rows(max_row=60, max_col=16, values_only=True))
        for r in rows:
            for c_idx, cell in enumerate(r):
                if cell is None:
                    continue
                s = str(cell).strip()
                sl = s.lower()
                # Right neighbor value helper
                next_val = r[c_idx + 1] if c_idx + 1 < len(r) else None

                if sl == "notch class":
                    result["notch_class"] = clean_str(next_val)
                elif "eigenfrequency" in sl:
                    ef_str = clean_str(next_val)
                    if ef_str:
                        nums = re.findall(r"\d+(?:[.,]\d+)?", ef_str)
                        if len(nums) >= 1:
                            result["eigenfrequency_elastic_hz"] = to_float(nums[0])
                        if len(nums) >= 2:
                            result["eigenfrequency_rigid_hz"] = to_float(nums[1])
                elif sl == "loads" and next_val:
                    result["loads_note"] = clean_str(next_val)
                elif "max. outer tower diameter" in sl or "max outer tower diameter" in sl:
                    result["max_outer_diameter_m"] = to_float(next_val)
                elif "max. section length top" in sl or "max section length top" in sl:
                    result["max_section_length_top_m"] = to_float(next_val)
                elif "max. section length mid" in sl or "max section length mid" in sl:
                    result["max_section_length_mid_bot_m"] = to_float(next_val)
                elif "gondelmasse" in sl or "rna" in sl and "mass" in sl:
                    result["rna_mass_kg"] = to_float(next_val)
                elif "rottorblatt" in sl or "rotorblatt" in sl:
                    rv = to_int(next_val)
                    if rv and rv >= 80:
                        result["turbine_models"] = f"N{rv}"

                # Tower Summary per section: Sektion1..Sektion9 / Section1..Section9 / Summe
                m_sec = re.match(r"^(?:sektion|section)\s*(\d+)$", sl)
                if m_sec:
                    sec_num = int(m_sec.group(1))
                    # Columns to the right: Length, w/o int & tol, w/o int, Painting, Internals, w int & tol
                    vals = [to_float(r[c_idx + k]) if c_idx + k < len(r) else None for k in range(1, 7)]
                    if vals[0] and vals[0] > 0:
                        section_map[sec_num] = {
                            "section_number": sec_num,
                            "section_label": f"Section {sec_num}",
                            "length_m": vals[0],
                            "weight_net_t": vals[1],
                            "weight_with_tol_t": vals[2],
                            "painting_weight_t": vals[3],
                            "internals_weight_t": vals[4],
                            "total_weight_t": vals[5],
                            "surface_m2": None,
                        }
                elif sl in ("summe", "sum", "total") and c_idx >= 2:
                    vals = [to_float(r[c_idx + k]) if c_idx + k < len(r) else None for k in range(1, 7)]
                    if vals[0] and vals[0] > 30:  # Tower length > 30m
                        result["tower_total_length_m"] = vals[0]
                        result["steel_weight_net_t"] = vals[1]
                        result["steel_weight_with_tol_t"] = vals[2]
                        result["painting_weight_t"] = vals[3]
                        result["internals_weight_t"] = vals[4]
                        result["total_weight_with_int_tol_t"] = vals[5]

    # --- 2. Parse Surface sheet (section surfaces m²) ---
    surface_sheet = next((s for s in sheet_names if s.lower() == "surface"), None)
    if surface_sheet:
        srows = list(wb[surface_sheet].iter_rows(max_row=30, max_col=20, values_only=True))
        for r_idx, r in enumerate(srows):
            # Look for row containing "[m²]" across section columns
            m2_cols = [i for i, v in enumerate(r) if isinstance(v, str) and "m²" in v]
            if len(m2_cols) >= 2:
                # Next row or same row? In TS105-04: row 21 has "[m²]" in col F..J and row 22 has numbers in col F..J
                if r_idx + 1 < len(srows):
                    next_r = srows[r_idx + 1]
                    sec_surfs = [to_float(next_r[c]) for c in m2_cols if c < len(next_r)]
                    valid_surfs = [v for v in sec_surfs if v is not None and v > 0]
                    if valid_surfs:
                        # Skip first if it's the column header "[m²]" above individual plates
                        # In TS105-04 row 21: col 4 is "[m²]" (plates col) and cols 5..9 are Section 1..5 "[m²]"
                        # Check row above (r_idx - 1) for "Section"
                        sec_m2_cols = [
                            c for c in m2_cols
                            if r_idx >= 2 and isinstance(srows[r_idx - 2][c], str) and "section" in str(srows[r_idx - 2][c]).lower()
                        ]
                        target_cols = sec_m2_cols if sec_m2_cols else m2_cols[1:]
                        total_s = 0.0
                        for sec_i, col_i in enumerate(target_cols, start=1):
                            sv = to_float(next_r[col_i]) if col_i < len(next_r) else None
                            if sv and sv > 0:
                                total_s += sv
                                if sec_i in section_map:
                                    section_map[sec_i]["surface_m2"] = round(sv, 2)
                        if total_s > 0:
                            result["total_surface_m2"] = round(total_s, 2)
                        break

    # --- 3. Parse Geometry sheet (Metadata, Bolts, Sections fallback, Plates & Flanges) ---
    geom_sheet = next((s for s in sheet_names if s.lower() == "geometry"), None)
    flange_bolt_map: dict[str, dict[str, Any]] = {}

    if geom_sheet:
        grows = list(wb[geom_sheet].iter_rows(max_row=220, max_col=18, values_only=True))

        # 3a. Top metadata (rows 1..8)
        for r in grows[:10]:
            label = clean_str(r[0]) if len(r) > 0 else None
            val = r[1] if len(r) > 1 else None
            if not label:
                continue
            ll = label.lower()
            if ll == "name":
                p, t = extract_platform_and_turbines(str(val or ""))
                if p:
                    result["platform"] = p
                if t and not result["turbine_models"]:
                    result["turbine_models"] = t
            elif ll in ("date", "datum"):
                result["document_date"] = clean_str(val)
            elif "drawing" in ll:
                dv = clean_str(val)
                if dv and "XXXXXX" not in dv.upper():
                    dv = re.sub(r"~not\s*released~", "", dv, flags=re.I).strip("~ ").strip()
                    if dv:
                        result["drawing_number"] = dv
            elif ll == "revision":
                result["drawing_revision"] = clean_str(val)
            elif "damper" in ll:
                result["damper_2_ef"] = clean_str(val)

            # Check elastic/static f01 in right columns
            for c_idx in range(2, min(len(r), 10)):
                if isinstance(r[c_idx], str) and "f01" in r[c_idx].lower():
                    fval = to_float(r[c_idx + 1]) if c_idx + 1 < len(r) else None
                    desc = str(r[c_idx + 2] if c_idx + 2 < len(r) else "").lower()
                    if fval:
                        if "elastic" in desc and not result["eigenfrequency_elastic_hz"]:
                            result["eigenfrequency_elastic_hz"] = fval
                        elif ("static" in desc or "rigid" in desc) and not result["eigenfrequency_rigid_hz"]:
                            result["eigenfrequency_rigid_hz"] = fval

        # 3b. Bolts & Section Summary block (rows 8..20)
        for r in grows[7:22]:
            c0 = clean_str(r[0]) if len(r) > 0 else None
            if not c0:
                continue
            c0l = c0.lower()
            if "flange" in c0l or "flansch" in c0l:
                b_cnt = to_int(r[1]) if len(r) > 1 else None
                b_size = clean_str(r[2]) if len(r) > 2 else None
                b_circ = to_float(r[3]) if len(r) > 3 else None
                if b_cnt or b_size:
                    key = re.sub(r"\s+", "", c0l).replace("flansch", "flange")
                    flange_bolt_map[key] = {
                        "flange_name": c0,
                        "bolt_count": b_cnt,
                        "bolt_size": b_size,
                        "bolt_circle_diameter_mm": b_circ,
                    }

            # Also check Section1..Section9 fallback in columns 4..8 if Constraints was missing
            for c_idx in range(3, min(len(r), 9)):
                sv = clean_str(r[c_idx])
                if not sv:
                    continue
                ms = re.match(r"^(?:section|sektion)\s*(\d+)$", sv.lower())
                if ms:
                    sec_n = int(ms.group(1))
                    w_net = to_float(r[c_idx + 1]) if c_idx + 1 < len(r) else None
                    l_m = to_float(r[c_idx + 2]) if c_idx + 2 < len(r) else None
                    if sec_n not in section_map and l_m and l_m > 0:
                        section_map[sec_n] = {
                            "section_number": sec_n,
                            "section_label": f"Section {sec_n}",
                            "length_m": l_m,
                            "weight_net_t": w_net,
                            "weight_with_tol_t": None,
                            "painting_weight_t": None,
                            "internals_weight_t": None,
                            "total_weight_t": None,
                            "surface_m2": None,
                        }
                    break

        # 3c. Find Plate/Shell table header (look for "hi" & "Dm(OK)" or "[mm]" row)
        table_start_idx = None
        col_map: dict[str, int] = {}
        for idx, r in enumerate(grows):
            row_strs = [str(c).strip().lower() if c is not None else "" for c in r]
            if any("dm(ok)" in x or "da(ok)" in x for x in row_strs):
                # Map columns from this row and 2 rows above
                for ci in range(len(r)):
                    combined = " ".join(
                        str(grows[ri][ci] or "").strip().lower()
                        for ri in range(max(0, idx - 3), min(len(grows), idx + 2))
                        if ci < len(grows[ri])
                    )
                    if "hi" in combined and "height" in combined and "plate" in combined:
                        col_map["hi"] = ci
                    elif "plate" in combined and "thickness" in combined:
                        col_map["t"] = ci
                    elif "dm(ok)" in combined:
                        col_map["dm"] = ci
                    elif "da(ok)" in combined:
                        col_map["da"] = ci
                    elif "h (ok)" in combined or "h(ok)" in combined:
                        col_map["h_ok"] = ci
                    elif "steel" in combined and "grade" in combined:
                        col_map["grade"] = ci
                    elif "surface" in combined and "m²" in combined:
                        col_map["surface"] = ci
                    elif "welding" in combined and "length" in combined:
                        col_map["welding"] = ci
                    elif "plate" in combined and "weight" in combined and "flange" not in combined:
                        col_map["plate_weight"] = ci
                    elif "bore holes" in combined or ("flange" in combined and "deducted" in combined):
                        col_map["flange_net"] = ci
                    elif "flange" in combined and "weight" in combined and "deducted" not in combined:
                        col_map["flange_gross"] = ci
                table_start_idx = idx + 2
                break

        # Fallback standard column indices if header labels varied slightly
        if table_start_idx is not None:
            col_hi = col_map.get("hi", 1)
            col_t = col_map.get("t", 2)
            col_dm = col_map.get("dm", 3)
            col_da = col_map.get("da", 4)
            col_hok = col_map.get("h_ok", 5)
            col_grade = col_map.get("grade", 6)
            col_surf = col_map.get("surface", 7)
            col_weld = col_map.get("welding", 8)
            col_pw = col_map.get("plate_weight", 9)
            col_fg = col_map.get("flange_gross", 10)
            col_fn = col_map.get("flange_net", 11)

            def get_col(row: tuple[Any, ...], ci: int) -> Any:
                return row[ci] if ci < len(row) else None

            current_section = 1
            ring_order = 0
            seen_first_flange_pair = False
            prev_was_flange = False
            flange_entries: list[dict[str, Any]] = []

            for r in grows[table_start_idx:]:
                c0 = clean_str(r[0]) if len(r) > 0 else None
                if not c0:
                    continue
                c0l = c0.lower()

                if "tip height" in c0l:
                    hh_mm = to_float(get_col(r, col_hok)) or to_float(r[1] if len(r) > 1 else None)
                    if hh_mm and hh_mm > 1000:
                        result["tip_height_m"] = round(hh_mm / 1000.0, 3)
                    continue
                if "hub height" in c0l:
                    hh_mm = to_float(get_col(r, col_hok)) or to_float(r[2] if len(r) > 2 else None)
                    if hh_mm and hh_mm > 1000:
                        result["hub_height_m"] = round(hh_mm / 1000.0, 3)
                    continue
                if c0l.startswith("sum") or c0l.startswith("total") or c0l.startswith("note") or c0l.startswith("*"):
                    continue

                hi = to_float(get_col(r, col_hi))
                t = to_float(get_col(r, col_t))
                dm = to_float(get_col(r, col_dm))
                da = to_float(get_col(r, col_da))
                hok = to_float(get_col(r, col_hok))
                grade = clean_str(get_col(r, col_grade))
                surf = to_float(get_col(r, col_surf))
                weld = to_float(get_col(r, col_weld))
                pw = to_float(get_col(r, col_pw))
                fg = to_float(get_col(r, col_fg))
                fn_w = to_float(get_col(r, col_fn))

                if hi is None and t is None and da is None:
                    continue

                # Geometric fallback when .xlsm formula cache holds #NAME?
                dm_eff = dm if dm is not None else ((da - t) if (da is not None and t is not None) else None)
                if surf is None and da and hi:
                    surf = round(math.pi * da * hi / 1e6, 2)
                if pw is None and fg is None and dm_eff and t and hi:
                    pw = round(math.pi * dm_eff * t * hi * 7850.0 / 1e9, 1)

                # Determine item type & section progression
                if "neck" in c0l or "nase" in c0l:
                    item_type = "flange_neck"
                    prev_was_flange = False
                elif "flange" in c0l or "flansch" in c0l:
                    item_type = "flange"
                    if "top" not in c0l and "bottom" not in c0l and "kopf" not in c0l and "fuß" not in c0l:
                        if prev_was_flange:
                            current_section += 1
                            prev_was_flange = False
                        else:
                            prev_was_flange = True
                    else:
                        prev_was_flange = False

                    fkey = re.sub(r"\s+", "", c0l).replace("flansch", "flange")
                    bolt_info = flange_bolt_map.get(fkey, {})
                    flange_entries.append(
                        {
                            "flange_name": c0,
                            "bolt_count": bolt_info.get("bolt_count"),
                            "bolt_size": bolt_info.get("bolt_size"),
                            "bolt_circle_diameter_mm": bolt_info.get("bolt_circle_diameter_mm"),
                            "flange_height_mm": hi,
                            "flange_width_mm": t,
                            "outer_diameter_mm": da,
                            "middle_diameter_mm": dm,
                            "weight_gross_kg": fg if fg is not None else pw,
                            "weight_net_kg": fn_w if fn_w is not None else (fg if fg is not None else pw),
                            "steel_grade": grade,
                        }
                    )
                else:
                    item_type = "plate"
                    prev_was_flange = False

                ring_order += 1
                result["shells"].append(
                    {
                        "ring_order": ring_order,
                        "section_number": current_section,
                        "item_label": c0,
                        "item_type": item_type,
                        "height_mm": hi,
                        "thickness_mm": t,
                        "thickness_top_tol_mm": None,
                        "thickness_bot_tol_mm": None,
                        "middle_diameter_mm": dm,
                        "outer_diameter_mm": da,
                        "elevation_top_mm": hok,
                        "steel_grade": grade,
                        "surface_m2": surf,
                        "welding_length_m": weld,
                        "weight_kg": pw if item_type == "plate" else (fg if fg is not None else pw),
                        "weight_net_kg": fn_w if item_type == "flange" else pw,
                    }
                )

            # Merge flange_entries with any bolt-only flanges not duplicated
            for idx_f, fe in enumerate(flange_entries, start=1):
                fe["flange_index"] = idx_f
                result["flanges"].append(fe)

    # Enrich section_map with shell aggregates
    shells_by_sec = defaultdict(list)
    for sh in result["shells"]:
        shells_by_sec[sh["section_number"]].append(sh)

    for sec_num in sorted(set(list(section_map.keys()) + list(shells_by_sec.keys()))):
        sec_shells = shells_by_sec.get(sec_num, [])
        sec_plates = [s for s in sec_shells if s["item_type"] == "plate"]
        das = [s["outer_diameter_mm"] for s in sec_shells if s["outer_diameter_mm"]]
        ts = [s["thickness_mm"] for s in sec_plates if s["thickness_mm"]]
        base = section_map.get(
            sec_num,
            {
                "section_number": sec_num,
                "section_label": f"Section {sec_num}",
                "length_m": round(sum(s["height_mm"] or 0 for s in sec_shells) / 1000.0, 3) if sec_shells else None,
                "weight_net_t": round(sum(s["weight_kg"] or 0 for s in sec_shells) / 1000.0, 2) if sec_shells else None,
                "weight_with_tol_t": None,
                "painting_weight_t": None,
                "internals_weight_t": None,
                "total_weight_t": None,
                "surface_m2": round(sum(s["surface_m2"] or 0 for s in sec_shells), 2) if any(s["surface_m2"] for s in sec_shells) else None,
            },
        )
        base["max_outer_diameter_mm"] = round(max(das), 1) if das else None
        base["min_outer_diameter_mm"] = round(min(das), 1) if das else None
        base["max_thickness_mm"] = round(max(ts), 2) if ts else None
        base["plates_count"] = len(sec_plates)
        result["sections"].append(base)

    # Label top & bottom sections cleanly
    if result["sections"]:
        result["sections"][0]["section_label"] = "Section 1 (Top)"
        if len(result["sections"]) > 1:
            last_n = result["sections"][-1]["section_number"]
            result["sections"][-1]["section_label"] = f"Section {last_n} (Bottom)"

    wb.close()
    return result


def parse_mlc_excel(excel_path: str) -> dict[str, Any]:
    wb = openpyxl.load_workbook(excel_path, data_only=True, read_only=True)
    sheet_names = wb.sheetnames
    result: dict[str, Any] = {
        "sheets": sheet_names,
        "drawing_number": None,
        "drawing_revision": None,
        "document_date": None,
        "platform": None,
        "turbine_models": None,
        "hub_height_m": None,
        "tip_height_m": None,
        "tower_total_length_m": None,
        "max_outer_diameter_m": None,
        "max_section_length_top_m": None,
        "max_section_length_mid_bot_m": None,
        "max_section_weight_t": None,
        "steel_weight_net_t": None,
        "steel_weight_with_tol_t": None,
        "painting_weight_t": None,
        "internals_weight_t": None,
        "total_weight_with_int_tol_t": None,
        "total_surface_m2": None,
        "notch_class": None,
        "eigenfrequency_elastic_hz": None,
        "eigenfrequency_rigid_hz": None,
        "damper_2_ef": None,
        "rna_mass_kg": None,
        "loads_note": None,
        "sections": [],
        "flanges": [],
        "shells": [],
    }

    gen_sheet = next((s for s in sheet_names if s.lower() == "general"), None)
    if gen_sheet:
        grows = list(wb[gen_sheet].iter_rows(max_row=25, max_col=8, values_only=True))
        for r in grows:
            c0 = clean_str(r[0]) if len(r) > 0 else None
            c1 = r[1] if len(r) > 1 else None
            if not c0:
                continue
            p, t = extract_platform_and_turbines(c0)
            if p and not result["platform"]:
                result["platform"] = p
            if t and not result["turbine_models"]:
                result["turbine_models"] = t
            c0l = c0.lower()
            if "zeichnungsnummer" in c0l or "drawing" in c0l:
                dv = clean_str(c1)
                if dv and "XXXXXX" not in dv.upper():
                    result["drawing_number"] = dv
            elif "rna-masse" in c0l or "rna mass" in c0l:
                result["rna_mass_kg"] = to_float(c1)
            elif "1. ef" in c0l:
                nums = re.findall(r"\d+(?:[.,]\d+)?", str(c1 or ""))
                if nums:
                    result["eigenfrequency_elastic_hz"] = to_float(nums[0])
                if len(nums) > 1:
                    result["eigenfrequency_rigid_hz"] = to_float(nums[-1])

    td_sheet = next((s for s in sheet_names if s.lower() in ("towerdata", "tower_data", "turmdaten")), None)
    if td_sheet:
        rows = list(wb[td_sheet].iter_rows(max_row=220, max_col=12, values_only=True))
        start_idx = None
        for idx, r in enumerate(rows):
            if any(isinstance(c, str) and "[mm]" in c for c in r):
                start_idx = idx + 1
                break
        if start_idx is not None:
            current_section = 1
            prev_was_flange = False
            ring_order = 0
            flange_idx = 0
            for r in rows[start_idx:]:
                c0 = clean_str(r[0]) if len(r) > 0 else None
                if not c0:
                    continue
                hi = to_float(r[1]) if len(r) > 1 else None
                t = to_float(r[2]) if len(r) > 2 else None
                da = to_float(r[3]) if len(r) > 3 else None
                hok = to_float(r[4]) if len(r) > 4 else None
                rho = to_float(r[5]) if len(r) > 5 else 7850.0
                if hi is None or t is None or da is None:
                    continue
                c0l = c0.lower()
                # Exclude concrete pedestal / foundation rows in MLC sheets (steel density ~7850 kg/m³, concrete ~2400-2500)
                if (rho is not None and rho < 5000) or t > 400 or any(k in c0l for k in ("beton", "concrete", "pedestal", "fundament", "foundation")):
                    continue
                if "nase" in c0l or "neck" in c0l:
                    item_type = "flange_neck"
                    prev_was_flange = False
                elif "flansch" in c0l or "flange" in c0l:
                    item_type = "flange"
                    if "kopf" not in c0l and "top" not in c0l and "fuß" not in c0l and "bottom" not in c0l:
                        if prev_was_flange:
                            current_section += 1
                            prev_was_flange = False
                        else:
                            prev_was_flange = True
                    else:
                        prev_was_flange = False
                else:
                    item_type = "plate"
                    prev_was_flange = False

                # Approximate weight kg from cylindrical/shell geometry: pi * (Da - t) * t * hi * rho / 1e9
                dm = max(0.0, da - t)
                rho_eff = rho if (rho and 1000 < rho < 10000) else 7850.0
                weight_kg = math.pi * dm * t * hi * rho_eff / 1e9
                surface_m2 = math.pi * da * hi / 1e6

                ring_order += 1
                result["shells"].append(
                    {
                        "ring_order": ring_order,
                        "section_number": current_section,
                        "item_label": c0,
                        "item_type": item_type,
                        "height_mm": hi,
                        "thickness_mm": t,
                        "thickness_top_tol_mm": None,
                        "thickness_bot_tol_mm": None,
                        "middle_diameter_mm": round(dm, 1),
                        "outer_diameter_mm": da,
                        "elevation_top_mm": hok,
                        "steel_grade": None,
                        "surface_m2": round(surface_m2, 2),
                        "welding_length_m": None,
                        "weight_kg": round(weight_kg, 1),
                        "weight_net_kg": round(weight_kg, 1),
                    }
                )
                if item_type == "flange":
                    flange_idx += 1
                    result["flanges"].append(
                        {
                            "flange_index": flange_idx,
                            "flange_name": c0,
                            "bolt_count": None,
                            "bolt_size": None,
                            "bolt_circle_diameter_mm": None,
                            "flange_height_mm": hi,
                            "flange_width_mm": t,
                            "outer_diameter_mm": da,
                            "middle_diameter_mm": round(dm, 1),
                            "weight_gross_kg": round(weight_kg, 1),
                            "weight_net_kg": round(weight_kg, 1),
                            "steel_grade": None,
                        }
                    )

            # Build sections summary
            by_sec = defaultdict(list)
            for sh in result["shells"]:
                by_sec[sh["section_number"]].append(sh)
            for sn in sorted(by_sec.keys()):
                ss = by_sec[sn]
                plates = [x for x in ss if x["item_type"] == "plate"]
                das = [x["outer_diameter_mm"] for x in ss if x["outer_diameter_mm"]]
                ts = [x["thickness_mm"] for x in plates if x["thickness_mm"]]
                result["sections"].append(
                    {
                        "section_number": sn,
                        "section_label": f"Section {sn}",
                        "length_m": round(sum(x["height_mm"] or 0 for x in ss) / 1000.0, 3),
                        "weight_net_t": round(sum(x["weight_kg"] or 0 for x in ss) / 1000.0, 2),
                        "weight_with_tol_t": None,
                        "painting_weight_t": None,
                        "internals_weight_t": None,
                        "total_weight_t": None,
                        "surface_m2": round(sum(x["surface_m2"] or 0 for x in ss), 2),
                        "max_outer_diameter_mm": round(max(das), 1) if das else None,
                        "min_outer_diameter_mm": round(min(das), 1) if das else None,
                        "max_thickness_mm": round(max(ts), 2) if ts else None,
                        "plates_count": len(plates),
                    }
                )
            if result["sections"]:
                result["sections"][0]["section_label"] = "Section 1 (Top)"
                if len(result["sections"]) > 1:
                    result["sections"][-1]["section_label"] = f"Section {result['sections'][-1]['section_number']} (Bottom)"

    wb.close()
    return result


def process_single_folder(mtf_root: str, folder: str) -> tuple[list[dict[str, Any]], list[dict[str, str]]]:
    folder_path = os.path.join(mtf_root, folder)
    folder_records: list[dict[str, Any]] = []
    folder_errors: list[dict[str, str]] = []
    all_rel: list[str] = []
    active_pdfs: list[str] = []
    active_proc: list[str] = []
    archived_proc: list[str] = []
    active_mlc: list[str] = []

    for dp, _dns, fns in os.walk(folder_path):
        rel_dir = os.path.relpath(dp, folder_path)
        for fn in fns:
            relf = os.path.join(rel_dir, fn) if rel_dir != "." else fn
            all_rel.append(relf)
            excluded = is_excluded_path(relf)
            if is_final_drawing_pdf(relf) and not excluded:
                active_pdfs.append(relf)
            elif is_procurement_excel(relf):
                if not excluded:
                    active_proc.append(relf)
                else:
                    archived_proc.append(relf)
            elif is_mlc_excel(relf) and not excluded:
                active_mlc.append(relf)

    eff_proc = active_proc if active_proc else archived_proc
    family = parse_tower_family(folder)

    targets: list[dict[str, Any]] = []
    if active_pdfs:
        by_norm = defaultdict(list)
        for f in active_pdfs:
            by_norm[classify_norm(f)].append(f)
        for norm, files in sorted(by_norm.items()):
            best_pdf = sorted(files, key=extract_revision_tuple, reverse=True)[0]
            proc_same = [x for x in eff_proc if classify_norm(x) == norm] or eff_proc
            comp_xl = sorted(proc_same, key=extract_revision_tuple, reverse=True)[0] if proc_same else None
            targets.append({"norm": norm, "source_type": "FINAL_PDF", "rel_path": best_pdf, "companion": comp_xl})
        if "DIBt" not in by_norm:
            dibt_procs = [x for x in eff_proc if classify_norm(x) == "DIBt"]
            if dibt_procs:
                best_dibt = sorted(dibt_procs, key=extract_revision_tuple, reverse=True)[0]
                targets.append({"norm": "DIBt", "source_type": "PROCUREMENT_EXCEL", "rel_path": best_dibt, "companion": None})
    elif eff_proc:
        by_norm = defaultdict(list)
        for f in eff_proc:
            by_norm[classify_norm(f)].append(f)
        for norm, files in sorted(by_norm.items()):
            best_xl = sorted(files, key=extract_revision_tuple, reverse=True)[0]
            targets.append({
                "norm": norm,
                "source_type": "PROCUREMENT_EXCEL" if active_proc else "PROCUREMENT_EXCEL_ARCHIVED",
                "rel_path": best_xl,
                "companion": None,
            })
    elif active_mlc:
        by_norm = defaultdict(list)
        for f in active_mlc:
            by_norm[classify_norm(f)].append(f)
        for norm, files in sorted(by_norm.items()):
            best_mlc = sorted(files, key=extract_revision_tuple, reverse=True)[0]
            targets.append({"norm": norm, "source_type": "MLC_EXCEL", "rel_path": best_mlc, "companion": None})
    else:
        targets.append({"norm": "IEC", "source_type": "NONE", "rel_path": None, "companion": None})

    for tgt in targets:
        norm = tgt["norm"]
        src_type = tgt["source_type"]
        rel_path = tgt["rel_path"]
        comp_rel = tgt["companion"]

        pdf_info: dict[str, Any] | None = None
        parsed: dict[str, Any] = {
            "sections": [],
            "flanges": [],
            "shells": [],
        }

        try:
            if src_type == "FINAL_PDF" and rel_path:
                pdf_info = parse_pdf_drawing(os.path.join(folder_path, rel_path))
                if comp_rel:
                    parsed = parse_procurement_excel(os.path.join(folder_path, comp_rel))
            elif src_type in ("PROCUREMENT_EXCEL", "PROCUREMENT_EXCEL_ARCHIVED") and rel_path:
                parsed = parse_procurement_excel(os.path.join(folder_path, rel_path))
            elif src_type == "MLC_EXCEL" and rel_path:
                parsed = parse_mlc_excel(os.path.join(folder_path, rel_path))
        except Exception as exc:
            folder_errors.append({"folder": folder, "norm": norm, "file": str(rel_path), "error": str(exc)})

        st_code, st_label, maturity = classify_tower_status(
            folder,
            all_rel,
            src_type,
            pdf_info.get("pdf_status") if pdf_info else None,
        )

        sections = parsed.get("sections", [])
        flanges = parsed.get("flanges", [])
        shells = parsed.get("shells", [])
        plates = [s for s in shells if s.get("item_type") == "plate"]

        if pdf_info and pdf_info.get("flange_drawings"):
            fdrw = pdf_info["flange_drawings"]
            for fl in flanges:
                fkey = re.sub(r"\s+", "", str(fl.get("flange_name", ""))).title()
                if fkey in fdrw:
                    fl["drawing_number"] = fdrw[fkey]

        all_das = [s["outer_diameter_mm"] for s in shells if s.get("outer_diameter_mm")]
        plate_ts = [s["thickness_mm"] for s in plates if s.get("thickness_mm")]
        plate_grades = sorted(
            set(
                [s["steel_grade"] for s in shells if s.get("steel_grade") and re.search(r"S\d{3}", str(s["steel_grade"]))]
                + (pdf_info.get("steel_grades", []) if pdf_info else [])
            )
        )

        sec_lengths = [s["length_m"] for s in sections if s.get("length_m")]
        sec_weights = [
            (s.get("total_weight_t") or s.get("weight_with_tol_t") or s.get("weight_net_t"))
            for s in sections
            if (s.get("total_weight_t") or s.get("weight_with_tol_t") or s.get("weight_net_t"))
        ]

        flanges_gross_kg = sum(f["weight_gross_kg"] for f in flanges if f.get("weight_gross_kg")) or None
        flanges_net_kg = sum(f["weight_net_kg"] for f in flanges if f.get("weight_net_kg")) or None
        total_weld_m = sum(s["welding_length_m"] for s in shells if s.get("welding_length_m")) or None
        total_surf_m2 = parsed.get("total_surface_m2") or (
            round(sum(s["surface_m2"] for s in shells if s.get("surface_m2")), 2)
            if any(s.get("surface_m2") for s in shells)
            else None
        )

        tower_len = parsed.get("tower_total_length_m") or (
            round(sum(sec_lengths), 3) if sec_lengths else None
        )
        steel_net_t = parsed.get("steel_weight_net_t") or (
            round(sum(s["weight_kg"] for s in shells if s.get("weight_kg")) / 1000.0, 2)
            if any(s.get("weight_kg") for s in shells)
            else None
        )

        plat_fn, turb_fn = extract_platform_and_turbines(f"{folder} {rel_path or ''} {comp_rel or ''}")
        platform = parsed.get("platform") or plat_fn
        turbines = parsed.get("turbine_models") or turb_fn
        drawing_no = (pdf_info.get("drawing_number") if pdf_info else None) or parsed.get("drawing_number")
        drawing_rev = (pdf_info.get("drawing_revision") if pdf_info else None) or parsed.get("drawing_revision")
        hub_h = (pdf_info.get("hub_height_m") if pdf_info else None) or parsed.get("hub_height_m")

        clean_code = re.sub(r"\s+", " ", folder.strip())
        id_key = f"{re.sub(r'[^A-Za-z0-9._-]+', '_', clean_code.upper()).strip('_')}::{norm}"

        folder_records.append({
            "id": id_key,
            "tower_code": clean_code,
            "folder_name": folder,
            "tower_family": family,
            "design_norm": norm,
            "platform": platform,
            "turbine_models": turbines,
            "drawing_number": drawing_no,
            "drawing_revision": drawing_rev,
            "status_code": st_code,
            "status_label": st_label,
            "maturity_stage": maturity,
            "source_type": src_type,
            "source_file": rel_path,
            "companion_file": comp_rel,
            "document_date": parsed.get("document_date"),
            "sections_count": len(sections) or (len(pdf_info["section_labels"]) if pdf_info and pdf_info.get("section_labels") else None),
            "hub_height_m": hub_h,
            "tip_height_m": parsed.get("tip_height_m"),
            "tower_total_length_m": tower_len,
            "max_outer_diameter_m": parsed.get("max_outer_diameter_m") or (round(max(all_das) / 1000.0, 3) if all_das else None),
            "top_outer_diameter_m": round(all_das[0] / 1000.0, 3) if all_das else None,
            "bottom_outer_diameter_m": round(all_das[-1] / 1000.0, 3) if all_das else None,
            "max_section_length_m": round(max(sec_lengths), 3) if sec_lengths else None,
            "max_section_length_top_m": parsed.get("max_section_length_top_m"),
            "max_section_length_mid_bot_m": parsed.get("max_section_length_mid_bot_m"),
            "max_section_weight_t": round(max(sec_weights), 2) if sec_weights else None,
            "max_plate_thickness_mm": round(max(plate_ts), 2) if plate_ts else None,
            "min_plate_thickness_mm": round(min(plate_ts), 2) if plate_ts else None,
            "steel_weight_net_t": round(steel_net_t, 2) if steel_net_t else None,
            "steel_weight_with_tol_t": round(parsed["steel_weight_with_tol_t"], 2) if parsed.get("steel_weight_with_tol_t") else None,
            "flanges_weight_kg": round(flanges_net_kg, 1) if flanges_net_kg else None,
            "flanges_weight_gross_kg": round(flanges_gross_kg, 1) if flanges_gross_kg else None,
            "painting_weight_t": round(parsed["painting_weight_t"], 3) if parsed.get("painting_weight_t") else None,
            "internals_weight_t": round(parsed["internals_weight_t"], 2) if parsed.get("internals_weight_t") else None,
            "total_weight_with_int_tol_t": round(parsed["total_weight_with_int_tol_t"], 2) if parsed.get("total_weight_with_int_tol_t") else None,
            "total_surface_m2": total_surf_m2,
            "total_welding_length_m": round(total_weld_m, 1) if total_weld_m else None,
            "steel_grades": ", ".join(plate_grades) if plate_grades else None,
            "notch_class": parsed.get("notch_class"),
            "eigenfrequency_elastic_hz": parsed.get("eigenfrequency_elastic_hz"),
            "eigenfrequency_rigid_hz": parsed.get("eigenfrequency_rigid_hz"),
            "damper_2_ef": parsed.get("damper_2_ef"),
            "rna_mass_kg": parsed.get("rna_mass_kg"),
            "anchor_cage_drawing": pdf_info.get("anchor_cage_drawing") if pdf_info else None,
            "loads_note": parsed.get("loads_note"),
            "plates_count": len(plates),
            "flanges_count": len(flanges),
            "extra_metadata": {
                "total_files_in_folder": len(all_rel),
                "sheets_read": parsed.get("sheets", []),
                "pdf_info": {k: v for k, v in (pdf_info or {}).items() if k != "pdf_status"},
            },
            "sections": sections,
            "flanges": flanges,
            "shells": shells,
        })

    return folder_records, folder_errors


def run_extraction(mtf_root: str, output_json: str) -> None:
    started_at = datetime.now(timezone.utc).isoformat()
    all_records: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    stats = Counter()

    folders = [
        d for d in sorted(os.listdir(mtf_root))
        if os.path.isdir(os.path.join(mtf_root, d)) and d not in META_FOLDERS
    ]

    print(f"[MTF ETL] Scanning {len(folders)} tower folders (8 workers) in: {mtf_root}", flush=True)

    done_count = 0
    with ThreadPoolExecutor(max_workers=8) as executor:
        futures = {executor.submit(process_single_folder, mtf_root, f): f for f in folders}
        for fut in as_completed(futures):
            folder = futures[fut]
            done_count += 1
            try:
                recs, errs = fut.result()
                all_records.extend(recs)
                errors.extend(errs)
                for r in recs:
                    stats[f"src:{r['source_type']}"] += 1
                    stats[f"status:{r['status_label']}"] += 1
            except Exception as exc:
                errors.append({"folder": folder, "norm": "IEC", "file": "", "error": str(exc)})
            if done_count % 20 == 0 or done_count == len(folders):
                print(f"[MTF ETL] Progress: {done_count}/{len(folders)} folders ({len(all_records)} records, {len(errors)} errors)", flush=True)

    all_records.sort(key=lambda r: (r["tower_code"], r["design_norm"]))

    payload = {
        "generated_at": started_at,
        "source_root": mtf_root,
        "folders_scanned": len(folders),
        "records_count": len(all_records),
        "errors_count": len(errors),
        "stats": dict(stats),
        "errors": errors,
        "records": all_records,
    }
    with open(output_json, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)

    print(f"\n[MTF ETL] DONE! Saved {len(all_records)} tower records to {output_json}")
    print(f"[MTF ETL] Total sections: {sum(len(r['sections']) for r in all_records)}")
    print(f"[MTF ETL] Total flanges:  {sum(len(r['flanges']) for r in all_records)}")
    print(f"[MTF ETL] Total shells:   {sum(len(r['shells']) for r in all_records)}")
    print(f"[MTF ETL] Errors:         {len(errors)}")
    for k, v in sorted(stats.items()):
        print(f"  {k}: {v}")


if __name__ == "__main__":
    root_arg = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_MTF_ROOT
    if not root_arg:
        sys.exit("Usage: python scripts/extract_mtf_towers.py <mtf_root_dir> [output_json] (or set MTF_ROOT_DIR)")
    out_arg = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_OUTPUT_JSON
    run_extraction(root_arg, out_arg)
