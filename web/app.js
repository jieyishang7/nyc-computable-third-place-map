// NYC Third Places — map UI.
// Reads data/places.geojson (schema in scripts/schema.py). Knows nothing about
// where the data came from; attribution is taken from the file's "metadata".
// Visual pieces live in icons.js (CATEGORIES, iconSVG), basemap.js (BASEMAP_STYLE, free
// fallback) and illustrated.js (ILLUSTRATED_STYLE + textures).

const DATA_URL = 'data/places.geojson';
const BOROUGHS = ['Manhattan', 'Brooklyn', 'Queens', 'The Bronx', 'Staten Island'];
const BOROUGH_LABELS = {
  Manhattan: [-73.9712, 40.7831], Brooklyn: [-73.9442, 40.6582], Queens: [-73.7949, 40.7282],
  'The Bronx': [-73.8648, 40.8448], 'Staten Island': [-74.1502, 40.5795],
};
const HOME = { center: [-73.94, 40.705], zoom: 10.2, pitch: 0, bearing: 0 };
const LIST_LIMIT = 200;

const state = {
  q: '', borough: null, cats: new Set(Object.keys(CATEGORIES)),
  chains: true,      // include big chains (Starbucks, Dunkin' …)
  inView: true,      // list shows only what's on screen
  hoverId: null,     // place under the pointer (map or list)
  selectedId: null,  // place whose card is open
  userPos: null,     // [lng, lat] once "locate me" succeeds
};
let all = [];
let byId = new Map();
let popup, tip;
let meta = {};

const $ = (s) => document.querySelector(s);
const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isDesktop = () => window.matchMedia('(min-width: 761px)').matches;
const canHover = () => window.matchMedia('(hover: hover)').matches;

// Distance in miles between two [lng, lat] points.
function miles(a, b) {
  const R = 3958.8, rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad, dLng = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const fmtMiles = (d) => (d < 0.1 ? '< 0.1 mi' : `${d < 10 ? d.toFixed(1) : Math.round(d)} mi`);

// Map provider: Mapbox when a token is set in config.js, otherwise MapLibre + OpenFreeMap.
const CONFIG = window.MAP_CONFIG || {};
const USE_MAPBOX = /^pk\./.test(CONFIG.mapboxToken || '');
const PROVIDER = USE_MAPBOX
  ? { js: 'https://api.mapbox.com/mapbox-gl-js/v3.21.0/mapbox-gl.js',
      css: 'https://api.mapbox.com/mapbox-gl-js/v3.21.0/mapbox-gl.css',
      global: 'mapboxgl', style: CONFIG.mapboxStyle || 'mapbox://styles/mapbox/light-v11',
      font: ['DIN Pro Regular', 'Arial Unicode MS Regular'] }
  : { js: 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js',
      css: 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css',
      global: 'maplibregl', style: BASEMAP_STYLE, font: ['Noto Sans Regular'] };

// Two looks, switchable from the map: "clean" (Mapbox Light, or OpenFreeMap without
// a token) and "illustrated" (OpenFreeMap tiles with our own textures).
const STYLES = {
  clean: { label: 'Clean', style: PROVIDER.style, pitch: 0, mapbox: USE_MAPBOX },
  illustrated: { label: 'Illustrated', style: ILLUSTRATED_STYLE, pitch: 40, mapbox: false },
};
let currentStyle = STYLES[localStorage.getItem('mapStyle')] ? localStorage.getItem('mapStyle') : 'clean';
const font = () => (STYLES[currentStyle].mapbox ? PROVIDER.font : ['Noto Sans Regular']);

let GL, map;

function loadLibrary() {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = PROVIDER.css;
  document.head.appendChild(css);
  return new Promise((resolve, reject) => {
    const js = document.createElement('script');
    js.src = PROVIDER.js;
    js.onload = () => resolve(window[PROVIDER.global]);
    js.onerror = () => reject(new Error(`Could not load ${PROVIDER.js}`));
    document.head.appendChild(js);
  });
}

function createMap() {
  if (USE_MAPBOX) GL.accessToken = CONFIG.mapboxToken;
  map = new GL.Map({
    container: 'map',
    style: STYLES[currentStyle].style,
    ...HOME,
    pitch: STYLES[currentStyle].pitch,
    minZoom: 9,
    maxPitch: 60,
    dragRotate: false,
    maxBounds: [[-74.7, 40.3], [-73.3, 41.1]],
    attributionControl: false,
    // Mapbox requires its logo to stay visible; the panel covers the bottom-left corner.
    ...(USE_MAPBOX ? { projection: 'mercator', logoPosition: 'bottom-right' } : {}),
  });
  map.addControl(new GL.NavigationControl({ showCompass: false }), 'top-right');

  // "Locate me": shows your position and sorts the list by distance.
  const geo = new GL.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, showUserLocation: true, fitBoundsOptions: { maxZoom: 15 } });
  map.addControl(geo, 'top-right');
  geo.on('geolocate', (e) => { state.userPos = [e.coords.longitude, e.coords.latitude]; renderList(); });
  geo.on('error', () => { state.userPos = null; renderList(); });

  registerPatterns(map);
  window.thirdPlacesMap = map; // handy for debugging in the console
}

function applyPadding() {
  map.setPadding(isDesktop() ? { left: 380, top: 0, right: 0, bottom: 0 }
                             : { left: 0, top: 0, right: 0, bottom: Math.round(window.innerHeight * 0.52) });
}

// ---------- Filtering & list ----------

function matches(p) {
  if (!state.chains && p.chain) return false;
  if (!state.cats.has(p.category)) return false;
  if (state.borough && p.borough !== state.borough) return false;
  if (state.q && !p._n.includes(state.q)) return false;
  return true;
}
const filtered = () => all.filter((f) => matches(f.properties));

// Places currently visible in the map area not covered by the panel.
function inViewport(feats) {
  const pad = map.getPadding ? map.getPadding() : { left: 0, right: 0, top: 0, bottom: 0 };
  const c = map.getCanvas();
  const w = c.clientWidth, h = c.clientHeight;
  return feats.filter((f) => {
    const pt = map.project(f.geometry.coordinates);
    return pt.x >= (pad.left || 0) && pt.x <= w - (pad.right || 0) && pt.y >= (pad.top || 0) && pt.y <= h - (pad.bottom || 0);
  });
}

function render() {
  const feats = filtered();
  map.getSource('places')?.setData({ type: 'FeatureCollection', features: feats });

  // Category counts respect search + borough (but not the category toggle itself).
  const counts = {};
  let chainCount = 0;
  for (const f of all) {
    const p = f.properties;
    if (state.borough && p.borough !== state.borough) continue;
    if (state.q && !p._n.includes(state.q)) continue;
    if (p.chain && state.cats.has(p.category)) chainCount++;
    if (!state.chains && p.chain) continue;
    counts[p.category] = (counts[p.category] || 0) + 1;
  }
  const chainBtn = $('#chains');
  if (chainBtn) {
    chainBtn.setAttribute('aria-pressed', state.chains);
    chainBtn.querySelector('.n').textContent = chainCount.toLocaleString();
  }
  for (const btn of document.querySelectorAll('#categories button')) {
    btn.querySelector('.n').textContent = (counts[btn.dataset.cat] || 0).toLocaleString();
    btn.setAttribute('aria-pressed', state.cats.has(btn.dataset.cat));
  }
  for (const btn of document.querySelectorAll('#boroughs button')) {
    btn.setAttribute('aria-pressed', (btn.dataset.b || null) === state.borough);
  }
  renderList();
}

function renderList() {
  const total = filtered();
  // A search always looks across the whole city; otherwise "In view" follows the map.
  const followMap = state.inView && !state.q;
  let feats = followMap ? inViewport(total) : total;

  // Sort: nearest to you if located, else nearest to the map center (when following the map
  // or searching, so the closest match comes first).
  const origin = state.userPos || (state.inView ? map.getCenter().toArray() : null);
  if (origin) {
    feats = feats.map((f) => [miles(origin, f.geometry.coordinates), f]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }

  $('#count').textContent = feats.length.toLocaleString();
  $('#count-label').textContent = state.q ? ` match${feats.length === 1 ? '' : 'es'} in NYC`
    : followMap ? ` in view · ${total.length.toLocaleString()} total` : ' places';
  for (const b of document.querySelectorAll('#list-mode button')) b.setAttribute('aria-pressed', String(b.dataset.inview === String(state.inView)));
  $('#surprise').disabled = !feats.length;

  const list = $('#list');
  list.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (const f of feats.slice(0, LIST_LIMIT)) {
    const p = f.properties;
    const li = document.createElement('li');
    li.tabIndex = 0;
    li.dataset.id = p.id;
    if (p.id === state.selectedId) li.classList.add('active');
    const dist = state.userPos ? `<span class="dist">${fmtMiles(miles(state.userPos, f.geometry.coordinates))}</span>` : '';
    li.innerHTML = `${iconSVG(p.category)}<span class="nm">${esc(p.name)}</span>${dist}
      <span class="sub">${esc(p.subtype || CATEGORIES[p.category].one)} · ${esc(p.borough)}</span>`;
    li.addEventListener('click', () => selectPlace(p.id, { fly: true }));
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter') selectPlace(p.id, { fly: true }); });
    li.addEventListener('mouseenter', () => setHover(p.id));
    li.addEventListener('mouseleave', () => setHover(null));
    frag.appendChild(li);
  }
  if (feats.length > LIST_LIMIT) {
    const li = document.createElement('li');
    li.className = 'more';
    li.textContent = `Showing the ${state.userPos || state.inView ? 'nearest' : 'first'} ${LIST_LIMIT}. Zoom in or filter to see more.`;
    frag.appendChild(li);
  } else if (!feats.length) {
    const li = document.createElement('li');
    li.className = 'more';
    li.textContent = state.inView && total.length
      ? 'Nothing in this part of the map. Move the map or switch to "Whole city".'
      : 'Nothing here yet. Try another search or filter.';
    frag.appendChild(li);
  }
  list.appendChild(frag);
}

// ---------- Hover, selection, popups ----------

function setHover(id) {
  if (state.hoverId === id) return;
  state.hoverId = id;
  if (map.getLayer('place-hover')) map.setFilter('place-hover', ['==', ['get', 'id'], id || '']);
  for (const li of document.querySelectorAll('#list li.hover')) li.classList.remove('hover');
  if (id) document.querySelector(`#list li[data-id="${CSS.escape(id)}"]`)?.classList.add('hover');
}

function showTip(f) {
  if (!canHover() || f.properties.id === state.selectedId) { tip?.remove(); return; }
  const p = f.properties;
  if (!tip) tip = new GL.Popup({ closeButton: false, closeOnClick: false, offset: 14, className: 'tip', maxWidth: '240px' });
  tip.setLngLat(f.geometry.coordinates)
    .setHTML(`<span class="tip-dot" style="background:${CATEGORIES[p.category].color}"></span><b>${esc(p.name)}</b><span class="tip-cat">${esc(CATEGORIES[p.category].one)}</span>`)
    .addTo(map);
}

const SOURCE_LABELS = {
  osm: 'OpenStreetMap',
  nyc_facdb: 'NYC Open Data · DCP Facilities Database',
  nyc_parks: 'NYC Open Data · NYC Parks Properties',
  'thirdplaces.nyc': 'thirdplaces.nyc',
};

const ICON_PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="10" r="2.3" fill="currentColor"/></svg>';
const ICON_AREA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5 9 5l6 2.5L20 5v11.5L15 19l-6-2.5L4 19z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 5v11.5M15 7.5V19" stroke="currentColor" stroke-width="1.8"/></svg>';

function popupHTML(p, coords) {
  const cat = CATEGORIES[p.category];
  // Google Maps URL (no API key needed): search by name + address so it opens the matching place.
  const q = [p.name, p.address, p.borough, 'NY'].filter(Boolean).join(', ');
  const gmaps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  const dist = state.userPos ? `<span class="dot-sep">·</span>${fmtMiles(miles(state.userPos, coords))} away` : '';
  return `<div class="pop" style="--c:${cat.color};--soft:${cat.soft}">
    <div class="pop-head">
      ${iconSVG(p.category, 44)}
      <div class="pop-title">
        <div class="pop-tags"><span class="pill">${esc(cat.one)}</span>${p.chain ? '<span class="pill muted">Chain</span>' : ''}</div>
        <h3>${esc(p.name)}</h3>
        ${p.subtype ? `<div class="pop-subtype">${esc(p.subtype)}</div>` : ''}
      </div>
    </div>
    <div class="pop-body">
      <div class="pop-row">${ICON_PIN}<span>${p.address ? esc(p.address) : '<span class="muted">No address in the source data</span>'}</span></div>
      <div class="pop-row">${ICON_AREA}<span>${esc(p.borough)}${dist}</span></div>
    </div>
    <div class="pop-actions">
      <a class="btn primary" href="${gmaps}" target="_blank" rel="noopener">Open in Google Maps</a>
      <button type="button" class="btn copy-link">Copy link</button>
    </div>
    <div class="pop-source">Source: ${esc(SOURCE_LABELS[p.source] || p.source)}</div>
  </div>`;
}

function selectPlace(id, { fly = false } = {}) {
  const f = byId.get(id);
  if (!f) return;
  state.selectedId = id;
  tip?.remove();
  if (map.getLayer('place-selected')) {
    map.setFilter('place-selected', ['==', ['get', 'id'], id]);
    map.setFilter('place-pulse', ['==', ['get', 'id'], id]);
  }
  startPulse();
  history.replaceState(null, '', `#place=${encodeURIComponent(id)}`);

  if (fly) map.flyTo({ center: f.geometry.coordinates, zoom: Math.max(map.getZoom(), 16), speed: 1.3 });

  const old = popup; popup = null; old?.remove(); // detach first so its close handler is ignored
  popup = new GL.Popup({ offset: 16, maxWidth: '320px', focusAfterOpen: false, className: 'place-card' })
    .setLngLat(f.geometry.coordinates)
    .setHTML(popupHTML(f.properties, f.geometry.coordinates))
    .addTo(map);
  const thisPopup = popup;
  popup.on('close', () => { if (popup === thisPopup) clearSelection(false); });
  popup.getElement().querySelector('.copy-link').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(location.href); e.target.textContent = 'Copied ✓'; }
    catch { e.target.textContent = 'Copy failed'; }
  });

  for (const li of document.querySelectorAll('#list li')) li.classList.toggle('active', li.dataset.id === id);
  document.querySelector(`#list li[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function clearSelection(removePopup = true) {
  if (!state.selectedId) return;
  state.selectedId = null;
  if (map.getLayer('place-selected')) {
    map.setFilter('place-selected', ['==', ['get', 'id'], '']);
    map.setFilter('place-pulse', ['==', ['get', 'id'], '']);
  }
  if (removePopup) { const p = popup; popup = null; p?.remove(); }
  history.replaceState(null, '', location.pathname + location.search);
  for (const li of document.querySelectorAll('#list li.active')) li.classList.remove('active');
}

// A soft ring that grows and fades around the selected place.
let pulseFrame = null;
function startPulse() {
  if (pulseFrame) return;
  const t0 = performance.now();
  const tick = (now) => {
    if (!state.selectedId || !map.getLayer('place-pulse')) { pulseFrame = null; return; }
    const t = ((now - t0) % 1600) / 1600;
    const base = map.getZoom() < 13 ? 6 : 13;
    map.setPaintProperty('place-pulse', 'circle-radius', base + t * 16);
    map.setPaintProperty('place-pulse', 'circle-stroke-opacity', 0.8 * (1 - t));
    pulseFrame = requestAnimationFrame(tick);
  };
  pulseFrame = requestAnimationFrame(tick);
}

function surprise() {
  const total = filtered();
  const pool = state.inView && !state.q ? inViewport(total) : total;
  const pick = (pool.length ? pool : total)[Math.floor(Math.random() * (pool.length || total.length))];
  if (pick) selectPlace(pick.properties.id, { fly: true });
}

function fitToCurrent() {
  const feats = filtered();
  if (!feats.length) return;
  if (!state.borough) { map.flyTo({ ...HOME, pitch: STYLES[currentStyle].pitch, speed: 1.2 }); return; }
  const b = new GL.LngLatBounds();
  for (const f of feats) b.extend(f.geometry.coordinates);
  const cam = map.cameraForBounds(b, { padding: 40 });
  if (cam) map.flyTo({ ...cam, zoom: Math.min(cam.zoom, 14), speed: 1.2 });
}

// ---------- Panel controls ----------

function renderCredits() {
  const link = (url, text) => (url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text));
  const sources = meta.sources || [{ name: meta.source, attribution: meta.attribution, url: meta.source_url,
    license: meta.license, license_url: meta.license_url, retrieved: meta.retrieved }];
  const placeData = sources.map((s) => `${link(s.url, s.attribution || s.name)} (${link(s.license_url, s.license || '')})${s.used_for ? ` for ${esc(s.used_for)}` : ''}`).join('; ');
  const retrieved = meta.retrieved ? ` Updated ${meta.retrieved.slice(0, 10)}.` : '';
  $('#credits').innerHTML = `Place data: ${placeData}.${retrieved}
    Basemap: ${STYLES[currentStyle].mapbox
      ? '<a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener">© Mapbox</a>'
      : '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a>'} · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>.
    Inspired by <a href="https://thirdplaces.nyc/" target="_blank" rel="noopener">thirdplaces.nyc</a>; no data from that project is used.`;
}

function buildControls() {
  const bWrap = $('#boroughs');
  for (const b of [null, ...BOROUGHS]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = b || 'All';
    if (b) btn.dataset.b = b;
    btn.addEventListener('click', () => { state.borough = b; render(); fitToCurrent(); });
    bWrap.appendChild(btn);
  }

  const cWrap = $('#categories');
  for (const [key, c] of Object.entries(CATEGORIES)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.cat = key;
    btn.innerHTML = `<span class="check"></span>${iconSVG(key)}<span>${c.label}</span><span class="n"></span>`;
    btn.addEventListener('click', () => {
      state.cats.has(key) ? state.cats.delete(key) : state.cats.add(key);
      render();
    });
    // Double-click a category to show only that one.
    btn.addEventListener('dblclick', () => { state.cats = new Set([key]); render(); });
    cWrap.appendChild(btn);
  }

  $('#chains').addEventListener('click', () => { state.chains = !state.chains; render(); });

  let t;
  $('#search').addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => { state.q = norm(e.target.value.trim()); render(); }, 120);
  });
  // Enter in the search box jumps to the best match.
  $('#search').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const first = document.querySelector('#list li[data-id]');
    if (first) selectPlace(first.dataset.id, { fly: true });
  });

  for (const b of document.querySelectorAll('#list-mode button')) {
    b.addEventListener('click', () => { state.inView = b.dataset.inview === 'true'; renderList(); });
  }
  $('#surprise').addEventListener('click', surprise);

  $('#reset').addEventListener('click', () => {
    state.q = ''; state.borough = null; state.cats = new Set(Object.keys(CATEGORIES)); state.chains = true;
    $('#search').value = '';
    clearSelection();
    render();
    map.flyTo({ ...HOME, pitch: STYLES[currentStyle].pitch, speed: 1.2 });
  });

  const sWrap = $('#style-switch');
  for (const [key, st] of Object.entries(STYLES)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.style = key;
    btn.textContent = st.label;
    btn.setAttribute('aria-pressed', key === currentStyle);
    btn.addEventListener('click', () => switchStyle(key));
    sWrap.appendChild(btn);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { tip?.remove(); clearSelection(); }
    if (e.key === '/' && document.activeElement !== $('#search')) { e.preventDefault(); $('#search').focus(); }
  });

  renderCredits();

  map.addControl(new GL.AttributionControl({
    compact: true,
    customAttribution: `Places: ${(meta.sources || [meta]).map((s) => esc(s.attribution || s.source)).join('; ')}`,
  }), 'bottom-right');
}

// ---------- Map layers ----------

function addLayers() {
  // Quiet borough names at city scale.
  map.addSource('borough-labels', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: Object.entries(BOROUGH_LABELS).map(([name, c]) => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: { name: name.toUpperCase() } })) },
  });
  map.addLayer({
    id: 'borough-labels', type: 'symbol', source: 'borough-labels', maxzoom: 13,
    layout: { 'text-field': ['get', 'name'], 'text-font': font(), 'text-size': ['interpolate', ['linear'], ['zoom'], 9, 11, 12, 15],
      'text-letter-spacing': 0.18, 'text-allow-overlap': true },
    paint: { 'text-color': currentStyle === 'illustrated' ? '#1e2747' : '#9a9ea3', 'text-halo-color': '#ffffff', 'text-halo-width': 2,
      'text-opacity': ['interpolate', ['linear'], ['zoom'], 12, 1, 13, 0] },
  });

  map.addSource('places', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  const colorExpr = ['match', ['get', 'category'], ...Object.entries(CATEGORIES).flatMap(([k, c]) => [k, c.color]), '#999'];
  // Ring size that fits around a dot (zoomed out) or an icon (zoomed in).
  const ringRadius = ['interpolate', ['linear'], ['zoom'], 9, 6, 12.99, 10, 13, 14, 16, 17, 18, 20];
  const none = ['==', ['get', 'id'], ''];

  // Zoomed out: small dots.
  map.addLayer({
    id: 'places-dots', type: 'circle', source: 'places', maxzoom: 13,
    layout: { 'circle-sort-key': ['match', ['get', 'category'], 'park', 0, 'cafe', 1, 2] },
    paint: {
      'circle-color': colorExpr,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3, 11, 4.2, 13, 6.5],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9, 1, 13, 2],
      'circle-opacity': 1,
    },
  });
  // Zoomed in: category icons.
  map.addLayer({
    id: 'places-icons', type: 'symbol', source: 'places', minzoom: 13,
    layout: {
      'icon-image': ['concat', 'icon-', ['get', 'category']],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 13, 0.7, 16, 0.95, 18, 1.1],
      'icon-allow-overlap': true,
      'symbol-sort-key': ['match', ['get', 'category'], 'park', 0, 'cafe', 1, 2],
      'text-field': ['step', ['zoom'], '', 15.5, ['get', 'name']],
      'text-font': font(),
      'text-size': 11.5,
      'text-offset': [0, 1.3],
      'text-anchor': 'top',
      'text-max-width': 9,
      'text-optional': true,
    },
    paint: { 'text-color': '#45484d', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 },
  });

  // Hover ring, selection ring and its pulse — all in the place's own category color.
  map.addLayer({
    id: 'place-hover', type: 'circle', source: 'places',
    filter: state.hoverId ? ['==', ['get', 'id'], state.hoverId] : none,
    paint: { 'circle-radius': ringRadius, 'circle-color': 'rgba(255,255,255,0.35)',
      'circle-stroke-color': colorExpr, 'circle-stroke-width': 2.5 },
  });
  map.addLayer({
    id: 'place-pulse', type: 'circle', source: 'places',
    filter: state.selectedId ? ['==', ['get', 'id'], state.selectedId] : none,
    paint: { 'circle-radius': 10, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': colorExpr,
      'circle-stroke-width': 2, 'circle-stroke-opacity': 0.8 },
  });
  map.addLayer({
    id: 'place-selected', type: 'circle', source: 'places',
    filter: state.selectedId ? ['==', ['get', 'id'], state.selectedId] : none,
    paint: { 'circle-radius': ringRadius, 'circle-color': 'rgba(0,0,0,0)',
      'circle-stroke-color': colorExpr, 'circle-stroke-width': 3.5 },
  });

  map.moveLayer('borough-labels'); // keep borough names above the dots
}

// Layer handlers survive style switches, so register them once.
function registerHandlers() {
  for (const id of ['places-dots', 'places-icons']) {
    map.on('click', id, (e) => { e.preventDefault?.(); e.originalEvent.__placeHit = true; selectPlace(e.features[0].properties.id); });
    map.on('mousemove', id, (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const f = e.features[0];
      setHover(f.properties.id);
      showTip({ properties: f.properties, geometry: f.geometry });
    });
    map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; setHover(null); tip?.remove(); });
  }
  // Clicking empty map closes the card.
  map.on('click', (e) => { if (!e.originalEvent.__placeHit) clearSelection(); });

  // Keep the list in step with the map.
  let t;
  map.on('moveend', () => { clearTimeout(t); t = setTimeout(() => { if (state.inView) renderList(); }, 120); });
}

async function onStyleReady() {
  await addCategoryIcons(map);
  addLayers();
  render();
  if (state.selectedId) startPulse();
}

function switchStyle(key) {
  if (key === currentStyle) return;
  currentStyle = key;
  localStorage.setItem('mapStyle', key);
  for (const b of document.querySelectorAll('#style-switch button')) b.setAttribute('aria-pressed', b.dataset.style === key);
  tip?.remove();
  map.once('style.load', () => { onStyleReady(); });
  map.setStyle(STYLES[key].style, { diff: false });
  map.easeTo({ pitch: STYLES[key].pitch, duration: 600 });
  renderCredits();
}

async function init() {
  GL = await loadLibrary();
  createMap();
  applyPadding();
  window.addEventListener('resize', applyPadding);
  const [data] = await Promise.all([
    fetch(DATA_URL, { cache: 'no-cache' }).then(  // always pick up a freshly imported file
      (r) => { if (!r.ok) throw new Error(`${DATA_URL}: ${r.status}`); return r.json(); }),
    new Promise((res, rej) => {
      if (map.isStyleLoaded()) return res();
      map.once('style.load', res);
      // A bad or restricted Mapbox token fails here; say so instead of hanging.
      map.on('error', (e) => {
        if (map.isStyleLoaded()) return;
        const status = e.error && e.error.status;
        rej(new Error(USE_MAPBOX && (status === 401 || status === 403)
          ? 'Mapbox rejected the token in config.js (check it, or its URL restrictions)'
          : (e.error && e.error.message) || 'The basemap failed to load'));
      });
    }),
  ]);
  all = data.features;
  for (const f of all) { f.properties._n = norm(f.properties.name); byId.set(f.properties.id, f); }

  meta = data.metadata || {};
  await onStyleReady();
  registerHandlers();
  buildControls();
  render(); // sync the new buttons with the current filters

  // Shared link: #place=<id> opens that place.
  const m = location.hash.match(/^#place=(.+)$/);
  if (m && byId.has(decodeURIComponent(m[1]))) selectPlace(decodeURIComponent(m[1]), { fly: true });
}

init().catch((err) => {
  console.error(err);
  $('#list').innerHTML = `<li class="more">Could not start the map: ${esc(err.message)}.</li>`;
});
