// Ganze Partien nur mit KI-Spielern durchlaufen lassen: keine Abstürze, sauberes Ende.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, chooseHero, endTurnEffects, runCombats, resolveRound, startTurn } from '../src/engine/game.js';
import { aiTurn } from '../src/engine/ai.js';
import { simulateCombat } from '../src/engine/combat.js';
import { makeUnit } from '../src/engine/core.js';
import { UNITS } from '../src/engine/data.js';

function playOut(seed) {
  const G = newGame({ seed });
  chooseHero(G, G.heroOffer[0]);
  G.players[0].human = false;
  G.players[0].style = 'standard';
  let rounds = 0;
  while (!G.over && rounds < 60) {
    for (const p of G.players) if (p.alive) aiTurn(G, p);
    for (const p of G.players) if (p.alive) endTurnEffects(G, p);
    runCombats(G);
    // ohne Menschen: weiterspielen, bis nur einer übrig ist
    const alive = G.players.filter((p) => p.alive);
    const dying = alive.filter((p) => p.hp <= 0).sort((a, b) => a.hp - b.hp);
    let place = alive.length;
    for (const p of dying) { p.alive = false; p.place = place--; G.ghost = { board: p.board, tier: p.tier, heroId: p.heroId, name: p.name }; }
    if (G.players.filter((p) => p.alive).length <= 1) { G.over = true; const w = G.players.find((p) => p.alive); if (w) w.place = 1; break; }
    startTurn(G);
    rounds++;
  }
  return { G, rounds };
}

test('Partien laufen bis zum Ende', () => {
  const turns = [];
  const winners = {};
  const tiers = [];
  for (let s = 1; s <= 40; s++) {
    const { G, rounds } = playOut(s * 7919);
    assert.ok(G.over, `Seed ${s} endet nicht`);
    turns.push(rounds);
    const w = G.players.find((p) => p.place === 1);
    winners[w.heroId] = (winners[w.heroId] || 0) + 1;
    tiers.push(w.tier);
    // Pool darf nie negativ werden
    for (const [id, c] of Object.entries(G.pool)) assert.ok(c >= 0, `${id} Pool ${c}`);
    for (const p of G.players) assert.ok(p.board.length <= 8 && p.hand.length <= 10);
  }
  const avg = turns.reduce((a, b) => a + b, 0) / turns.length;
  console.log('Züge Ø', avg.toFixed(1), 'min', Math.min(...turns), 'max', Math.max(...turns));
  console.log('Siege je Held', winners);
  console.log('Stufe der Sieger Ø', (tiers.reduce((a, b) => a + b, 0) / tiers.length).toFixed(1));
});

test('Kampf mit allen Dienern stürzt nicht ab', () => {
  const c = { nextUid: 1 };
  for (let s = 1; s <= 300; s++) {
    const pick = () => Array.from({ length: 1 + (s % 7) }, (_, k) => makeUnit(c, UNITS[(s * 13 + k * 7) % UNITS.length].id, k % 5 === 0));
    const a = { board: pick(), tier: 3, heroId: 'vell' };
    const b = { board: pick().reverse(), tier: 4, heroId: 'calder' };
    const r = simulateCombat(a, b, s, { log: true });
    assert.ok([-1, 0, 1].includes(r.winner));
    assert.equal(r.log.at(-1).t, 'end');
    for (const side of r.survivors) assert.ok(side.length <= 8);
  }
});

test('Gift, Schutzfeld und Vermächtnis', () => {
  const c = { nextUid: 1 };
  const a = { board: [makeUnit(c, 'seuchentraeger')], tier: 1 };
  const b = { board: [makeUnit(c, 'reliquienwaechter')], tier: 1 };
  // Schutzfeld fängt den ersten Giftschlag
  let r = simulateCombat(a, b, 3, { log: true });
  const pops = r.log.filter((e) => e.t === 'hit').flatMap((e) => e.hits).filter((h) => h.pop);
  assert.ok(pops.length >= 1);
  // Wartungsdrohne hinterlässt eine Splitterdrohne
  const a2 = { board: [makeUnit(c, 'wartungsdrohne')], tier: 1 };
  const b2 = { board: [makeUnit(c, 'herold')], tier: 1 };
  r = simulateCombat(a2, b2, 5, { log: true });
  assert.ok(r.log.some((e) => e.t === 'summon'));
  assert.equal(r.winner, 1);
});
