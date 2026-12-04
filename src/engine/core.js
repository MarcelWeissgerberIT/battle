// Gemeinsame Helfer für Diener-Instanzen.
import { UNIT_BY_ID, SPELLS } from './data.js';

export const KW_LIST = ['taunt', 'shield', 'venom', 'windfury', 'reborn'];

export function def(u) {
  return UNIT_BY_ID[u.id];
}

export function kwFrom(list = []) {
  const kw = {};
  for (const k of KW_LIST) kw[k] = list.includes(k);
  return kw;
}

// Neue Diener-Instanz. counter: Objekt mit nextUid (Spielstand oder Kampf).
export function makeUnit(counter, id, golden = false) {
  const d = UNIT_BY_ID[id];
  if (!d) throw new Error(`Unbekannter Diener: ${id}`);
  const m = golden ? 2 : 1;
  return {
    uid: counter.nextUid++,
    id,
    atk: d.atk * m,
    hp: d.hp * m,
    golden,
    kw: kwFrom(d.kw),
    mods: [],
  };
}

export function makeSpell(counter, id, tier) {
  return { uid: counter.nextUid++, kind: 'spell', id, tier };
}

export function cloneUnit(u) {
  return { ...u, kw: { ...u.kw }, mods: [...(u.mods || [])] };
}

export function isTribe(u, tribe) {
  return def(u)?.tribe === tribe;
}

export function mult(u) {
  return u.golden ? 2 : 1;
}

// Text mit [n]-Platzhaltern für normal oder golden auflösen.
export function unitText(d, golden) {
  if (golden && d.goldenText) return d.goldenText;
  return (d.text || '').replace(/\[(\d+)\]/g, (_, n) => String(Number(n) * (golden ? 2 : 1)));
}

export function spellText(card) {
  const d = SPELLS.find((s) => s.id === card.id);
  return d.text.replace('[t]', String(card.tier));
}

// Wert eines Dieners für die KI und Sortierung.
export function unitValue(u) {
  const d = def(u);
  let s = u.atk + u.hp + (d.ai || 0) * (u.golden ? 1.6 : 1);
  if (u.kw.shield) s += u.atk * 0.7 + 2;
  if (u.kw.taunt) s += 1;
  if (u.kw.venom) s += 6;
  if (u.kw.windfury) s += u.atk * 0.6;
  if (u.kw.reborn) s += 2 + u.atk * 0.3;
  return s;
}
