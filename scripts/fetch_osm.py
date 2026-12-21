#!/usr/bin/env python3
"""
Import third places in the five NYC boroughs from OpenStreetMap (Overpass API)
and write them to data/sources/osm.geojson in the app's common schema.
Run scripts/build_places.py afterwards to merge sources into the map's data file.

Data: (c) OpenStreetMap contributors, ODbL 1.0 — https://www.openstreetmap.org/copyright

Usage:  python3 scripts/fetch_osm.py
Only the Python standard library is needed.
"""
from __future__ import annotations
import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from schema import BOROUGHS, CATEGORIES, make_feature, write_collection  # noqa: E402

OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]

CACHE_DIR = Path(__file__).resolve().parent / ".cache"

# Borough boundaries are matched by their Wikidata IDs (stable, unambiguous).
BOROUGH_WIKIDATA = {
    "Manhattan": "Q11299",
    "Brooklyn": "Q18419",
    "Queens": "Q18424",
    "The Bronx": "Q18426",
    "Staten Island": "Q18432",
}

# OSM tag -> app category
OSM_FILTERS = {
    "cafe": '["amenity"="cafe"]',
    "library": '["amenity"="library"]',
    "bookstore": '["shop"="books"]',
    "park": '["leisure"="park"]',
    "community_center": '["amenity"="community_centre"]',
}

# Big chains (by OSM brand / name) are kept but marked chain=true, so the map
# can hide them by default, like the original project's chain exclusion.
CHAIN_NAMES = {
    "starbucks", "dunkin'", "dunkin", "dunkin' donuts", "tim hortons",
    "pret a manger", "pret", "le pain quotidien", "joe & the juice",
    "blue bottle coffee", "barnes & noble", "mcdonald's", "panera bread",
    "gregorys coffee", "bluestone lane",
}


def build_query(wikidata: str) -> str:
    parts = "\n".join(
        f"  nwr{flt}[\"name\"](area.b);" for flt in OSM_FILTERS.values()
    )
    return f"""[out:json][timeout:180];
area["wikidata"="{wikidata}"]->.b;
(
{parts}
);
out center tags;"""


def overpass(query: str) -> dict:
    body = urllib.parse.urlencode({"data": query}).encode()
    last_err = None
    for url in OVERPASS_URLS:
        for attempt in range(3):
            try:
                req = urllib.request.Request(
                    url, data=body,
                    headers={"User-Agent": "nyc-third-places-map/0.1 (personal project)"},
                )
                with urllib.request.urlopen(req, timeout=240) as resp:
                    return json.load(resp)
            except Exception as e:  # noqa: BLE001
                last_err = e
                print(f"  {url} attempt {attempt + 1} failed: {e}", file=sys.stderr)
                time.sleep(15 * (attempt + 1))  # public servers rate-limit; back off
    raise RuntimeError(f"Overpass failed: {last_err}")


def category_of(tags: dict) -> str | None:
    if tags.get("amenity") == "cafe":
        return "cafe"
    if tags.get("amenity") == "library":
        return "library"
    if tags.get("shop") == "books":
        return "bookstore"
    if tags.get("amenity") == "community_centre":
        return "community_center"
    if tags.get("leisure") == "park":
        return "park"
    return None


def address_of(tags: dict) -> str | None:
    street = " ".join(x for x in (tags.get("addr:housenumber"), tags.get("addr:street")) if x)
    city = tags.get("addr:city")
    pc = tags.get("addr:postcode")
    tail = " ".join(x for x in (city, pc) if x)
    addr = ", ".join(x for x in (street, tail) if x)
    return addr or tags.get("addr:full") or None


def is_chain(tags: dict) -> bool:
    for key in ("brand", "name"):
        v = (tags.get(key) or "").strip().lower()
        if v in CHAIN_NAMES or any(v.startswith(c + " ") for c in CHAIN_NAMES):
            return True
    return False


def main() -> None:
    out_path = Path(__file__).resolve().parent.parent / "data" / "sources" / "osm.geojson"
    features, seen, chains = [], set(), 0
    for borough, qid in BOROUGH_WIKIDATA.items():
        assert borough in BOROUGHS
        # Each borough's raw response is cached for the day, so a rerun after a
        # rate-limit error only fetches the boroughs that are still missing.
        cache = CACHE_DIR / f"{date.today().isoformat()}_{qid}.json"
        if cache.exists():
            print(f"Using cached {borough}")
            data = json.loads(cache.read_text())
        else:
            print(f"Fetching {borough} ({qid})…")
            data = overpass(build_query(qid))
            CACHE_DIR.mkdir(exist_ok=True)
            cache.write_text(json.dumps(data))
            time.sleep(10)  # be polite to the public Overpass server
        n = 0
        for el in data.get("elements", []):
            tags = el.get("tags", {})
            key = f"{el['type']}/{el['id']}"
            if key in seen:
                continue
            cat = category_of(tags)
            if cat is None or cat not in CATEGORIES:
                continue
            chain = is_chain(tags)
            if "lat" in el:
                lat, lon = el["lat"], el["lon"]
            elif "center" in el:
                lat, lon = el["center"]["lat"], el["center"]["lon"]
            else:
                continue
            seen.add(key)
            chains += chain
            features.append(make_feature(
                id=f"osm_{el['type']}_{el['id']}",
                name=tags["name"],
                category=cat,
                borough=borough,
                lat=lat, lon=lon,
                address=address_of(tags),
                website=tags.get("website") or tags.get("contact:website"),
                osm_type=el["type"],
                osm_id=el["id"],
                source="osm",
                chain=chain,
            ))
            n += 1
        print(f"  {n} places")

    meta = {
        "source": "OpenStreetMap via Overpass API",
        "source_url": "https://www.openstreetmap.org",
        "license": "ODbL 1.0",
        "license_url": "https://opendatacommons.org/licenses/odbl/1-0/",
        "attribution": "© OpenStreetMap contributors",
        "retrieved": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "chain_locations": chains,
    }
    write_collection(out_path, features, meta)
    print(f"Wrote {len(features)} places to {out_path} ({chains} of them chain locations)")


if __name__ == "__main__":
    main()
