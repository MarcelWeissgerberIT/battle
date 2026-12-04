// Spielansicht: Taverne (Rekrutierung) und Wiedergabe der Kämpfe.
import * as E from '../engine/game.js';
import { aiTurn } from '../engine/ai.js';
import { HERO_BY_ID, MAX_BOARD, MAX_HAND, TRIBES, UNIT_BY_ID } from '../engine/data.js';
import { unitText } from '../engine/core.js';
import {
  CARD_H, CARD_W, FIGHT, FREEZE, GOLD, HAND_Y, HERO, KEEPER, MEDAL, POWER, REROLL, ROMAN, ROW_A, ROW_B, TOKEN_H,
  TOKEN_W, handXs, insertIndex, rowXs, slotX,
} from './layout.js';
import { art, keywordHelp, makeCard, makeToken, richText, svg, ui, updateCard, updateToken } from './units.js';
import { playMusic, sfx } from './audio.js';
import { saveGame, settings } from './settings.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Animationen nie länger als nötig abwarten (im Hintergrund laufen sie nicht weiter)
const settle = (anim, ms) => Promise.race([anim.finished.catch(() => {}), sleep(ms + 60)]);
const KEEPER_LINES = [
  'Frische Ware aus den Schmieden.',
  'Für Gold kämpft hier jeder.',
  'Die da beißen. Wirklich.',
  'Kauf, Kommandant. Die Front wartet nicht.',
  'Alles geprüft. Fast alles.',
  'Ein Dreier bringt Beute. Nur so ein Gedanke.',
  'Diese Woche im Angebot: Verdammnis.',
];

export class GameView {
  constructor(app, G) {
    this.app = app;
    this.G = G;
    this.me = G.players[0];
    this.els = new Map();
    this.hints = new Map();
    this.mode = 'recruit';
    this.busy = false;
    this.root = document.createElement('div');
    this.root.id = 'game';
    this.root.className = 'screen';
    this.build();
    app.stage.appendChild(this.root);
    this.fx = app.fx;
    this.enterRecruit(true);
  }

  destroy() {
    clearInterval(this.timerId);
    this.root.remove();
  }

  // ---------- Aufbau ----------
  build() {
    const r = this.root;
    const sweeps = [];
    for (const [y, c, d, rev] of [[ROW_A - 104, 'var(--rowa)', 0, false], [ROW_A + 98, 'var(--rowa)', -2.1, true],
      [ROW_B - 104, '#ff8a2a', -1, true], [ROW_B + 98, '#ff8a2a', -3, false]]) {
      sweeps.push(`<div class="sweep ${rev ? 'rev' : ''}" style="top:${y}px;--c:${c};--d:${d}s"></div>`);
    }
    const socks = [];
    for (const [cy, c, row] of [[ROW_A, 'var(--rowa)', 'a'], [ROW_B, '#ff8a2a', 'b']]) {
      for (let i = 0; i < 8; i++) {
        const x = slotX(i);
        const R = 90;
        const pts = Array.from({ length: 6 }, (_, k) => {
          const a = Math.PI / 2 + (k * Math.PI) / 3;
          return `${(x + R * Math.cos(a)).toFixed(1)},${(cy + R * Math.sin(a)).toFixed(1)}`;
        }).join(' ');
        socks.push(`<polygon class="sock" data-row="${row}" data-i="${i}" points="${pts}" style="--c:${c};--d:${(-i * 0.45).toFixed(2)}s"/>`);
      }
    }
    r.innerHTML = `
      <div class="g-bg"><img class="bg-tavern" src="./assets/board_tavern.jpg" alt=""><img class="bg-combat" src="./assets/board_combat.jpg" alt=""></div>
      <div class="g-neon" style="--rowa:#3fd6ff">${sweeps.join('')}<div class="frontline"></div><svg viewBox="0 0 1600 1000">${socks.join('')}</svg></div>
      <div class="g-lb"></div>
      <div class="g-head">
        <div class="medal recruit-only" data-act="upgrade" style="left:${MEDAL[0] - 56}px;top:${MEDAL[1] - 56}px"><img src="${ui('medal.png')}" alt=""><div class="num"></div><div class="up">${svg('up')}<span></span></div></div>
        <div class="hexport keeper" style="left:${KEEPER[0] - 60.5}px;top:${KEEPER[1] - 70}px"><div class="hp-art"></div><img class="hp-frame" src="${ui('hero_frame.png')}" alt=""><div class="hp-gem hidden"><img src="${ui('gem_hp.png')}" alt=""><span></span></div></div>
        <div class="hexbtn recruit-only" data-act="reroll" style="left:${REROLL[0] - 49.5}px;top:${REROLL[1] - 49.5}px"><img src="${ui('btn_hex.png')}" alt="">${svg('reroll')}<div class="cost">1</div><div class="lbl">Neu</div></div>
        <div class="hexbtn freeze recruit-only" data-act="freeze" style="left:${FREEZE[0] - 49.5}px;top:${FREEZE[1] - 49.5}px"><img src="${ui('btn_hex.png')}" alt="">${svg('freeze')}<div class="lbl">Stase</div></div>
        <div class="speech"></div>
        <div class="turnlabel"></div>
        <div class="iconbtn" data-act="menu" style="left:1516px;top:16px">${svg('gear')}</div>
      </div>
      <div class="g-hud">
        <div class="goldbox recruit-only"><img src="${ui('coin.png')}" alt=""><span class="v"></span><span class="m"></span></div>
        <div class="hexport hero" style="left:${HERO[0] - 60.5}px;top:${HERO[1] - 70}px"><div class="hp-art"></div><img class="hp-frame" src="${ui('hero_frame.png')}" alt=""><div class="hp-gem"><img src="${ui('gem_hp.png')}" alt=""><span></span></div></div>
        <div class="hexbtn power recruit-only" data-act="power" style="left:${POWER[0] - 49.5}px;top:${POWER[1] - 49.5}px"><img src="${ui('btn_hex.png')}" alt=""><div class="pw-art"></div><div class="cost"></div><div class="lbl"></div></div>
        <div class="fightbtn recruit-only" data-act="fight">KAMPF<span class="timer"></span></div>
        <div class="iconbtn skipbtn" data-act="skip" title="Überspringen">${svg('windfury')}</div>
        <div class="iconbtn speedbtn" data-act="speed"><span style="font-family:var(--num);font-size:30px;color:#e8c58a">1×</span></div>
        <div class="dropzone sell"></div><div class="dropzone buy"></div>
      </div>
      <div class="g-units"></div>
      <canvas class="g-fx" width="1600" height="1000" style="position:absolute;left:0;top:0;width:1600px;height:1000px;pointer-events:none;z-index:52"></canvas>
      <div class="g-float"></div>
      <div class="hint"><span></span> <button class="ghostbtn" data-act="cancel">Abbrechen</button></div>
      <div class="g-over"></div>`;
    this.$ = (s) => r.querySelector(s);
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
    this.$('.g-neon').style.setProperty('--rowa', '#3fd6ff');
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
  }

  setKeeper(foe) {
    const port = this.$('.keeper');
    const gem = port.querySelector('.hp-gem');
    if (!foe) {
      port.querySelector('.hp-art').style.backgroundImage = `url(${art('keeper')})`;
      gem.classList.add('hidden');
      port.style.setProperty('--gc', '#3fd6ff');
      return;
    }
    port.querySelector('.hp-art').style.backgroundImage = `url(${art(foe.heroId || 'keeper')})`;
    gem.classList.remove('hidden');
    gem.querySelector('span').textContent = foe.hp ?? '–';
  }

  render() {
    const me = this.me;
    const want = [];
    const sx = rowXs(me.shop.length);
    me.shop.forEach((u, i) => want.push({ u, zone: 'shop', form: 'token', x: sx[i], y: ROW_A }));
    const bx = rowXs(me.board.length);
    me.board.forEach((u, i) => want.push({ u, zone: 'board', form: 'token', x: bx[i], y: ROW_B }));
    const hx = handXs(me.hand.length);
    me.hand.forEach((u, i) => want.push({ u, zone: 'hand', form: 'card', x: hx[i], y: HAND_Y }));
    this.reconcile(want);
    this.renderHud();
    this.processFlashes();
  }

  reconcile(want, opts = {}) {
    const seen = new Set();
    let spawnI = 0;
    for (const w of want) {
      const uid = w.u.uid;
      let rec = this.els.get(uid);
      if (rec && rec.form !== w.form) {
        const old = rec;
        this.els.delete(uid);
        old.el.style.opacity = '0';
        setTimeout(() => old.el.remove(), 300);
        rec = this.create(w);
        this.els.set(uid, rec);
        this.place(rec, old.x, old.y, true);
        void rec.el.offsetWidth;
      }
      if (!rec) {
        rec = this.create(w);
        this.els.set(uid, rec);
        this.place(rec, w.x, w.y, true);
        rec.el.classList.add('spawn');
        rec.el.style.animationDelay = `${(spawnI++) * 0.07}s`;
        setTimeout(() => rec.el.classList.remove('spawn'), 900);
      }
      if (rec.form === 'token') updateToken(rec.el, w.u, { showTier: w.zone === 'shop', combat: opts.combat, maxHp: w.maxHp });
      else updateCard(rec.el, w.u);
      if (rec.x !== w.x || rec.y !== w.y) this.place(rec, w.x, w.y);
      rec.zone = w.zone;
      rec.u = w.u;
      rec.el.classList.remove('zone-shop', 'zone-board', 'zone-hand', 'zone-foe');
      rec.el.classList.add(`zone-${w.zone}`);
      rec.el.classList.toggle('cant', w.zone === 'shop' && this.me.gold < 3);
      rec.el.classList.toggle('frozen', w.zone === 'shop' && this.me.frozen);
      seen.add(uid);
    }
    for (const [uid, rec] of [...this.els]) {
      if (seen.has(uid)) continue;
      this.els.delete(uid);
      this.removeEl(rec, this.hints.get(uid));
      this.hints.delete(uid);
    }
  }

  create(w) {
    const el = w.form === 'card' ? makeCard(w.u) : makeToken(w.u);
    this.units.appendChild(el);
    return { el, form: w.form, x: null, y: null, zone: w.zone, u: w.u };
  }

  place(rec, x, y, instant = false) {
    const [w, h] = rec.form === 'card' ? [CARD_W, CARD_H] : [TOKEN_W, TOKEN_H];
    if (instant) rec.el.style.transition = 'none';
    rec.el.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px)`;
    if (instant) {
      void rec.el.offsetWidth;
      rec.el.style.transition = '';
    }
    rec.x = x;
    rec.y = y;
  }

  removeEl(rec, hint) {
    const el = rec.el;
    el.style.pointerEvents = 'none';
    if (hint === 'sell') {
      this.fx.coins(rec.x, rec.y, GOLD[0], GOLD[1], 5);
      el.style.transform = `translate(${KEEPER[0] - 75}px, ${KEEPER[1] - 86}px) scale(.3)`;
      el.style.opacity = '0';
    } else if (hint === 'roll') {
      el.style.transform += ' translateY(-40px) scale(.85)';
      el.style.opacity = '0';
    } else if (hint === 'merge' || hint === 'eaten') {
      el.style.transform += ' scale(.2)';
      el.style.opacity = '0';
      this.fx.burst(rec.x, rec.y, [120, 230, 255], 18, 200);
    } else {
      el.style.opacity = '0';
      el.style.transform += ' scale(.8)';
    }
    setTimeout(() => el.remove(), 480);
  }

  renderHud() {
    const me = this.me;
    const $ = this.$;
    $('.goldbox .v').textContent = me.gold;
    $('.goldbox .m').textContent = `/${me.maxGold}`;
    $('.medal .num').textContent = ROMAN[me.tier];
    $('.medal .up span').textContent = me.upCost;
    $('.medal').classList.toggle('max', me.tier >= 6);
    $('.medal').classList.toggle('can', me.tier < 6 && me.gold >= me.upCost);
    $('[data-act=reroll]').classList.toggle('off', me.gold < 1);
    $('[data-act=freeze]').classList.toggle('on', me.frozen);
    $('.hero .hp-gem span').textContent = me.hp;
    $('.turnlabel').textContent = `RUNDE ${this.G.turn}`;
    const pw = E.powerInfo(me);
    const pbtn = $('.power');
    pbtn.querySelector('.cost').textContent = pw.passive ? '' : pw.cost;
    pbtn.querySelector('.cost').classList.toggle('hidden', !!pw.passive);
    pbtn.querySelector('.lbl').textContent = pw.name;
    pbtn.classList.toggle('passive', !!pw.passive);
    pbtn.classList.toggle('ready', !pw.passive && E.canUsePower(this.G, me));
    pbtn.classList.toggle('off', !pw.passive && !E.canUsePower(this.G, me));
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
      e.querySelector('.tierv').textContent = p.alive ? `Stufe ${ROMAN[p.tier]}` : '';
      e.querySelector('.nm').textContent = `${p.name} · ${HERO_BY_ID[p.heroId].name.split(' ').slice(-1)[0]}`;
      const res = e.querySelector('.res');
      res.className = `res ${p.lastResult || ''}`;
    });
  }

  processFlashes() {
    const list = this.G.flashes || [];
    this.G.flashes = [];
    for (const f of list) {
      if (f.uid === 'hero') {
        this.$('.hero').classList.remove('hit');
        void this.$('.hero').offsetWidth;
        this.$('.hero').classList.add('hit');
        continue;
      }
      if (f.uid === 'gold') {
        const g = this.$('.goldbox');
        g.classList.remove('pop');
        void g.offsetWidth;
        g.classList.add('pop');
        continue;
      }
      if (f.uid === 'shop') continue;
      const rec = this.els.get(f.uid);
      if (!rec) continue;
      if (f.kind === 'golden') {
        sfx('triple');
        this.fx.burst(rec.x, rec.y, [255, 210, 110], 60, 420, 4, 1.1);
        this.fx.ring(rec.x, rec.y, [255, 210, 110], 30, 220, 0.8, 10);
        this.toast('Dreier! Goldener Diener', true);
      } else {
        this.flashEl(rec.el, 'flash');
        if (f.kind === 'buff') this.fx.burst(rec.x, rec.y, [255, 220, 120], 10, 140, 2, 0.5);
      }
    }
  }

  flashEl(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 600);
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
    if (name === 'skip') { this.skip = true; return; }
    if (name === 'speed') {
      settings.speed = settings.speed >= 3 ? 1 : settings.speed + 1;
      el.querySelector('span').textContent = `${settings.speed}×`;
      return;
    }
    if (name === 'cancel') return this.cancelTargeting();
    if (this.mode !== 'recruit' || this.busy) return;
    sfx('tap');
    if (name === 'upgrade') {
      const r = E.upgrade(G, me);
      if (this.after(r, 'upgrade')) {
        this.fx.ring(MEDAL[0], MEDAL[1], [80, 220, 255], 20, 160, 0.7, 8);
        this.fx.burst(MEDAL[0], MEDAL[1], [120, 230, 255], 30, 300);
        this.say(['Mehr Auswahl, mehr Ärger.', 'Willkommen in der nächsten Stufe.'][r.tier % 2]);
      }
    } else if (name === 'reroll') {
      for (const u of me.shop) this.hints.set(u.uid, 'roll');
      if (this.after(E.reroll(G, me), 'reroll') && Math.random() < 0.3) this.say(KEEPER_LINES[Math.floor(Math.random() * KEEPER_LINES.length)]);
    } else if (name === 'freeze') {
      this.after(E.toggleFreeze(G, me), 'freeze');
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
    if (pw.passive) {
      this.toast(`${pw.name}: ${pw.text.replace('Passiv. ', '')}`, true);
      return;
    }
    if (!E.canUsePower(G, me)) {
      sfx('error');
      this.toast(me.powerUsed ? 'Schon in diesem Zug benutzt.' : `${pw.name}: ${pw.text}`);
      return;
    }
    if (pw.target) {
      this.startTargeting(me.board.map((u) => u.uid), `${pw.name}: Ziel wählen`, (uid) => {
        this.after(E.usePower(G, me, uid), 'buff');
        this.flashEl(this.$('.power'), 'flash');
      });
      return;
    }
    if (me.heroId === 'rusk') for (const u of me.shop) this.hints.set(u.uid, 'roll');
    this.after(E.usePower(G, me), me.heroId === 'rusk' ? 'reroll' : 'summon');
  }

  buyIdx(idx, thenPlayAt = null) {
    const me = this.me;
    const u = me.shop[idx];
    const r = E.buy(this.G, me, idx);
    if (!this.after(r, 'buy')) return;
    if (thenPlayAt != null) {
      const hi = me.hand.findIndex((c) => c.uid === u.uid);
      if (hi >= 0 && me.board.length < MAX_BOARD) this.playCard(hi, thenPlayAt);
    }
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
      this.toast('Dein Brett ist voll.');
      return;
    }
    const valid = E.validTargets(me, card);
    const d = UNIT_BY_ID[card.id];
    if (d.target && valid.length) {
      this.startTargeting(valid.map((u) => u.uid), `${d.name}: Ziel für den Kampfruf wählen`, (uid) => {
        const hi = me.hand.findIndex((c) => c.uid === card.uid);
        if (d.id === 'seelenernter') this.hints.set(uid, 'eaten');
        this.after(E.play(this.G, me, hi, pos, uid), 'play');
        this.landFx(card.uid);
      });
      return;
    }
    if (this.after(E.play(this.G, me, handIdx, pos), 'play')) this.landFx(card.uid);
  }

  landFx(uid) {
    setTimeout(() => {
      const rec = this.els.get(uid);
      if (!rec) return;
      this.fx.ring(rec.x, rec.y, [255, 150, 60], 40, 130, 0.5, 6);
      this.fx.burst(rec.x, rec.y + 60, [255, 160, 70], 16, 220, 2.5, 0.6);
    }, 380);
  }

  startTargeting(uids, text, onPick) {
    this.targeting = { valid: new Set(uids), onPick };
    for (const uid of uids) this.els.get(uid)?.el.classList.add('targetable');
    const h = this.$('.hint');
    h.querySelector('span').textContent = text;
    h.classList.add('on');
  }

  cancelTargeting() {
    if (!this.targeting) return;
    for (const uid of this.targeting.valid) this.els.get(uid)?.el.classList.remove('targetable');
    this.targeting = null;
    this.$('.hint').classList.remove('on');
  }

  // ---------- Zeiger ----------
  pt(e) {
    return this.app.toStage(e);
  }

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
    const rec = this.mode === 'combat' ? this.cEls?.get(uid) : this.els.get(uid);
    if (!rec) return;
    const p = this.pt(e);
    this.press = { uid, rec, x0: p.x, y0: p.y, dragging: false };
    try { this.root.setPointerCapture(e.pointerId); } catch { /* egal */ }
  }

  onMove(e) {
    const pr = this.press;
    if (!pr) return;
    const p = this.pt(e);
    if (!pr.dragging) {
      if (this.mode !== 'recruit' || this.busy) return;
      if (Math.hypot(p.x - pr.x0, p.y - pr.y0) < 14) return;
      pr.dragging = true;
      pr.rec.el.classList.add('dragging');
      sfx('tap');
      if (pr.rec.zone === 'board') this.$('.dropzone.sell').classList.add('on');
      if (pr.rec.zone === 'shop') this.$('.dropzone.buy').classList.add('on');
    }
    const [w, h] = pr.rec.form === 'card' ? [CARD_W, CARD_H] : [TOKEN_W, TOKEN_H];
    pr.rec.el.style.transform = `translate(${p.x - w / 2}px, ${p.y - h / 2}px) scale(1.06)`;
    this.highlightDrop(p, pr.rec);
  }

  highlightDrop(p, rec) {
    for (const s of this.root.querySelectorAll('.sock.hot')) s.classList.remove('hot');
    const n = this.me.board.length - (rec.zone === 'board' ? 1 : 0);
    if (p.y > 430 && p.y < 690 && (rec.zone !== 'board' || true) && n < MAX_BOARD + (rec.zone === 'board' ? 1 : 0)) {
      const idx = insertIndex(p.x, n);
      const xs = rowXs(n + 1);
      const slot = Math.round((xs[idx] - slotX(0)) / 170);
      this.root.querySelector(`.sock[data-row=b][data-i="${slot}"]`)?.classList.add('hot');
    }
  }

  onUp(e, cancelled = false) {
    const pr = this.press;
    this.press = null;
    if (!pr) return;
    for (const s of this.root.querySelectorAll('.sock.hot')) s.classList.remove('hot');
    this.$('.dropzone.sell').classList.remove('on');
    this.$('.dropzone.buy').classList.remove('on');
    if (!pr.dragging) {
      if (!cancelled) this.openDetail(pr.rec);
      return;
    }
    pr.rec.el.classList.remove('dragging');
    const p = this.pt(e);
    const me = this.me;
    const rec = pr.rec;
    const snap = () => this.place(rec, rec.x, rec.y);
    if (cancelled) return snap();
    if (rec.zone === 'shop') {
      const idx = me.shop.findIndex((u) => u.uid === pr.uid);
      if (p.y > 430) {
        const onBoard = p.y < 690 && me.board.length < MAX_BOARD;
        this.buyIdx(idx, onBoard ? insertIndex(p.x, me.board.length) : null);
      } else snap();
    } else if (rec.zone === 'board') {
      const from = me.board.findIndex((u) => u.uid === pr.uid);
      if (p.y < 395) this.sellUid(pr.uid);
      else if (p.y < 700) {
        this.after(E.move(this.G, me, from, insertIndex(p.x, me.board.length - 1)), 'play');
      } else snap();
    } else if (rec.zone === 'hand') {
      const hi = me.hand.findIndex((u) => u.uid === pr.uid);
      if (p.y < 700 && p.y > 140) {
        const card = me.hand[hi];
        const hosts = card.kind !== 'spell' ? E.magnetTargets(me, card) : [];
        const host = hosts.find((h) => {
          const hr = this.els.get(h.uid);
          return hr && Math.hypot(hr.x - p.x, hr.y - p.y) < 70;
        });
        snap();
        this.playCard(hi, insertIndex(p.x, me.board.length), host ? host.uid : null);
      } else snap();
    }
  }

  // ---------- Detailansicht ----------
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
        sfx('tap');
        this.overlayAct(a.dataset.o, a);
      } else if (e.target === o || e.target.classList.contains('bigcard')) {
        if (!o.classList.contains('discover')) this.closeOverlay();
      }
    });
    return o;
  }

  closeOverlay() {
    this.overlay?.remove();
    this.overlay = null;
  }

  openDetail(rec) {
    const u = rec.u;
    if (!u) return;
    if (u.kind === 'spell') {
      const o = this.openOverlay('detail', `<div class="bigcard"></div><div class="side"><h2>Kriegsbeute</h2><div class="txt">Ausspielen, um einen Diener der Stufe ${u.tier} zu entdecken.</div><div class="acts"><button class="plate small" data-o="play">Ausspielen</button></div></div><div class="iconbtn close" data-o="close">${svg('close')}</div>`);
      o.querySelector('.bigcard').appendChild(makeCard(u));
      this.detailRec = rec;
      return;
    }
    const d = UNIT_BY_ID[u.id];
    const kws = keywordHelp(u).map((k) => `<div class="kw"><b>${k.name}</b> – ${k.text}</div>`).join('');
    let acts = '';
    if (this.mode === 'recruit' && !this.busy) {
      if (rec.zone === 'shop') acts = `<button class="plate small" data-o="buy" ${this.me.gold < 3 || this.me.hand.length >= MAX_HAND ? 'disabled' : ''}>Kaufen <small>3 Gold</small></button>`;
      if (rec.zone === 'board') acts = `<button class="plate small" data-o="sell">Verkaufen <small>+1 Gold</small></button>`;
      if (rec.zone === 'hand') {
        acts = `<button class="plate small" data-o="play" ${this.me.board.length >= MAX_BOARD ? 'disabled' : ''}>Ausspielen</button>`;
        if (E.magnetTargets(this.me, u).length) acts += `<button class="plate small" data-o="magnet">Einbauen</button>`;
      }
    }
    const golden = u.golden ? ' · Golden' : '';
    const o = this.openOverlay('detail', `
      <div class="bigcard"></div>
      <div class="side" style="--tribe:${TRIBES[d.tribe].color}">
        <h2>${d.name}</h2>
        <div class="meta">${TRIBES[d.tribe].name} · Stufe ${ROMAN[d.tier]}${golden}</div>
        <div class="stats"><span class="a">${u.atk} Angriff</span> · <span class="h">${u.hp} Leben</span></div>
        <div class="txt">${richText(unitText(d, u.golden), u) || '<i>Keine Fähigkeit.</i>'}</div>
        <div class="kws">${kws}</div>
        <div class="acts">${acts}</div>
      </div>
      <div class="iconbtn close" data-o="close">${svg('close')}</div>`);
    const c = makeCard(u);
    o.querySelector('.bigcard').appendChild(c);
    this.detailRec = rec;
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
    this.closeOverlay();
    if (!rec) return;
    const uid = rec.u.uid;
    if (a === 'buy') this.buyIdx(me.shop.findIndex((u) => u.uid === uid));
    if (a === 'sell') this.sellUid(uid);
    if (a === 'play') this.playCard(me.hand.findIndex((u) => u.uid === uid), me.board.length);
    if (a === 'magnet') {
      const hosts = E.magnetTargets(me, rec.u).map((u) => u.uid);
      this.startTargeting(hosts, 'Schmiede-Diener zum Einbauen wählen', (host) => {
        this.playCard(me.hand.findIndex((u) => u.uid === uid), 0, host);
      });
    }
  }

  showDiscover() {
    const p = this.me.pending;
    if (!p) return;
    const o = this.openOverlay('discover', `<h1>${p.source}: Wähle einen Diener</h1><div class="opts"></div>`);
    const box = o.querySelector('.opts');
    p.options.forEach((id, i) => {
      const wrap = document.createElement('div');
      wrap.className = 'opt';
      wrap.dataset.o = 'pick';
      wrap.dataset.i = i;
      const d = UNIT_BY_ID[id];
      wrap.appendChild(makeCard({ uid: -1 - i, id, atk: d.atk, hp: d.hp, golden: false, kw: Object.fromEntries((d.kw || []).map((k) => [k, true])) }));
      box.appendChild(wrap);
    });
    for (const c of o.querySelectorAll('.card .c-text')) c.style.visibility = 'visible';
  }

  peek(idx) {
    const p = this.G.players[idx];
    const h = HERO_BY_ID[p.heroId];
    const o = this.openOverlay('peek', `<h2>${p.name} · ${h.name}</h2><div class="sub">${p.alive ? `${p.hp} Leben · Stufe ${ROMAN[p.tier]}` : `Ausgeschieden als ${p.place}.`} · ${h.power.name}: ${h.power.text}</div><div class="warband"></div><div class="iconbtn close" data-o="close" style="right:40px;top:36px">${svg('close')}</div>`);
    const wb = o.querySelector('.warband');
    const board = p.human ? p.board : p.seenBoard || [];
    if (!board.length) wb.innerHTML = '<div style="text-align:center;padding-top:80px;font-size:24px;color:#bba68a">Noch keine Kriegsbande gesehen.</div>';
    const xs = rowXs(board.length);
    board.forEach((u, i) => {
      const el = makeToken(u);
      el.style.transform = `translate(${xs[i] - 196 - 75}px, 20px)`;
      el.style.pointerEvents = 'none';
      wb.appendChild(el);
    });
  }

  // ---------- Hinweise ----------
  toast(text, good = false) {
    const t = document.createElement('div');
    t.className = `toast ${good ? 'good' : ''}`;
    t.textContent = text;
    this.root.appendChild(t);
    setTimeout(() => t.remove(), 1700);
  }

  banner(text, cls = '', sub = '', port = null, stay = false) {
    const b = document.createElement('div');
    b.className = `banner ${cls} ${stay ? 'stay' : ''}`;
    b.innerHTML = `${port ? `<div class="bport" style="background-image:url(${art(port)})"></div>` : ''}<div>${text}${sub ? `<br><small>${sub}</small>` : ''}</div>`;
    this.root.appendChild(b);
    if (!stay) setTimeout(() => b.remove(), 1900);
    return b;
  }

  say(text) {
    const s = this.$('.speech');
    s.textContent = text;
    s.classList.add('on');
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => s.classList.remove('on'), 3200);
  }

  startTimer() {
    clearInterval(this.timerId);
    const t = this.$('.fightbtn .timer');
    t.textContent = '';
    this.$('.fightbtn').classList.remove('urgent');
    if (!settings.timer) return;
    let left = Math.min(90, 45 + this.G.turn * 5);
    t.textContent = left;
    this.timerId = setInterval(() => {
      if (this.overlay || this.app.overlayOpen || this.mode !== 'recruit') return;
      left--;
      t.textContent = left;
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
    await sleep(450);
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
    this.$('.g-neon').style.setProperty('--rowa', '#ff3b2f');
    this.fx.ambientColor = [255, 70, 40];
    this.$('.speedbtn span').textContent = `${settings.speed}×`;
    playMusic('combat');
    // Taverne ausblenden
    for (const [uid, rec] of [...this.els]) {
      if (rec.zone === 'shop') {
        this.els.delete(uid);
        this.removeEl(rec, 'roll');
      }
    }
    const foeIdx = c.players[1 - c.me];
    const foe = foeIdx === 'ghost' ? null : this.G.players[foeIdx];
    const foeName = foe ? foe.name : `${c.ghostName || 'Geist'} (Geist)`;
    const foeHero = foe ? foe.heroId : c.ghostHero;
    this.setKeeper({ heroId: foeHero, hp: foe ? hpBefore[foe.idx] : '–' });
    for (const e of this.root.querySelectorAll('.lbe')) e.classList.toggle('foe', foe && Number(e.dataset.p) === foe.idx);
    this.banner(`gegen ${foeName}`, '', foeHero ? HERO_BY_ID[foeHero].name : '', foeHero);
    // Elemente für den Kampf
    this.cEls = new Map();
    for (const [uid, rec] of this.els) if (rec.zone === 'board') this.cEls.set(uid, rec);
    this.cMe = c.me;
    this.maxHp = new Map();
    const log = c.log;
    if (log.length) this.applySnap(log[0].s);
    await this.wait(1300);
    for (let i = 1; i < log.length; i++) {
      if (this.skip) break;
      await this.handle(log[i], log, i);
    }
    const last = log[log.length - 1];
    if (last) this.applySnap(last.s);
    await this.finishCombat(c, foe, hpBefore);
    // aufräumen: nur echte Brett-Diener bleiben
    const keep = new Set(this.me.board.map((u) => u.uid));
    for (const [uid, rec] of this.cEls) {
      if (keep.has(uid)) continue;
      rec.el.style.opacity = '0';
      setTimeout(() => rec.el.remove(), 400);
      this.els.delete(uid);
    }
    for (const uid of keep) {
      if (!this.cEls.has(uid)) {
        this.els.delete(uid);
        continue;
      }
      const rec = this.cEls.get(uid);
      rec.el.classList.remove('hurt', 'lunging');
      this.els.set(uid, rec);
    }
    // Diener, die im Kampf gestorben sind, kehren zurück
    this.cEls = null;
    for (const e of this.root.querySelectorAll('.lbe.foe')) e.classList.remove('foe');
  }

  sideRow(side) {
    return side === this.cMe ? ROW_B : ROW_A;
  }

  applySnap(s) {
    const want = [];
    for (const side of [0, 1]) {
      const xs = rowXs(s[side].length);
      s[side].forEach((u, i) => {
        if (!this.maxHp.has(u.uid)) this.maxHp.set(u.uid, u.hp);
        else this.maxHp.set(u.uid, Math.max(this.maxHp.get(u.uid), u.hp));
        want.push({ u, side, x: xs[i], y: this.sideRow(side) });
      });
    }
    const seen = new Set();
    for (const w of want) {
      let rec = this.cEls.get(w.u.uid);
      if (!rec) {
        const el = makeToken(w.u);
        this.units.appendChild(el);
        rec = { el, form: 'token', x: null, y: null, zone: w.side === this.cMe ? 'board' : 'foe', u: w.u };
        this.cEls.set(w.u.uid, rec);
        this.place(rec, w.x, w.y, true);
        el.classList.add('spawn');
        setTimeout(() => el.classList.remove('spawn'), 700);
      }
      updateToken(rec.el, w.u, { combat: true, maxHp: this.maxHp.get(w.u.uid) });
      rec.u = w.u;
      if (rec.x !== w.x || rec.y !== w.y) this.place(rec, w.x, w.y);
      seen.add(w.u.uid);
    }
    for (const [uid, rec] of [...this.cEls]) {
      if (!seen.has(uid)) {
        this.cEls.delete(uid);
        rec.el.style.opacity = '0';
        setTimeout(() => rec.el.remove(), 350);
      }
    }
  }

  recPos(uid) {
    const r = this.cEls.get(uid);
    return r ? [r.x, r.y] : null;
  }

  floatText(x, y, text, cls = '') {
    const d = document.createElement('div');
    d.className = `dmg ${cls}`;
    d.textContent = text;
    d.style.left = `${x}px`;
    d.style.top = `${y}px`;
    this.float.appendChild(d);
    setTimeout(() => d.remove(), 950);
  }

  async projectile(from, to, color = [255, 140, 50]) {
    const p = document.createElement('div');
    p.className = 'proj';
    this.float.appendChild(p);
    const dur = 300 / settings.speed;
    const a = p.animate([{ left: `${from[0]}px`, top: `${from[1]}px` }, { left: `${to[0]}px`, top: `${to[1]}px` }], { duration: dur, easing: 'ease-in', fill: 'forwards' });
    this.fx.beam(from[0], from[1], to[0], to[1], color, 0.3);
    sfx('shot');
    await settle(a, dur);
    p.remove();
  }

  async handle(ev, log, i) {
    const sp = settings.speed;
    switch (ev.t) {
      case 'trigger': {
        const r = this.cEls.get(ev.uid);
        if (r) {
          this.flashEl(r.el, 'trig');
          this.fx.ring(r.x, r.y, [255, 210, 80], 30, 110, 0.4, 5);
        }
        await this.wait(260);
        break;
      }
      case 'hero': {
        const port = ev.side === this.cMe ? this.$('.hero') : this.$('.keeper');
        this.flashEl(port, 'glow');
        port.classList.add('glow');
        setTimeout(() => port.classList.remove('glow'), 600);
        const [x, y] = ev.side === this.cMe ? HERO : KEEPER;
        this.fx.ring(x, y, [255, 200, 90], 40, 140, 0.5, 6);
        await this.wait(380);
        break;
      }
      case 'buff':
      case 'give': {
        this.applySnap(ev.s);
        const r = this.cEls.get(ev.uid);
        if (r) {
          this.flashEl(r.el, 'flash');
          this.fx.burst(r.x, r.y, ev.kw === 'venom' ? [140, 255, 90] : [255, 220, 120], 10, 150, 2, 0.5);
        }
        sfx('buff');
        await this.wait(200);
        break;
      }
      case 'summon': {
        this.applySnap(ev.s);
        const r = this.cEls.get(ev.uid);
        if (r) this.fx.ring(r.x, r.y, [190, 120, 255], 30, 120, 0.4, 5);
        sfx('summon');
        await this.wait(280);
        break;
      }
      case 'consume': {
        const r = this.cEls.get(ev.uid);
        if (r) this.fx.burst(r.x, r.y, [140, 255, 90], 24, 220);
        sfx('venom');
        this.applySnap(ev.s);
        await this.wait(320);
        break;
      }
      case 'reborn': {
        this.applySnap(ev.s);
        const r = this.cEls.get(ev.uid);
        if (r) {
          this.fx.ring(r.x, r.y, [150, 190, 255], 20, 150, 0.6, 8);
          this.floatText(r.x, r.y, 'Wiederkehr', 'shieldtxt');
        }
        sfx('summon');
        await this.wait(350);
        break;
      }
      case 'shot': {
        const from = typeof ev.from === 'string' ? (Number(ev.from.slice(4)) === this.cMe ? HERO : KEEPER) : this.recPos(ev.from);
        const to = this.recPos(ev.to);
        if (from && to && !this.skip) await this.projectile(from, to);
        break;
      }
      case 'attack': {
        const a = this.cEls.get(ev.from);
        const t = this.cEls.get(ev.to);
        if (!a || !t || this.skip) break;
        sfx('attack');
        a.el.classList.add('lunging');
        const base = a.el.style.transform;
        const dx = (t.x - a.x) * 0.72;
        const dy = (t.y - a.y) * 0.72;
        const hit = `translate(${a.x - 75 + dx}px, ${a.y - 86.5 + dy}px) scale(1.12)`;
        const anim = a.el.animate([{ transform: base }, { transform: `translate(${a.x - 75 - dx * 0.08}px, ${a.y - 86.5 - dy * 0.08}px) scale(1.08)`, offset: 0.35 }, { transform: hit }], { duration: 380 / sp, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' });
        await settle(anim, 380 / sp);
        // Treffer sofort zeigen, dann zurück
        const next = log[i + 1];
        if (next && next.t === 'hit') {
          this.showHits(next);
          next.done = true;
        }
        const back = a.el.animate([{ transform: hit }, { transform: base }], { duration: 260 / sp, easing: 'ease-out' });
        anim.cancel();
        back.finished.then(() => a.el.classList.remove('lunging')).catch(() => {});
        await this.wait(330);
        break;
      }
      case 'hit': {
        if (!ev.done) this.showHits(ev);
        await this.wait(120);
        break;
      }
      case 'death': {
        for (const uid of ev.uids) {
          const r = this.cEls.get(uid);
          if (!r) continue;
          this.fx.shards(r.x, r.y, [200, 180, 160], 14);
          this.fx.burst(r.x, r.y, [255, 90, 40], 26, 300, 3, 0.8);
          r.el.animate([{ opacity: 1, filter: 'brightness(1)' }, { opacity: 0, filter: 'brightness(3) blur(3px)', transform: `${r.el.style.transform} scale(.6) rotate(8deg)` }], { duration: 420 / sp, fill: 'forwards' });
        }
        sfx('death');
        await this.wait(430);
        for (const uid of ev.uids) {
          const r = this.cEls.get(uid);
          if (r) {
            r.el.remove();
            this.cEls.delete(uid);
          }
        }
        this.applySnap(ev.s);
        await this.wait(120);
        break;
      }
      case 'end':
        break;
      default:
        break;
    }
  }

  showHits(ev) {
    this.applySnap(ev.s);
    let shield = false;
    let venom = false;
    for (const h of ev.hits) {
      const r = this.cEls.get(h.uid) || null;
      const pos = r ? [r.x, r.y] : null;
      if (!pos) continue;
      if (h.pop) {
        shield = true;
        this.fx.shards(pos[0], pos[1], [255, 215, 120], 22);
        this.fx.ring(pos[0], pos[1], [255, 215, 120], 60, 130, 0.45, 8);
        this.floatText(pos[0], pos[1] - 20, 'Schild!', 'shieldtxt');
      } else {
        this.floatText(pos[0], pos[1], `-${h.dmg}`, h.venom ? '' : '');
        this.fx.burst(pos[0], pos[1], [255, 120, 50], 14, 240, 2.5, 0.5);
        if (h.venom) {
          venom = true;
          this.fx.burst(pos[0], pos[1], [140, 255, 90], 26, 260, 3, 0.7);
          this.floatText(pos[0], pos[1] + 40, 'Toxin', 'venomtxt');
        }
        if (r) this.flashEl(r.el, 'hitshake');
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
    // Überlebende schlagen auf den Helden ein
    const survivors = [...this.cEls.values()].filter((r) => (iWon ? r.y === ROW_B : r.y === ROW_A));
    for (const r of survivors.slice(0, 4)) {
      this.fx.beam(r.x, r.y, to[0], to[1], iWon ? [255, 170, 60] : [255, 50, 30], 0.35);
      await sleep(90);
    }
    await this.projectile(from, to, iWon ? [255, 170, 60] : [255, 50, 30]);
    this.fx.burst(to[0], to[1], [255, 90, 40], 50, 380, 3.5, 0.9);
    this.fx.shake(iWon ? 8 : 16, 0.45);
    sfx('heroHit');
    this.floatText(to[0], to[1] - 20, `-${c.damage}`);
    const port = iWon ? this.$('.keeper') : this.$('.hero');
    port.classList.remove('hit');
    void port.offsetWidth;
    port.classList.add('hit');
    if (iWon && foe) port.querySelector('.hp-gem span').textContent = Math.max(0, hpBefore[foe.idx] - c.damage);
    if (!iWon) this.$('.hero .hp-gem span').textContent = this.me.hp;
    await sleep(500);
    this.banner(iWon ? 'SIEG' : 'NIEDERLAGE', iWon ? 'win' : 'loss', `${c.damage} Schaden ${iWon ? 'verursacht' : 'erlitten'}`);
    sfx(iWon ? 'victory' : 'defeat');
    await sleep(2000);
  }
}
