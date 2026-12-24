"""Builds public/buildings.json, src/types.json and src/city.json from New York's open energy data.

Run from the repository root with Python 3.11 or later. It needs no packages and downloads about 150 MB.

    python3 tools/build.py
"""
import collections
import csv
import html
import json
import re
import statistics
import urllib.parse
import urllib.request
from pathlib import Path

YEAR = "2025"
SOURCE = "https://data.cityofnewyork.us/resource/5zyy-y8am.json"
FIELDS = """report_year property_id property_name address_1 city postal_code nyc_borough_block_and_lot list_of_all_property_use
year_built parent_property_id natural_gas_use_kbtu fuel_oil_1_use_kbtu fuel_oil_2_use_kbtu fuel_oil_4_use_kbtu fuel_oil_5_6_use_kbtu
diesel_2_use_kbtu district_steam_use_kbtu district_hot_water_use_kbtu district_chilled_water_use propane_use_kbtu
electricity_use_grid_purchase_1 site_energy_use_kbtu""".split()

# Tons of CO2e per kBtu, for 2024 to 2029 and for 2030 to 2034.
FUELS = [
    ("natural_gas_use_kbtu", 5.311e-5, 5.311e-5),
    ("fuel_oil_2_use_kbtu", 7.421e-5, 7.421e-5),
    ("fuel_oil_4_use_kbtu", 7.529e-5, 7.529e-5),
    ("district_steam_use_kbtu", 4.493e-5, 4.32e-5),
    ("diesel_2_use_kbtu", 7.421e-5, 7.421e-5),
]
POWER = (0.000288962, 0.000145)
# A few buildings use energy that has no single factor in the rule. They are left out.
UNPRICED = ["fuel_oil_1_use_kbtu", "fuel_oil_5_6_use_kbtu", "district_hot_water_use_kbtu", "district_chilled_water_use", "propane_use_kbtu"]
# Portfolio Manager has renamed some property types since the rule was written.
RENAMED = {
    "Senior Living Community": "Senior Care Community",
    "Community Center and Social Meeting Hall": "Social/Meeting Hall",
    "Vehicle Repair Services": "Repair Services (Vehicle, Shoe, Locksmith, etc.)",
    "Vehicle Dealership": "Automobile Dealership",
    "Fast Food Restaurant": "Restaurant",
    "Bar/Nightclub": "Other - Restaurant/Bar",
}
CITY_OWNED = re.compile(
    r"OECID|^H ?\+ ?H|^(DEP|DSNY|FDNY|NYPD|DOC|DPR|DCAS|HRA|DHS|DOT|CUNY|NYCHA|DCLA|DOE|SCA|ACS|DOHMH|BPL|NYPL|QPL|QBPL|HHC|EDC|DSS|DFTA|OCME|TLC|LIBRARY)[_ -]|NYCHA",
    re.I,
)
ORDER = {"1": 0, "2": 3, "3": 1, "4": 2, "5": 4}  # City borough codes to the order used on the page.
NAMES = ["Manhattan", "Brooklyn", "Queens", "Bronx", "Staten Island"]

with open("tools/limits.csv", newline="") as f:
    TYPES = [(name, int(now) / 1e5, int(later) / 1e9) for name, now, later in csv.reader(f)]
AT = {t[0]: i for i, t in enumerate(TYPES)}


def number(row, key):
    v = row.get(key, "")
    return float(v) if v not in ("", "Not Available") else 0.0


def text(s):
    return re.sub(r"\s+", " ", html.unescape(s or "")).strip()


def tons(row, period):
    return number(row, "electricity_use_grid_purchase_1") * POWER[period] + sum(number(row, f[0]) * f[1 + period] for f in FUELS)


def limit(uses, period):
    return sum(area * TYPES[i][1 + period] for i, area in uses.items())


def download():
    q = urllib.parse.urlencode({"$select": ",".join(FIELDS), "$limit": 500000})
    with urllib.request.urlopen(f"{SOURCE}?{q}", timeout=600) as r:
        return json.load(r)


def borough(row):
    code = (row.get("nyc_borough_block_and_lot") or "")[:1]
    if code in ORDER:
        return ORDER[code]
    return next((i for i, n in enumerate(NAMES) if n.lower() in (row.get("city") or "").lower()), -1)


def address(row):
    a = text(row.get("address_1"))
    if a.isupper() or a.islower():
        a = a.title()
    return re.sub(r"(\d)(St|Nd|Rd|Th)\b", lambda m: m[1] + m[2].lower(), a)


def main():
    data = download()
    history = collections.defaultdict(dict)
    for r in data:
        history[r["property_id"]][r["report_year"]] = tons(r, 0)
    current = [r for r in data if r["report_year"] == YEAR]
    # A campus and its buildings can both be listed. Keep the buildings when they report their own energy.
    reports = {r["property_id"] for r in current if number(r, "site_energy_use_kbtu") > 0}
    parents = {r["parent_property_id"] for r in current if r["property_id"] in reports}
    skipped = collections.Counter()
    kept, seen = [], set()
    for r in current:
        if r["property_id"] in seen:
            continue
        seen.add(r["property_id"])
        energy = number(r, "site_energy_use_kbtu")
        uses, unlisted = collections.Counter(), 0.0
        for name, area in re.findall(r"(.+?) \(([\d.]+)\)(?:, |$)", r.get("list_of_all_property_use", "")):
            name = RENAMED.get(name, name)
            if name in AT:
                uses[AT[name]] += float(area)
            else:
                unlisted += float(area)
        area = sum(uses.values())
        if energy <= 0:
            skipped["no energy reported"] += 1
        elif r["property_id"] in parents:
            skipped["campus listed again as buildings"] += 1
        elif sum(number(r, k) for k in UNPRICED) > 0:
            skipped["energy with no set factor"] += 1
        elif area < 25000:
            skipped["under 25,000 square feet"] += 1
        elif unlisted > 0.1 * (area + unlisted):
            skipped["mostly a use with no set limit"] += 1
        elif not 8 <= energy / (area + unlisted) <= 1000 or number(r, "electricity_use_grid_purchase_1") <= 0:
            skipped["energy that cannot be right"] += 1
        else:
            kept.append((r, uses, 1 if CITY_OWNED.search(text(r["property_name"])) else 0))
    print(len(kept), "kept;", dict(skipped))

    rows = []
    for r, uses, owned in kept:
        years = [round(history[r["property_id"]].get(str(int(YEAR) - 3 + i), 0)) for i in range(4)]
        areas = [v for i, a in uses.most_common() if a >= 1 for v in (i, round(a))]
        rows.append([address(r), borough(r), (r.get("postal_code") or "")[:5], int(number(r, "year_built")), areas, round(number(r, "electricity_use_grid_purchase_1")), [round(number(r, f[0]) / 1000) for f in FUELS], years, owned])
    rows.sort(key=lambda r: (r[1], r[0]))
    Path("public/buildings.json").write_text(json.dumps(rows, separators=(",", ":"), ensure_ascii=False))

    private = [(r, uses) for r, uses, owned in kept if not owned]
    over = [[tons(r, p) - limit(uses, p) for r, uses in private] for p in (0, 1)]
    kinds = collections.defaultdict(list)
    for (_, uses), o in zip(private, over[1]):
        kinds[uses.most_common(1)[0][0]].append(o > 0)
    city = {
        "count": len(private),
        "over24": sum(o > 0 for o in over[0]),
        "over30": sum(o > 0 for o in over[1]),
        "median": round(statistics.median(o * 268 for o in over[1] if o > 0)),
        "types": [[TYPES[i][0], len(v), sum(v)] for i, v in sorted(kinds.items(), key=lambda k: -len(k[1]))[:9]],
    }
    print(city)
    Path("src/city.json").write_text(json.dumps(city))
    Path("src/types.json").write_text(json.dumps([[n, round(a, 5), b] for n, a, b in TYPES]))


if __name__ == "__main__":
    main()
