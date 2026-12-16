// Small line icons (24 × 24, stroked with currentColor) for the help panel, in place of emoji (user: 不要这么多小表情).
const P: Record<string, string> = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  screen: '<rect x="3.5" y="4.5" width="17" height="12" rx="2"/><path d="M9 20h6M12 16.5V20"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 1.8"/>',
  focus: '<circle cx="12" cy="13.5" r="7"/><path d="M12 10v3.5l2.2 1.6M10 3.5h4M12 3.5v3"/>',
  cup: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5V6M12 3.5V6"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.6 3.5 5.6 3.5 8.5s-1.1 5.9-3.5 8.5c-2.4-2.6-3.5-5.6-3.5-8.5s1.1-5.9 3.5-8.5z"/>',
  folder: '<path d="M3.5 7A1.5 1.5 0 0 1 5 5.5h4l2 2h8A1.5 1.5 0 0 1 20.5 9v8.5A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/>',
  file: '<path d="M13.5 3.5h-6A1.5 1.5 0 0 0 6 5v14a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 18 19V8z"/><path d="M13.5 3.5V8H18"/>',
  app: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  chat: '<path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-8.5L6 20.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5z"/>',
  copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V5.5A1.5 1.5 0 0 0 14 4H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5h3"/>',
  zip: '<rect x="3.5" y="4.5" width="17" height="4" rx="1"/><path d="M5 8.5v10A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-10M10 12.5h4"/>',
  shrink: '<path d="M4 14h6v6M20 10h-6V4M14 10l6-6M10 14l-6 6"/>',
  x: '<path d="M7 7l10 10M17 7L7 17"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  enter: '<path d="M19 5v6.5a2 2 0 0 1-2 2H6"/><path d="M9.5 10L6 13.5 9.5 17"/>',
  smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.3 14.2c1 1.5 2.2 2.2 3.7 2.2s2.7-.7 3.7-2.2M8 10.4c.5-.9 1.7-.9 2.2 0M13.8 10.4c.5-.9 1.7-.9 2.2 0"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  face: '<circle cx="12" cy="12" r="8.5"/><path d="M9 14.5c1.6 1.6 4.4 1.6 6 0M9.5 10h.01M14.5 10h.01"/>',
  left: '<path d="M14.5 6L8.5 12l6 6"/>',
  right: '<path d="M9.5 6l6 6-6 6"/>',
  book: '<path d="M6.5 3.5H18a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M8.5 3.500v17M3.5 8H6M3.5 12H6M3.5 16H6M12 8.500h4M12 12h4"/>',
  plus: '<path d="M12 5.500v13M5.500 12h13"/>',
  image: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><circle cx="8.700" cy="9.800" r="1.500"/><path d="M4 16.500l4.500-4 3.500 3 3.500-3.500 4.500 4.500"/>',
  calendar: '<rect x="4" y="5.500" width="16" height="14.500" rx="2.500"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/><path d="M12 17.300c-2-1.300-2.600-2.300-2.300-3.200.3-1 1.700-1.100 2.300-.1.600-1 2-.9 2.300.1.300.9-.3 1.900-2.300 3.200z"/>',
  pen: '<path d="M4 20l1.200-4.600L16.200 4.400a1.900 1.900 0 0 1 2.700 0l.7.7a1.900 1.900 0 0 1 0 2.700L8.600 18.800z"/><path d="M14.200 6.400l3.400 3.400M12.500 20H20"/>',
  heart: '<path d="M12 19.500C5.5 15 3.5 11.8 4 8.8 4.7 5 9.5 4.3 12 8.200c2.5-3.9 7.3-3.2 8 .6.5 3-1.5 6.2-8 10.700z"/>',
  down: '<path d="M12 4v10.500M7.5 10.500L12 15l4.5-4.500M5 19.500h14"/>',
  shuffle: '<path d="M4 7h3.500l8 10H20M4 17h3.500l2.3-2.900M13.2 9.900L15.5 7H20"/><path d="M17.5 4.500L20 7l-2.5 2.500M17.5 14.500L20 17l-2.5 2.5"/>',
  home: '<path d="M4 11.2L12 4.5l8 6.7"/><path d="M6.2 9.6V19h11.6V9.6"/><path d="M10 19v-5h4v5"/>',
  codex: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M7.5 10l2.5 2-2.5 2M12.5 15h4"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M10.8 5.6h2.4"/>',
  walk: '<circle cx="13.5" cy="4.5" r="1.6"/><path d="M9.5 20l2.5-6-2.5-3.5 3-3 2.5 3.5H18M12 14l3 6M9.5 10.5L6.5 12"/>',
  drop: '<path d="M12 3.5c3 3.6 5.5 6.7 5.5 10a5.5 5.5 0 0 1-11 0c0-3.3 2.5-6.4 5.5-10z"/>',
  trash: '<path d="M4.5 7h15M9.5 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2M6.5 7l.9 12a1.5 1.5 0 0 0 1.5 1.5h6.2a1.5 1.5 0 0 0 1.5-1.5l.9-12M10.3 11v5.5M13.7 11v5.5"/>',
  undo: '<path d="M8.5 5L4.5 9l4 4"/><path d="M4.5 9H14a5.5 5.5 0 0 1 0 11H8"/>',
  convert: '<path d="M4 8.5h13.5M14 5l3.5 3.5L14 12M20 15.5H6.5M10 12l-3.5 3.5L10 19"/>',
};

/** an inline SVG icon; unknown names give an empty box so layouts don't jump */
export function icon(name: string, cls = 'i'): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', cls);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = P[name] ?? '';
  return s;
}
