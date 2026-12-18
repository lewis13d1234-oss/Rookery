// Rookery's own icon set: simple 24x24 line drawings that take the colour of the text around them.
// `iconize()` swaps a leading emoji in a button, link or heading for the matching drawing, so the same icons show on every device.
const F = (x) => `<g class="f">${x}</g>`; // filled shapes
export const ICONS = {
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', next: '<path d="M5 12h14M13 6l6 6-6 6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.500"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.500 1 1.200 1 2.100h5c0-.9.4-1.600 1-2.100A6 6 0 0 0 12 3z"/>',
  undo: '<path d="M9 14L4 9l5-5M4 9h10.500a5.500 5.500 0 0 1 0 11H11"/>', redo: '<path d="M20 11a8 8 0 0 0-14-4.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.500L20 15M20 20v-5h-5"/>',
  flip: '<path d="M7 20V4M7 4L3 8M7 4l4 4M17 4v16M17 20l-4-4M17 20l4-4"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  chevup: '<path d="M6 15l6-6 6 6"/>', chevdown: '<path d="M6 9l6 6 6-6"/>',
  search: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>', play: F('<path d="M8 5l11 7-11 7z"/>'), prev: F('<path d="M16 5l-9 7 9 7z"/>'), first: F('<path d="M16 5l-8 7 8 7z"/>') + '<path d="M5 5v14"/>', last: F('<path d="M8 5l8 7-8 7z"/>') + '<path d="M19 5v14"/>',
  flag: '<path d="M6 21V4M6 4h11l-2.500 4L17 12H6"/>', trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v2a4 4 0 0 0 4 4M16 6h4v2a4 4 0 0 1-4 4M12 14v4M8 21h8M10 18h4"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3.500"/>' + F('<circle cx="9" cy="9" r="1.300"/><circle cx="15" cy="9" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="9" cy="15" r="1.300"/><circle cx="15" cy="15" r="1.300"/>'),
  people: '<circle cx="9" cy="8" r="3.200"/><path d="M3 20c0-3.300 2.700-6 6-6s6 2.700 6 6M16 5.200a3.200 3.200 0 0 1 0 5.600M18 14.300c1.800.8 3 2.600 3 4.700"/>',
  sparkle: '<path d="M11 3l1.800 5.200L18 10l-5.200 1.800L11 17l-1.800-5.200L4 10l5.200-1.800zM19 15l.8 2.200L22 18l-2.200.8L19 21l-.8-2.200L16 18l2.200-.8z"/>',
  flame: '<path d="M12 3c1 3.500 5 5.500 5 10a5 5 0 0 1-10 0c0-2 1-3.200 2-4 0 2 1 2.500 1.500 2.500C10 9 10.500 5.500 12 3z"/>',
  star: '<path d="M12 3.500l2.600 5.300 5.800.8-4.200 4.100 1 5.800L12 16.800l-5.200 2.700 1-5.800L3.600 9.600l5.800-.8z"/>',
  robot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V5M9 17h6M3 12v3M21 12v3"/><circle cx="12" cy="4" r="1"/>' + F('<circle cx="9.500" cy="12.500" r="1.200"/><circle cx="14.500" cy="12.500" r="1.200"/>'),
  puzzle: '<path d="M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v5h-5v-2a2 2 0 1 0-4 0v2H5v-5h2a2 2 0 1 0 0-4H5V6h5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900L7 7M17 17l2.100 2.100M4.900 19.100L7 17M17 7l2.100-2.100"/>', moon: '<path d="M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M4 7l8 6 8-6"/>', bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', timer: '<circle cx="12" cy="13" r="7.500"/><path d="M12 9v4l2.500 2M9.500 3h5"/>',
  book: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10"/>', team: '<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>',
  swords: '<path d="M5 19L19 5M14 5h5v5M5 5l14 14M5 10V5h5"/>', target: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/>' + F('<circle cx="12" cy="12" r="1.200"/>'),
  clipboard: '<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M9 5V4h6v1M9 11h6M9 15h6"/>', columns: '<path d="M3 9l9-5 9 5zM5.500 11.500v6M10 11.500v6M14 11.500v6M18.500 11.500v6M3 21h18"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', home: '<path d="M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5"/>',
  mountain: '<path d="M3 19l6-11 4 6 2-3 6 8z"/>', skull: '<path d="M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14zM10.500 17v3M13.500 17v3"/>' + F('<circle cx="9" cy="12" r="1.300"/><circle cx="15" cy="12" r="1.300"/>'),
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2.500"/><path d="M4 10h16M8 3v4M16 3v4"/>', monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  shield: '<path d="M12 3l7 3v5c0 5-3 8.500-7 10-4-1.500-7-5-7-10V6z"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  wave: '<path d="M2 9c3-4 5-4 8 0s5 4 8 0M2 14c3-4 5-4 8 0s5 4 8 0M2 19c3-4 5-4 8 0s5 4 8 0"/>', medal: '<circle cx="12" cy="15" r="5"/><path d="M8.500 3l3.500 7M15.500 3L12 10"/>',
  gear: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>', compass: '<circle cx="12" cy="12" r="9"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/>',
  books: '<path d="M4 4h4v16H4zM10 4h4v16h-4zM16.500 5l3.500 1-3.500 14-3.500-1z"/>', hourglass: '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>',
  brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V4a3 3 0 0 0-3 0zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>',
  chart: '<path d="M4 20V4M4 20h16M8 16l4-5 3 3 5-7"/>', cap: '<path d="M2 9l10-5 10 5-10 5zM6 11.500V16c0 1.500 3 3 6 3s6-1.500 6-3v-4.500M22 9v6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.600 0l3-3a4 4 0 0 0-5.600-5.600l-1 1M14 10a4 4 0 0 0-5.600 0l-3 3a4 4 0 0 0 5.600 5.600l1-1"/>', megaphone: '<path d="M4 10v4h3l8 4V6L7 10zM18 9a4 4 0 0 1 0 6"/>',
  gamepad: '<rect x="3" y="7" width="18" height="11" rx="5.500"/><path d="M8 10.500v4M6 12.500h4"/>' + F('<circle cx="15.500" cy="11.500" r="1"/><circle cx="18" cy="13.500" r="1"/>'),
  crown: '<path d="M3 8l4.500 4L12 5l4.500 7L21 8l-2 11H5z"/>', clip: '<path d="M20 11l-8 8a5 5 0 0 1-7-7l9-9a3.500 3.500 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6"/>', image: '<rect x="3" y="4" width="18" height="16" rx="2.500"/><circle cx="9" cy="10" r="1.500"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
  gif: '<rect x="2.500" y="5" width="19" height="14" rx="3.500"/><path d="M10.500 10.500H9a1.500 1.500 0 0 0-1.500 1.500v0A1.500 1.500 0 0 0 9 13.500h1.500V12M13 10v4M15.500 14v-4h2M15.500 12h1.500"/>',
  send: '<path d="M3 11l18-8-8 18-2-8z"/>', plus: '<path d="M12 5v14M5 12h14"/>', chat: '<path d="M4 5h16v11H9.500L4 20z"/>', download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  knight: '<path d="M6 20h12M8 20c.5-3.500 1.500-5 3.500-7L9 11.500 6.500 13 4.500 11 9 5c1-1.500 2.500-2 4-2 3.500 1 5 4 5 8v9"/>' + F('<circle cx="12.500" cy="7.500" r=".9"/>'),
  pawn: '<circle cx="12" cy="7" r="3"/><path d="M9.500 13h5M10.500 13c-.5 3-2 4-2 7h7c0-3-1.500-4-2-7M7 20h10"/>',
  chick: '<circle cx="12" cy="13" r="6.500"/><path d="M12 6.500c-1-2.500-3.500-2.500-3.500-.5M12 6.500c1-2.500 3.500-2.500 3.500-.5M18.500 12.500l2.500 1-2.500 1M9.500 20v1.500M14.500 20v1.500"/>' + F('<circle cx="9.500" cy="12" r="1.100"/>'),
  turtle: '<path d="M4 16a8 7 0 0 1 16 0zM8 16V9.500M12 16V9M16 16V9.500M3 16h18M20.500 13a2.300 2.300 0 1 1 2 3M6 16v2.500M17 16v2.500"/>',
  fox: '<path d="M3 4l5 3.200h8L21 4l-1 9-8 8-8-8z"/>' + F('<circle cx="9" cy="12" r="1.100"/><circle cx="15" cy="12" r="1.100"/><path d="M10.500 16h3l-1.500 2z"/>'),
  owl: '<path d="M5 4.500l3 2.500h8l3-2.500V15a7 6 0 0 1-14 0z"/><circle cx="9" cy="11" r="2"/><circle cx="15" cy="11" r="2"/><path d="M12 14l-1 2h2z"/>',
  dragon: '<path d="M3 19c0-7 3-11 9.500-11L16 3.500l1 4.500 4.500 2-3.500 2c0 5-4 8-9.500 8H3zM13.500 11.500h.01M3 19h8"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', pause: '<path d="M8 5v14M16 5v14"/>', warning: '<path d="M12 3.500l10 17.500H2zM12 10v5M12 18h.01"/>',
  thumb: '<path d="M7 11v9H3.500v-9zM7 11l4-7.500c2 0 3 1.500 2.500 3.500L13 10h6a2 2 0 0 1 2 2.500l-1.500 6A2 2 0 0 1 17.500 20H7"/>', smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14a4.500 4.500 0 0 0 8 0M9 9.500h.01M15 9.500h.01"/>',
  leaf: '<path d="M5 19C5 9 11 4 20 4c0 9-5 15-13 15M5 19l8-8"/>', tree: '<path d="M12 21v-5M12 3l6 8h-3l4 6H5l4-6H6z"/>', sprout: '<path d="M12 21v-9M12 12C12 7 8 6 4 6c0 4 3 6 8 6zM12 14c0-4 3-6 8-6 0 4-3 6-8 6z"/>',
  lotus: '<path d="M12 5c3 3 3 9 0 12-3-3-3-9 0-12zM4 9c5 0 8 3 8 8-5 0-8-3-8-8zM20 9c-5 0-8 3-8 8 5 0 8-3 8-8zM4 20h16"/>', ban: '<circle cx="12" cy="12" r="9"/><path d="M5.600 5.600l12.800 12.800"/>',
  rook: '<path d="M"M6 20h12M7.500 20l1-9h7l1 9M7 11V5h2.500v2h1.500V5h2v2h1.500V5H17v6z"/>', tick2: '<path d="M4 12.500l4 4L16 8M12 16.500l1 1L21 8"/>', dot: F('<circle cx="12" cy="12" r="4"/>'), ring: '<circle cx="12" cy="12" r="4.500"/>',
};
// emoji (and symbol) → drawing
const MAP = {
  '←': 'back', '→': 'next', '✓': 'check', '✔': 'check', '✗': 'close', '✕': 'close', '❌': 'close', '💡': 'bulb', '↺': 'undo', '↶': 'undo', '↻': 'redo', '🔄': 'redo', '⇅': 'flip', '⬆': 'up', '⬇': 'down', '▴': 'chevup', '▾': 'chevdown',
  '🔍': 'search', '🔭': 'search', '▶': 'play', '◀': 'prev', '⏮': 'first', '⏭': 'last', '⚑': 'flag', '🏁': 'flag', '🏆': 'trophy', '🎲': 'dice', '👥': 'people', '👤': 'people', '🎉': 'sparkle', '✨': 'sparkle', '🔥': 'flame',
  '★': 'star', '⭐': 'star', '🤖': 'robot', '🧩': 'puzzle', '☀': 'sun', '☾': 'moon', '🌙': 'moon', '✉': 'mail', '⚡': 'bolt', '⏱': 'timer', '📘': 'book', '📖': 'book', '🤝': 'team', '⚔': 'swords', '🎯': 'target', '📋': 'clipboard',
  '🏛': 'columns', '✏': 'pencil', '☰': 'menu', '⌂': 'home', '⛰': 'mountain', '☠': 'skull', '📅': 'calendar', '🖥': 'monitor', '🛡': 'shield', '👀': 'eye', '🌊': 'wave', '🏅': 'medal', '⚙': 'gear', '🧭': 'compass', '📚': 'books',
  '⏳': 'hourglass', '🧠': 'brain', '📈': 'chart', '📊': 'chart', '🎓': 'cap', '🔗': 'link', '📣': 'megaphone', '🎮': 'gamepad', '👑': 'crown', '📎': 'clip', '📄': 'file', '🐣': 'chick', '🐢': 'turtle', '🦊': 'fox', '🦉': 'owl', '🐉': 'dragon', '🐲': 'dragon', '🐴': 'knight', '🏰': 'rook', '🔒': 'lock', '👁': 'eye', '⏸': 'pause', '⚠': 'warning', '👍': 'thumb', '😀': 'smile', '🍁': 'leaf', '🌱': 'sprout', '🌿': 'leaf', '🌳': 'tree', '🧘': 'lotus', '🗿': 'mountain', '🚫': 'ban', '🥇': 'medal', '🥈': 'medal', '🥉': 'medal', '↑': 'up', '↓': 'down', '🖼': 'image', '♞': 'knight', '♟': 'pawn', '＋': 'plus', '➕': 'plus', '🧑‍🏫': 'cap',
};
const NS = 'http://www.w3.org/2000/svg';
export function icon(name, cls = '') {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  s.innerHTML = ICONS[name] || ''; return s; // the markup above is a fixed constant
}
const LEAD = new RegExp('^(' + Object.keys(MAP).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')️?(?:\\s+|$)');
const WHERE = new Set(['BUTTON', 'A', 'H1', 'H2', 'H3', 'H4', 'SUMMARY', 'LABEL']), WHERE_CLASS = /\b(ti|pb-ico|chip|pill|tab|tag|ico|nav-ico|opt-ico)\b/;
/** Used by h(): turns "🔥 Blitz" inside a button, link or heading into [flame icon, " Blitz"]. Everything else (such as player-written text) is left alone. */
const NEVER = new Set(['INPUT', 'TEXTAREA', 'OPTION', 'SCRIPT', 'STYLE', 'TITLE']);
export function iconize(el, text) {
  const m = LEAD.exec(text); if (!m) return null; const name = MAP[m[1]]; if (!name) return null;
  const alone = m[0].trim() === text.trim(); // a span holding just one emoji, such as a mascot or a mode symbol
  if (!(WHERE.has(el.tagName) || WHERE_CLASS.test(el.className?.baseVal ?? el.className ?? '') || (alone && !NEVER.has(el.tagName)))) return null;
  const rest = text.slice(m[0].length); return rest ? [icon(name), ' ' + rest] : [icon(name)];
}
// Style for the icons, plus the same drawings as masks for the side-menu links that are drawn in CSS.
const NAV = { '/play': 'knight', '/puzzles': 'puzzle', '/learn': 'cap', '/openings': 'book', '/analysis': 'search', '/tournaments': 'trophy', '/leaderboard': 'chart', '/clubs': 'people', '/coach': 'cap', '/daily': 'hourglass', '/': 'home', '/messages': 'mail' };
(function inject() {
  if (typeof document === 'undefined' || document.getElementById('rk-icons')) return;
  const mask = (n) => { const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>${(ICONS[n] || '').replace(/class="f"/g, "fill='black' stroke='none'").replace(/"/g, "'")}</svg>`; return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`; };
  let css = '.ic{width:1.15em;height:1.15em;flex:none;vertical-align:-.2em;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.ic .f{fill:currentColor;stroke:none}.ic.big{width:1.6em;height:1.6em}.ti .ic{width:1.45em;height:1.45em;vertical-align:middle}\n';
  for (const [p, n] of Object.entries(NAV)) css += `.main-nav a[data-nav="${p}"]::before{content:"";display:inline-block;width:1.35em;height:1.35em;background:currentColor;-webkit-mask:${mask(n)} center/contain no-repeat;mask:${mask(n)} center/contain no-repeat;filter:none;font-size:1rem;flex:none}\n`;
  const st = document.createElement('style'); st.id = 'rk-icons'; st.textContent = css; document.head.append(st);
})();

/** For text that is not built with h(): [icon, ' rest'] when the text starts with a known emoji, else [text]. */
export function withIcon(text) { const m = LEAD.exec(text); if (!m || !MAP[m[1]]) return [text]; const rest = text.slice(m[0].length); return rest ? [icon(MAP[m[1]]), ' ' + rest] : [icon(MAP[m[1]])]; }
