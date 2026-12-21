"""
The one data contract between importers and the map UI.

Every importer writes web/data/places.geojson: a GeoJSON FeatureCollection with
a top-level "metadata" object (source, license, attribution …) and Point
features whose properties are:

  id         str   unique, stable id
  name       str
  category   str   one of CATEGORIES
  borough    str   one of BOROUGHS
  address    str | null
  website    str | null
  osm_type   str | null   node / way / relation
  osm_id     int | null
  source     str          e.g. "osm" or "thirdplaces.nyc"
  chain      bool         true for big chains (Starbucks, Dunkin' …)
  subtype    str | null   finer type from the source, e.g. "Playground", "Older adult center"

The UI reads only this file, so swapping data sources = running another importer.
"""
import json
from pathlib import Path

BOROUGHS = ["Manhattan", "Brooklyn", "Queens", "The Bronx", "Staten Island"]
CATEGORIES = ["cafe", "library", "bookstore", "park", "community_center"]


def make_feature(*, id, name, category, borough, lat, lon, address=None,
                 website=None, osm_type=None, osm_id=None, source, chain=False, subtype=None):
    return {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [round(float(lon), 6), round(float(lat), 6)]},
        "properties": {
            "id": id, "name": name, "category": category, "borough": borough,
            "address": address, "website": website,
            "osm_type": osm_type, "osm_id": int(osm_id) if osm_id not in (None, "") else None,
            "source": source,
            "chain": bool(chain),
            "subtype": subtype,
        },
    }


def write_collection(path: Path, features: list, metadata: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    features.sort(key=lambda f: (f["properties"]["category"], f["properties"]["name"].lower()))
    with open(path, "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "metadata": metadata, "features": features},
                  fh, ensure_ascii=False, separators=(",", ":"))
