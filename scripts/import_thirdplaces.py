#!/usr/bin/env python3
"""
Adapter for data shared by the thirdplaces.nyc author (CSV or GeoJSON).
Use ONLY once you have written permission and know which fields may be shown.

  python3 scripts/import_thirdplaces.py path/to/file.csv
  python3 scripts/import_thirdplaces.py path/to/file.geojson

Expected columns / properties (adjust COLUMN_MAP if the file differs):
  name, lat, lon (or GeoJSON geometry), category / osm_type, borough,
  osm_id, address (optional)

Only fields listed in ALLOWED_FIELDS are written out; everything else in the
source file (reviews, ratings, Google IDs, summaries …) is dropped.
"""
import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from schema import BOROUGHS, CATEGORIES, make_feature, write_collection  # noqa: E402

# Fill in from the author's reply.
ATTRIBUTION = "Place selection: thirdplaces.nyc by James Piacentini; base data © OpenStreetMap contributors"
LICENSE = "Used with permission (fill in terms)"

COLUMN_MAP = {"name": "name", "lat": "lat", "lon": "lon", "borough": "borough",
              "category": "osm_type", "osm_id": "osm_id", "address": "address"}

# Original project's OSM types -> this app's categories (others are skipped).
TYPE_MAP = {"cafe": "cafe", "coffee_shop": "cafe", "library": "library",
            "books": "bookstore", "bookshop": "bookstore", "park": "park",
            "community_centre": "community_center", "community_center": "community_center"}

BOROUGH_MAP = {"bronx": "The Bronx", "the bronx": "The Bronx"}


def rows(path: Path):
    if path.suffix.lower() in (".geojson", ".json"):
        data = json.loads(path.read_text(encoding="utf-8"))
        for f in data.get("features", []):
            p = dict(f.get("properties", {}))
            geom = f.get("geometry") or {}
            if geom.get("type") == "Point":
                p.setdefault("lon", geom["coordinates"][0])
                p.setdefault("lat", geom["coordinates"][1])
            elif isinstance(p.get("coordinates"), (list, str)):
                c = json.loads(p["coordinates"]) if isinstance(p["coordinates"], str) else p["coordinates"]
                p.setdefault("lon", c[0]); p.setdefault("lat", c[1])
            yield p
    else:
        with open(path, newline="", encoding="utf-8") as fh:
            yield from csv.DictReader(fh)


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    out_path = Path(__file__).resolve().parent.parent / "web" / "data" / "places.geojson"
    feats = []
    for i, r in enumerate(rows(src)):
        g = lambda k: r.get(COLUMN_MAP[k])  # noqa: E731
        cat = TYPE_MAP.get(str(g("category") or "").lower())
        borough = BOROUGH_MAP.get(str(g("borough") or "").lower(), g("borough"))
        if cat not in CATEGORIES or borough not in BOROUGHS or not g("name"):
            continue
        osm_id = g("osm_id")
        feats.append(make_feature(
            id=f"tp_{osm_id or i}", name=g("name"), category=cat, borough=borough,
            lat=g("lat"), lon=g("lon"), address=g("address") or None,
            osm_type=r.get("osm_element_type"), osm_id=osm_id, source="thirdplaces.nyc",
        ))
    write_collection(out_path, feats, {
        "source": "thirdplaces.nyc", "source_url": "https://thirdplaces.nyc/",
        "license": LICENSE, "attribution": ATTRIBUTION,
    })
    print(f"Wrote {len(feats)} places to {out_path}")


if __name__ == "__main__":
    main()
