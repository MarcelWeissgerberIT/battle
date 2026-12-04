// Spielansicht: 3D-Tisch mit Figuren (three.js), Handkarten und HUD als DOM, Kampf-Wiedergabe.
import * as E from '../engine/game.js';
import { aiTurn } from '../engine/ai.js';
import { BUY_COST, HERO_BY_ID, MAX_BOARD, MAX_HAND, TRIBES, UNIT_BY_ID } from '../engine/data.js';
import { unitText } from '../engine/core.js';
import {
  CARD_H, CARD_W, FIGHT, FREEZE, GOLD, HAND_Y, HERO, KEEPER, MEDAL, POWER, REROLL, ROMAN, ROW_A, ROW_B, handXs,
  insertIndex, rowXs,
} from './layout.js';
import { ICONS, art, keywordHelp, makeCard, richText, svg, ui, updateCard } from './units.js';
import { Board3D, FigureViewer, preload } from './board3d.js';
import { playMusic, sfx } from './audio.js';
import { saveGame, settings } from './settings.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEEPER_LINES = [
  'Frische Ware aus den Schmieden.',
  'Für Gold kämpft hier jeder.',
  'Die da beißen. Wirklich.',
  'Kauf, Kommandant. Die Front wartet nicht.',
  'Alles geprüft. Fast alles.',
  'Ein Dreier bringt Beute. Nur so ein Gedanke.',
];
const SELL_Y = 330; // Tisch-y: darüber wird verkauft
const BOARD_Y0 = 420; // Tisch-y-Band der eigenen Reihe
const BOARD_Y1 = 700;

function badgeList(u) {
  const d = UNIT_BY_ID[u.id];
  const b = [];
  if (u.kw.taunt) b.push('taunt');
  if (u.kw.shield) b.push('shieldk');
  if (u.kw.venom) b.push('venom');
  if (u.kw.windfury) b.push('windfury');
  if (u.kw.reborn) b.push('reborn');
  for (const t of d.tags || []) if (['deathrattle', 'trigger', 'soc', 'aura', 'battlecry'].includes(t)) b.push(t);
  if (d.kw?.includes('magnetic')) b.push('magnetic');
  return b;
}

function makeFigEl(u) {
  const d = UNIT_BY_ID[u.id];
  const el = document.createElement('div');
  el.className = `u fig tribe-${d.tribe}`;
  el.dataset.uid = u.uid;
  el.style.setProperty('--tribe', TRIBES[d.tribe].color);
  el.innerHTML = `
    <div class="f-hit"></div>
    <div class="f-tier"></div>
    <div class="gem atk"><img src="${ui('gem_atk.png')}" alt="" draggable="false"><span></span></div>
    <div class="gem hp"><img src="${ui('gem_hp.png')}" alt="" draggable="false"><span></span></div>
    <div class="f-badges"></div>
    <div class="f-price"><img src="${ui('coin.png')}" alt="" draggable="false"><span>${BUY_COST}</span></div>`;
  el._s = {};
  return el;
}

function updateFigEl(el, u, o = {}) {
  const d = UNIT_BY_ID[u.id];
  const s = el._s;
  const pop = (gem, up) => {
    gem.classList.remove('up', 'down');
    void gem.offsetWidth;
    gem.classList.add(up ? 'up' : 'down');
  };
  if (s.atk !== u.atk) {
    if (s.atk != null) pop(el.querySelector('.gem.atk'), u.atk > s.atk);
    el.querySelector('.gem.atk span').textContent = u.atk;
    s.atk = u.atk;
  }
  if (s.hp !== u.hp) {
    if (s.hp != null) pop(el.querySelector('.gem.hp'), u.hp > s.hp);
    el.querySelector('.gem.hp span').textContent = u.hp;
    s.hp = u.hp;
  }
  el.classList.toggle('hurt', !!(o.maxHp && u.hp < o.maxHp));
  el.classList.toggle('golden', !!u.golden);
  const b = badgeList(u).join(',');
  if (s.b !== b) {
    el.querySelector('.f-badges').innerHTML = b ? b.split(',').map((n) => `<i class="bd bd-${n}">${svg(n)}</i>`).join('') : '';
    s.b = b;
  }
  el.querySelector('.f-tier').textContent = ROMAN[d.tier];
}

export class GameView {
  constructor(app, G) {
    this.app = app;
    this.G = G;
    this.me = G.players[0];
    this.recs = new Map();
    this.hints = new Map();
    this.mode = 'recruit';
    this.busy = false;
    this.root = document.createElement('div');
    this.root.id = 'game';
    this.root.className = 'screen';
    this.build();
    app.stage.appendChild(this.root);
    this.board = new Board3D(this.$('.g-3d'));
    this.board.resize(app.scale);
    this.board.onFrame = () => this.sync();
    app.onResize = (s) => this.board.resize(s);
    this.fx = app.fx;
    preload(['larve', 'splitterdrohne', ...this.me.shop.map((u) => u.id), ...this.me.board.map((u) => u.id)]);
    this.enterRecruit(true);
  }

  destroy() {
    clearInterval(this.timerId);
    this.viewer?.destroy();
    this.board.destroy();
    this.app.onResize = null;
    this.root.remove();
  }

  $(s) {
    return this.root.querySelector(s);
  }

  // ---------- Aufbau ----------
  build() {
    const r = this.root;
    r.innerHTML = `
      <div class="g-bg"><img class="bg-tavern" src="./assets/board3d_tavern.jpg" alt=""><img class="bg-combat" src="./assets/board3d_combat.jpg" alt=""></div>
      <canvas class="g-3d" width="1600" height="1000"></canvas>
      <div class="g-plates"><div class="pl-lb"></div><div class="pl-head"></div><div class="pl-tray"></div></div>
      <div class="g-lb"></div>
      <div class="g-head">
        <div class="medal recruit-only" data-act="upgrade" style="left:${MEDAL[0] - 56}px;top:${MEDAL[1] - 64}px"><img src="${ui('medal.png')}" alt=""><div class="num"></div><div class="mlabel"><span>AUFWERTEN</span><b><img src="${ui('coin.png')}" alt=""><i></i></b></div></div>
        <div class="hexport keeper" style="left:${KEEPER[0] - 60.5}px;top:${KEEPER[1] - 78}px"><div class="hp-art"></div><img class="hp-frame" src="${ui('hero_frame.png')}" alt=""><div class="hp-gem hidden"><img src="${ui('gem_hp.png')}" alt=""><span></span></div><div class="hp-name">Quartiermeister</div></div>
        <div class="hexbtn recruit-only" data-act="reroll" style="left:${REROLL[0] - 49.5}px;top:${REROLL[1] - 62}px"><img src="${ui('btn_hex.png')}" alt="">${svg('reroll')}<div class="cost">1</div><div class="lbl">NEU</div></div>
        <div class="hexbtn freeze recruit-only" data-act="freeze" style="left:${FREEZE[0] - 49.5}px;top:${FREEZE[1] - 62}px"><img src="${ui('btn_hex.png')}" alt="">${svg('freeze')}<div class="lbl">EINFRIEREN</div></div>
        <div class="speech"></div>
        <div class="turnlabel"></div>
        <div class="iconbtn" data-act="menu" style="left:1516px;top:16px">${svg('gear')}</div>
      </div>
      <div class="coach"><span class="ct"></span><button class="ghostbtn" data-act="cancel">Abbrechen</button></div>
      <div class="g-hud">
        <div class="goldbox recruit-only"><img src="${ui('coin.png')}" alt=""><span class="v"></span><span class="m"></span><small>GOLD</small></div>
        <div class="hexport hero" data-act="heroinfo" style="left:${HERO[0] - 60.5}px;top:${HERO[1] - 70}px"><div class="hp-art"></div><img class="hp-frame" src="${ui('hero_frame.png')}" alt=""><div class="hp-gem"><img src="${ui('gem_hp.png')}" alt=""><span></span></div></div>
        <div class="hexbtn power recruit-only" data-act="power" style="left:${POWER[0] - 49.5}px;top:${POWER[1] - 49.5}px"><img src="${ui('btn_hex.png')}" alt=""><div class="pw-art"></div><div class="cost"></div><div class="lbl"></div></div>
        <div class="fightbtn recruit-only" data-act="fight" style="left:${FIGHT[0] - 150}px;top:${FIGHT[1] - 55}px">KAMPF<small>Zug beenden</small><span class="timer"></span></div>
        <div class="iconbtn skipbtn" data-act="skip">${svg('windfury')}<small>Weiter</small></div>
        <div class="iconbtn speedbtn" data-act="speed"><span></span><small>Tempo</small></div>
        <div class="dropzone sell"><span>Hier ablegen: verkaufen +1 Gold</span></div>
        <div class="dropzone buy"><span>In die Hand nehmen</span></div>
        <div class="dropzone place"><span>Hier aufstellen</span></div>
      </div>
      <div class="g-units"></div>
      <canvas class="g-fx" width="1600" height="1000"></canvas>
      <div class="g-float"></div>
      <div class="g-over"></div>`;
    this.units = this.$('.g-units');
    this.float = this.$('.g-float');
    this.overlayRoot = this.$('.g-over');
    this.app.attachFx(this.$('.g-fx'));
    r.addEventListener('pointerdown', (e) => this.onDown(e));
    r.addEventListener('pointermove', (e) => this.onMove(e));
    r.addEventListener('pointerup', (e) => this.onUp(e));
    r.addEventListener('pointercancel', (e) => this.onUp(e, true));
    this.$('.keeper .hp-art').style.backgroundImage = `url(${art('keeper')})`;
    const hero = HERO_BY_ID[this.me.heroId];
    this.$('.hero .hp-art').style.backgroundImage = `url(${art(hero.id)})`;
    this.$('.power .pw-art').style.backgroundImage = `url(${art(hero.id)})`;
  }

  // ---------- Taverne ----------
  enterRecruit(first = false) {
    this.mode = 'recruit';
    this.root.classList.remove('combat');
    this.board.setMood(false);
    this.fx.ambientColor = [255, 140, 60];
    this.setKeeper(null);
    playMusic('shop');
    this.busy = false;
    this.renderLeaderboard();
    this.render();
    if (!first) {
      sfx('turn');
      this.banner(`Runde ${this.G.turn}`, '', 'Taverne geöffnet');
    }
    this.say(KEEPER_LINES[(this.G.turn * 3) % KEEPER_LINES.length]);
    this.startTimer();
    if (this.me.pending) this.showDiscover();
    const t = this.me.tier;
    preload(Object.keys(UNIT_BY_ID).filter((id) => UNIT_BY_ID[id].tier <= Math.min(6, t + 1)));
  }

  setKeeper(foe) {
    const port = this.$('.keeper');
    const gem = port.querySelector('.hp-gem');
    if (!foe) {
      port.querySelector('.hp-art').style.backgroundImage = `url(${art('keeper')})`;
      port.querySelector('.hp-name').textContent = 'Quartiermeister';
      gem.classList.add('hidden');
      return;
    }
    port.querySelector('.hp-art').style.backgroundImage = `url(${art(foe.heroId || 'keeper')})`;
    port.querySelector('.hp-name').textContent = foe.name;
    gem.classList.remove('hidden');
    gem.querySelector('span').textContent = foe.hp ?? '–';
  }

  wants() {
    const me = this.me;
    const out = [];
    const sx = rowXs(me.shop.length);
    me.shop.forEach((u, i) => out.push({ u, zone: 'shop', kind: 'fig', x: sx[i], y: ROW_A }));
    const bx = rowXs(me.board.length);
    me.board.forEach((u, i) => out.push({ u, zone: 'board', kind: 'fig', x: bx[i], y: ROW_B }));
    const hx = handXs(me.hand.length);
    me.hand.forEach((u, i) => out.push({ u, zone: 'hand', kind: 'card', x: hx[i], y: HAND_Y }));
    return out;
  }

  render() {
    this.reconcile(this.wants());
    this.renderHud();
    this.processFlashes();
  }

  reconcile(list) {
    const seen = new Set();
    for (const w of list) {
      const uid = w.u.uid;
      let rec = this.recs.get(uid);
      if (rec && rec.kind !== w.kind) {
        // Karte -> Figur (aufstellen) oder Figur -> Karte (kaufen)
        const from = rec.kind === 'fig' ? this.board.screen(uid) : { x: rec.x, y: rec.y };
        this.dropRec(rec, rec.kind === 'fig' ? 'up' : 'none');
        rec = null;
        if (w.kind === 'card') {
          rec = this.createCard(w);
          this.placeCard(rec, from?.x ?? w.x, from?.y ?? w.y, true);
        } else {
          rec = this.createFig(w, { drop: true });
        }
        this.recs.set(uid, rec);
      }
      if (!rec) {
        rec = w.kind === 'card' ? this.createCard(w) : this.createFig(w, { drop: w.zone === 'board', holo: w.zone === 'shop', rise: w.zone === 'shop' });
        if (w.kind === 'card') this.placeCard(rec, w.x, w.y + 60, true);
        this.recs.set(uid, rec);
      }
      rec.u = w.u;
      rec.zone = w.zone;
      if (rec.kind === 'card') {
        updateCard(rec.el, w.u);
        this.placeCard(rec, w.x, w.y);
        rec.el.classList.toggle('can-play', this.mode === 'recruit' && (w.u.kind === 'spell' || this.me.board.length < MAX_BOARD));
      } else {
        rec.x = w.x;
        rec.y = w.y;
        if (!rec.dragging) this.board.setTarget(uid, w.x, w.y, 0);
        this.board.update(uid, w.u);
        this.board.setHologram(uid, w.zone === 'shop');
        updateFigEl(rec.el, w.u, { maxHp: w.maxHp });
        rec.el.classList.toggle('shop', w.zone === 'shop');
        rec.el.classList.toggle('foe', w.zone === 'foe');
        const can = w.zone === 'shop' && this.me.gold >= BUY_COST && this.me.hand.length < MAX_HAND;
        rec.el.classList.toggle('can-buy', this.mode === 'recruit' && can);
        rec.el.classList.toggle('cant', w.zone === 'shop' && !can);
        rec.el.classList.toggle('frozen', w.zone === 'shop' && this.me.frozen);
      }
      seen.add(uid);
    }
    for (const [uid, rec] of [...this.recs]) {
      if (seen.has(uid)) continue;
      this.recs.delete(uid);
      this.dropRec(rec, this.hints.get(uid));
      this.hints.delete(uid);
    }
  }

  createFig(w, opts = {}) {
    const el = makeFigEl(w.u);
    this.units.appendChild(el);
    this.board.add(w.u.uid, w.u, w.x, w.y, { drop: opts.drop, holo: opts.holo });
    if (opts.rise) this.board.pop(w.u.uid);
    return { kind: 'fig', el, u: w.u, zone: w.zone, x: w.x, y: w.y };
  }

  createCard(w) {
    const el = makeCard(w.u);
    this.units.appendChild(el);
    return { kind: 'card', el, u: w.u, zone: w.zone, x: null, y: null };
  }

  placeCard(rec, x, y, instant = false, extra = '') {
    if (instant) rec.el.style.transition = 'none';
    rec.el.style.transform = `translate(${x - CARD_W / 2}px, ${y - CARD_H / 2}px)${extra}`;
    if (instant) {
      void rec.el.offsetWidth;
      rec.el.style.transition = '';
    }
    rec.x = x;
    rec.y = y;
  }

  dropRec(rec, hint) {
    if (rec.kind === 'card') {
      rec.el.style.opacity = '0';
      setTimeout(() => rec.el.remove(), 300);
      return;
    }
    const s = this.board.screen(rec.u.uid);
    rec.el.remove();
    if (hint === 'sell') {
      if (s) this.fx.coins(s.x, s.y - 30, GOLD[0], GOLD[1], 6);
      this.board.remove(rec.u.uid, 'sink');
    } else if (hint === 'roll') {
      this.board.remove(rec.u.uid, 'up');
    } else if (hint === 'merge' || hint === 'eaten') {
      if (s) this.fx.burst(s.x, s.y - 40, [120, 230, 255], 22, 220);
      this.board.remove(rec.u.uid, 'fade');
    } else if (hint === 'none') {
      this.board.remove(rec.u.uid, 'fade');
    } else {
      this.board.remove(rec.u.uid, hint === 'up' ? 'up' : 'fade');
    }
  }

  // Overlays der Figuren dem 3D-Bild nachführen (jeden Frame)
  sync() {
    const map = this.mode === 'combat' && this.cRecs ? this.cRecs : this.recs;
    for (const rec of map.values()) {
      if (rec.kind !== 'fig') continue;
      const s = this.board.screen(rec.u.uid);
      if (!s) continue;
      const h = Math.max(60, s.y - s.top);
      const sc = Math.max(0.86, Math.min(1.04, 0.86 + ((s.y - 340) / 200) * 0.16));
      const key = `${s.x | 0},${s.y | 0},${h | 0}`;
      if (rec.key === key) continue;
      rec.key = key;
      rec.el.style.transform = `translate(${s.x}px, ${s.y}px) scale(${sc})`;
      rec.el.style.setProperty('--h', `${h / sc}px`);
    }
  }

  renderHud() {
    const me = this.me;
    const $ = (s) => this.$(s);
    $('.goldbox .v').textContent = me.gold;
    $('.goldbox .m').textContent = `/${me.maxGold}`;
    $('.medal .num').textContent = ROMAN[me.tier];
    $('.medal .mlabel i').textContent = me.upCost;
    $('.medal').classList.toggle('max', me.tier >= 6);
    $('.medal').classList.toggle('can', me.tier < 6 && me.gold >= me.upCost);
    $('[data-act=reroll]').classList.toggle('off', me.gold < 1);
    $('[data-act=reroll]').classList.toggle('can', me.gold >= 1);
    $('[data-act=freeze]').classList.toggle('on', me.frozen);
    $('[data-act=freeze] .lbl').textContent = me.frozen ? 'EINGEFROREN' : 'EINFRIEREN';
    $('.hero .hp-gem span').textContent = me.hp;
    $('.turnlabel').textContent = `RUNDE ${this.G.turn}`;
    const pw = E.powerInfo(me);
    const pbtn = $('.power');
    pbtn.querySelector('.cost').textContent = pw.passive ? '' : pw.cost;
    pbtn.querySelector('.cost').classList.toggle('hidden', !!pw.passive);
    pbtn.querySelector('.lbl').textContent = pw.passive ? `${pw.name} · PASSIV` : pw.name.toUpperCase();
    pbtn.classList.toggle('passive', !!pw.passive);
    pbtn.classList.toggle('ready', !pw.passive && E.canUsePower(this.G, me));
    pbtn.classList.toggle('off', !pw.passive && !E.canUsePower(this.G, me));
    this.updateCoach();
  }

  updateCoach() {
    const c = this.$('.coach');
    const t = c.querySelector('.ct');
    const me = this.me;
    let text = '';
    let cls = '';
    if (this.mode === 'combat') {
      text = 'Der Kampf läuft automatisch.';
    } else if (this.targeting) {
      text = this.targeting.text;
      cls = 'target';
    } else if (settings.tips !== false) {
      const playable = me.hand.some((c2) => c2.kind === 'spell' || me.board.length < MAX_BOARD);
      if (me.pending) text = 'Wähle einen Diener aus der Auswahl.';
      else if (playable && me.hand.length) text = 'Ziehe eine Karte aus deiner Hand nach oben auf deine Reihe: dort wird die Figur aufgestellt.';
      else if (me.gold >= BUY_COST && me.shop.length && me.hand.length < MAX_HAND && me.board.length + me.hand.length < MAX_BOARD + 2) text = 'Ziehe eine Figur aus der Taverne nach unten, um sie für 3 Gold zu kaufen. Antippen zeigt Details.';
      else if (me.tier < 6 && me.gold >= me.upCost) text = `Du kannst die Taverne für ${me.upCost} Gold aufwerten: stärkere Figuren, mehr Auswahl.`;
      else if (me.gold >= 1) text = 'Für 1 Gold holt „Neu“ ein frisches Angebot. Oder drücke KAMPF.';
      else text = 'Kein Gold mehr. Stelle deine Figuren um oder drücke KAMPF.';
    }
    t.textContent = text;
    c.className = `coach ${cls} ${text ? 'on' : ''}`;
  }

  renderLeaderboard() {
    const lb = this.$('.g-lb');
    const ps = [...this.G.players].sort((a, b) => (b.alive - a.alive) || (a.alive ? b.hp - a.hp : a.place - b.place));
    if (!lb.children.length) {
      lb.innerHTML = this.G.players.map((p) => `<div class="lbe ${p.human ? 'me' : ''}" data-act="peek" data-p="${p.idx}"><div class="mini"><div class="a" style="background-image:url(${art(p.heroId)})"></div></div><div class="hpv"></div><div class="tierv"></div><div class="nm"></div><div class="res"></div></div>`).join('');
    }
    ps.forEach((p, rank) => {
      const e = lb.querySelector(`[data-p="${p.idx}"]`);
      e.style.transform = `translateY(${rank * 120}px)`;
      e.classList.toggle('dead', !p.alive);
      e.querySelector('.hpv').textContent = p.alive ? p.hp : `${p.place}.`;
      e.querySelector('.tierv').textContent = p.alive ? `St. ${ROMAN[p.tier]}` : 'raus';
      e.querySelector('.nm').textContent = p.human ? 'Du' : p.name;
      e.querySelector('.res').className = `res ${p.lastResult || ''}`;
    });
  }

  processFlashes() {
    const list = this.G.flashes || [];
    this.G.flashes = [];
    for (const f of list) {
      if (f.uid === 'hero') {
        this.flashEl(this.$('.hero'), 'hit');
        continue;
      }
      if (f.uid === 'gold') {
        this.flashEl(this.$('.goldbox'), 'pop');
        continue;
      }
      if (f.uid === 'shop') continue;
      const rec = this.recs.get(f.uid);
      if (!rec) continue;
      if (f.kind === 'golden') {
        sfx('triple');
        const p = rec.kind === 'card' ? { x: rec.x, y: rec.y } : this.board.screen(f.uid);
        if (p) {
          this.fx.burst(p.x, p.y - 40, [255, 210, 110], 60, 420, 4, 1.1);
          this.fx.ring(p.x, p.y - 40, [255, 210, 110], 30, 220, 0.8, 10);
        }
        this.toast('Dreier! Goldene Figur', true);
      } else if (rec.kind === 'fig') {
        this.board.pulse(f.uid, f.kind === 'buff' ? 0xffd27a : 0x7fe0ff);
        const p = this.board.screen(f.uid);
        if (p && f.kind === 'buff') this.fx.burst(p.x, p.y - 50, [255, 220, 120], 12, 160, 2.5, 0.6);
      } else {
        this.flashEl(rec.el, 'flash');
      }
    }
  }

  flashEl(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 650);
  }

  after(res, good) {
    if (!res.ok) {
      sfx('error');
      this.toast(res.err);
      this.render();
      return false;
    }
    if (good) sfx(good);
    saveGame(this.G);
    this.render();
    if (this.me.pending) this.showDiscover();
    return true;
  }

  // ---------- Aktionen ----------
  act(name, el) {
    const G = this.G;
    const me = this.me;
    if (name === 'menu') return this.app.openSettings(true);
    if (name === 'peek') return this.peek(Number(el.dataset.p));
    if (name === 'skip') {
      this.skip = true;
      return;
    }
    if (name === 'speed') {
      settings.speed = settings.speed >= 3 ? 1 : settings.speed + 1;
      el.querySelector('span').textContent = `${settings.speed}×`;
      return;
    }
    if (name === 'cancel') return this.cancelTargeting();
    if (name === 'heroinfo') return this.heroInfo();
    if (this.mode !== 'recruit' || this.busy) return;
    sfx('tap');
    if (name === 'upgrade') {
      const r = E.upgrade(G, me);
      if (this.after(r, 'upgrade')) {
        this.fx.ring(MEDAL[0], MEDAL[1] - 8, [80, 220, 255], 20, 160, 0.7, 8);
        this.fx.burst(MEDAL[0], MEDAL[1] - 8, [120, 230, 255], 30, 300);
        this.toast(`Taverne auf Stufe ${ROMAN[r.tier]}`, true);
      }
    } else if (name === 'reroll') {
      for (const u of me.shop) this.hints.set(u.uid, 'roll');
      this.after(E.reroll(G, me), 'reroll');
    } else if (name === 'freeze') {
      if (this.after(E.toggleFreeze(G, me), 'freeze')) this.toast(me.frozen ? 'Angebot bleibt bis zur nächsten Runde' : 'Angebot wird wieder erneuert', true);
    } else if (name === 'power') {
      this.usePower();
    } else if (name === 'fight') {
      this.fight();
    }
  }

  usePower() {
    const G = this.G;
    const me = this.me;
    const pw = E.powerInfo(me);
    if (pw.passive) return this.heroInfo();
    if (!E.canUsePower(G, me)) {
      sfx('error');
      this.toast(me.powerUsed ? 'Heldenfähigkeit schon in diesem Zug benutzt.' : `Zu wenig Gold: ${pw.name} kostet ${pw.cost}.`);
      return;
    }
    if (pw.target) {
      this.startTargeting(me.board.map((u) => u.uid), `${pw.name}: tippe auf eine deiner Figuren.`, (uid) => {
        this.after(E.usePower(G, me, uid), 'buff');
      });
      return;
    }
    if (me.heroId === 'rusk') for (const u of me.shop) this.hints.set(u.uid, 'roll');
    this.after(E.usePower(G, me), me.heroId === 'rusk' ? 'reroll' : 'summon');
  }

  buyAndPlace(idx, pos) {
    const me = this.me;
    const u = me.shop[idx];
    const r = E.buy(this.G, me, idx);
    if (!r.ok) return this.after(r);
    const hi = me.hand.findIndex((c) => c.uid === u.uid);
    const d = UNIT_BY_ID[u.id];
    if (pos == null || hi < 0 || me.board.length >= MAX_BOARD || (d.target && E.validTargets(me, u).length)) {
      this.after(r, 'buy');
      if (pos != null && hi >= 0) this.playCard(hi, pos);
      return;
    }
    sfx('buy');
    this.board.setHologram(u.uid, false);
    if (this.after(E.play(this.G, me, hi, pos), 'play')) this.landFx(u.uid);
  }

  sellUid(uid) {
    const i = this.me.board.findIndex((u) => u.uid === uid);
    if (i < 0) return;
    this.hints.set(uid, 'sell');
    this.after(E.sell(this.G, this.me, i), 'sell');
  }

  playCard(handIdx, pos, hostUid = null) {
    const me = this.me;
    const card = me.hand[handIdx];
    if (!card) return;
    if (card.kind === 'spell') {
      this.after(E.play(this.G, me, handIdx, 0), 'summon');
      return;
    }
    if (hostUid != null) {
      this.hints.set(card.uid, 'merge');
      if (this.after(E.play(this.G, me, handIdx, 0, hostUid), 'buff')) this.toast(`${UNIT_BY_ID[card.id].name} eingebaut`, true);
      return;
    }
    if (me.board.length >= MAX_BOARD) {
      sfx('error');
      this.toast('Deine Reihe ist voll (8 Figuren). Verkaufe erst eine.');
      return;
    }
    const valid = E.validTargets(me, card);
    const d = UNIT_BY_ID[card.id];
    if (d.target && valid.length) {
      this.startTargeting(valid.map((u) => u.uid), `${d.name}: tippe auf die Figur, die den Kampfruf bekommt.`, (uid) => {
        const hi = me.hand.findIndex((c) => c.uid === card.uid);
        if (d.id === 'seelenernter') this.hints.set(uid, 'eaten');
        if (this.after(E.play(this.G, me, hi, pos, uid), 'play')) this.landFx(card.uid);
      });
      return;
    }
    if (this.after(E.play(this.G, me, handIdx, pos), 'play')) this.landFx(card.uid);
  }

  landFx(uid) {
    setTimeout(() => {
      const p = this.board.screen(uid);
      if (!p) return;
      this.fx.ring(p.x, p.y, [255, 150, 60], 40, 150, 0.5, 7);
      this.fx.burst(p.x, p.y, [255, 170, 80], 22, 240, 2.5, 0.6);
      this.fx.shake(4, 0.15);
    }, 430);
  }

  startTargeting(uids, text, onPick) {
    this.targeting = { valid: new Set(uids), onPick, text };
    for (const uid of uids) this.recs.get(uid)?.el.classList.add('targetable');
    for (const uid of uids) this.board.pulse(uid, 0x7dff7a, 0.8, 600);
    this.updateCoach();
  }

  cancelTargeting() {
    if (!this.targeting) return;
    for (const uid of this.targeting.valid) this.recs.get(uid)?.el.classList.remove('targetable');
    this.targeting = null;
    this.updateCoach();
  }

  // ---------- Zeiger: Ziehen, Ablegen, Antippen ----------
  onDown(e) {
    if (this.overlay || this.app.overlayOpen) return;
    const actEl = e.target.closest('[data-act]');
    if (actEl && actEl.closest('#game') === this.root) {
      e.preventDefault();
      this.act(actEl.dataset.act, actEl);
      return;
    }
    const uel = e.target.closest('.u');
    if (this.targeting) {
      const uid = uel ? Number(uel.dataset.uid) : null;
      if (uid != null && this.targeting.valid.has(uid)) {
        const t = this.targeting;
        this.cancelTargeting();
        sfx('tap');
        t.onPick(uid);
      }
      return;
    }
    if (!uel) return;
    const uid = Number(uel.dataset.uid);
    const rec = this.mode === 'combat' ? this.cRecs?.get(uid) : this.recs.get(uid);
    if (!rec) return;
    const p = this.app.toStage(e);
    this.press = { uid, rec, x0: p.x, y0: p.y, dragging: false };
    try {
      this.root.setPointerCapture(e.pointerId);
    } catch {
      /* egal */
    }
  }

  onMove(e) {
    const pr = this.press;
    if (!pr) return;
    const p = this.app.toStage(e);
    if (!pr.dragging) {
      if (this.mode !== 'recruit' || this.busy) return;
      if (Math.hypot(p.x - pr.x0, p.y - pr.y0) < 12) return;
      pr.dragging = true;
      pr.rec.dragging = true;
      pr.rec.el.classList.add('dragging');
      sfx('tap');
      if (pr.rec.zone === 'board') this.$('.dropzone.sell').classList.add('on');
      if (pr.rec.zone === 'shop') this.$('.dropzone.buy').classList.add('on');
    }
    const tp = this.board.pick(p.x, p.y) || { x: 888, y: 400 };
    pr.tp = tp;
    if (pr.rec.kind === 'fig') {
      this.board.setTarget(pr.uid, tp.x, tp.y, 0.8);
    } else {
      pr.rec.el.style.transition = 'none';
      pr.rec.el.style.transform = `translate(${p.x - CARD_W / 2}px, ${p.y - CARD_H / 2}px) scale(1.05) rotate(-3deg)`;
    }
    this.preview(tp, pr);
  }

  // Vorschau beim Ziehen: Reihe macht Platz, Geisterfigur zeigt den Platz
  preview(tp, pr) {
    const me = this.me;
    const rec = pr.rec;
    const inBand = tp.y > BOARD_Y0 && tp.y < BOARD_Y1;
    const adding = rec.zone !== 'board';
    const others = me.board.filter((u) => u.uid !== rec.u.uid);
    const canAdd = rec.zone === 'board' || (others.length < MAX_BOARD && (rec.zone === 'hand' ? rec.u.kind !== 'spell' : me.gold >= BUY_COST));
    let idx = null;
    if (inBand && canAdd) {
      idx = insertIndex(tp.x, others.length);
      const xs = rowXs(others.length + 1);
      others.forEach((u, i) => this.board.setTarget(u.uid, xs[i < idx ? i : i + 1], ROW_B));
      if (rec.kind === 'card') {
        if (!this.ghost || this.ghost.id !== rec.u.id) {
          if (this.ghost) this.board.remove(this.ghost.uid, 'fade');
          this.ghost = { uid: -999 - rec.u.uid, id: rec.u.id };
          this.board.add(this.ghost.uid, rec.u, xs[idx], ROW_B, { holo: true });
        } else this.board.setTarget(this.ghost.uid, xs[idx], ROW_B);
        rec.el.classList.add('ghosted');
      }
    } else {
      const xs = rowXs(others.length);
      others.forEach((u, i) => this.board.setTarget(u.uid, xs[i], ROW_B));
      this.clearGhost();
      rec.el.classList.remove('ghosted');
    }
    pr.idx = idx;
    if (idx != null) {
      const xs = rowXs(others.length + 1);
      this.board.hotSlot('b', Math.round((xs[idx] - 293) / 170));
    } else this.board.hotSlot(null);
    this.$('.dropzone.place').classList.toggle('on', idx != null && adding);
    this.$('.dropzone.sell').classList.toggle('hot', rec.zone === 'board' && tp.y < SELL_Y);
  }

  clearGhost() {
    if (this.ghost) {
      this.board.remove(this.ghost.uid, 'fade');
      this.ghost = null;
    }
  }

  onUp(e, cancelled = false) {
    const pr = this.press;
    this.press = null;
    if (!pr) return;
    for (const z of this.root.querySelectorAll('.dropzone')) z.classList.remove('on', 'hot');
    this.board.hotSlot(null);
    this.clearGhost();
    pr.rec.el.classList.remove('ghosted');
    if (!pr.dragging) {
      if (!cancelled) this.openDetail(pr.rec);
      return;
    }
    pr.rec.dragging = false;
    pr.rec.el.classList.remove('dragging');
    const me = this.me;
    const rec = pr.rec;
    const tp = pr.tp || { x: 0, y: 0 };
    const p = this.app.toStage(e);
    if (cancelled) return this.render();
    if (rec.zone === 'shop') {
      const idx = me.shop.findIndex((u) => u.uid === pr.uid);
      if (p.y > 790) this.buyAndPlace(idx, null);
      else if (pr.idx != null) this.buyAndPlace(idx, pr.idx);
      else this.render();
    } else if (rec.zone === 'board') {
      const from = me.board.findIndex((u) => u.uid === pr.uid);
      if (tp.y < SELL_Y) this.sellUid(pr.uid);
      else if (pr.idx != null) this.after(E.move(this.G, me, from, pr.idx), 'play');
      else this.render();
    } else if (rec.zone === 'hand') {
      const hi = me.hand.findIndex((u) => u.uid === pr.uid);
      const card = me.hand[hi];
      if (card?.kind === 'spell' && p.y < 760) return this.playCard(hi, 0);
      const hosts = card && card.kind !== 'spell' ? E.magnetTargets(me, card) : [];
      const host = hosts.find((h) => {
        const s = this.board.screen(h.uid);
        return s && Math.abs(s.x - p.x) < 70 && p.y > s.top - 20 && p.y < s.y + 30;
      });
      if (host) return this.playCard(hi, 0, host.uid);
      if (pr.idx != null) {
        // Karte verschwindet am Ablageort, die Figur fällt dort auf den Sockel
        rec.el.style.transition = 'opacity .2s, transform .2s';
        rec.el.style.opacity = '0';
        this.playCard(hi, pr.idx);
        if (!me.hand.some((c) => c.uid === pr.uid)) return;
        rec.el.style.opacity = '';
      }
      this.render();
    }
  }

  // ---------- Overlays ----------
  openOverlay(cls, html) {
    this.closeOverlay();
    const o = document.createElement('div');
    o.className = `overlay ${cls}`;
    o.innerHTML = html;
    this.overlayRoot.appendChild(o);
    this.overlay = o;
    o.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const a = e.target.closest('[data-o]');
      if (a) {
        e.preventDefault();
        if (a.disabled) return;
        sfx('tap');
        this.overlayAct(a.dataset.o, a);
      } else if (e.target === o || e.target.classList.contains('d-bg')) {
        if (!o.classList.contains('discover')) this.closeOverlay();
      }
    });
    return o;
  }

  closeOverlay() {
    this.viewer?.destroy();
    this.viewer = null;
    this.overlay?.remove();
    this.overlay = null;
  }

  openDetail(rec) {
    const u = rec.u;
    if (!u) return;
    if (u.kind === 'spell') {
      const o = this.openOverlay('detail2', `<div class="d-bg"></div>
        <div class="d-card"></div>
        <div class="d-panel"><div class="d-chips"><span class="chip">Belohnung</span></div><h2>Kriegsbeute</h2>
        <div class="d-text">Ausspielen: Du wählst eine von drei Figuren der Stufe ${ROMAN[u.tier]}.</div>
        <div class="d-acts"><button class="dbtn play" data-o="play">${svg('hand')}Ausspielen</button></div></div>
        <button class="iconbtn close" data-o="close">${svg('close')}</button>`);
      o.querySelector('.d-card').appendChild(makeCard(u));
      this.detailRec = rec;
      return;
    }
    const d = UNIT_BY_ID[u.id];
    const tribe = TRIBES[d.tribe];
    const kws = keywordHelp(u).map((k) => `<div class="kw"><b>${k.name}</b><span>${k.text}</span></div>`).join('');
    const me = this.me;
    let acts = '';
    let why = '';
    if (this.mode === 'recruit' && !this.busy) {
      if (rec.zone === 'shop') {
        const noGold = me.gold < BUY_COST;
        const full = me.hand.length >= MAX_HAND;
        acts = `<button class="dbtn buy" data-o="buy" ${noGold || full ? 'disabled' : ''}><img src="${ui('coin.png')}" alt="">Kaufen · 3 Gold</button>`;
        if (!noGold && !full && me.board.length < MAX_BOARD) acts += `<button class="dbtn play" data-o="buyplace">${svg('hand')}Kaufen und aufstellen</button>`;
        if (noGold) why = `Zu wenig Gold: du hast ${me.gold}, eine Figur kostet 3.`;
        else if (full) why = 'Deine Hand ist voll (10 Karten).';
      }
      if (rec.zone === 'board') acts = `<button class="dbtn sell" data-o="sell"><img src="${ui('coin.png')}" alt="">Verkaufen · +1 Gold</button>`;
      if (rec.zone === 'hand') {
        const full = me.board.length >= MAX_BOARD;
        acts = `<button class="dbtn play" data-o="play" ${full ? 'disabled' : ''}>${svg('hand')}Aufstellen</button>`;
        if (E.magnetTargets(me, u).length) acts += `<button class="dbtn magnet" data-o="magnet">${svg('magnetic')}Einbauen</button>`;
        if (full) why = 'Deine Reihe ist voll (8 Figuren). Verkaufe erst eine.';
      }
    }
    const o = this.openOverlay('detail2', `
      <div class="d-bg" style="--tc:${tribe.color}"></div>
      <div class="d-stage" style="--tc:${tribe.color}"><div class="d-rays"></div><div class="d-plinth"></div><canvas class="d-fig"></canvas><div class="d-hint">Zum Drehen wischen</div></div>
      <div class="d-panel" style="--tc:${tribe.color}">
        <div class="d-chips"><span class="chip tribe">${tribe.name}</span><span class="chip">Stufe ${ROMAN[d.tier]}</span>${u.golden ? '<span class="chip gold">Golden</span>' : ''}${d.token ? '<span class="chip">Spielmarke</span>' : ''}</div>
        <h2>${d.name}</h2>
        <div class="d-stats"><div class="st atk"><img src="${ui('gem_atk.png')}" alt=""><b>${u.atk}</b><small>Angriff</small></div><div class="st hp"><img src="${ui('gem_hp.png')}" alt=""><b>${u.hp}</b><small>Leben</small></div></div>
        <div class="d-text">${richText(unitText(d, u.golden), u) || '<i>Keine besondere Fähigkeit.</i>'}</div>
        <div class="d-kws">${kws}</div>
        <div class="d-acts">${acts}</div>
        <div class="d-why">${why}</div>
      </div>
      <button class="iconbtn close" data-o="close">${svg('close')}</button>`);
    this.detailRec = rec;
    const cv = o.querySelector('.d-fig');
    requestAnimationFrame(() => {
      if (this.overlay === o) this.viewer = new FigureViewer(cv, u, this.app.scale);
    });
  }

  overlayAct(a, el) {
    const rec = this.detailRec;
    const me = this.me;
    if (a === 'close') return this.closeOverlay();
    if (a === 'pick') {
      const r = E.discover(this.G, me, Number(el.dataset.i));
      this.closeOverlay();
      this.after(r, 'summon');
      return;
    }
    if (a === 'usepower') {
      this.closeOverlay();
      return this.usePower();
    }
    this.closeOverlay();
    if (!rec) return;
    const uid = rec.u.uid;
    if (a === 'buy') this.buyAndPlace(me.shop.findIndex((u) => u.uid === uid), null);
    if (a === 'buyplace') this.buyAndPlace(me.shop.findIndex((u) => u.uid === uid), me.board.length);
    if (a === 'sell') this.sellUid(uid);
    if (a === 'play') this.playCard(me.hand.findIndex((u) => u.uid === uid), me.board.length);
    if (a === 'magnet') {
      const hosts = E.magnetTargets(me, rec.u).map((u) => u.uid);
      this.startTargeting(hosts, 'Tippe auf die Schmiede-Figur, in die das Modul eingebaut wird.', (host) => {
        this.playCard(me.hand.findIndex((u) => u.uid === uid), 0, host);
      });
    }
  }

  showDiscover() {
    const p = this.me.pending;
    if (!p) return;
    const o = this.openOverlay('discover', `<div class="d-bg"></div><h1>${p.source}</h1><div class="sub">Wähle eine Figur. Sie kommt auf deine Hand.</div><div class="opts"></div>`);
    const box = o.querySelector('.opts');
    p.options.forEach((id, i) => {
      const d = UNIT_BY_ID[id];
      const tribe = TRIBES[d.tribe];
      const wrap = document.createElement('div');
      wrap.className = 'opt';
      wrap.dataset.o = 'pick';
      wrap.dataset.i = i;
      wrap.style.setProperty('--tc', tribe.color);
      wrap.style.animationDelay = `${i * 0.12}s`;
      wrap.innerHTML = `<div class="o-art" style="background-image:url(${art(id)})"></div>
        <div class="o-body"><div class="o-name">${d.name}</div><div class="o-meta">${tribe.name} · Stufe ${ROMAN[d.tier]}</div>
        <div class="o-stats"><span class="a">${d.atk}</span><span class="h">${d.hp}</span></div>
        <div class="o-text">${richText(unitText(d, false), { id, kw: {} }) || 'Keine besondere Fähigkeit.'}</div></div>`;
      box.appendChild(wrap);
    });
  }

  heroInfo() {
    const me = this.me;
    const h = HERO_BY_ID[me.heroId];
    const pw = h.power;
    const can = !pw.passive && this.mode === 'recruit' && E.canUsePower(this.G, me);
    this.openOverlay('detail2 heroinfo', `
      <div class="d-bg"></div>
      <div class="d-hero"><div class="hexport big"><div class="hp-art" style="background-image:url(${art(h.id)})"></div><img class="hp-frame" src="${ui('hero_frame.png')}" alt=""></div></div>
      <div class="d-panel">
        <div class="d-chips"><span class="chip">Dein Held</span><span class="chip">${me.hp} Leben</span></div>
        <h2>${h.name}</h2>
        <div class="d-text"><b>${pw.name}</b>${pw.passive ? ' (passiv)' : ` · ${pw.cost} Gold, einmal pro Zug`}<br>${pw.text.replace('Passiv. ', '')}</div>
        <div class="d-acts">${pw.passive ? '' : `<button class="dbtn play" data-o="usepower" ${can ? '' : 'disabled'}>${svg('trigger')}Einsetzen</button>`}</div>
        <div class="d-why">${!pw.passive && !can && this.mode === 'recruit' ? (me.powerUsed ? 'In diesem Zug schon benutzt.' : 'Gerade nicht möglich (Gold oder Platz fehlt).') : ''}</div>
      </div>
      <button class="iconbtn close" data-o="close">${svg('close')}</button>`);
  }

  peek(idx) {
    const p = this.G.players[idx];
    const h = HERO_BY_ID[p.heroId];
    const board = p.human ? p.board : p.seenBoard || [];
    const o = this.openOverlay('detail2 peek', `<div class="d-bg"></div>
      <div class="d-panel wide"><div class="d-chips"><span class="chip">${p.alive ? `${p.hp} Leben` : `Platz ${p.place}`}</span><span class="chip">Stufe ${ROMAN[p.tier]}</span></div>
      <h2>${p.human ? 'Du' : p.name} · ${h.name}</h2>
      <div class="d-text"><b>${h.power.name}:</b> ${h.power.text}</div>
      <h3>${p.human ? 'Deine Reihe' : 'Zuletzt gesehene Kriegsbande'}</h3>
      <div class="peekrow"></div></div>
      <button class="iconbtn close" data-o="close">${svg('close')}</button>`);
    const row = o.querySelector('.peekrow');
    if (!board.length) row.innerHTML = '<div class="empty">Noch keine Figuren gesehen.</div>';
    for (const u of board) {
      const d = UNIT_BY_ID[u.id];
      row.insertAdjacentHTML('beforeend', `<div class="pk" style="--tc:${TRIBES[d.tribe].color}"><div class="pa" style="background-image:url(${art(u.id)})"></div><div class="pn">${d.name}</div><div class="ps"><span class="a">${u.atk}</span><span class="h">${u.hp}</span></div></div>`);
    }
  }

  // ---------- Hinweise ----------
  toast(text, good = false) {
    const t = document.createElement('div');
    t.className = `toast ${good ? 'good' : ''}`;
    t.textContent = text;
    this.root.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  banner(text, cls = '', sub = '', port = null) {
    const b = document.createElement('div');
    b.className = `banner ${cls}`;
    b.innerHTML = `${port ? `<div class="bport" style="background-image:url(${art(port)})"></div>` : ''}<div>${text}${sub ? `<br><small>${sub}</small>` : ''}</div>`;
    this.root.appendChild(b);
    setTimeout(() => b.remove(), 1900);
    return b;
  }

  say(text) {
    const s = this.$('.speech');
    s.textContent = text;
    s.classList.add('on');
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => s.classList.remove('on'), 3400);
  }

  startTimer() {
    clearInterval(this.timerId);
    const t = this.$('.fightbtn .timer');
    t.textContent = '';
    this.$('.fightbtn').classList.remove('urgent');
    if (!settings.timer) return;
    let left = Math.min(90, 45 + this.G.turn * 5);
    t.textContent = `${left} s`;
    this.timerId = setInterval(() => {
      if (this.overlay || this.app.overlayOpen || this.mode !== 'recruit') return;
      left--;
      t.textContent = `${left} s`;
      this.$('.fightbtn').classList.toggle('urgent', left <= 10);
      if (left <= 0) {
        clearInterval(this.timerId);
        this.closeOverlay();
        this.cancelTargeting();
        this.fight();
      }
    }, 1000);
  }

  // ---------- Kampf ----------
  async fight() {
    if (this.busy || this.mode !== 'recruit') return;
    const G = this.G;
    const me = this.me;
    if (me.pending) return this.showDiscover();
    this.busy = true;
    clearInterval(this.timerId);
    this.cancelTargeting();
    sfx('tap');
    E.endTurnEffects(G, me);
    this.render();
    await sleep(500);
    for (const p of G.players) if (p.alive && !p.human) { aiTurn(G, p); E.endTurnEffects(G, p); }
    const before = Object.fromEntries(G.players.map((p) => [p.idx, p.hp]));
    const combat = E.runCombats(G);
    await this.playCombat(combat, before);
    const res = E.resolveRound(G);
    this.renderLeaderboard();
    if (res.dying.length) {
      for (const p of res.dying) if (!p.human) this.toast(`${p.name} ist ausgeschieden (${p.place}.)`);
      await sleep(900);
    }
    if (res.over) {
      this.app.gameOver(G);
      return;
    }
    E.startTurn(G);
    saveGame(G);
    this.enterRecruit();
  }

  async wait(ms) {
    if (this.skip) return;
    await sleep(ms / settings.speed);
  }

  async playCombat(c, hpBefore) {
    this.mode = 'combat';
    this.skip = false;
    this.closeOverlay();
    this.root.classList.add('combat');
    this.board.setMood(true);
    this.fx.ambientColor = [255, 70, 40];
    this.$('.speedbtn span').textContent = `${settings.speed}×`;
    this.updateCoach();
    playMusic('combat');
    for (const [uid, rec] of [...this.recs]) {
      if (rec.zone === 'shop') {
        this.recs.delete(uid);
        this.dropRec(rec, 'roll');
      }
    }
    const foeIdx = c.players[1 - c.me];
    const foe = foeIdx === 'ghost' ? null : this.G.players[foeIdx];
    const foeName = foe ? foe.name : `${c.ghostName || 'Geist'} (Geist)`;
    const foeHero = foe ? foe.heroId : c.ghostHero;
    this.setKeeper({ heroId: foeHero, hp: foe ? hpBefore[foe.idx] : '–', name: foeName });
    for (const e of this.root.querySelectorAll('.lbe')) e.classList.toggle('foe', !!foe && Number(e.dataset.p) === foe.idx);
    this.banner(`gegen ${foeName}`, '', foeHero ? HERO_BY_ID[foeHero].name : '', foeHero);
    this.cRecs = new Map();
    for (const [uid, rec] of this.recs) if (rec.zone === 'board') this.cRecs.set(uid, rec);
    this.cMe = c.me;
    this.maxHp = new Map();
    const log = c.log;
    await sleep(350);
    if (log.length) this.applySnap(log[0].s, true);
    await this.wait(1300);
    for (let i = 1; i < log.length; i++) {
      if (this.skip) break;
      await this.handle(log[i], log, i);
    }
    const last = log[log.length - 1];
    if (last) this.applySnap(last.s);
    await this.finishCombat(c, foe, hpBefore);
    // aufräumen: nur echte Brett-Figuren bleiben
    const keep = new Set(this.me.board.map((u) => u.uid));
    for (const [uid, rec] of this.cRecs) {
      if (keep.has(uid)) continue;
      rec.el.remove();
      this.board.remove(uid, 'sink');
      this.recs.delete(uid);
    }
    for (const uid of keep) {
      if (!this.cRecs.has(uid)) {
        this.recs.delete(uid);
        continue;
      }
      const rec = this.cRecs.get(uid);
      rec.el.classList.remove('hurt');
      rec.key = null;
      this.recs.set(uid, rec);
    }
    this.cRecs = null;
    for (const e of this.root.querySelectorAll('.lbe.foe')) e.classList.remove('foe');
  }

  sideRow(side) {
    return side === this.cMe ? ROW_B : ROW_A;
  }

  applySnap(s, first = false) {
    const seen = new Set();
    for (const side of [0, 1]) {
      const xs = rowXs(s[side].length);
      s[side].forEach((u, i) => {
        if (!this.maxHp.has(u.uid)) this.maxHp.set(u.uid, u.hp);
        else this.maxHp.set(u.uid, Math.max(this.maxHp.get(u.uid), u.hp));
        let rec = this.cRecs.get(u.uid);
        const x = xs[i];
        const y = this.sideRow(side);
        if (!rec) {
          const el = makeFigEl(u);
          this.units.appendChild(el);
          this.board.add(u.uid, u, x, y, { drop: true });
          rec = { kind: 'fig', el, u, zone: side === this.cMe ? 'board' : 'foe', x, y };
          this.cRecs.set(u.uid, rec);
          if (first) sfx('play');
        }
        rec.u = u;
        rec.x = x;
        rec.y = y;
        this.board.setTarget(u.uid, x, y);
        this.board.update(u.uid, u);
        this.board.setHologram(u.uid, false);
        updateFigEl(rec.el, u, { maxHp: this.maxHp.get(u.uid) });
        rec.el.classList.remove('shop', 'can-buy', 'cant', 'frozen');
        rec.el.classList.toggle('foe', side !== this.cMe);
        seen.add(u.uid);
      });
    }
    for (const [uid, rec] of [...this.cRecs]) {
      if (seen.has(uid)) continue;
      this.cRecs.delete(uid);
      rec.el.remove();
      this.board.remove(uid, 'fade');
    }
  }

  screenOf(uid) {
    return this.board.screen(uid);
  }

  floatText(x, y, text, cls = '') {
    const d = document.createElement('div');
    d.className = `dmg ${cls}`;
    d.textContent = text;
    d.style.left = `${x}px`;
    d.style.top = `${y}px`;
    this.float.appendChild(d);
    setTimeout(() => d.remove(), 1000);
  }

  async projectile(from, to, color = [255, 140, 50]) {
    const p = document.createElement('div');
    p.className = 'proj';
    this.float.appendChild(p);
    const dur = 320 / settings.speed;
    const a = p.animate([{ left: `${from[0]}px`, top: `${from[1]}px` }, { left: `${to[0]}px`, top: `${to[1]}px` }], { duration: dur, easing: 'ease-in', fill: 'forwards' });
    this.fx.beam(from[0], from[1], to[0], to[1], color, 0.3);
    sfx('shot');
    await Promise.race([a.finished.catch(() => {}), sleep(dur + 80)]);
    p.remove();
  }

  async handle(ev, log, i) {
    const sp = settings.speed;
    const mid = (uid) => {
      const s = this.screenOf(uid);
      return s ? [s.x, (s.y + s.top) / 2] : null;
    };
    switch (ev.t) {
      case 'trigger': {
        this.board.pulse(ev.uid, 0xffd04a, 1.4, 380 / sp);
        const m = mid(ev.uid);
        if (m) this.fx.ring(m[0], m[1] + 30, [255, 210, 80], 30, 110, 0.4, 5);
        await this.wait(280);
        break;
      }
      case 'hero': {
        const port = ev.side === this.cMe ? this.$('.hero') : this.$('.keeper');
        this.flashEl(port, 'glow');
        const [x, y] = ev.side === this.cMe ? HERO : KEEPER;
        this.fx.ring(x, y, [255, 200, 90], 40, 140, 0.5, 6);
        await this.wait(380);
        break;
      }
      case 'buff':
      case 'give': {
        this.applySnap(ev.s);
        this.board.pulse(ev.uid, ev.kw === 'venom' ? 0x8dff5c : 0xffd27a, 1.0, 320 / sp);
        const m = mid(ev.uid);
        if (m) this.fx.burst(m[0], m[1], ev.kw === 'venom' ? [140, 255, 90] : [255, 220, 120], 10, 150, 2, 0.5);
        sfx('buff');
        await this.wait(220);
        break;
      }
      case 'summon': {
        this.applySnap(ev.s);
        const s = this.screenOf(ev.uid);
        if (s) this.fx.ring(s.x, s.y, [190, 120, 255], 30, 130, 0.45, 6);
        sfx('summon');
        await this.wait(320);
        break;
      }
      case 'consume': {
        const m = mid(ev.uid);
        if (m) this.fx.burst(m[0], m[1], [140, 255, 90], 26, 240);
        sfx('venom');
        this.applySnap(ev.s);
        await this.wait(320);
        break;
      }
      case 'reborn': {
        this.applySnap(ev.s);
        this.board.pulse(ev.uid, 0x8fb0ff, 1.5, 500 / sp);
        const m = mid(ev.uid);
        if (m) {
          this.fx.ring(m[0], m[1], [150, 190, 255], 20, 150, 0.6, 8);
          this.floatText(m[0], m[1] - 40, 'Wiederkehr', 'shieldtxt');
        }
        sfx('summon');
        await this.wait(380);
        break;
      }
      case 'shot': {
        const from = typeof ev.from === 'string' ? (Number(ev.from.slice(4)) === this.cMe ? HERO : KEEPER) : mid(ev.from);
        const to = mid(ev.to);
        if (from && to && !this.skip) await this.projectile(from, to);
        break;
      }
      case 'attack': {
        if (this.skip || !this.cRecs.get(ev.from) || !this.cRecs.get(ev.to)) break;
        sfx('attack');
        await this.board.lunge(ev.from, ev.to, 400 / sp);
        const next = log[i + 1];
        if (next && next.t === 'hit') {
          this.showHits(next);
          next.done = true;
        }
        this.board.lungeBack(ev.from, 280 / sp);
        await this.wait(300);
        break;
      }
      case 'hit': {
        if (!ev.done) this.showHits(ev);
        await this.wait(140);
        break;
      }
      case 'death': {
        for (const uid of ev.uids) {
          const rec = this.cRecs.get(uid);
          if (!rec) continue;
          const m = mid(uid);
          if (m) {
            this.fx.shards(m[0], m[1], [200, 180, 160], 16);
            this.fx.burst(m[0], m[1], [255, 90, 40], 28, 300, 3, 0.8);
          }
          rec.el.remove();
          this.cRecs.delete(uid);
          this.board.remove(uid, 'die');
        }
        sfx('death');
        await this.wait(520);
        this.applySnap(ev.s);
        await this.wait(120);
        break;
      }
      default:
        break;
    }
  }

  showHits(ev) {
    this.applySnap(ev.s);
    let shield = false;
    let venom = false;
    for (const h of ev.hits) {
      const s = this.screenOf(h.uid);
      if (!s) continue;
      const mx = s.x;
      const my = (s.y + s.top) / 2;
      if (h.pop) {
        shield = true;
        this.fx.shards(mx, my, [255, 215, 120], 26);
        this.fx.ring(mx, my, [255, 215, 120], 50, 140, 0.45, 8);
        this.floatText(mx, s.top - 10, 'Schild zerbrochen', 'shieldtxt');
      } else {
        this.floatText(mx, my, `-${h.dmg}`);
        this.fx.burst(mx, my, [255, 120, 50], 16, 260, 2.5, 0.5);
        this.board.shake(h.uid);
        this.board.pulse(h.uid, 0xff2a1a, 1.4, 260);
        if (h.venom) {
          venom = true;
          this.fx.burst(mx, my, [140, 255, 90], 26, 260, 3, 0.7);
          this.floatText(mx, my + 44, 'Toxin', 'venomtxt');
        }
      }
    }
    this.fx.shake(6, 0.2);
    sfx(shield ? 'shield' : 'hit');
    if (venom) sfx('venom');
  }

  async finishCombat(c, foe, hpBefore) {
    const iWon = c.winner === c.me;
    const draw = c.winner === -1;
    this.skip = false;
    await sleep(350);
    if (draw) {
      this.banner('UNENTSCHIEDEN', '', 'Kein Schaden');
      sfx('buff');
      await sleep(1600);
      return;
    }
    const from = iWon ? HERO : KEEPER;
    const to = iWon ? KEEPER : HERO;
    const winRow = iWon ? ROW_B : ROW_A;
    for (const rec of [...this.cRecs.values()].filter((r) => r.y === winRow).slice(0, 4)) {
      const s = this.screenOf(rec.u.uid);
      if (s) this.fx.beam(s.x, (s.y + s.top) / 2, to[0], to[1], iWon ? [255, 170, 60] : [255, 50, 30], 0.35);
      this.board.pulse(rec.u.uid, iWon ? 0xffb347 : 0xff3a2a, 1.2, 400);
      await sleep(90);
    }
    await this.projectile(from, to, iWon ? [255, 170, 60] : [255, 50, 30]);
    this.fx.burst(to[0], to[1], [255, 90, 40], 50, 380, 3.5, 0.9);
    this.fx.shake(iWon ? 8 : 16, 0.45);
    sfx('heroHit');
    this.floatText(to[0], to[1] - 20, `-${c.damage}`);
    const port = iWon ? this.$('.keeper') : this.$('.hero');
    this.flashEl(port, 'hit');
    if (iWon && foe) port.querySelector('.hp-gem span').textContent = Math.max(0, hpBefore[foe.idx] - c.damage);
    if (!iWon) this.$('.hero .hp-gem span').textContent = this.me.hp;
    await sleep(500);
    this.banner(iWon ? 'SIEG' : 'NIEDERLAGE', iWon ? 'win' : 'loss', `${c.damage} Schaden ${iWon ? 'verursacht' : 'erlitten'}`);
    sfx(iWon ? 'victory' : 'defeat');
    await sleep(2000);
  }
}

export { ICONS };
