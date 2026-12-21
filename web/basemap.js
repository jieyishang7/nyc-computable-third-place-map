// Clean, muted basemap style drawn from OpenFreeMap vector tiles
// (OpenMapTiles schema). Everything visual about the base map lives here.

const LABEL = '#8b8f94';
const BASEMAP_STYLE = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    omt: {
      type: 'vector',
      url: 'https://tiles.openfreemap.org/planet',
      attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>',
    },
  },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': '#f3f2ee' } },

    { id: 'landuse', type: 'fill', source: 'omt', 'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['school', 'university', 'college', 'hospital']]],
      paint: { 'fill-color': '#eeebe3' } },
    { id: 'sand', type: 'fill', source: 'omt', 'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'sand'], paint: { 'fill-color': '#efe9da' } },
    { id: 'green', type: 'fill', source: 'omt', 'source-layer': 'landcover',
      filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'wetland']]],
      paint: { 'fill-color': '#e1ecd9' } },
    { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park',
      paint: { 'fill-color': '#dceacf' } },

    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water',
      paint: { 'fill-color': '#d3e4ec' } },
    { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway',
      paint: { 'line-color': '#d3e4ec', 'line-width': 1.5 } },

    { id: 'road-casing', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12,
      filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#e4e2dc',
        'line-width': ['interpolate', ['exponential', 1.6], ['zoom'],
          12, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 3, 1],
          18, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 30, 20]],
      } },
    { id: 'road', type: 'line', source: 'omt', 'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ffffff',
        'line-width': ['interpolate', ['exponential', 1.6], ['zoom'],
          10, ['match', ['get', 'class'], ['motorway', 'trunk'], 1.2, 'primary', 0.6, 0],
          12, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 2, 0.6],
          18, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 27, 17]],
      } },
    { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13,
      filter: ['==', ['get', 'class'], 'rail'],
      paint: { 'line-color': '#dcd9d2', 'line-width': 1 } },

    { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14,
      paint: { 'fill-color': '#e9e7e1', 'fill-outline-color': '#dfdcd5' } },

    { id: 'water-name', type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 11,
      layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Italic'],
        'text-size': 12, 'text-letter-spacing': 0.1 },
      paint: { 'text-color': '#8fb1c2' } },
    { id: 'street-name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 15,
      layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'], 'text-size': 11 },
      paint: { 'text-color': '#a3a6a9', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 } },
    { id: 'place-neighbourhood', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 12.5,
      filter: ['in', ['get', 'class'], ['literal', ['neighbourhood', 'quarter', 'suburb']]],
      layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Regular'],
        'text-size': 12, 'text-max-width': 8 },
      paint: { 'text-color': LABEL, 'text-halo-color': '#f3f2ee', 'text-halo-width': 1.5 } },
  ],
};
