// When the tab is in the background and the opponent moves, flash the tab title (and show a notification if allowed).
import { state } from './api.js';
const BASE = 'Rookery — free chess for everyone'; let flash = null, on = false;
export function clearMoveAlert() { if (flash) { clearInterval(flash); flash = null; } on = false; if (document.title.includes('Your move')) document.title = BASE; }
export function yourMove(opponent) {
  if (!document.hidden || flash) return;
  flash = setInterval(() => { on = !on; document.title = on ? '♞ Your move! — Rookery' : '(1) ' + opponent + ' moved'; }, 900);
  try { if (state.prefs.notify && 'Notification' in window && Notification.permission === 'granted') new Notification('Your move', { body: opponent + ' has moved', tag: 'rk-move', silent: false }); } catch { /* not allowed */ }
}
export async function askNotifyPermission() { try { return 'Notification' in window ? await Notification.requestPermission() : 'denied'; } catch { return 'denied'; } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) clearMoveAlert(); }); window.addEventListener('focus', clearMoveAlert);
