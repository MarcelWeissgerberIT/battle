// Darstellung der Diener: Sechseck-Marke auf dem Brett, Karte in der Hand und im Detail.
import { KEYWORDS, SPELLS, TRIBES, UNIT_BY_ID } from '../engine/data.js';
import { spellText, unitText } from '../engine/core.js';
import { ROMAN } from './layout.js';

export const art = (id) => `./assets/art/${id}.jpg`;
export const ui = (f) => `./assets/ui/${f}`;

export const ICONS = {
  venom: '<path d="M12 2c3 5 6 8 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12z"/>',
  windfury: '<path d="M3 7l6 5-6 5V7zm8 0l6 5-6 5V7z"/>',
  reborn: '<path d="M12 3a9 9 0 1 0 9 9h-3a6 6 0 1 1-6-6V3zm0 0l4 3-4 3V3z"/>',
  deathrattle: '<path d="M12 2a8 8 0 0 0-8 8c0 3 2 5 3 6v3h10v-3c1-1 3-3 3-6a8 8 0 0 0-8-8zm-3 8a2 2 0 1 1 0 .1zm6 0a2 2 0 1 1 0 .1zM9 19h2v3H9zm4 0h2v3h-2z"/>',
  trigger: '<path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"/>',
  battlecry: '<path d="M3 10v4h3l6 5V5L6 10H3zm13-3a7 7 0 0 1 0 10l-1.5-1.5a5 5 0 0 0 0-7L16 7z"/>',
  soc: '<path d="M12 2l3 7h7l-6 4 2 8-6-5-6 5 2-8-6-4h7z"/>',
  aura: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" stroke="currentColor" stroke-width="2" fill="none"/>',
  magnetic: '<path d="M5 3h4v9a3 3 0 0 0 6 0V3h4v9a7 7 0 0 1-14 0V3z"/>',
  reroll: '<path d="M12 4a8 8 0 0 1 7.5 5.2L22 8v7h-7l2.8-2.8A5 5 0 0 0 7.1 10H4.1A8 8 0 0 1 12 4zm-7.8 9H11l-2.8 2.8A5 5 0 0 0 16.9 14h3A8 8 0 0 1 4.5 14.8L2 16v-3z"/>',
  freeze: '<path d="M11 2h2v4l2-2 1.4 1.4L13 8.8V11h2.2l3.4-3.4L20 9l-2 2h4v2h-4l2 2-1.4 1.4-3.4-3.4H13v2.2l3.4 3.4L15 20l-2-2v4h-2v-4l-2 2-1.4-1.4 3.4-3.4V13H8.8l-3.4 3.4L4 15l2-2H2v-2h4L4 9l1.4-1.4L8.8 11H11V8.8L7.6 5.4 9 4l2 2V2z"/>',
  up: '<path d="M12 3l8 9h-5v9H9v-9H4z"/>',
  gear: '<path d="M10 2h4l.6 3 2.2 1 2.6-1.7 2.8 2.8-1.7 2.6 1 2.2 3 .6v4l-3 .6-1 2.2 1.7 2.6-2.8 2.8-2.6-1.7-2.2 1-.6 3h-4l-.6-3-2.2-1-2.6 1.7-2.8-2.8 1.7-2.6-1-2.2-3-.6v-4l3-.6 1-2.2L2.8 6.6l2.8-2.8 2.6 1.7 2.2-1zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/>',
  close: '<path d="M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z"/>',
  taunt: '<path d="M12 1l10 3.5v7c0 6-4.5 11-10 13.5C6.5 22.5 2 17.5 2 11.5v-7z"/>',
  shieldk: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14z"/>',
  coin: '<circle cx="12" cy="12" r="10"/>',
  hand: '<path d="M9 2a2 2 0 0 1 2 2v7h1V3a2 2 0 1 1 4 0v8h1V5a2 2 0 1 1 4 0v10c0 4-3 8-8 8s-8-3-9-6l-2-5a2 2 0 0 1 3.5-2L7 12V4a2 2 0 0 1 2-2z"/>',
};

export const svg = (name, cls = '') =>
  `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[name] || ''}</svg>`;

function badgesFor(u, d) {
  const b = [];
  if (u.kw.venom) b.push('venom');
  if (u.kw.windfury) b.push('windfury');
  if (u.kw.reborn) b.push('reborn');
  for (const t of d.tags || []) if (['deathrattle', 'trigger', 'soc', 'aura'].includes(t)) b.push(t);
  return b;
}

// ---------- Sechseck-Marke ----------
export function makeToken(u) {
  const d = UNIT_BY_ID[u.id];
  const el = document.createElement('div');
  el.className = `u token tribe-${d.tribe}`;
  el.dataset.uid = u.uid;
  el.style.setProperty('--tribe', TRIBES[d.tribe].color);
  el.style.setProperty('--delay', `${(u.uid % 9) * -0.7}s`);
  el.innerHTML = `
    <img class="u-taunt" src="${ui('taunt.png')}" alt="" draggable="false">
    <div class="u-art" style="background-image:url(${art(u.id)})"></div>
    <div class="u-shine"></div>
    <svg class="u-neon" viewBox="0 0 150 173"><polygon points="75,12.5 139.1,49.5 139.1,123.5 75,160.5 10.9,123.5 10.9,49.5"/></svg>
    <img class="u-frame" src="${ui('frame.png')}" alt="" draggable="false">
    <div class="u-shield"></div>
    <div class="u-badges"></div>
    <div class="gem atk"><img src="${ui('gem_atk.png')}" alt="" draggable="false"><span></span></div>
    <div class="gem hp"><img src="${ui('gem_hp.png')}" alt="" draggable="false"><span></span></div>
    <div class="u-tier"></div>
    <div class="u-price"><img src="${ui('coin.png')}" alt=""><span>3</span></div>`;
  el._s = {};
  updateToken(el, u);
  return el;
}

export function updateToken(el, u, opts = {}) {
  const d = UNIT_BY_ID[u.id];
  const s = el._s;
  if (s.golden !== u.golden) {
    el.classList.toggle('golden', !!u.golden);
    el.querySelector('.u-frame').src = ui(u.golden ? 'frame_gold.png' : 'frame.png');
    s.golden = u.golden;
  }
  for (const k of ['taunt', 'shield', 'venom', 'windfury', 'reborn']) el.classList.toggle(k, !!u.kw[k]);
  const atkEl = el.querySelector('.gem.atk span');
  const hpEl = el.querySelector('.gem.hp span');
  if (s.atk !== u.atk) {
    if (s.atk != null) pop(atkEl.parentElement, u.atk > s.atk);
    atkEl.textContent = u.atk;
    s.atk = u.atk;
  }
  if (s.hp !== u.hp) {
    if (s.hp != null) pop(hpEl.parentElement, u.hp > s.hp);
    hpEl.textContent = u.hp;
    s.hp = u.hp;
  }
  const baseHp = d.hp * (u.golden ? 2 : 1);
  el.classList.toggle('hurt', !!(opts.combat && u.hp < (opts.maxHp ?? baseHp)));
  const b = badgesFor(u, d).join(',');
  if (s.badges !== b) {
    el.querySelector('.u-badges').innerHTML = b ? b.split(',').map((n) => `<i class="bd bd-${n}">${svg(n)}</i>`).join('') : '';
    s.badges = b;
  }
  const tier = opts.showTier ? ROMAN[d.tier] : '';
  if (s.tier !== tier) {
    el.querySelector('.u-tier').textContent = tier;
    el.classList.toggle('show-tier', !!tier);
    s.tier = tier;
  }
}

function pop(gem, up) {
  gem.classList.remove('up', 'down');
  void gem.offsetWidth;
  gem.classList.add(up ? 'up' : 'down');
}

// ---------- Karte (Hand) ----------
export function makeCard(u) {
  const el = document.createElement('div');
  el.dataset.uid = u.uid;
  if (u.kind === 'spell') {
    const d = SPELLS.find((s) => s.id === u.id);
    el.className = 'u card spell';
    el.innerHTML = `
      <div class="c-art" style="background-image:url(${art(u.id)})"></div>
      <img class="c-frame" src="${ui('card.png')}" alt="" draggable="false">
      <div class="c-name"><span>${d.name}</span></div>
      <div class="c-tribe">Stufe ${ROMAN[u.tier]} entdecken</div>`;
    return el;
  }
  const d = UNIT_BY_ID[u.id];
  el.className = `u card tribe-${d.tribe}`;
  el.style.setProperty('--tribe', TRIBES[d.tribe].color);
  el.style.setProperty('--delay', `${(u.uid % 7) * -0.9}s`);
  el.innerHTML = `
    <div class="c-art" style="background-image:url(${art(u.id)})"></div>
    <div class="u-shine c-shine"></div>
    <img class="c-frame" src="${ui('card.png')}" alt="" draggable="false">
    <div class="c-name"><span></span></div>
    <div class="c-tribe"></div>
    <div class="c-icons"></div>
    <div class="c-tierpip"></div>
    <div class="gem atk"><img src="${ui('gem_atk.png')}" alt="" draggable="false"><span></span></div>
    <div class="gem hp"><img src="${ui('gem_hp.png')}" alt="" draggable="false"><span></span></div>`;
  el._s = {};
  updateCard(el, u);
  return el;
}

export function updateCard(el, u) {
  if (u.kind === 'spell') return;
  const d = UNIT_BY_ID[u.id];
  el.classList.toggle('golden', !!u.golden);
  el.querySelector('.c-name span').textContent = d.name;
  el.querySelector('.c-tribe').textContent = TRIBES[d.tribe].name;
  el.querySelector('.c-tierpip').textContent = ROMAN[d.tier];
  el.querySelector('.c-icons').innerHTML = badgesFor(u, d).concat(d.tags?.includes('battlecry') ? ['battlecry'] : [])
    .concat(u.kw.taunt ? ['taunt'] : []).concat(u.kw.shield ? ['shieldk'] : []).concat(d.kw?.includes('magnetic') ? ['magnetic'] : [])
    .map((n) => `<i class="bd bd-${n}">${svg(n)}</i>`).join('');
  el.querySelector('.gem.atk span').textContent = u.atk;
  el.querySelector('.gem.hp span').textContent = u.hp;
}

// Schlüsselwörter fett setzen und erworbene Fähigkeiten anhängen
export function richText(text, u) {
  let t = text;
  const extra = [];
  if (u?.kw) {
    const d = UNIT_BY_ID[u.id];
    const base = d.kw || [];
    for (const k of ['taunt', 'shield', 'venom', 'windfury', 'reborn']) {
      if (u.kw[k] && !base.includes(k)) extra.push(KEYWORDS[k].name);
    }
  }
  if (extra.length) t = `${extra.join('. ')}. ${t}`;
  for (const k of Object.values(KEYWORDS)) t = t.replaceAll(k.name, `<b>${k.name}</b>`);
  if (u?.mods?.length) t += `<br><small>Eingebaut: ${u.mods.map((m) => UNIT_BY_ID[m]?.name).join(', ')}</small>`;
  return t;
}

export function keywordHelp(u) {
  const d = UNIT_BY_ID[u.id];
  const text = unitText(d, u.golden);
  const out = [];
  for (const k of Object.values(KEYWORDS)) {
    if (text.includes(k.name) || (u.kw && Object.entries(u.kw).some(([kk, v]) => v && KEYWORDS[kk] === k))) out.push(k);
  }
  return out;
}
