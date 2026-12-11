"""Turn data/venues.json (from import_spreadsheet.py) into SQL inserts for Supabase.

Usage: python3 -I scripts/make_seed_sql.py data/venues.json OUTPUT.sql
"""
import json, re, sys


def q(v):
    if v is None or v == "" or v == []:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, int):
        return str(v)
    if isinstance(v, list):
        return "array[" + ",".join(q(x) for x in v) + "]::text[]"
    return "'" + str(v).replace("'", "''") + "'"


def first(lst):
    return lst[0] if lst else None


def joined(lst):
    return " | ".join(lst) if lst else None


def main(src, out):
    venues = json.load(open(src))
    lines = []
    for v in venues:
        notes = list(v["notes"])
        if v.get("city_needs_check") or v.get("other_city_values"):
            notes.append("Other city values in source data (check): " + ", ".join(v["other_city_values"]))
        if len(v["postcode"]) > 1:
            notes.append("Other postcodes in source data: " + ", ".join(v["postcode"][1:]))
        cols = {
            "name": v["name"], "city": v["city"], "postcode": first(v["postcode"]),
            "what3words": first(v["what3words"]), "venue_type": joined(v["venue_type"]),
            "owner": joined(v["owner"]), "contact_name": joined(v["contact_name"]),
            "email": joined(v["email"]), "phone": joined(v["phone"]), "website": first(v["website"]),
            "event_types": v["event_types"], "max_capacity": v["max_capacity"],
            "terrain": joined(v["terrain"]), "accessibility": joined(v["accessibility"]),
            "parking": joined(v["parking_transport"]), "hire_cost": joined(v["hire_cost"]),
            "notes": "\n".join(notes) or None, "sources": v["sources"], "data_status": v["data_status"],
        }
        names = ", ".join(cols)
        vals = ", ".join(q(x) for x in cols.values())
        lines.append(f"with v as (insert into venues ({names}) values ({vals}) returning id)")
        hist = []
        for h in v["event_history"]:
            text = " ".join([h["events"], h["notes"], h["source_file"]])
            years = re.findall(r"\b(20[0-3]\d|19\d\d)\b", text)
            hist.append("(" + ", ".join([q(h["events"]), q(int(years[0]) if years else None) + "::int",
                                         q(h["max_capacity"]) + "::int",
                                         q("; ".join(x for x in (h["capacity_route"], h["notes"]) if x)),
                                         q(h["source_file"])]) + ")")
        lines.append("insert into venue_event_history (venue_id, event_name, year, participants, details, source_file)\n"
                     "select v.id, h.* from v, (values " + ", ".join(hist) + ") as h(a,b,c,d,e);")
    # Split into parts small enough for the Supabase SQL editor.
    per = 100
    stmts = [lines[i:i + 2] for i in range(0, len(lines), 2)]
    for n in range(0, len(stmts), per):
        part = out.replace(".sql", f"_part{n // per + 1}.sql")
        body = "\n".join(l for st in stmts[n:n + per] for l in st)
        open(part, "w").write("begin;\n" + body + "\ncommit;\n")
        print(f"{len(stmts[n:n + per])} venues written to {part}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
