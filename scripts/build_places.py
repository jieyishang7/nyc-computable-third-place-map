#!/usr/bin/env python3
"""
Merge the source files in data/sources/ into web/data/places.geojson, the one
file the map reads.

Which source wins, per category:
  libraries, community centers, parks  -> NYC Open Data (official city lists);
                                          OpenStreetMap only fills gaps
  cafés, bookstores                    -> OpenStreetMap (the city has no list)

An OpenStreetMap place is treated as a duplicate and dropped when:
  library           a city library is within 150 m
  community center  a city community/older adult center is within 100 m
  park              it sits inside an official park outline, or a city park
                    with a matching name is within 150 m

Usage:
  python3 scripts/build_places.py             merge the files already downloaded
  python3 scripts/build_places.py --refresh   download both sources first
"""
from __future__ import annotations

import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from schema import write_collection  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SOURCES = ROOT / "data" / "sources"
OUT = ROOT / "web" / "data" / "places.geojson"

SAME_PLACE_RADIUS = {"park": 150, "community_center": 100, "library": 100}  # cafés, bookstores: 40 m
ROADS = re.compile(r"\b(parkway|expressway|highway)\b", re.I)
CITY_CATEGORIES = {"library": 150, "community_center": 100, "park": 150}  # dedupe radius in meters


def meters(a, b):
    """Approximate distance between two [lon, lat] points in meters."""
    dx = (a[0] - b[0]) * 111_320 * math.cos(math.radians((a[1] + b[1]) / 2))
    dy = (a[1] - b[1]) * 110_540
    return math.hypot(dx, dy)


class Grid:
    """Tiny spatial index: buckets points into ~550 m cells."""
    def __init__(self, feats, cell=0.005):
        self.cell, self.cells = cell, defaultdict(list)
        for f in feats:
            x, y = f["geometry"]["coordinates"]
            self.cells[(int(x / cell), int(y / cell))].append(f)

    def near(self, pt, radius):
        cx, cy = int(pt[0] / self.cell), int(pt[1] / self.cell)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for f in self.cells.get((cx + dx, cy + dy), ()):
                    if meters(pt, f["geometry"]["coordinates"]) <= radius:
                        yield f


def norm_name(s):
    s = re.sub(r"[^a-z0-9 ]", "", (s or "").lower())
    s = re.sub(r"\b(the|park|playground|garden|community|plaza|triangle|of)\b", "", s)
    return re.sub(r"\s+", "", s)


def point_in_polygon(pt, polygon):
    x, y = pt
    inside = False
    for ring in polygon:
        for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                inside = not inside
    return inside


class ParkOutlines:
    def __init__(self, polygons):
        self.items = []
        for p in polygons:
            for poly in p["coordinates"]:
                xs = [c[0] for c in poly[0]]
                ys = [c[1] for c in poly[0]]
                self.items.append(((min(xs), min(ys), max(xs), max(ys)), poly))

    def contains(self, pt):
        x, y = pt
        return any(b[0] <= x <= b[2] and b[1] <= y <= b[3] and point_in_polygon(pt, poly)
                   for b, poly in self.items)


def load(name):
    path = SOURCES / name
    if not path.exists():
        sys.exit(f"Missing {path}. Run with --refresh, or run scripts/fetch_osm.py and scripts/fetch_nycod.py first.")
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> None:
    if "--refresh" in sys.argv:
        import fetch_osm
        import fetch_nycod
        fetch_osm.main()
        fetch_nycod.main()

    osm, city = load("osm.geojson"), load("nycod.geojson")
    outlines = ParkOutlines(load("nyc_parks_polygons.json"))
    city_by_cat = {c: Grid([f for f in city["features"] if f["properties"]["category"] == c]) for c in CITY_CATEGORIES}

    kept, dropped = list(city["features"]), Counter()
    for f in osm["features"]:
        p, pt = f["properties"], f["geometry"]["coordinates"]
        cat = p["category"]
        if cat == "park" and ROADS.search(p["name"]):
            dropped["park (highway)"] += 1  # e.g. "Hutchinson River Parkway" tagged as a park
            continue
        if cat in CITY_CATEGORIES:
            radius = CITY_CATEGORIES[cat]
            nearby = list(city_by_cat[cat].near(pt, radius))
            if cat == "park":
                dup = outlines.contains(pt) or any(
                    norm_name(n["properties"]["name"]) == norm_name(p["name"]) for n in nearby)
            else:
                dup = bool(nearby)
            if dup:
                dropped[cat] += 1
                continue
        kept.append(f)

    # Last pass: the same name in the same category close together is one place
    # (the city lists some centers twice and splits some parks into parts; OSM
    # sometimes has both a point and a building outline). Earlier entries win,
    # so city records beat OpenStreetMap ones.
    final, index = [], Grid([])
    for f in kept:
        p, pt = f["properties"], f["geometry"]["coordinates"]
        radius = SAME_PLACE_RADIUS.get(p["category"], 40)
        key = norm_name(p["name"])
        if key and any(n["properties"]["category"] == p["category"] and norm_name(n["properties"]["name"]) == key
                       for n in index.near(pt, radius)):
            dropped["same-name duplicate"] += 1
            continue
        final.append(f)
        index.cells[(int(pt[0] / index.cell), int(pt[1] / index.cell))].append(f)
    kept = final

    meta = {
        # Kept for older readers of the file; the map lists every entry in "sources".
        "source": "OpenStreetMap + NYC Open Data",
        "attribution": "© OpenStreetMap contributors; NYC Open Data",
        "license": "ODbL 1.0 / NYC Open Data Terms of Use",
        "retrieved": max(osm["metadata"].get("retrieved", ""), city["metadata"].get("retrieved", "")),
        "sources": [
            {"name": "OpenStreetMap", "attribution": "© OpenStreetMap contributors", "url": "https://www.openstreetmap.org/copyright",
             "license": "ODbL 1.0", "license_url": "https://opendatacommons.org/licenses/odbl/1-0/",
             "retrieved": osm["metadata"].get("retrieved"), "used_for": "cafés, bookstores; gaps in other categories"},
            {"name": "NYC Open Data", "attribution": "NYC Open Data: DCP Facilities Database, NYC Parks Properties",
             "url": "https://opendata.cityofnewyork.us", "license": "Terms of Use",
             "license_url": "https://www.nyc.gov/home/terms-of-use.page",
             "retrieved": city["metadata"].get("retrieved"), "used_for": "libraries, community centers, parks"},
        ],
        "osm_duplicates_dropped": dict(dropped),
    }
    write_collection(OUT, kept, meta)

    by = Counter((f["properties"]["category"], f["properties"]["source"]) for f in kept)
    print(f"Wrote {len(kept)} places to {OUT}")
    for (cat, src), n in sorted(by.items()):
        print(f"  {cat:17} {src:10} {n}")
    print(f"  OSM duplicates dropped: {dict(dropped)}")


if __name__ == "__main__":
    main()
