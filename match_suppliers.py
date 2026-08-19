"""
MAPEO DEFINITIVO: Excel Supplier → DB towerManufacturer
Revisar antes de ejecutar el seed.
"""

# Formato: (nombre_excel, nombre_db, confianza, nota)
# confianza: "OK" = seguro, "REVIEW" = revisar, "NEW" = no existe en DB
MAPPING = [
    # Excel Name                              DB Name           Confidence  Notes
    ("SIAG",                                 "Siag",            "OK",       ""),
    ("KGW",                                  "KGW",             "OK",       ""),
    ("WELCON",                               "Welcon",          "OK",       ""),
    ("EMEK",                                 "Emek",            "OK",       ""),
    ("SMB Magdeburg",                        "SMB",             "OK",       ""),
    ("Eiffage",                              "Eiffage",         "OK",       ""),
    ("PUGLIESE",                             "Pugliese",        "OK",       ""),
    ("CSWIND PT",                            None,              "NEW",      "No existe en Master Schedule - Portugal"),
    ("WindAR -AEM",                          "Windar",          "REVIEW",   "Windar tiene 3 variantes en DB: Windar, Windar Ast, Windar Lin"),
    ("WindAR -TAE",                          "Windar Ast",      "REVIEW",   "Confirmar si -TAE = Asturias"),
    ("WindAR -WWS",                          "Windar Lin",      "REVIEW",   "Confirmar si -WWS = Linares"),
    ("GRI Towers Sevilla",                   None,              "REVIEW",   "No hay GRI Sevilla en DB. Puede ser GRI Calvino u otro"),
    ("GRI Towers Galicia",                   None,              "REVIEW",   "No hay GRI Galicia en DB"),
    ("Haizea TecnoAranda",                   "Haizea Tec",      "OK",       ""),
    ("GP Baltic",                            "Baltic",          "OK",       ""),
    ("GRI Gesbey Bandirma",                  "Gesbey",          "OK",       ""),
    ("GRI Gesbey Bandirma Extension",        "Gesbey",          "REVIEW",   "Misma DB entry, extensión de la planta"),
    ("CIMTAS Gemlik",                        "Cimtas Ge",       "OK",       ""),
    ("CIMTAS Gölcük",                        "Cimtas Go",       "OK",       ""),
    ("ATES CELIK",                           "Ates Celik",      "OK",       ""),
    ("CSWIND TR",                            None,              "NEW",      "No existe en DB - Turquía"),
    ("GRI Towers",                           None,              "REVIEW",   "GRI Towers genérico - cuál planta DB?"),
    ("Arcosa Clinton, IL",                   "Arcosa Win",      "REVIEW",   "Arcosa Win en DB es ambiguo - confirmar"),
    ("Arcosa Newton, IA",                    "Arocsa Ne",       "REVIEW",   "DB tiene typo 'Arocsa'. Confirmar"),
    ("Arcosa Tulsa, OK",                     "Arocsa Tul",      "REVIEW",   "DB tiene typo 'Arocsa'. Confirmar"),
    ("Arcosa New Mexico",                    None,              "NEW",      "No existe entrada específica en DB"),
    ("CSW USA  Pueblo, CO",                  "CS Wind",         "REVIEW",   "¿CS Wind = CSW USA? Confirmar"),
    ("Broadwind Manitowoc, WS",              None,              "NEW",      "No existe en Master Schedule"),
    ("Broadwind Abilene, TX",                None,              "NEW",      "No existe en Master Schedule"),
    ("Marmen  (Trois-Rivières, Qc)",         "Marmen",          "OK",       ""),
    ("Ventower Monroe, MI",                  None,              "NEW",      "No existe en Master Schedule"),
    ("TSP Shanghai",                         "TSP",             "REVIEW",   "TSP en DB es genérico para Shanghai y Yangzhou"),
    ("TSP Yangzhou",                         "TSP",             "REVIEW",   "TSP en DB es genérico"),
    ("CSWIND CN",                            "CS Wind",         "REVIEW",   "¿CS Wind en DB es CSWIND China?"),
    ("CSWIND VN",                            None,              "NEW",      "No existe en Master Schedule - Vietnam"),
    ("KENERTEC Indonesia",                   "Kenertec",        "OK",       ""),
    ("WIN&P Korea",                          None,              "NEW",      "No existe en Master Schedule"),
    ("Chengxi",                              None,              "NEW",      "No existe en Master Schedule"),
    ("Dajin Offshore",                       "Dajin",           "OK",       ""),
    ("GRI Calviño Towers Argentina S.A.",    "GRI Calvino",     "OK",       ""),
    ("GRI Towers Brasil",                    None,              "NEW",      "No hay GRI Brasil en Master Schedule"),
    ("GRI Kolhapur (india I)",               None,              "NEW",      "No hay GRI India en Master Schedule"),
    ("GRI Nellore (India II)",               None,              "NEW",      "No hay GRI India en Master Schedule"),
    ("GRI Wind Steel SA",                    None,              "REVIEW",   "¿GRI Wind Steel = CS Wind? Confirmar"),
    ("Haywards",                             None,              "NEW",      "No existe en Master Schedule - Australia"),
]

# Report
ok = [(e, d) for e, d, c, _ in MAPPING if c == "OK"]
review = [(e, d, n) for e, d, c, n in MAPPING if c == "REVIEW"]
new = [(e, n) for e, d, c, n in MAPPING if c == "NEW"]

print("=" * 80)
print("MAPEO DEFINITIVO — RESULTADO")
print("=" * 80)

print(f"\n✅ CONFIRMADOS ({len(ok)}): Coincidencia segura")
for excel, db in ok:
    print(f"  {excel:<40} → {db}")

print(f"\n⚠️  REVISAR ({len(review)}): Necesita confirmación manual")
for excel, db, note in review:
    print(f"  {excel:<40} → {db or '???'}")
    print(f"     └── {note}")

print(f"\n🆕 NUEVOS ({len(new)}): No existen en Master Schedule (se crean sin asociar)")
for excel, note in new:
    print(f"  {excel:<40} — {note}")
