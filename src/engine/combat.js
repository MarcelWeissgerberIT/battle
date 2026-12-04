// Automatischer Kampf zweier Kriegsbanden. Läuft sofort durch und liefert ein
// Ereignisprotokoll mit Zwischenständen, das die Oberfläche abspielt.
import { MAX_BOARD, UNITS } from './data.js';
import { cloneUnit, def, makeUnit, mult } from './core.js';
import { EFFECTS, deathrattleReps } from './effects.js';
import { Rng } from './rng.js';

const SCHMIEDE_LOW = (maxTier) =>
  UNITS.filter((u) => u.tribe === 'schmiede' && u.tier <= maxTier).map((u) => u.id);

// side: { board, tier, heroId, name }
export function simulateCombat(a, b, seed, opts = {}) {
  const wantLog = opts.log !== false;
  const rng = new Rng(seed);
  const counter = { nextUid: 900000 };
  const sides = [a, b].map((s, i) => ({
    i,
    units: s.board.map(cloneUnit),
    tier: s.tier,
    heroId: s.heroId,
    ptr: 0,
  }));
  const log = [];

  const snap = () =>
    sides.map((s) =>
      s.units.map((u) => ({ uid: u.uid, id: u.id, atk: u.atk, hp: u.hp, golden: u.golden, kw: { ...u.kw } })),
    );
  const emit = (t, data = {}) => {
    if (wantLog) log.push({ t, ...data, s: snap() });
  };
  const sideOf = (u) => (sides[0].units.includes(u) ? 0 : sides[1].units.includes(u) ? 1 : -1);

  // Ausgelöste Folgeeffekte, die nach einem Treffer laufen
  let pending = [];
  let hits = [];

  function dealDamage(target, amount, source) {
    if (amount <= 0 || target.hp <= 0) return;
    if (target.kw.shield) {
      target.kw.shield = false;
      hits.push({ uid: target.uid, dmg: 0, pop: true });
      const s = sideOf(target);
      pending.push(() => {
        for (const ally of [...sides[s].units]) {
          const fx = EFFECTS[ally.id];
          if (fx?.onShieldLost && ally.hp > 0) {
            emit('trigger', { uid: ally.uid });
            fx.onShieldLost(apis[s], ally, mult(ally), target);
          }
        }
      });
      return;
    }
    target.hp -= amount;
    const venom = !!(source && source.kw.venom);
    if (venom) target.hp = Math.min(target.hp, 0);
    hits.push({ uid: target.uid, dmg: amount, venom });
    if (target.hp > 0) {
      const fx = EFFECTS[target.id];
      if (fx?.onDamagedSurvive) {
        const s = sideOf(target);
        pending.push(() => {
          if (target.hp > 0) {
            emit('trigger', { uid: target.uid });
            fx.onDamagedSurvive(apis[s], target, mult(target));
          }
        });
      }
    }
  }

  function flushHits() {
    if (hits.length) emit('hit', { hits });
    hits = [];
    const run = pending;
    pending = [];
    for (const f of run) f();
  }

  function summon(si, id, pos, o = {}) {
    const side = sides[si];
    if (side.units.length >= MAX_BOARD) return null;
    const u = makeUnit(counter, id, !!o.golden);
    if (o.atk != null) u.atk = o.atk;
    if (o.hp != null) u.hp = o.hp;
    for (const k of o.kw || []) u.kw[k] = true;
    if (o.reborned) u.kw.reborn = false;
    pos = Math.max(0, Math.min(pos, side.units.length));
    side.units.splice(pos, 0, u);
    if (pos < side.ptr) side.ptr++;
    emit('summon', { uid: u.uid, side: si, pos });
    for (const ally of [...side.units]) {
      if (ally === u) continue;
      const fx = EFFECTS[ally.id];
      if (fx?.onSummon) fx.onSummon(apis[si], ally, mult(ally), u);
    }
    return u;
  }

  function removeQuiet(u) {
    const si = sideOf(u);
    if (si < 0) return;
    const side = sides[si];
    const idx = side.units.indexOf(u);
    side.units.splice(idx, 1);
    if (idx < side.ptr) side.ptr--;
    emit('consume', { uid: u.uid });
  }

  const makeApi = (si) => ({
    mode: 'combat',
    rng,
    friends: () => sides[si].units,
    enemies: () => sides[1 - si].units,
    indexOf: (u) => sides[si].units.indexOf(u),
    buff(t, atk, hp) {
      t.atk += atk;
      t.hp += hp;
      emit('buff', { uid: t.uid, atk, hp });
    },
    give(t, kw) {
      t.kw[kw] = true;
      emit('give', { uid: t.uid, kw });
    },
    summon: (id, pos, o) => summon(si, id, pos, o),
    remove: (u) => removeQuiet(u),
    shoot(src, t, amount) {
      emit('shot', { from: src.uid, to: t.uid, amount });
      dealDamage(t, amount, src);
      flushHits();
    },
    randomUnit: (tribe, maxTier) => rng.pick(SCHMIEDE_LOW(maxTier)),
    heroDamage() {},
    gold() {},
    devourShop: () => null,
  });
  const apis = [makeApi(0), makeApi(1)];

  // Tote entfernen, Vermächtnisse und Wiederkehr auslösen, bis nichts mehr stirbt.
  function processDeaths(order) {
    for (let guard = 0; guard < 60; guard++) {
      const recs = [];
      for (const si of order) {
        const side = sides[si];
        side.units.forEach((u, idx) => {
          if (u.hp <= 0) recs.push({ si, u, idx });
        });
      }
      if (!recs.length) return;
      // von rechts nach links entfernen, damit die Indizes stimmen
      for (const si of order) {
        const side = sides[si];
        const mine = recs.filter((r) => r.si === si).sort((x, y) => y.idx - x.idx);
        for (const r of mine) {
          side.units.splice(r.idx, 1);
          if (r.idx < side.ptr) side.ptr--;
        }
      }
      emit('death', { uids: recs.map((r) => r.u.uid) });
      const inserted = [0, 0];
      for (const r of recs) {
        const side = sides[r.si];
        const deadBefore = recs.filter((x) => x.si === r.si && x.idx < r.idx).length;
        const before = side.units.length;
        let pos = r.idx - deadBefore + inserted[r.si];
        const fx = EFFECTS[r.u.id];
        if (fx?.deathrattle) {
          const reps = deathrattleReps(side.units);
          for (let k = 0; k < reps; k++) {
            emit('trigger', { uid: r.u.uid, dead: true });
            const b0 = side.units.length;
            fx.deathrattle(apis[r.si], r.u, mult(r.u), pos);
            pos += side.units.length - b0;
          }
        }
        if (r.u.kw.reborn) {
          const back = summon(r.si, r.u.id, pos, { golden: r.u.golden, reborned: true });
          if (back) {
            back.hp = 1;
            back.kw.reborn = false;
            emit('reborn', { uid: back.uid });
          }
        }
        inserted[r.si] += side.units.length - before;
        for (const ally of [...side.units]) {
          const afx = EFFECTS[ally.id];
          if (afx?.onAllyDeath && ally.hp > 0) afx.onAllyDeath(apis[r.si], ally, mult(ally), r.u);
        }
      }
      flushHits();
    }
  }

  function nextAttacker(side) {
    const n = side.units.length;
    if (!n) return null;
    if (side.ptr >= n || side.ptr < 0) side.ptr = 0;
    for (let k = 0; k < n; k++) {
      const i = (side.ptr + k) % n;
      if (side.units[i].atk > 0) {
        side.ptr = i;
        return side.units[i];
      }
    }
    return null;
  }

  function pickTarget(side) {
    const taunts = side.units.filter((u) => u.kw.taunt);
    return rng.pick(taunts.length ? taunts : side.units);
  }

  // ---------- Ablauf ----------
  const first =
    sides[0].units.length > sides[1].units.length ? 0 : sides[1].units.length > sides[0].units.length ? 1 : rng.int(2);
  const order = [first, 1 - first];
  emit('start', { first });

  // Heldenfähigkeiten zu Gefechtsbeginn
  for (const si of order) {
    const side = sides[si];
    const foe = sides[1 - si];
    if (!side.units.length) continue;
    if (side.heroId === 'vell') {
      const t = side.units[0];
      if (!t.kw.shield) { emit('hero', { side: si }); apis[si].give(t, 'shield'); }
    } else if (side.heroId === 'ignar') {
      const t = side.units[side.units.length - 1];
      if (!t.kw.reborn) { emit('hero', { side: si }); apis[si].give(t, 'reborn'); }
    } else if (side.heroId === 'calder' && foe.units.length) {
      emit('hero', { side: si });
      const t = rng.pick(foe.units);
      emit('shot', { from: `hero${si}`, to: t.uid, amount: side.tier + 1 });
      dealDamage(t, side.tier + 1, null);
      flushHits();
    }
  }
  // Gefechtsbeginn der Diener
  for (const si of order) {
    for (const u of [...sides[si].units]) {
      const fx = EFFECTS[u.id];
      if (fx?.soc && sides[si].units.includes(u)) {
        emit('trigger', { uid: u.uid });
        fx.soc(apis[si], u, mult(u));
      }
    }
  }
  flushHits();
  processDeaths(order);

  let turn = first;
  for (let iter = 0; iter < 500; iter++) {
    if (!sides[0].units.length || !sides[1].units.length) break;
    const side = sides[turn];
    const other = sides[1 - turn];
    const att = nextAttacker(side);
    if (!att) {
      if (!nextAttacker(other)) break;
      turn = 1 - turn;
      continue;
    }
    const times = att.kw.windfury ? 2 : 1;
    for (let k = 0; k < times; k++) {
      if (att.hp <= 0 || !side.units.includes(att) || !other.units.length) break;
      const tgt = pickTarget(other);
      emit('attack', { from: att.uid, to: tgt.uid, side: turn });
      dealDamage(tgt, att.atk, att);
      dealDamage(att, tgt.atk, tgt);
      flushHits();
      processDeaths([turn, 1 - turn]);
    }
    if (side.units.includes(att)) side.ptr = side.units.indexOf(att) + 1;
    turn = 1 - turn;
  }

  const alive = [sides[0].units.length, sides[1].units.length];
  let winner = -1;
  if (alive[0] && !alive[1]) winner = 0;
  else if (alive[1] && !alive[0]) winner = 1;
  let damage = 0;
  if (winner >= 0) {
    damage = sides[winner].tier + sides[winner].units.reduce((s, u) => s + (def(u).tier || 1), 0);
    if (opts.cap) damage = Math.min(damage, opts.cap);
  }
  emit('end', { winner, damage });
  return { log, winner, damage, survivors: sides.map((s) => s.units) };
}
