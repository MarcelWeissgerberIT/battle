import './styles.css';
import { HERO_BY_ID, HEROES, KEYWORDS, TRIBES } from './engine/data.js';
import { chooseHero, newGame } from './engine/game.js';
import { applyVolumes, playMusic, sfx, unlockAudio } from './ui/audio.js';
import { Fx } from './ui/fx.js';
import { GameView } from './ui/game.js';
import { H, W } from './ui/layout.js';
import { clearGame, loadGame, saveGame, saveSettings, settings } from './ui/settings.js';
import { art, svg, ui } from './ui/units.js';

class App {
  constructor() {
    this.viewport = document.getElementById('viewport');
    this.stage = document.getElementById('stage');
    this.scale = 1;
    this.overlayOpen = false;
    this.fx = null;
    window.addEventListener('resize', () => this.fit());
    window.visualViewport?.addEventListener('resize', () => this.fit());
    this.fit();
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
    document.getElementById('rotate').classList.add('can-show');
    this.boot();
  }

  fit() {
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    const s = Math.min(vw / W, vh / H);
    this.scale = s;
    this.ox = (vw - W * s) / 2;
    this.oy = (vh - H * s) / 2;
    this.stage.style.transform = `translate(${this.ox}px, ${this.oy}px) scale(${s})`;
    this.fx?.resize(s);
    this.onResize?.(s);
  }

  toStage(e) {
    return { x: (e.clientX - this.ox) / this.scale, y: (e.clientY - this.oy) / this.scale };
  }

  attachFx(canvas) {
    this.fx?.stop();
    this.fx = new Fx(canvas);
    this.fx.resize(this.scale);
    this.fx.onShake = (x, y) => {
      this.stage.style.transform = `translate(${this.ox + x * this.scale}px, ${this.oy + y * this.scale}px) scale(${this.scale})`;
    };
  }

  show(html, id) {
    this.game?.destroy();
    this.game = null;
    this.stage.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'screen';
    el.id = id;
    el.innerHTML = html;
    this.stage.appendChild(el);
    return el;
  }

  // ---------- Start ----------
  boot() {
    const el = this.show(`<img class="logo" src="${ui('logo.png')}" alt="Iron Requiem"><div class="sub">Kriegsbanden-Arena</div><div class="tap">TIPPEN ZUM STARTEN</div>`, 'boot');
    const go = () => {
      unlockAudio();
      el.removeEventListener('pointerdown', go);
      this.intro();
    };
    el.addEventListener('pointerdown', go);
  }

  intro() {
    const el = this.show(`<video playsinline preload="auto" poster="./assets/video/intro-poster.jpg" src="./assets/video/intro.mp4"></video><img class="intro-logo" src="${ui('logo.png')}" alt=""><button class="ghostbtn skip">Überspringen ›</button>`, 'intro');
    const v = el.querySelector('video');
    v.volume = Math.min(1, settings.music + 0.2);
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      settings.introSeen = true;
      saveSettings();
      this.menu();
    };
    v.addEventListener('timeupdate', () => { if (v.currentTime > 7.6) el.classList.add('show-logo'); });
    v.addEventListener('ended', () => setTimeout(end, 900));
    v.addEventListener('error', end);
    el.querySelector('.skip').addEventListener('pointerdown', (e) => { e.stopPropagation(); end(); });
    const p = v.play();
    if (p) p.catch(() => { v.muted = true; v.play().catch(end); });
    setTimeout(end, 14000);
  }

  // ---------- Hauptmenü ----------
  menu() {
    const save = loadGame();
    const el = this.show(`
      <div class="bg"></div><div class="shade"></div>
      <canvas class="menu-fx" width="1600" height="1000" style="position:absolute;left:0;top:0;width:1600px;height:1000px;pointer-events:none"></canvas>
      <img class="logo" src="${ui('logo.png')}" alt="Iron Requiem">
      <div class="tagline">KRIEGSBANDEN-ARENA</div>
      <div class="items">
        <button class="plate big" data-m="new">Schlacht beginnen</button>
        ${save ? `<button class="plate" data-m="continue">Fortsetzen<small>Runde ${save.turn} · ${save.players[0].hp} Leben</small></button>` : ''}
        <button class="plate" data-m="help">Anleitung</button>
        <button class="plate" data-m="settings">Einstellungen</button>
      </div>
      <div class="foot">Ein Auto-Battler für acht Kriegsherren · Bilder und Musik: Higgsfield · Tisch und Rahmen: Blender</div>
      <button class="ghostbtn fs" data-m="fullscreen">Vollbild</button>`, 'menu');
    el.querySelector('.bg').style.backgroundImage = `url(${art('title')})`;
    this.attachFx(el.querySelector('.menu-fx'));
    this.fx.ambientColor = [255, 150, 70];
    playMusic('menu');
    el.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-m]');
      if (!b || this.overlayOpen) return;
      e.preventDefault();
      sfx('tap');
      const m = b.dataset.m;
      if (m === 'new') this.heroSelect();
      if (m === 'continue') this.startGame(loadGame());
      if (m === 'help') this.openHelp();
      if (m === 'settings') this.openSettings(false);
      if (m === 'fullscreen') this.toggleFullscreen();
    });
  }

  toggleFullscreen() {
    const d = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    } else {
      (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d)?.catch?.(() => {});
    }
  }

  // ---------- Heldenwahl ----------
  heroSelect() {
    const G = newGame();
    const el = this.show(`<h1>WÄHLE DEINEN KRIEGSHERRN</h1><div class="hint">Jeder Held hat eine eigene Fähigkeit. Sieben Gegner warten in der Arena.</div><div class="list"></div>`, 'heroes');
    const list = el.querySelector('.list');
    for (const id of G.heroOffer) {
      const h = HERO_BY_ID[id];
      const c = document.createElement('div');
      c.className = 'herocard';
      c.innerHTML = `<div class="hexport"><div class="hp-art" style="background-image:url(${art(id)})"></div><img class="hp-frame" src="${ui('hero_frame.png')}" alt=""></div>
        <h2>${h.name}</h2>
        <div class="pw"><b>${h.power.name} ${h.power.passive ? '' : `<span class="cost">· ${h.power.cost} Gold</span>`}</b>${h.power.text}</div>`;
      c.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        sfx('upgrade');
        chooseHero(G, id);
        saveGame(G);
        this.startGame(G);
      });
      list.appendChild(c);
    }
  }

  startGame(G) {
    if (!G) return this.menu();
    this.show('', 'tmp');
    this.stage.innerHTML = '';
    this.game = new GameView(this, G);
  }

  gameOver(G) {
    clearGame();
    const me = G.players[0];
    const ranked = [...G.players].sort((a, b) => a.place - b.place);
    const first = me.place === 1;
    const el = this.show(`
      <div class="place ${first ? 'first' : ''}">${me.place}.</div>
      <div class="txt">${first ? 'DU HERRSCHST ÜBER DIE ARENA' : me.place <= 4 ? 'EIN EHRENVOLLER PLATZ' : 'DEINE KRIEGSBANDE IST GEFALLEN'}</div>
      <div class="stand">${ranked.map((p) => `<div class="${p.human ? 'me' : ''}"><div class="a" style="background-image:url(${art(p.heroId)})"></div>${p.place}. ${p.name}</div>`).join('')}</div>
      <div class="acts"><button class="plate" data-g="again">Nochmal</button><button class="plate" data-g="menu">Hauptmenü</button></div>`, 'over');
    sfx(first ? 'victory' : me.place <= 4 ? 'buff' : 'defeat');
    playMusic('menu');
    el.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-g]');
      if (!b) return;
      sfx('tap');
      if (b.dataset.g === 'again') this.heroSelect();
      else this.menu();
    });
  }

  // ---------- Overlays: Einstellungen und Anleitung ----------
  openPanel(html, onAct) {
    this.closePanel();
    const o = document.createElement('div');
    o.className = 'overlay panel';
    o.style.zIndex = 95;
    o.innerHTML = `${html}<div class="iconbtn close" data-p="close">${svg('close')}</div>`;
    this.stage.appendChild(o);
    this.panel = o;
    this.overlayOpen = true;
    o.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const b = e.target.closest('[data-p]');
      if (!b) return;
      e.preventDefault();
      sfx('tap');
      if (b.dataset.p === 'close') return this.closePanel();
      onAct?.(b.dataset.p, b);
    });
    o.addEventListener('input', (e) => onAct?.('input', e.target));
    return o;
  }

  closePanel() {
    this.panel?.remove();
    this.panel = null;
    this.overlayOpen = false;
  }

  openSettings(inGame) {
    const seg = (key, vals) => `<span class="seg">${vals.map(([v, l]) => `<button data-p="set" data-k="${key}" data-v="${v}" class="${settings[key] === v ? 'on' : ''}">${l}</button>`).join('')}</span>`;
    const o = this.openPanel(`
      <h1>${inGame ? 'PAUSE' : 'EINSTELLUNGEN'}</h1>
      <div class="box">
        <div class="row"><label>Musik</label><input type="range" min="0" max="1" step="0.05" value="${settings.music}" data-k="music"></div>
        <div class="row"><label>Effekte</label><input type="range" min="0" max="1" step="0.05" value="${settings.sfx}" data-k="sfx"></div>
        <div class="row"><label>Kampftempo</label>${seg('speed', [[1, '1×'], [2, '2×'], [3, '3×']])}</div>
        <div class="row"><label>Zugtimer</label>${seg('timer', [[false, 'Aus'], [true, 'An']])}</div>
        <div class="row"><label>Tipps</label>${seg('tips', [[true, 'An'], [false, 'Aus']])}</div>
        <div class="row"><label>Anzeige</label><button class="ghostbtn" data-p="fullscreen">Vollbild umschalten</button></div>
        <div class="row"><label>Intro</label><button class="ghostbtn" data-p="intro">Intro ansehen</button></div>
        ${inGame ? `<div class="row" style="margin-top:40px;gap:20px"><button class="plate small" data-p="resume">Weiter</button><button class="plate small" data-p="help">Anleitung</button><button class="plate small" data-p="quit">Hauptmenü</button></div>` : ''}
      </div>`, (a, b) => {
      if (a === 'input') {
        settings[b.dataset.k] = Number(b.value);
        applyVolumes();
        saveSettings();
      } else if (a === 'set') {
        const k = b.dataset.k;
        settings[k] = b.dataset.v === 'true' ? true : b.dataset.v === 'false' ? false : Number(b.dataset.v);
        saveSettings();
        for (const x of o.querySelectorAll(`[data-k=${k}]`)) x.classList.toggle('on', x === b);
        if (k === 'timer') this.game?.startTimer();
        if (k === 'tips') this.game?.updateCoach();
      } else if (a === 'fullscreen') this.toggleFullscreen();
      else if (a === 'intro') { this.closePanel(); this.intro(); }
      else if (a === 'resume') this.closePanel();
      else if (a === 'help') this.openHelp();
      else if (a === 'quit') { this.closePanel(); this.menu(); }
    });
  }

  openHelp() {
    const kws = Object.values(KEYWORDS).map((k) => `<b>${k.name}</b>: ${k.text}`).join('<br>');
    const tribes = Object.values(TRIBES).map((t) => `<div style="--c:${t.color}"><b style="color:${t.color}">${t.name}</b><br>${t.blurb}</div>`).join('');
    this.openPanel(`
      <h1>ANLEITUNG</h1>
      <div class="box">
        <h3>Ziel</h3>Acht Kriegsherren treten gegeneinander an. Jede Runde stellst du in der Taverne deine Kriegsbande zusammen, danach kämpft sie automatisch gegen einen Gegner. Wer verliert, verliert Leben. Wer zuletzt steht, gewinnt.
        <h3>Taverne</h3>Oben steht das Angebot des Quartiermeisters auf den Sechseck-Plätzen. Ziehe einen Diener nach unten, um ihn für <b>3 Gold</b> zu kaufen, oder tippe ihn an und wähle <b>Kaufen</b>. Ziehe Karten aus der Hand auf deine Reihe, um sie auszuspielen. Ziehe eigene Diener nach oben, um sie für <b>1 Gold</b> zu verkaufen. Die Reihenfolge änderst du durch Ziehen.
        <h3>Gold und Stufen</h3>Du startest mit 3 Gold, jede Runde gibt es eins mehr (höchstens 10). <b>Neu</b> zieht für 1 Gold ein frisches Angebot, <b>Stase</b> hält das Angebot für die nächste Runde fest. Die Medaille links hebt deine Tavernenstufe an: höhere Stufen bringen stärkere Diener und mehr Auswahl. Der Preis sinkt jede Runde um 1.
        <h3>Dreier</h3>Drei gleiche Diener verschmelzen zu einem <b>goldenen</b> Diener mit doppelten Werten und doppelter Wirkung. Spielst du ihn aus, bekommst du <b>Kriegsbeute</b>: du entdeckst einen Diener der nächsthöheren Stufe.
        <h3>Kampf</h3>Wer mehr Diener hat, greift zuerst an. Von links nach rechts greift jeder Diener einen zufälligen Gegner an, Diener mit <b>Bollwerk</b> zuerst. Der Sieger fügt dem Verlierer Schaden in Höhe seiner Tavernenstufe plus der Stufen seiner überlebenden Diener zu.
        <h3>Schlüsselwörter</h3>${kws}
        <h3>Völker</h3><div class="tribes">${tribes}</div>
        <h3>Bedienung</h3>Alles geht mit einem Finger: Ziehen zum Kaufen, Ausspielen, Umstellen und Verkaufen, Tippen für Details. Links siehst du die Rangliste; tippe einen Gegner an, um seine zuletzt gesehene Kriegsbande zu sehen. Am besten im Querformat und als Vollbild spielen.
      </div>`);
  }
}

window.app = new App();
