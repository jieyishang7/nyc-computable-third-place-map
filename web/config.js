// Shared map settings (committed to git).
// Put your Mapbox token in config.local.js (git-ignored), not here:
//   window.MAP_CONFIG = Object.assign(window.MAP_CONFIG || {}, { mapboxToken: 'pk....' });
// Get a public token (starts with "pk.") at https://account.mapbox.com/access-tokens/.
// With no token, the map uses the free OpenFreeMap basemap (MapLibre).
window.MAP_CONFIG = {
  mapboxToken: '',
  // Any Mapbox style URL works here, including one you design in Mapbox Studio.
  mapboxStyle: 'mapbox://styles/mapbox/light-v11',
};
