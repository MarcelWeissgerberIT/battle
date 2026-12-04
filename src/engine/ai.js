// Einfache, aber regelkonforme Gegner. Sie nutzen dieselben Aktionen wie der Mensch.
import { BUY_COST, MAX_BOARD, MAX_HAND, UNIT_BY_ID } from './data.js';
import { def, unitValue } from './core.js';
import {
  buy, canUsePower, discover, magnetTargets, play, reroll, sell, toggleFreeze, upgrade,
  usePower, validTargets,
} from './game.js';

const CURVES = {
  standard: [0, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 6],
  schnell: [0, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6],
  langsam: [0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 6],
};

function targetTier(p, turn) {
  const c = CURVES[p.style] || CURVES.standard;
  return c[Math.min(turn, c.length - 1)] ?? 6;
}

function focusTribe(p) {
  const n = {};
  for (const u of [...p.board, ...p.hand]) {
    if (u.kind === 'spell') continue;
    const t = def(u).tribe;
    if (t !== 'neutral') n[t] = (n[t] || 0) + 1;
  }
  let best = null;
  for (const t of Object.keys(n)) if (!best || n[t] > n[best]) best = t;
  return best;
}

function copiesOwned(p, id) {
  return [...p.board, ...p.hand].filter((u) => u.kind !== 'spell' && u.id === id && !u.golden).length;
}

export function scoreFor(p, u) {
  const d = def(u);
  let s = unitValue(u);
  const focus = focusTribe(p);
  if (d.tribe !== 'neutral') {
    const same = p.board.filter((b) => def(b).tribe === d.tribe).length;
    s += same * 1.3;
    if (focus === d.tribe) s += 2.5;
  }
  const own = copiesOwned(p, u.id);
  if (own === 1) s += 4;
  if (own >= 2) s += 14;
  return s;
}

function weakestIdx(p) {
  let wi = -1;
  let ws = Infinity;
  p.board.forEach((u, i) => {
    const s = scoreFor(p, u) + (u.golden ? 6 : 0);
    if (s < ws) {
      ws = s;
      wi = i;
    }
  });
  return [wi, ws];
}

function bestTarget(p, card) {
  const d = UNIT_BY_ID[card.id];
  const valid = validTargets(p, card);
  if (!valid.length) return null;
  if (d.id === 'seelenernter') {
    // den schwächsten, nicht goldenen Diener fressen
    const cand = valid.filter((u) => !u.golden).sort((a, b) => unitValue(a) - unitValue(b));
    return cand[0] && unitValue(cand[0]) < 12 ? cand[0] : null;
  }
  return [...valid].sort((a, b) => unitValue(b) - unitValue(a))[0];
}

function resolvePending(G, p) {
  if (p.pending?.type === 'discover') {
    const opts = p.pending.options.map((id) => ({ id, s: UNIT_BY_ID[id].ai + UNIT_BY_ID[id].atk + UNIT_BY_ID[id].hp }));
    let bi = 0;
    opts.forEach((o, i) => { if (o.s > opts[bi].s) bi = i; });
    discover(G, p, bi);
  }
}

function playHand(G, p) {
  for (let guard = 0; guard < 20; guard++) {
    resolvePending(G, p);
    if (!p.hand.length) return;
    // goldene und Zauber zuerst, dann die besten Diener
    const order = p.hand
      .map((c, i) => ({ c, i, s: c.kind === 'spell' ? 999 : scoreFor(p, c) + (c.golden ? 50 : 0) }))
      .sort((a, b) => b.s - a.s);
    const { c, i, s } = order[0];
    if (c.kind === 'spell') {
      play(G, p, i, 0);
      continue;
    }
    const mags = magnetTargets(p, c);
    if (mags.length) {
      const host = [...mags].sort((a, b) => unitValue(b) - unitValue(a))[0];
      play(G, p, i, 0, host.uid);
      continue;
    }
    if (p.board.length >= MAX_BOARD) {
      const [wi, ws] = weakestIdx(p);
      if (wi >= 0 && s > ws + 2) {
        sell(G, p, wi);
      } else return;
    }
    const t = bestTarget(p, c);
    play(G, p, i, p.board.length, t ? t.uid : null);
  }
}

function arrange(p) {
  const prio = (u) => {
    const d = def(u);
    let k = unitValue(u);
    if (d.tags?.includes('deathrattle')) k -= 20;
    if (u.id === 'schwarmmutter' || u.id === 'hungernde') k += 40;
    if (u.kw.taunt) k -= 3;
    return k;
  };
  p.board.sort((a, b) => prio(a) - prio(b));
}

export function aiTurn(G, p) {
  if (!p.alive || p.human) return;
  // kostenlose Aktualisierung
  if (p.heroId === 'rusk' && canUsePower(G, p)) usePower(G, p);

  const want = targetTier(p, G.turn);
  const lowHp = p.hp <= 10;
  if (p.tier < 6 && p.gold >= p.upCost && (p.tier < want || p.upCost === 0) && (!lowHp || p.upCost <= 2)) {
    upgrade(G, p);
  }

  for (let guard = 0; guard < 25; guard++) {
    playHand(G, p);
    if (p.gold >= BUY_COST && p.shop.length && p.hand.length < MAX_HAND) {
      const ranked = p.shop.map((u, i) => ({ i, s: scoreFor(p, u) })).sort((a, b) => b.s - a.s);
      const best = ranked[0];
      const [, ws] = p.board.length >= MAX_BOARD ? weakestIdx(p) : [-1, -Infinity];
      if (p.board.length < MAX_BOARD || best.s > ws + 3) {
        buy(G, p, best.i);
        continue;
      }
    }
    // Heldenfähigkeiten mit Gold
    if (p.heroId === 'nyx' && p.gold >= 3 && canUsePower(G, p) && p.board.length < MAX_BOARD) {
      usePower(G, p);
      resolvePending(G, p);
      continue;
    }
    if (p.heroId === 'morvane' && canUsePower(G, p) && p.hp > 14 && p.gold % 3 === 2) {
      usePower(G, p);
      continue;
    }
    if (p.gold >= 4) {
      reroll(G, p);
      continue;
    }
    break;
  }
  // übriges Gold
  if (p.heroId === 'severa' && canUsePower(G, p)) {
    const t = [...p.board].sort((a, b) => unitValue(b) - unitValue(a))[0];
    if (t) usePower(G, p, t.uid);
  }
  if (p.heroId === 'xalthea' && canUsePower(G, p)) usePower(G, p);
  if (p.tier < 6 && p.gold >= p.upCost && p.tier < want + 1) upgrade(G, p);
  playHand(G, p);
  // Taverne einfrieren, wenn ein Paar oder Dreier wartet
  const good = p.shop.some((u) => copiesOwned(p, u.id) >= 1);
  if (good && !p.frozen && p.gold < BUY_COST) toggleFreeze(G, p);
  arrange(p);
}
