// Render a position to a PNG (board colours and piece set from the player's settings) and download it.
import { pieceSvg } from './pieces.js';
const loadImg = (svg) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.includes('xmlns') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')); });
export function parseBoard(fen) { const rows = fen.split(' ')[0].split('/'), out = []; rows.forEach((r, y) => { let x = 0; for (const ch of r) { if (/\d/.test(ch)) x += +ch; else { out.push({ x, y, color: ch === ch.toUpperCase() ? 'w' : 'b', type: ch.toLowerCase() }); x++; } } }); return out; }
export async function boardImage(fen, { orientation = 'w', set = 'rook', size = 800, caption = '' } = {}) {
  const css = getComputedStyle(document.documentElement), light = css.getPropertyValue('--sq-light').trim() || '#ecd9b0', dark = css.getPropertyValue('--sq-dark').trim() || '#a86a3d';
  const pad = caption ? Math.round(size / 10) : 0, c = document.createElement('canvas'); c.width = size; c.height = size + pad; const g = c.getContext('2d'), s = size / 8;
  g.fillStyle = '#14120e'; g.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? dark : light; g.fillRect(x * s, y * s, s, s); }
  const pcs = parseBoard(fen), imgs = {};
  await Promise.all([...new Set(pcs.map((p) => p.color + p.type))].map(async (k) => { imgs[k] = await loadImg(pieceSvg(k[0], k[1], set)); }));
  for (const p of pcs) { const im = imgs[p.color + p.type]; if (!im) continue; const x = orientation === 'w' ? p.x : 7 - p.x, y = orientation === 'w' ? p.y : 7 - p.y; g.drawImage(im, x * s, y * s, s, s); }
  if (caption) { g.fillStyle = '#fbd98a'; g.font = `600 ${Math.round(pad * 0.45)}px Palatino, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(caption, size / 2, size + pad / 2); }
  return c;
}
export async function downloadBoardImage(fen, opts = {}, name = 'rookery-position.png') {
  const c = await boardImage(fen, opts); const blob = await new Promise((r) => c.toBlob(r, 'image/png')); if (!blob) return false;
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
}
