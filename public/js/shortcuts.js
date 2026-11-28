// Press "?" anywhere (outside a text box) to see the keyboard shortcuts.
import { h, modal } from './util.js';

const GROUPS = [
  ['Anywhere', [['?', 'Show this list'], ['/', 'Jump to the player search (when available)'], ['Tab', 'Move through buttons and links'], ['Esc', 'Close a dialog']]],
  ['On the board', [['Tab', 'Focus the board'], ['← ↑ → ↓', 'Move the square cursor'], ['Enter or Space', 'Pick up a piece, then drop it on a legal square'], ['Esc', 'Cancel the selection or a premove']]],
  ['Reviewing moves (analysis and games)', [['← / →', 'Previous or next move'], ['Home / End', 'Jump to the start or the latest move']]],
];
export function showShortcuts() {
  if (document.querySelector('.shortcuts')) return;
  modal('Keyboard shortcuts', h('div', { class: 'shortcuts col' }, GROUPS.map(([title, rows]) => h('section', null, h('h4', null, title), h('dl', null, rows.flatMap(([k, d]) => [h('dt', null, h('kbd', null, k)), h('dd', null, d)]))))));
}
export function startShortcuts() {
  window.addEventListener('keydown', (e) => {
    if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
    e.preventDefault(); showShortcuts();
  });
}
