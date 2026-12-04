// Einstellungen, im Browser gespeichert.
const KEY = 'ironreq-settings';
const DEFAULTS = { music: 0.6, sfx: 0.8, speed: 1, timer: false, tips: true, introSeen: false };

export const settings = { ...DEFAULTS, ...safeLoad() };

function safeLoad() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* privat-Modus */
  }
}

const SAVE = 'ironreq-save';
export function saveGame(G) {
  try {
    localStorage.setItem(SAVE, JSON.stringify(G));
  } catch {
    /* voll oder gesperrt */
  }
}
export function loadGame() {
  try {
    const G = JSON.parse(localStorage.getItem(SAVE));
    return G && G.v === 1 && !G.over ? G : null;
  } catch {
    return null;
  }
}
export function clearGame() {
  try {
    localStorage.removeItem(SAVE);
  } catch {
    /* egal */
  }
}
