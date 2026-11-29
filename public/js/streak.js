// Daily visit streak, kept on this device (localStorage). Shown on the home page.
import { h } from './util.js';
const KEY = 'rk_streak';
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };

export function bumpStreak(now = new Date()) {
  const s = read(), today = day(now), y = new Date(now); y.setDate(y.getDate() - 1);
  if (s.last !== today) {
    s.count = s.last === day(y) ? (s.count || 0) + 1 : 1; s.last = today; s.best = Math.max(s.best || 0, s.count);
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked */ }
  }
  return { count: s.count || 1, best: s.best || s.count || 1 };
}

export function streakChip() {
  const { count, best } = bumpStreak();
  const next = [3, 7, 14, 30, 100, 365].find((n) => n > count);
  return h('div', { class: 'streak-chip', title: 'Days in a row you have visited Rookery (this device)' },
    h('span', { class: 'streak-flame', 'aria-hidden': 'true' }, '🔥'),
    h('strong', null, count + (count === 1 ? ' day' : ' days')),
    h('span', { class: 'muted small' }, count === 1 ? ' Come back tomorrow to start a streak.' : ` in a row · best ${best}` + (next ? ` · next goal ${next}` : ' · legendary')));
}
