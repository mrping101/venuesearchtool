"""Clean and merge the Massive master venue spreadsheet into one row per venue.

Usage: python3 -I scripts/import_spreadsheet.py INPUT.xlsx OUTPUT_DIR

Writes:
  venues.json      one record per venue, with an event_history list
  venues_clean.xlsx  the same, flattened for review in Excel
"""
import json, re, sys
from collections import OrderedDict
import openpyxl

COLS = {
    "Venue name": "name", "City/area": "city", "Postcode": "postcode", "W/3/W": "what3words",
    "Venue type": "venue_type", "Event types held": "event_types", "Owner": "owner",
    "Contact": "contact_name", "Email": "email", "Phone": "phone", "Website": "website",
    "Accessibility": "accessibility", "Public transport": "parking_transport", "Hire cost": "hire_cost",
    "Other relevant events": "other_events", "Course terrain": "terrain",
    "Capacity or route length": "capacity_route", "Notes": "notes", "Photo links": "photo_links",
    "Source file": "source_file", "Source link": "source_link",
}
MERGED = ["postcode", "what3words", "venue_type", "owner", "contact_name", "email", "phone", "website",
          "accessibility", "parking_transport", "hire_cost", "terrain", "notes", "photo_links"]


def clean(v):
    if v is None:
        return ""
    s = re.sub(r"\s+", " ", str(v)).strip()
    return "" if s.lower() in ("none", "n/a", "-") else s


def key(name):
    n = re.sub(r"[^a-z0-9 ]", "", name.lower())
    n = re.sub(r"\b(the)\b", "", n).strip()
    return re.sub(r"\s+", " ", n)


def outward(pc):
    return pc.split(" ")[0].upper() if pc else ""


def split_multi(s):
    return [p.strip() for p in s.split("|") if p.strip()] if s else []


def main(src, outdir):
    wb = openpyxl.load_workbook(src)
    ws = wb.active
    header = [clean(c.value) for c in ws[1]]
    venues = OrderedDict()
    for row in ws.iter_rows(min_row=2):
        rec = {}
        for i, cell in enumerate(row):
            field = COLS.get(header[i]) if i < len(header) else None
            if not field:
                continue
            val = cell.hyperlink.target if field == "source_link" and cell.hyperlink else clean(cell.value)
            rec[field] = val
        if not rec.get("name"):
            continue
        # The City/area column is unreliable on rows without a postcode (it often holds
        # another row's city or an event name), so venues are merged on name, and split
        # only when rows carry postcodes in different areas.
        pc_area = outward(rec.get("postcode", ""))
        k = key(rec["name"])
        if pc_area:
            for existing in [kk for kk in venues if kk[0] == k]:
                areas = {outward(p) for p in venues[existing]["postcode"]}
                if not areas or pc_area in areas:
                    k = existing
                    break
            else:
                k = (k, pc_area)
        else:
            k = next((kk for kk in venues if kk[0] == k), (k, ""))
        v = venues.setdefault(k, {"name": rec["name"], "city_candidates": [], "city_from_postcode_rows": [],
                                  **{f: [] for f in MERGED}, "event_types": [], "event_history": [],
                                  "sources": [], "source_rows": 0})
        v["source_rows"] += 1
        city = rec.get("city", "")
        if city:
            target = v["city_from_postcode_rows"] if pc_area else v["city_candidates"]
            if city not in target:
                target.append(city)
        for f in MERGED:
            val = rec.get(f, "")
            if val and val not in v[f]:
                v[f].append(val)
        for et in split_multi(rec.get("event_types", "")):
            if et not in v["event_types"]:
                v["event_types"].append(et)
        caps = [int(float(m)) for m in re.findall(r"capacity:\s*([\d.]+)", rec.get("capacity_route", ""), re.I)]
        v["event_history"].append({
            "events": rec.get("event_types", ""),
            "capacity_route": rec.get("capacity_route", ""),
            "max_capacity": max(caps) if caps else None,
            "notes": rec.get("notes", ""),
            "source_file": rec.get("source_file", ""),
        })
        for s in (rec.get("source_file", ""), rec.get("source_link", "")):
            if s and s != "Open source file" and s not in v["sources"]:
                v["sources"].append(s)
    out = []
    for v in venues.values():
        caps = [h["max_capacity"] for h in v["event_history"] if h["max_capacity"]]
        v["max_capacity"] = max(caps) if caps else None
        v["data_status"] = "from past files"
        trusted = v.pop("city_from_postcode_rows")
        others = v.pop("city_candidates")
        v["city"] = trusted[0] if trusted else (others[0] if others else "")
        v["city_needs_check"] = not trusted and len(others) != 1
        v["other_city_values"] = [c for c in trusted[1:] + others if c != v["city"]]
        out.append(v)
    import os
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "venues.json"), "w") as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
    wbo = openpyxl.Workbook()
    wso = wbo.active
    wso.title = "Venues (merged)"
    cols = (["name", "city", "city_needs_check", "other_city_values"] + MERGED +
            ["event_types", "max_capacity", "source_rows", "sources", "data_status"])
    wso.append(cols)
    for v in out:
        wso.append([" | ".join(map(str, v[c])) if isinstance(v[c], list) else v[c] for c in cols])
    wbo.save(os.path.join(outdir, "venues_clean.xlsx"))
    print(f"{ws.max_row - 1} rows in, {len(out)} venues out")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
