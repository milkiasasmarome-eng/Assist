#!/usr/bin/env python3
"""Unabhängige Gegenprobe für den XLSX-Export (src/export/xlsx.js) mit openpyxl und zipfile.

Aufruf: python3 xlsx_check.py <pfad.xlsx>
Ausgabe (stdout): JSON mit ZIP-Prüfung und je Blatt Titel, Fixierung, Autofilter, Spaltenbreiten und allen Zellen
(Wert, Python-Typ, openpyxl-Datentyp, Zahlformat, fett, quotePrefix). Der Vergleich mit den Erwartungen erfolgt im
node-Test (tests/unit/export.test.js), damit Erwartungen nur an einer Stelle stehen.
Benötigt: pip install openpyxl
"""
import datetime
import json
import sys
import zipfile

import openpyxl
from openpyxl.utils import get_column_letter


def type_name(v):
    if v is None:
        return "None"
    if isinstance(v, bool):
        return "bool"
    if isinstance(v, int):
        return "int"
    if isinstance(v, float):
        return "float"
    if isinstance(v, str):
        return "str"
    if isinstance(v, datetime.datetime):
        return "datetime"
    return type(v).__name__


def plain(v):
    if isinstance(v, (datetime.datetime, datetime.date, datetime.time)):
        return v.isoformat()
    return v


def main(path):
    with zipfile.ZipFile(path) as z:
        bad = z.testzip()  # prüft CRC aller Einträge unabhängig von der eigenen Lesefunktion
        names = z.namelist()
    wb = openpyxl.load_workbook(path)
    out = {"openpyxl": openpyxl.__version__, "zip_ok": bad is None, "zip_bad_entry": bad, "zip_names": names,
           "sheetnames": wb.sheetnames, "active": wb.active.title, "sheets": []}
    for ws in wb.worksheets:
        rows = []
        for row in ws.iter_rows(min_row=1, max_row=ws.max_row, max_col=ws.max_column):
            rows.append([{"v": plain(c.value), "type": type_name(c.value), "data_type": c.data_type,
                          "fmt": c.number_format, "bold": bool(c.font and c.font.b),
                          "quote_prefix": bool(c.quotePrefix)} for c in row])
        widths = {}
        for i in range(1, ws.max_column + 1):
            letter = get_column_letter(i)
            dim = ws.column_dimensions.get(letter)
            widths[letter] = dim.width if dim is not None else None
        out["sheets"].append({"title": ws.title, "freeze_panes": ws.freeze_panes, "auto_filter": ws.auto_filter.ref,
                              "dimensions": ws.dimensions, "max_row": ws.max_row, "max_column": ws.max_column,
                              "widths": widths, "rows": rows})
    json.dump(out, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Aufruf: xlsx_check.py <pfad.xlsx>")
    main(sys.argv[1])
