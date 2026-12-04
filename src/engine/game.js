// Spielablauf: Taverne (Rekrutierung), Paarungen, Kämpfe, Ausscheiden.
import {
  BUY_COST, HEROES, HERO_BY_ID, MAX_BOARD, MAX_HAND, POOL_COPIES, SHOP_SIZE, START_HP,
  UNITS, UNIT_BY_ID, UPGRADE_BASE,
} from './data.js';
import { def, isTribe, makeSpell, makeUnit, mult } from './core.js';
import { EFFECTS, battlecryReps } from './effects.js';
import { Rng } from './rng.js';
import { simulateCombat } from './combat.js';

export const NAMES = ['Du', 'Kael', 'Morra', 'Ostrik', 'Vey', 'Branna', 'Thorne', 'Isolde'];

// ---------- Aufbau ----------
export function newGame({ seed = Date.now() % 2147483647, humanHero = null } = {}) {
  const G = {
    v: 1,
    seed,
    rngState: 0,
    turn: 0,
    phase: 'hero-select',
    nextUid: 1,
    pool: {},
    players: [],
    ghost: null,
    lastCombat: null,
    over: false,
  };
  const rng = new Rng(seed);
  for (const u of UNITS) G.pool[u.id] = POOL_COPIES[u.tier];
  const heroes = rng.shuffle(HEROES.map((h) => h.id));
  G.heroOffer = heroes.slice(0, 3);
  G.aiHeroes = heroes.slice(3);
  const styles = ['standard', 'schnell', 'langsam', 'standard', 'schnell', 'standard', 'langsam'];
  for (let i = 0; i < 8; i++) {
    G.players.push({
      idx: i,
      name: NAMES[i],
      human: i === 0,
      heroId: i === 0 ? humanHero : null,
      hp: START_HP,
      alive: true,
      place: 0,
      tier: 1,
      upCost: UPGRADE_BASE[1],
      gold: 0,
      maxGold: 0,
      bonusGold: 0,
      shop: [],
      frozen: false,
      hand: [],
      board: [],
      powerUsed: false,
      lastOpp: -1,
      lastResult: null,
      seenBoard: [],
      pending: null,
      style: i === 0 ? null : styles[i - 1],
    });
  }
  G.rngState = rng.s;
  return G;
}

export function rngOf(G) {
  const r = new Rng(1);
  r.s = G.rngState;
  return r;
}
function saveRng(G, r) {
  G.rngState = r.s;
}

// Zufallsoperationen am Spielstand: jede Funktion holt sich den Generator und speichert ihn zurück
function withRng(G, fn) {
  const r = rngOf(G);
  const out = fn(r);
  saveRng(G, r);
  return out;
}

export function chooseHero(G, heroId) {
  const human = G.players[0];
  human.heroId = heroId;
  const rest = [...G.heroOffer.filter((h) => h !== heroId), ...G.aiHeroes];
  withRng(G, (r) => r.shuffle(rest));
  for (let i = 1; i < 8; i++) G.players[i].heroId = rest[i - 1];
  G.phase = 'recruit';
  startTurn(G);
}

// ---------- Pool und Taverne ----------
function returnToPool(G, u) {
  if (!u || u.kind === 'spell' || def(u)?.token) return;
  G.pool[u.id] = (G.pool[u.id] || 0) + (u.golden ? 3 : 1);
}

function drawFromPool(G, r, maxTier, exactTier = null) {
  const bag = [];
  let total = 0;
  for (const u of UNITS) {
    if (exactTier ? u.tier !== exactTier : u.tier > maxTier) continue;
    const c = G.pool[u.id] || 0;
    if (c > 0) {
      bag.push([u.id, c]);
      total += c;
    }
  }
  if (!total) return null;
  let x = r.int(total);
  for (const [id, c] of bag) {
    if (x < c) {
      G.pool[id]--;
      return id;
    }
    x -= c;
  }
  return null;
}

export function rollShop(G, p) {
  for (const u of p.shop) returnToPool(G, u);
  p.shop = [];
  withRng(G, (r) => {
    for (let k = 0; k < SHOP_SIZE[p.tier]; k++) {
      const id = drawFromPool(G, r, p.tier);
      if (id) p.shop.push(makeUnit(G, id));
    }
  });
}

// ---------- Zugbeginn ----------
export function startTurn(G) {
  G.turn++;
  G.phase = 'recruit';
  for (const p of G.players) {
    if (!p.alive) continue;
    p.maxGold = Math.min(10, G.turn + 2);
    p.gold = p.maxGold + p.bonusGold;
    p.bonusGold = 0;
    if (G.turn > 1 && p.tier < 6) p.upCost = Math.max(0, p.upCost - 1);
    p.powerUsed = false;
    p.pending = null;
    if (p.frozen) p.frozen = false;
    else rollShop(G, p);
    const api = recruitApi(G, p);
    for (const u of [...p.board]) {
      const fx = EFFECTS[u.id];
      if (fx?.startTurn) fx.startTurn(api, u, mult(u));
    }
  }
}

// ---------- Taverne: API für Diener-Effekte ----------
export function recruitApi(G, p) {
  const r = { next: () => withRng(G, (x) => x.next()) };
  const rng = {
    next: r.next,
    int: (n) => withRng(G, (x) => x.int(n)),
    pick: (a) => withRng(G, (x) => x.pick(a)),
    sample: (a, k) => withRng(G, (x) => x.sample(a, k)),
    shuffle: (a) => withRng(G, (x) => x.shuffle(a)),
  };
  const api = {
    mode: 'recruit',
    rng,
    friends: () => p.board,
    enemies: () => [],
    indexOf: (u) => p.board.indexOf(u),
    buff(t, a, h) {
      t.atk += a;
      t.hp += h;
      flash(G, p, t.uid, 'buff');
    },
    give(t, kw) {
      t.kw[kw] = true;
      flash(G, p, t.uid, 'give');
    },
    summon(id, pos, o = {}) {
      if (p.board.length >= MAX_BOARD) return null;
      const u = makeUnit(G, id, !!o.golden);
      if (o.atk != null) u.atk = o.atk;
      if (o.hp != null) u.hp = o.hp;
      for (const k of o.kw || []) u.kw[k] = true;
      pos = Math.max(0, Math.min(pos, p.board.length));
      p.board.splice(pos, 0, u);
      flash(G, p, u.uid, 'summon');
      fireSummon(G, p, u);
      checkTriples(G, p);
      return u;
    },
    remove(u) {
      const i = p.board.indexOf(u);
      if (i >= 0) p.board.splice(i, 1);
      returnToPool(G, u);
    },
    heroDamage(n) {
      p.hp = Math.max(1, p.hp - n);
      flash(G, p, 'hero', 'hurt');
    },
    gold(n) {
      p.gold += n;
      flash(G, p, 'gold', 'gold');
    },
    devourShop() {
      if (!p.shop.length) return null;
      const i = withRng(G, (x) => x.int(p.shop.length));
      const [t] = p.shop.splice(i, 1);
      returnToPool(G, t);
      flash(G, p, 'shop', 'devour');
      return t;
    },
    shoot() {},
    randomUnit: (tribe, maxTier) =>
      rng.pick(UNITS.filter((u) => u.tribe === tribe && u.tier <= maxTier).map((u) => u.id)),
  };
  return api;
}

// kleine Hinweise für die Oberfläche (Aufblitzen nach Effekten)
function flash(G, p, uid, kind) {
  if (!p.human) return;
  (G.flashes ||= []).push({ uid, kind });
}

function fireSummon(G, p, u) {
  const api = recruitApi(G, p);
  for (const ally of [...p.board]) {
    if (ally === u) continue;
    const fx = EFFECTS[ally.id];
    if (fx?.onSummon) fx.onSummon(api, ally, mult(ally), u);
  }
}

// ---------- Dreier ----------
function checkTriples(G, p) {
  for (let guard = 0; guard < 5; guard++) {
    const counts = {};
    for (const u of [...p.board, ...p.hand]) {
      if (u.kind === 'spell' || u.golden) continue;
      counts[u.id] = (counts[u.id] || 0) + 1;
    }
    const id = Object.keys(counts).find((k) => counts[k] >= 3);
    if (!id) return;
    const base = UNIT_BY_ID[id];
    const copies = [];
    for (const list of [p.board, p.hand]) {
      for (const u of list) {
        if (copies.length < 3 && u.id === id && !u.golden && u.kind !== 'spell') copies.push(u);
      }
    }
    const firstBoardIdx = p.board.findIndex((u) => copies.includes(u));
    p.board = p.board.filter((u) => !copies.includes(u));
    p.hand = p.hand.filter((u) => !copies.includes(u));
    const g = makeUnit(G, id, true);
    g.atk = 2 * base.atk + copies.reduce((s, c) => s + Math.max(0, c.atk - base.atk), 0);
    g.hp = 2 * base.hp + copies.reduce((s, c) => s + Math.max(0, c.hp - base.hp), 0);
    for (const c of copies) for (const k of Object.keys(c.kw)) if (c.kw[k]) g.kw[k] = true;
    g.mods = copies.flatMap((c) => c.mods || []);
    g.reward = true;
    if (p.hand.length < MAX_HAND) p.hand.push(g);
    else p.board.splice(Math.max(0, firstBoardIdx), 0, g);
    flash(G, p, g.uid, 'golden');
    G.events?.push({ type: 'triple', player: p.idx, uid: g.uid });
  }
}

// ---------- Aktionen ----------
const fail = (err) => ({ ok: false, err });
const ok = (extra = {}) => ({ ok: true, ...extra });

export function buy(G, p, shopIdx) {
  if (p.pending) return fail('Erst die Entdeckung abschließen.');
  const u = p.shop[shopIdx];
  if (!u) return fail('Kein Diener.');
  if (p.gold < BUY_COST) return fail('Nicht genug Gold.');
  if (p.hand.length >= MAX_HAND) return fail('Deine Hand ist voll.');
  p.gold -= BUY_COST;
  p.shop.splice(shopIdx, 1);
  p.hand.push(u);
  checkTriples(G, p);
  return ok({ uid: u.uid });
}

export function sell(G, p, boardIdx) {
  if (p.pending) return fail('Erst die Entdeckung abschließen.');
  const u = p.board[boardIdx];
  if (!u) return fail('Kein Diener.');
  p.board.splice(boardIdx, 1);
  p.gold += 1;
  const api = recruitApi(G, p);
  const fx = EFFECTS[u.id];
  if (fx?.onSell) fx.onSell(api, u, mult(u));
  returnToPool(G, u);
  return ok();
}

export function reroll(G, p, free = false) {
  if (p.pending) return fail('Erst die Entdeckung abschließen.');
  if (!free && p.gold < 1) return fail('Nicht genug Gold.');
  if (!free) p.gold -= 1;
  p.frozen = false;
  rollShop(G, p);
  return ok();
}

export function toggleFreeze(G, p) {
  p.frozen = !p.frozen;
  return ok({ frozen: p.frozen });
}

export function upgrade(G, p) {
  if (p.pending) return fail('Erst die Entdeckung abschließen.');
  if (p.tier >= 6) return fail('Höchste Stufe erreicht.');
  if (p.gold < p.upCost) return fail('Nicht genug Gold.');
  p.gold -= p.upCost;
  p.tier++;
  p.upCost = UPGRADE_BASE[p.tier];
  return ok({ tier: p.tier });
}

export function move(G, p, from, to) {
  if (from === to || !p.board[from]) return ok();
  const [u] = p.board.splice(from, 1);
  p.board.splice(Math.max(0, Math.min(to, p.board.length)), 0, u);
  return ok();
}

// Gültige Ziele für einen Kampfruf
export function validTargets(p, card) {
  const d = UNIT_BY_ID[card.id];
  if (!d?.target) return [];
  return p.board.filter((x) => {
    if (x === card) return false;
    if (d.target === 'friendly-orden') return isTribe(x, 'orden');
    if (d.target === 'friendly-verderbte') return isTribe(x, 'verderbte');
    return true;
  });
}

export function magnetTargets(p, card) {
  if (!UNIT_BY_ID[card.id]?.kw?.includes('magnetic')) return [];
  return p.board.filter((x) => isTribe(x, 'schmiede'));
}

// Karte aus der Hand ausspielen. pos: Brettposition. targetUid: Ziel des Kampfrufs
// oder (bei Einbau) der Schmiede-Diener, in den eingebaut wird.
export function play(G, p, handIdx, pos, targetUid = null) {
  if (p.pending) return fail('Erst die Entdeckung abschließen.');
  const card = p.hand[handIdx];
  if (!card) return fail('Keine Karte.');
  if (card.kind === 'spell') {
    p.hand.splice(handIdx, 1);
    startDiscover(G, p, card.tier, 'Kriegsbeute');
    return ok({ discover: true });
  }
  const d = UNIT_BY_ID[card.id];
  // Einbau in einen Schmiede-Diener
  if (targetUid != null && d.kw?.includes('magnetic')) {
    const host = p.board.find((x) => x.uid === targetUid && isTribe(x, 'schmiede'));
    if (host) {
      p.hand.splice(handIdx, 1);
      host.atk += card.atk;
      host.hp += card.hp;
      for (const k of Object.keys(card.kw)) if (card.kw[k]) host.kw[k] = true;
      host.mods = [...(host.mods || []), card.id];
      flash(G, p, host.uid, 'magnet');
      if (card.golden && card.reward) giveReward(G, p);
      return ok({ merged: host.uid });
    }
  }
  if (p.board.length >= MAX_BOARD) return fail('Dein Brett ist voll.');
  p.hand.splice(handIdx, 1);
  pos = Math.max(0, Math.min(pos ?? p.board.length, p.board.length));
  p.board.splice(pos, 0, card);
  fireSummon(G, p, card);
  const fx = EFFECTS[card.id];
  if (fx?.battlecry) {
    let target = null;
    if (d.target) {
      const valid = validTargets(p, card);
      target = valid.find((x) => x.uid === targetUid) || null;
      if (!target && valid.length && !p.human) target = valid[0];
    }
    const reps = battlecryReps(p.board, card);
    const api = recruitApi(G, p);
    for (let k = 0; k < reps; k++) {
      if (!p.board.includes(card)) break;
      if (d.target && target && !p.board.includes(target)) break;
      fx.battlecry(api, card, mult(card), target);
    }
  }
  if (card.golden && card.reward) {
    card.reward = false;
    giveReward(G, p);
  }
  checkTriples(G, p);
  return ok({ uid: card.uid });
}

function giveReward(G, p) {
  const t = Math.min(6, p.tier + 1);
  if (p.hand.length < MAX_HAND) p.hand.push(makeSpell(G, 'kriegsbeute', t));
}

function startDiscover(G, p, tier, source) {
  const opts = [];
  withRng(G, (r) => {
    for (let k = 0; k < 3; k++) {
      let id = null;
      for (let t = tier; t >= 1 && !id; t--) {
        const cand = UNITS.filter((u) => u.tier === t && (G.pool[u.id] || 0) > 0 && !opts.includes(u.id));
        id = r.pick(cand)?.id || null;
      }
      if (id) opts.push(id);
    }
  });
  p.pending = { type: 'discover', options: opts, source };
}

export function discover(G, p, choice) {
  if (!p.pending || p.pending.type !== 'discover') return fail('Nichts zu entdecken.');
  const id = p.pending.options[choice];
  p.pending = null;
  if (!id) return ok();
  if ((G.pool[id] || 0) > 0) G.pool[id]--;
  const u = makeUnit(G, id);
  if (p.hand.length < MAX_HAND) p.hand.push(u);
  else if (p.board.length < MAX_BOARD) p.board.push(u);
  checkTriples(G, p);
  return ok({ uid: u.uid });
}

// ---------- Heldenfähigkeit ----------
export function powerInfo(p) {
  const h = HERO_BY_ID[p.heroId];
  return h?.power;
}

export function canUsePower(G, p) {
  const pw = powerInfo(p);
  if (!pw || pw.passive || p.powerUsed || p.pending) return false;
  if (p.gold < pw.cost) return false;
  if (p.heroId === 'xalthea' && p.board.length >= MAX_BOARD) return false;
  if (p.heroId === 'severa' && !p.board.length) return false;
  if (p.heroId === 'nyx' && p.hand.length >= MAX_HAND) return false;
  return true;
}

export function usePower(G, p, targetUid = null) {
  if (!canUsePower(G, p)) return fail('Heldenfähigkeit nicht verfügbar.');
  const pw = powerInfo(p);
  const api = recruitApi(G, p);
  if (p.heroId === 'severa') {
    const t = p.board.find((x) => x.uid === targetUid);
    if (!t) return fail('Ziel wählen.');
    api.buff(t, 1, 2);
  } else if (p.heroId === 'xalthea') {
    api.summon('larve', p.board.length);
  } else if (p.heroId === 'morvane') {
    if (p.hp <= 2) return fail('Zu wenig Leben.');
    p.hp -= 2;
    p.gold += 1;
    flash(G, p, 'hero', 'hurt');
  } else if (p.heroId === 'rusk') {
    rollShop(G, p);
    p.frozen = false;
  } else if (p.heroId === 'nyx') {
    startDiscover(G, p, p.tier, 'Archiv');
  }
  p.gold -= pw.cost;
  p.powerUsed = true;
  return ok();
}

// ---------- Zugende und Kampf ----------
export function endTurnEffects(G, p) {
  const api = recruitApi(G, p);
  for (const u of [...p.board]) {
    const fx = EFFECTS[u.id];
    if (fx?.endTurn && p.board.includes(u)) fx.endTurn(api, u, mult(u));
  }
  if (p.heroId === 'dravik' && p.board.length) {
    const t = api.rng.pick(p.board);
    api.buff(t, 1, 1);
  }
}

export function damageCap(turn) {
  if (turn <= 4) return 5;
  if (turn <= 8) return 10;
  if (turn <= 11) return 15;
  return 0;
}

function sideOf(p) {
  return { board: p.board.map((u) => ({ ...u, kw: { ...u.kw } })), tier: p.tier, heroId: p.heroId, name: p.name };
}

function makePairings(G, r) {
  const alive = G.players.filter((p) => p.alive).map((p) => p.idx);
  let best = null;
  let bestScore = Infinity;
  for (let tries = 0; tries < 30; tries++) {
    const order = r.shuffle([...alive]);
    if (order.length % 2 === 1) order.push('ghost');
    const pairs = [];
    let score = 0;
    for (let i = 0; i < order.length; i += 2) {
      const a = order[i];
      const b = order[i + 1];
      pairs.push([a, b]);
      if (a !== 'ghost' && b !== 'ghost' && (G.players[a].lastOpp === b || G.players[b].lastOpp === a)) score++;
    }
    if (score < bestScore) {
      best = pairs;
      bestScore = score;
      if (!score) break;
    }
  }
  return best;
}

// Alle Kämpfe der Runde. Liefert das Protokoll des Kampfs des Menschen.
export function runCombats(G) {
  G.phase = 'combat';
  const r = rngOf(G);
  const pairs = makePairings(G, r);
  const cap = damageCap(G.turn);
  let humanCombat = null;
  for (const [ai, bi] of pairs) {
    if (ai === 'ghost' && bi === 'ghost') continue;
    const [x, y] = ai === 'ghost' ? [bi, ai] : [ai, bi];
    const p = G.players[x];
    const q = y === 'ghost' ? null : G.players[y];
    const ghost = q ? null : G.ghost;
    const sideA = sideOf(p);
    const sideB = q ? sideOf(q) : ghost ? { board: ghost.board, tier: ghost.tier, heroId: ghost.heroId, name: ghost.name } : { board: [], tier: 1, heroId: null, name: 'Niemand' };
    const human = p.human || q?.human;
    const seed = r.int(2147483646) + 1;
    const res = simulateCombat(sideA, sideB, seed, { log: !!human, cap });
    p.seenBoard = sideA.board;
    if (q) q.seenBoard = sideB.board;
    p.lastOpp = q ? q.idx : 'ghost';
    if (q) q.lastOpp = p.idx;
    const apply = (pl, won, dmg) => {
      if (!pl) return;
      pl.lastResult = won === null ? 'draw' : won ? 'win' : 'loss';
      if (won === false) pl.hp -= dmg;
      if (won && pl.heroId === 'vargus') pl.bonusGold += 1;
    };
    if (res.winner === 0) { apply(p, true); apply(q, false, res.damage); }
    else if (res.winner === 1) { apply(p, false, res.damage); apply(q, true); }
    else { apply(p, null); apply(q, null); }
    if (human) {
      const me = p.human ? 0 : 1;
      humanCombat = {
        log: res.log,
        me,
        sides: [sideA, sideB],
        players: [p.idx, q ? q.idx : 'ghost'],
        ghostName: ghost?.name,
        ghostHero: ghost?.heroId,
        winner: res.winner,
        damage: res.damage,
      };
    }
  }
  saveRng(G, r);
  G.lastCombat = humanCombat;
  return humanCombat;
}

// Nach den Kämpfen: Ausscheiden, Platzierung, nächster Zug.
export function resolveRound(G) {
  const alive = G.players.filter((p) => p.alive);
  const dying = alive.filter((p) => p.hp <= 0).sort((a, b) => a.hp - b.hp);
  let place = alive.length;
  for (const p of dying) {
    p.alive = false;
    p.place = place--;
    G.ghost = { board: p.board.map((u) => ({ ...u, kw: { ...u.kw } })), tier: p.tier, heroId: p.heroId, name: p.name };
    for (const u of [...p.board, ...p.hand]) returnToPool(G, u);
    for (const u of p.shop) returnToPool(G, u);
    p.shop = [];
  }
  const still = G.players.filter((p) => p.alive);
  if (still.length <= 1) {
    if (still[0]) still[0].place = 1;
    G.over = true;
    G.phase = 'over';
    return { over: true, dying };
  }
  if (!G.players[0].alive) {
    G.over = true;
    G.phase = 'over';
    return { over: true, dying };
  }
  return { over: false, dying };
}
