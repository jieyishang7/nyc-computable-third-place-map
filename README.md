# Computable Third Place

**Live map:** https://jieyishang7.github.io/nyc-computable-third-place-map/

An interactive map of cafés, libraries, bookstores, parks and community centers in the five boroughs of New York City. Search by name, filter by borough and category, and click a place to see its name, category and address.

## Start

```bash
python3 scripts/build_places.py --refresh  # (re)download OpenStreetMap + NYC Open Data and merge, ~2 min
python3 -m http.server 8765 --directory web
```

Open http://localhost:8765. A data file is already included in `web/data/places.geojson`, so you can skip the first command.

You need Python 3.9+ and an internet connection (the map library and basemap tiles load from CDNs). You don't need npm.

## Online version (GitHub Pages)

Every push to `main` publishes the `web/` folder with GitHub Actions (`.github/workflows/pages.yml`).
One-time setup: on GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
The online version has no Mapbox token, so it uses the free OpenFreeMap basemap.

## Mapbox basemap

The map uses Mapbox when `web/config.js` has a token, and falls back to the free OpenFreeMap basemap (MapLibre) when it doesn't.

1. Create a free account at https://account.mapbox.com and copy your default public token (it starts with `pk.`).
2. Create `web/config.local.js` (git ignores it, so the token never reaches GitHub):
   `window.MAP_CONFIG = Object.assign(window.MAP_CONFIG || {}, { mapboxToken: 'pk....' });`
3. Optional: set `mapboxStyle` to another Mapbox style, or to one you design in Mapbox Studio (`mapbox://styles/<user>/<style-id>`).
4. Before publishing, restrict the token to your site's URL in the Mapbox dashboard, since anyone can read it from the page.

The **Clean / Illustrated** switch at the top right changes the look. Clean uses Mapbox (or OpenFreeMap without a token). Illustrated always uses OpenFreeMap tiles with the app's own colors and textures, so its attribution is OpenFreeMap / OpenMapTiles / OpenStreetMap. The last choice is remembered in the browser.

The free tier covers 50,000 map loads a month. The Mapbox logo and "© Mapbox © OpenStreetMap" attribution must stay visible.

## Using the map

- Hover a dot or icon to see its name. Hovering a row in the list rings that place on the map.
- Click a place for its card, with a Google Maps link and **Copy link**. The page URL (`#place=<id>`) opens that place directly.
- **In view / Whole city** chooses whether the list follows the map as you pan and zoom. In view lists the nearest places to the map center first.
- The locate button (top right) shows where you are and sorts the list by distance, with miles shown.
- **Surprise me** jumps to a random place matching your filters.
- Keyboard: `/` focuses search, Enter opens the top result, Esc closes the card. Double-click a category to show only that one.

## Structure

```
scripts/schema.py              data contract shared by all importers
scripts/fetch_osm.py           importer: OpenStreetMap (Overpass API)   → data/sources/osm.geojson
scripts/fetch_nycod.py         importer: NYC Open Data (FacDB, Parks)   → data/sources/nycod.geojson
scripts/build_places.py        merges sources, drops duplicates         → web/data/places.geojson
scripts/import_thirdplaces.py  importer: author's CSV/GeoJSON (once permission is granted)
web/config.js                  Mapbox token and style
web/basemap.js                 fallback OpenFreeMap style (used without a token)
web/illustrated.js             "Illustrated" style and its textures (OpenFreeMap tiles)
web/                           static map UI (Mapbox GL JS or MapLibre GL); reads only data/places.geojson
```

The UI doesn't know which source made the file. Attribution shown on the map is read from the file's `metadata` block. To switch to the author's data:

```bash
python3 scripts/import_thirdplaces.py path/to/their_export.csv
```

Edit `ATTRIBUTION`, `LICENSE`, `COLUMN_MAP` and `TYPE_MAP` at the top of that script to match their file and terms first.

## Data and license

- **Libraries, community centers, parks:** NYC Open Data, [Terms of Use](https://www.nyc.gov/home/terms-of-use.page): [DCP Facilities Database](https://data.cityofnewyork.us/d/ji82-xba5) (public libraries, NYCHA community centers, older adult centers) and [NYC Parks Properties](https://data.cityofnewyork.us/d/enfh-gkve) (parks, playgrounds, gardens, plazas; strips, parkways, lots and cemeteries left out). OpenStreetMap fills gaps the city lists miss (academic libraries, privately run parks and plazas); an OSM place within 100–150 m of a city record, or inside an official park outline, counts as a duplicate.
- **Cafés, bookstores (and the gaps above):** © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). These OSM tags are used: `amenity=cafe|library|community_centre`, `shop=books`, `leisure=park`. Only named features are kept. Borough is assigned from the OSM borough boundaries (Wikidata Q11299, Q18419, Q18424, Q18426, Q18432). Large chains (Starbucks, Dunkin', Pret, Barnes & Noble, …) are kept but marked `chain: true`; the **Include chains** switch in the panel shows or hides them. Edit `CHAIN_NAMES` to change the list. Raw Overpass responses are cached per day in `scripts/.cache/`, so a rerun after a rate-limit error only fetches what is missing.
- **Basemap:** © Mapbox / © OpenStreetMap contributors with a token; otherwise OpenFreeMap / © OpenMapTiles / © OpenStreetMap contributors.
- **Inspiration:** [thirdplaces.nyc](https://thirdplaces.nyc/) by James Piacentini. None of its data is used, because its repository has no license.

If you publish a modified `places.geojson`, the ODbL share-alike terms apply to that database.

## Known gaps

OSM coverage is uneven. For example, the Bronx has fewer than 30 tagged cafés. Some places appear twice, once as a point and once as a building outline. About half the places have no address in OSM.
