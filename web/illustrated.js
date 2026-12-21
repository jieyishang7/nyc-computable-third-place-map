// "Illustrated" map style: saturated colors, navy roads with dashed center
// lines, grainy textures and tree-filled parks. Drawn from OpenFreeMap vector
// tiles (OpenMapTiles schema), so it works with both Mapbox GL and MapLibre.

const ILLU = {
  navy: '#1e2747',
  road: '#2c3660',
  text: '#1e2747',
};

const ILLUSTRATED_STYLE = {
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
    { id: 'land', type: 'background', paint: { 'background-pattern': 'pat-land' } },

    // City blocks read as cream sidewalks; open land stays green.
    { id: 'blocks', type: 'fill', source: 'omt', 'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'retail', 'industrial', 'railway', 'neighbourhood', 'suburb', 'quarter']]],
      paint: { 'fill-pattern': 'pat-block' } },
    { id: 'civic', type: 'fill', source: 'omt', 'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['school', 'university', 'college', 'hospital', 'stadium', 'pitch', 'playground']]],
      paint: { 'fill-color': '#ffcf4d' } },
    { id: 'sand', type: 'fill', source: 'omt', 'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'sand'], paint: { 'fill-pattern': 'pat-sand' } },
    { id: 'green', type: 'fill', source: 'omt', 'source-layer': 'landcover',
      filter: ['in', ['get', 'class'], ['literal', ['grass', 'wetland', 'farmland']]],
      // City parks arrive as grass with subclass "park": fill those with trees.
      paint: { 'fill-pattern': ['match', ['get', 'subclass'], ['park', 'garden', 'recreation_ground'], 'pat-trees', 'pat-land'] } },
    { id: 'wood', type: 'fill', source: 'omt', 'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-pattern': 'pat-trees' } },
    { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-pattern': 'pat-trees' } },
    { id: 'park-edge', type: 'line', source: 'omt', 'source-layer': 'park', minzoom: 12,
      paint: { 'line-color': '#2f7d4f', 'line-width': 1.2, 'line-opacity': 0.6 } },

    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-pattern': 'pat-water' } },
    { id: 'water-edge', type: 'line', source: 'omt', 'source-layer': 'water',
      paint: { 'line-color': '#f4efd9', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.5, 16, 5] } },
    { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway',
      paint: { 'line-color': '#3c9be0', 'line-width': 2.5 } },

    // Navy roads with a white dashed center line.
    { id: 'road-edge', type: 'line', source: 'omt', 'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ILLU.navy,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.55, 12.5, 1],
        'line-width': ['interpolate', ['exponential', 1.6], ['zoom'],
          10, ['match', ['get', 'class'], ['motorway', 'trunk'], 1.2, 'primary', 0.5, 0],
          13, ['match', ['get', 'class'], ['motorway', 'trunk'], 6, ['primary', 'secondary'], 4, 'tertiary', 2.5, 1.2],
          18, ['match', ['get', 'class'], ['motorway', 'trunk'], 46, ['primary', 'secondary'], 34, 24]],
      } },
    { id: 'road', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12,
      filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ILLU.road,
        'line-width': ['interpolate', ['exponential', 1.6], ['zoom'],
          12, ['match', ['get', 'class'], ['motorway', 'trunk'], 3, 1],
          18, ['match', ['get', 'class'], ['motorway', 'trunk'], 40, ['primary', 'secondary'], 29, 20]],
      } },
    { id: 'road-dash', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13.5,
      filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]],
      paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 13.5, 0.8, 18, 2.2],
        'line-dasharray': [3, 3], 'line-opacity': 0.9 } },
    { id: 'path', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 15,
      filter: ['in', ['get', 'class'], ['literal', ['path', 'track']]],
      paint: { 'line-color': '#f4efd9', 'line-width': 2, 'line-dasharray': [2, 1.5] } },
    { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12,
      filter: ['==', ['get', 'class'], 'rail'],
      paint: { 'line-color': '#7a5c45', 'line-width': 2, 'line-dasharray': [1, 1.5] } },

    // Bold, saturated building blocks.
    { id: 'building', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13.5,
      paint: {
        'fill-extrusion-color': ['match', ['%', ['floor', ['coalesce', ['get', 'render_height'], 0]], 6],
          0, '#e8385c', 1, '#ffd23f', 2, '#3a86d9', 3, '#f7f1e1', 4, '#ff8c42', '#f25f8c'],
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 1,
        'fill-extrusion-vertical-gradient': true,
      } },

    { id: 'water-name', type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 10,
      layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Italic'],
        'text-size': 13, 'text-letter-spacing': 0.12 },
      paint: { 'text-color': '#ffffff', 'text-halo-color': '#2a7cc0', 'text-halo-width': 1.5 } },
    { id: 'street-name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 15,
      layout: { 'symbol-placement': 'line', 'text-field': ['upcase', ['coalesce', ['get', 'name:en'], ['get', 'name']]],
        'text-font': ['Noto Sans Bold'], 'text-size': 10, 'text-letter-spacing': 0.08 },
      paint: { 'text-color': '#ffffff', 'text-halo-color': ILLU.road, 'text-halo-width': 1 } },
    { id: 'place-neighbourhood', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 12.5,
      filter: ['in', ['get', 'class'], ['literal', ['neighbourhood', 'quarter', 'suburb']]],
      layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Bold'],
        'text-size': 12, 'text-max-width': 8 },
      paint: { 'text-color': ILLU.text, 'text-halo-color': '#ffffff', 'text-halo-width': 2 } },
  ],
};

// ---- Textures, drawn once on a canvas and handed to the map on demand ----

function seededRandom(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function makeTile(size, draw, seed) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size, seededRandom(seed));
  return ctx.getImageData(0, 0, size, size);
}

function grain(ctx, size, rnd, dark, light, n) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = rnd() < 0.5 ? dark : light;
    ctx.fillRect(Math.floor(rnd() * size), Math.floor(rnd() * size), 1 + (rnd() < 0.3), 1 + (rnd() < 0.3));
  }
}

const PATTERNS = {
  'pat-land': () => makeTile(64, (ctx, s, r) => {
    ctx.fillStyle = '#7cc463'; ctx.fillRect(0, 0, s, s);
    grain(ctx, s, r, 'rgba(40,110,50,.35)', 'rgba(220,255,190,.35)', 260);
  }, 11),
  'pat-block': () => makeTile(64, (ctx, s, r) => {
    ctx.fillStyle = '#f2ead0'; ctx.fillRect(0, 0, s, s);
    grain(ctx, s, r, 'rgba(150,120,70,.18)', 'rgba(255,255,255,.5)', 220);
  }, 23),
  'pat-sand': () => makeTile(64, (ctx, s, r) => {
    ctx.fillStyle = '#f6cf3e'; ctx.fillRect(0, 0, s, s);
    grain(ctx, s, r, 'rgba(170,120,20,.35)', 'rgba(255,245,180,.5)', 260);
  }, 37),
  'pat-water': () => makeTile(96, (ctx, s, r) => {
    ctx.fillStyle = '#3c9be0'; ctx.fillRect(0, 0, s, s);
    grain(ctx, s, r, 'rgba(20,80,150,.25)', 'rgba(200,235,255,.25)', 300);
    ctx.strokeStyle = 'rgba(210,240,255,.7)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const x = r() * s, y = r() * s;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 5, y - 4, x + 10, y); ctx.stroke();
    }
  }, 51),
  'pat-trees': () => makeTile(96, (ctx, s, r) => {
    ctx.fillStyle = '#8fd06e'; ctx.fillRect(0, 0, s, s);
    grain(ctx, s, r, 'rgba(40,110,50,.3)', 'rgba(230,255,200,.35)', 300);
    // Jittered grid so trees tile seamlessly.
    const step = 24;
    for (let gx = 0; gx < s; gx += step) {
      for (let gy = 0; gy < s; gy += step) {
        if (r() < 0.2) continue;
        const x = gx + 5 + r() * 14, y = gy + 5 + r() * 14, rad = 5 + r() * 3;
        ctx.fillStyle = 'rgba(20,60,30,.35)';
        ctx.beginPath(); ctx.ellipse(x + 2, y + 3, rad, rad * 0.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = r() < 0.5 ? '#2f7d4f' : '#3a8f55';
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#1d4d33'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = 'rgba(160,220,140,.7)';
        ctx.beginPath(); ctx.arc(x - rad * 0.35, y - rad * 0.35, rad * 0.35, 0, Math.PI * 2); ctx.fill();
      }
    }
  }, 77),
};

// Add a texture when the style asks for it (also after every style switch).
function registerPatterns(map) {
  map.on('styleimagemissing', (e) => {
    const make = PATTERNS[e.id];
    // Trees and ripples are drawn at full size so they read as shapes, grain at half size.
    const ratio = e.id === 'pat-trees' || e.id === 'pat-water' ? 1 : 2;
    if (make && !map.hasImage(e.id)) map.addImage(e.id, make(), { pixelRatio: ratio });
  });
}
