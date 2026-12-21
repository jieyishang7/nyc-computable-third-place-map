// Category icons (SVG), used on the map, in the panel and in place cards.
// Colors are five clearly different hues (orange, blue, purple, green, pink).

const CATEGORIES = {
  cafe:             { label: 'Cafés',             one: 'Café',             color: '#e8590c', soft: '#fff0e6' },
  library:          { label: 'Libraries',         one: 'Library',          color: '#1c7ed6', soft: '#e7f1fc' },
  bookstore:        { label: 'Bookstores',        one: 'Bookstore',        color: '#ae3ec9', soft: '#f8ebfb' },
  park:             { label: 'Parks',             one: 'Park',             color: '#2b8a3e', soft: '#e6f4ea' },
  community_center: { label: 'Community centers', one: 'Community center', color: '#e64980', soft: '#fdebf2' },
};

// Solid white glyphs on a 24×24 grid: filled shapes stay legible at small sizes.
const GLYPHS = {
  // Cup on a saucer with two wisps of steam.
  cafe: `
    <path d="M9.4 4.6c-.9.9.9 1.6 0 2.9M12.6 4.6c-.9.9.9 1.6 0 2.9" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".85"/>
    <path d="M6.3 9.4h9.4v3.4a4.4 4.4 0 0 1-4.4 4.4h-.6a4.4 4.4 0 0 1-4.4-4.4z" fill="#fff"/>
    <path d="M15.6 10.4h1.1a2.1 2.1 0 0 1 0 4.2h-1.5" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>
    <rect x="5.2" y="18" width="11.6" height="1.6" rx=".8" fill="#fff"/>`,
  // Classical library: pediment, three columns, steps.
  library: `
    <path d="M4.4 9.1 12 4.8l7.6 4.3z" fill="#fff" stroke="#fff" stroke-width="1" stroke-linejoin="round"/>
    <rect x="6.1" y="10.3" width="2.3" height="6.4" rx=".5" fill="#fff"/>
    <rect x="10.85" y="10.3" width="2.3" height="6.4" rx=".5" fill="#fff"/>
    <rect x="15.6" y="10.3" width="2.3" height="6.4" rx=".5" fill="#fff"/>
    <rect x="4.4" y="17.5" width="15.2" height="1.9" rx=".6" fill="#fff"/>`,
  // Open book; the gap between the pages reads as the spine.
  bookstore: `
    <path d="M11.3 7.4C9.3 6.1 7 5.8 4.8 6.2v11.3c2.2-.4 4.5-.1 6.5 1.2z" fill="#fff"/>
    <path d="M12.7 7.4c2-1.3 4.3-1.6 6.5-1.2v11.3c-2.2-.4-4.5-.1-6.5 1.2z" fill="#fff"/>
    <path d="M7 9.4c1.1-.1 2.2.1 3 .6M7 12c1.1-.1 2.2.1 3 .6M14 10c.8-.5 1.9-.7 3-.6M14 12.6c.8-.5 1.9-.7 3-.6" fill="none" stroke="currentColor" stroke-width=".9" stroke-linecap="round" opacity=".55"/>`,
  // Round leafy tree on a bit of ground.
  park: `
    <circle cx="12" cy="8.9" r="4.1" fill="#fff"/>
    <circle cx="8.5" cy="11.6" r="3.1" fill="#fff"/>
    <circle cx="15.5" cy="11.6" r="3.1" fill="#fff"/>
    <rect x="8.6" y="11.4" width="6.8" height="3.3" rx="1.6" fill="#fff"/>
    <rect x="11.1" y="13" width="1.8" height="5.6" rx=".7" fill="#fff"/>
    <rect x="7.6" y="18.2" width="8.8" height="1.4" rx=".7" fill="#fff"/>`,
  // Two people side by side.
  community_center: `
    <circle cx="15.2" cy="8.4" r="2.3" fill="#fff" opacity=".75"/>
    <path d="M11.4 17.6a3.8 3.8 0 0 1 7.6 0z" fill="#fff" opacity=".75"/>
    <circle cx="9.4" cy="9.2" r="2.7" fill="#fff"/>
    <path d="M4.9 18.6a4.5 4.5 0 0 1 9 0z" fill="#fff"/>`,
};

// Lighten a hex color toward white by t (0–1), for the badge's top highlight.
function tint(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * t));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

// The badge: a softly shaded disc with a faint darker rim.
function badge(cat, cx, cy, r) {
  const c = CATEGORIES[cat];
  return `
    <defs><linearGradient id="grad-${cat}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${tint(c.color, 0.22)}"/><stop offset="1" stop-color="${c.color}"/>
    </linearGradient></defs>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#grad-${cat})"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 0.4}" fill="none" stroke="#000" stroke-opacity=".12" stroke-width=".8"/>`;
}

function iconSVG(cat, size = 24) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" style="color:${CATEGORIES[cat].color}">
    ${badge(cat, 12, 12, 12)}
    ${GLYPHS[cat]}
  </svg>`;
}

// Map marker: the badge on a white ring with a soft shadow, as "icon-<category>".
function markerSVG(cat, size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 30 30" style="color:${CATEGORIES[cat].color}">
    <circle cx="15" cy="16.2" r="13.4" fill="#000" fill-opacity=".14"/>
    <circle cx="15" cy="15" r="13.4" fill="#fff"/>
    ${badge(cat, 15, 15, 11.4)}
    <g transform="translate(15 15) scale(.92) translate(-12 -12)">${GLYPHS[cat]}</g>
  </svg>`;
}

async function addCategoryIcons(map) {
  await Promise.all(Object.keys(CATEGORIES).map((cat) => new Promise((resolve, reject) => {
    const img = new Image(60, 60);
    img.onload = () => { if (!map.hasImage(`icon-${cat}`)) map.addImage(`icon-${cat}`, img, { pixelRatio: 2 }); resolve(); };
    img.onerror = reject;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markerSVG(cat, 60));
  })));
}
