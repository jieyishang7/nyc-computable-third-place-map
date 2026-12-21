#!/usr/bin/env python3
"""
Import libraries, community centers and parks from NYC Open Data and write
them to data/sources/nycod.geojson in the app's common schema. Park outlines
are saved to data/sources/nyc_parks_polygons.json so the merge step can drop
OpenStreetMap parks that fall inside an official park.

Datasets (NYC Open Data, https://opendata.cityofnewyork.us):
  - Facilities Database (DCP)        https://data.cityofnewyork.us/d/ji82-xba5
      public libraries, NYCHA community centers, older adult (senior) centers
  - Parks Properties (NYC Parks)     https://data.cityofnewyork.us/d/enfh-gkve

Usage:  python3 scripts/fetch_nycod.py      (then: python3 scripts/build_places.py)
Only the Python standard library is needed.
"""
from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from schema import make_feature, write_collection  # noqa: E402

API = "https://data.cityofnewyork.us/resource"
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "sources" / "nycod.geojson"
POLYGONS_OUT = ROOT / "data" / "sources" / "nyc_parks_polygons.json"

FACDB_BOROUGHS = {"MANHATTAN": "Manhattan", "BROOKLYN": "Brooklyn", "QUEENS": "Queens",
                  "BRONX": "The Bronx", "STATEN ISLAND": "Staten Island"}
PARKS_BOROUGHS = {"M": "Manhattan", "B": "Brooklyn", "Q": "Queens", "X": "The Bronx", "R": "Staten Island"}

# Parks Properties types that people can actually spend time in.
PARK_TYPES = {
    "Flagship Park", "Community Park", "Neighborhood Park", "Playground",
    "Jointly Operated Playground", "Triangle/Plaza", "Garden", "Nature Area",
    "Recreational Field/Courts", "Mall", "Historic House Park",
}
# Left out: Strip, Parkway, Undeveloped, Lot, Operations, Cemetery,
# Buildings/Institutions, Managed Sites, Waterfront Facility.

LIBRARY_SYSTEMS = {"NYPL": "New York Public Library", "BPL": "Brooklyn Public Library", "Public": "Queens Public Library"}


def soql(dataset: str, params: dict) -> list:
    """GET a Socrata query, retrying the API's frequent 'Service unavailable' replies."""
    url = f"{API}/{dataset}.json?" + urllib.parse.urlencode(params)
    last = None
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "nyc-third-places-map/0.1 (personal project)"})
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.load(resp)
            if isinstance(data, list):
                return data
            last = data
        except Exception as e:  # noqa: BLE001
            last = e
        time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"NYC Open Data request failed for {dataset}: {last}")


def nice(s: str | None) -> str | None:
    """Title-case the city's ALL-CAPS names and addresses."""
    if not s:
        return None
    t = " ".join(w.capitalize() if not re.match(r"^\d", w) else w.lower() for w in s.strip().split())
    t = re.sub(r"\bMc([a-z])", lambda m: "Mc" + m.group(1).upper(), t)
    t = re.sub(r"\b(Ii|Iii|Iv)\b", lambda m: m.group(1).upper(), t)
    t = re.sub(r"\b(Nycha|Ps|Is|Jhs|Ymca|Ywca|Cuny)\b", lambda m: m.group(1).upper(), t)
    t = re.sub(r"(?<=\S )(Of|The|And|At|For|In|On)\b", lambda m: m.group(1).lower(), t)  # small words
    t = re.sub(r",? (Inc|Inc\.|Corp|Llc)$", "", t)  # legal suffixes on operator names
    return t


def address(street: str | None, zipcode: str | None) -> str | None:
    street = nice(street)
    return ", ".join(x for x in (street, zipcode) if x) or None


# ---------- Facilities Database ----------

def facdb() -> list:
    rows = soql("ji82-xba5", {
        "$select": "uid,facname,address,zipcode,boro,latitude,longitude,facsubgrp,factype,opabbrev,opname",
        "$where": "facsubgrp in ('PUBLIC LIBRARIES', 'COMMUNITY CENTERS AND COMMUNITY PROGRAMS', 'SENIOR SERVICES')",
        "$limit": 10000,
    })
    feats = []
    for r in rows:
        borough = FACDB_BOROUGHS.get((r.get("boro") or "").upper())
        if not borough or not r.get("latitude") or not r.get("longitude"):
            continue
        ftype = (r.get("factype") or "").upper()
        sub = r.get("facsubgrp")
        name = nice(r.get("facname"))
        if sub == "PUBLIC LIBRARIES" and ftype == "PUBLIC LIBRARY":
            cat, subtype = "library", LIBRARY_SYSTEMS.get(r.get("opabbrev"), "Public library")
            if name and "library" not in name.lower():
                name = f"{name} Library"
        elif ftype.startswith("NYCHA COMMUNITY CENTER") and "SENIOR" not in ftype:
            cat, subtype = "community_center", "NYCHA community center"
            if name and "center" not in name.lower():
                name = f"{name} Community Center"
        elif ftype == "SENIOR CENTER" or (ftype.startswith("NYCHA COMMUNITY CENTER") and "SENIOR" in ftype):
            cat, subtype = "community_center", "Older adult center"
        else:
            continue  # program offices, meal delivery, case management … are not places to hang out
        feats.append(make_feature(
            id=f"nyc_facdb_{r['uid']}", name=name or "Unnamed", category=cat, borough=borough,
            lat=r["latitude"], lon=r["longitude"], address=address(r.get("address"), r.get("zipcode")),
            source="nyc_facdb", subtype=subtype,
        ))
    return feats


# ---------- Parks Properties ----------

def ring_area_centroid(ring):
    a = cx = cy = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        cross = x1 * y2 - x2 * y1
        a += cross
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    if a == 0:
        xs, ys = zip(*ring)
        return 0.0, (sum(xs) / len(xs), sum(ys) / len(ys))
    return a / 2, (cx / (3 * a), cy / (3 * a))


def point_in_polygon(pt, polygon) -> bool:
    """polygon = [outer_ring, hole, …]; even-odd rule over all rings."""
    x, y = pt
    inside = False
    for ring in polygon:
        for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                inside = not inside
    return inside


def interior_point(multipolygon):
    """A point guaranteed to sit inside the park (centroids of L- or U-shaped parks may not)."""
    best = max(multipolygon, key=lambda poly: abs(ring_area_centroid(poly[0])[0]))
    _, c = ring_area_centroid(best[0])
    if point_in_polygon(c, best):
        return c
    # Fall back to the middle of the widest horizontal run through the park.
    y = c[1]
    xs = []
    for ring in best:
        for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
            if (y1 > y) != (y2 > y):
                xs.append((x2 - x1) * (y - y1) / (y2 - y1) + x1)
    xs.sort()
    runs = [(xs[i], xs[i + 1]) for i in range(0, len(xs) - 1, 2)]
    if not runs:
        return best[0][0]
    a, b = max(runs, key=lambda r: r[1] - r[0])
    return ((a + b) / 2, y)


def parks():
    rows = soql("enfh-gkve", {
        "$select": "gispropnum,objectid,name311,signname,typecategory,borough,address,zipcode,retired,multipolygon",
        "$limit": 10000,
    })
    feats, polygons = [], []
    for r in rows:
        geom = r.get("multipolygon")
        if not geom or str(r.get("retired")).lower() == "true":
            continue
        coords = [[[tuple(p) for p in ring] for ring in poly] for poly in geom["coordinates"]]
        polygons.append({"id": r["gispropnum"], "name": r.get("signname") or r.get("name311"), "coordinates": geom["coordinates"]})
        ptype = r.get("typecategory")
        borough = PARKS_BOROUGHS.get((r.get("borough") or "").upper())
        name = r.get("signname") or r.get("name311")
        if ptype not in PARK_TYPES or not borough or not name:
            continue
        lon, lat = interior_point(coords)
        zipcode = (r.get("zipcode") or "").split(",")[0].strip() or None
        feats.append(make_feature(
            id=f"nyc_parks_{r['gispropnum']}_{r['objectid']}", name=name.strip(), category="park", borough=borough,
            lat=lat, lon=lon, address=address(r.get("address"), zipcode),
            source="nyc_parks", subtype=ptype,
        ))
    return feats, polygons


def main() -> None:
    print("Fetching Facilities Database (libraries, community and older adult centers)…")
    fac = facdb()
    print(f"  {len(fac)} places")
    print("Fetching Parks Properties…")
    park_feats, polygons = parks()
    print(f"  {len(park_feats)} parks ({len(polygons)} outlines)")

    POLYGONS_OUT.parent.mkdir(parents=True, exist_ok=True)
    POLYGONS_OUT.write_text(json.dumps(polygons))
    write_collection(OUT, fac + park_feats, {
        "source": "NYC Open Data",
        "source_url": "https://opendata.cityofnewyork.us",
        "license": "NYC Open Data Terms of Use",
        "license_url": "https://www.nyc.gov/home/terms-of-use.page",
        "attribution": "NYC Open Data: DCP Facilities Database, NYC Parks Properties",
        "retrieved": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    })
    print(f"Wrote {len(fac) + len(park_feats)} places to {OUT}")


if __name__ == "__main__":
    main()
