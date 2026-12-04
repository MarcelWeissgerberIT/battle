// Fähigkeiten der Diener. Jede Funktion bekommt eine api (Taverne oder Kampf),
// den Diener selbst und m = 1 (normal) oder 2 (golden).
import { isTribe } from './core.js';

const others = (api, u) => api.friends().filter((x) => x !== u);
const othersOf = (api, u, tribe) => others(api, u).filter((x) => isTribe(x, tribe));

export const EFFECTS = {
  // ---- Stufe 1 ----
  weihrauchtraeger: {
    battlecry(api, u, m, t) { if (t) api.buff(t, m, m); },
  },
  schwarmspaeher: {
    battlecry(api, u, m) { api.summon('larve', api.indexOf(u) + 1, { golden: m === 2 }); },
  },
  blutpilger: {
    battlecry(api) { api.heroDamage(2); },
  },
  schrotthaendler: {
    onSell(api, u, m) { api.gold(m); },
  },
  wartungsdrohne: {
    deathrattle(api, u, m, pos) { api.summon('splitterdrohne', pos, { golden: m === 2 }); },
  },

  // ---- Stufe 2 ----
  kaplan: {
    battlecry(api, u, m, t) { if (t) api.give(t, 'shield'); },
  },
  fahnentraeger: {
    endTurn(api, u, m) {
      const f = api.friends();
      const i = f.indexOf(u);
      for (const n of [f[i - 1], f[i + 1]]) if (n) api.buff(n, m, m);
    },
  },
  oelpriester: {
    deathrattle(api, u, m) {
      const c = api.friends().filter((x) => isTribe(x, 'schmiede') && !x.kw.shield);
      for (const t of api.rng.sample(c, m)) api.give(t, 'shield');
    },
  },
  nestwaechterin: {
    onSummon(api, u, m, s) { if (s !== u && isTribe(s, 'brut')) api.buff(s, m, 0); },
  },
  saeurespeier: {
    deathrattle(api, u, m, pos) {
      for (let k = 0; k < 2; k++) api.summon('larve', pos + k, { golden: m === 2 });
    },
  },
  seuchenkultist: {
    battlecry(api, u, m, t) {
      if (t) api.buff(t, 2 * m, 2 * m);
      api.heroDamage(2);
    },
  },
  kriegsprediger: {
    endTurn(api, u, m) {
      const t = api.rng.pick(others(api, u));
      if (t) api.buff(t, m, m);
    },
  },

  // ---- Stufe 3 ----
  schwertheiliger: {
    onShieldLost(api, u, m) { api.buff(u, 2 * m, 2 * m); },
  },
  busspredigerin: {
    battlecry(api, u, m) { for (const x of othersOf(api, u, 'orden')) api.buff(x, m, m); },
  },
  bergungslaeufer: {
    deathrattle(api, u, m, pos) {
      for (let k = 0; k < 2; k++) api.summon('splitterdrohne', pos + k, { golden: m === 2, kw: ['shield'] });
    },
  },
  brutwuehler: {
    deathrattle(api, u, m, pos) {
      for (let k = 0; k < 2; k++) api.summon('larve', pos + k, { atk: 2 * m, hp: 2 * m });
    },
  },
  aasbestie: {
    onAllyDeath(api, u, m, dead) { if (isTribe(dead, 'brut')) api.buff(u, 2 * m, m); },
  },
  leerenschlund: {
    endTurn(api, u, m) {
      for (let k = 0; k < m; k++) {
        const t = api.devourShop();
        if (t) api.buff(u, t.atk, t.hp);
      }
    },
  },
  schmugglerin: {
    startTurn(api, u, m) { api.gold(m); },
  },

  // ---- Stufe 4 ----
  bannerherr: {
    endTurn(api, u, m) { for (const x of othersOf(api, u, 'orden')) api.buff(x, m, m); },
  },
  montagewerk: {
    onAllyDeath(api, u, m, dead) {
      if (dead !== u && isTribe(dead, 'schmiede')) api.summon('splitterdrohne', api.indexOf(u) + 1, { atk: m, hp: m });
    },
  },
  brutkokon: {
    deathrattle(api, u, m, pos) {
      for (let k = 0; k < 2; k++) api.summon('krallenbrut', pos + k, { golden: m === 2 });
    },
  },
  seelenernter: {
    battlecry(api, u, m, t) {
      if (!t || !api.friends().includes(t)) return;
      const a = t.atk;
      const h = t.hp;
      api.remove(t);
      api.buff(u, a * m, h * m);
    },
  },
  blutaltar: {
    endTurn(api, u, m) {
      api.heroDamage(1);
      for (const x of othersOf(api, u, 'verderbte')) api.buff(x, m, m);
    },
  },
  feldscher: {
    battlecry(api, u, m, t) { if (t) api.give(t, 'reborn'); },
  },
  kriegsherold: {
    soc(api, u, m) { for (const x of others(api, u)) api.buff(x, m, 0); },
  },

  // ---- Stufe 5 ----
  kardinal: {
    soc(api, u, m) {
      const c = others(api, u).filter((x) => !x.kw.shield);
      for (const t of api.rng.sample(c, 2 * m)) api.give(t, 'shield');
    },
  },
  erzkonstrukteur: {
    deathrattle(api, u, m, pos) {
      for (let k = 0; k < 2 * m; k++) api.summon(api.randomUnit('schmiede', 3), pos + k);
    },
  },
  schwarmhirn: {
    onSummon(api, u, m, s) { if (s !== u && isTribe(s, 'brut')) api.buff(s, 2 * m, 2 * m); },
  },
  seuchenfuerst: {
    soc(api, u, m) {
      const c = others(api, u).filter((x) => !x.kw.venom);
      for (const t of api.rng.sample(c, m)) api.give(t, 'venom');
    },
  },
  fleischkoloss: {
    onDamagedSurvive(api, u, m) { api.buff(u, 2 * m, 0); },
  },

  // ---- Stufe 6 ----
  heiliger: {
    soc(api, u, m) { for (const x of othersOf(api, u, 'orden')) api.buff(x, 2 * m, 2 * m); },
  },
  kolosslaeufer: {
    deathrattle(api, u, m, pos) {
      for (let k = 0; k < 3; k++) api.summon('splitterdrohne', pos + k, { atk: 2 * m, hp: 2 * m, kw: ['shield'] });
    },
  },
  schwarmmutter: {
    soc(api, u, m) {
      let pos = api.indexOf(u) + 1;
      while (api.friends().length < 8) {
        if (!api.summon('larve', pos++, { atk: 2 * m, hp: 2 * m })) break;
      }
    },
  },
  hungernde: {
    soc(api, u, m) {
      const f = api.friends();
      const i = f.indexOf(u);
      for (const n of [f[i - 1], f[i + 1]].filter(Boolean)) {
        const a = n.atk;
        const h = n.hp;
        api.remove(n);
        api.buff(u, a * m, h * m);
      }
    },
  },
  orbitalbatterie: {
    soc(api, u, m) {
      for (const t of api.rng.sample(api.enemies(), 3)) api.shoot(u, t, 3 * m);
    },
  },
};

// Wie oft Kampfrufe bzw. Vermächtnisse ausgelöst werden.
export function battlecryReps(board, self) {
  let n = 1;
  for (const x of board) if (x !== self && x.id === 'echoprediger') n += x.golden ? 2 : 1;
  return n;
}
export function deathrattleReps(board) {
  let n = 1;
  for (const x of board) if (x.id === 'gruftwaechter') n += x.golden ? 2 : 1;
  return n;
}
