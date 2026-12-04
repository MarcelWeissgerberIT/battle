// Echtzeit-3D für Figuren auf dem Tisch. Die Kamera passt exakt zum Blender-Rendering des Tisches
// (src/ui/camera.json). Tischkoordinaten (x, y) wie in layout.js: Welt X = (x-888)/100, Z = (y-400)/100.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import CAM from './camera.json';
import { TRIBES, UNIT_BY_ID } from '../engine/data.js';

const W = 1600;
const H = 1000;
const FLOOR = 0.078;
const FIG_SCALE = 1.28;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

export const toWorld = (x, y, h = 0) => new THREE.Vector3((x - 888) / 100, FLOOR + h, (y - 400) / 100);
export const toTable = (v) => ({ x: v.x * 100 + 888, y: v.z * 100 + 400 });

const loader = new GLTFLoader();
const draco = new DRACOLoader();
draco.setDecoderPath('./draco/');
// Im claude.ai-Artifact werden .glb und .wasm nicht ausgeliefert: dort Base64-Text und JS-Decoder
const ARTIFACT = typeof window !== 'undefined' && !!window.__ARTIFACT;
const dracoReady = (async () => {
  let type = 'js';
  if (!ARTIFACT) {
    try {
      await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
      type = 'wasm';
    } catch {
      type = 'js';
    }
  }
  draco.setDecoderConfig({ type });
})();
loader.setDRACOLoader(draco);

async function fetchGlb(id) {
  if (!ARTIFACT) {
    const r = await fetch(`./assets/fig/${id}.glb`);
    if (!r.ok) throw new Error(id);
    return r.arrayBuffer();
  }
  const r = await fetch(`./assets/fig/${id}.glb.txt`);
  if (!r.ok) throw new Error(id);
  const b64 = (await r.text()).trim();
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}
const templates = new Map();
const artTex = new Map();

function loadTemplate(id) {
  if (!templates.has(id)) {
    templates.set(id, (async () => {
      try {
        await dracoReady;
        const buf = await fetchGlb(id);
        const g = await new Promise((res, rej) => loader.parse(buf, './assets/fig/', res, rej));
        const root = g.scene;
        root.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = false;
          }
        });
        const box = new THREE.Box3().setFromObject(root);
        root.userData.height = box.max.y;
        return root;
      } catch {
        return null;
      }
    })());
  }
  return templates.get(id);
}

// leuchtender Rand um die Silhouette, damit die Figuren sich vom dunklen Tisch abheben
function addRim(mat, color, strength) {
  mat.userData.rim = { value: new THREE.Color(color) };
  mat.userData.rimStrength = { value: strength };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = mat.userData.rim;
    sh.uniforms.uRimStrength = mat.userData.rimStrength;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimStrength;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  float rimF = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.4);\n  totalEmissiveRadiance += uRim * rimF * uRimStrength;');
  };
  mat.customProgramCacheKey = () => 'rim';
  mat.needsUpdate = true;
}

function texFor(id) {
  if (!artTex.has(id)) {
    const t = new THREE.TextureLoader().load(`./assets/art/${id}.jpg`);
    t.colorSpace = THREE.SRGBColorSpace;
    artTex.set(id, t);
  }
  return artTex.get(id);
}

// Schutzfeld: goldene Kuppel mit Fresnel-Rand
const shieldMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(1.0, 0.8, 0.35) } },
  vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){ vec4 wp = modelMatrix*vec4(position,1.); vP = position; vN = normalize(normalMatrix*normal);
    vV = normalize(-(viewMatrix*wp).xyz); gl_Position = projectionMatrix*viewMatrix*wp; }`,
  fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){ float f = pow(1.0-abs(dot(vN,vV)), 2.2);
    float hexes = step(0.92, abs(sin(vP.y*18.0+uTime*2.0))*abs(sin(atan(vP.z,vP.x)*9.0)));
    float a = f*0.9 + hexes*0.18 + 0.05; gl_FragColor = vec4(uColor*(0.8+f*1.4), a); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
});

function stripMaterial(color, dir, phase) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uDir: { value: dir }, uPhase: { value: phase } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uDir; uniform float uPhase; varying vec2 vUv;
      void main(){ float p = fract(uTime*0.22*uDir + uPhase); float d = vUv.x - p; d = d - floor(d + 0.5);
      float band = exp(-d*d*260.0); float edge = 1.0 - abs(vUv.y*2.0-1.0);
      float a = (band*1.6 + 0.12) * edge; gl_FragColor = vec4(uColor*(0.6+band*2.4), a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

export const ROW_COLORS = { a: 0x3fd6ff, aCombat: 0xff3b2f, b: 0xff8a2a };

export class Board3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.3;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(CAM.fov, W / H, 1, 120);
    cam.position.set(...CAM.pos);
    cam.lookAt(...CAM.target);
    cam.setViewOffset(W, H, CAM.offset[0], CAM.offset[1], W, H);
    cam.updateMatrixWorld();
    this.camera = cam;
    this.scene.add(new THREE.HemisphereLight(0xffeedd, 0x2a2230, 1.7));
    const fill = new THREE.DirectionalLight(0xfff2e0, 1.3);
    fill.position.set(0, 9, 16);
    this.scene.add(fill);
    const key = new THREE.DirectionalLight(0xffd6a8, 3.4);
    key.position.set(-6, 14, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 1024);
    Object.assign(key.shadow.camera, { left: -9, right: 9, top: 5, bottom: -5, near: 1, far: 40 });
    key.shadow.bias = -0.0006;
    key.shadow.radius = 4;
    this.scene.add(key);
    this.scene.add(key.target);
    const rim = new THREE.DirectionalLight(0x8ec5ff, 1.6);
    rim.position.set(7, 6, -9);
    this.scene.add(rim);
    this.rimLight = rim;
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.ShadowMaterial({ opacity: 0.5 }));
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = FLOOR + 0.002;
    catcher.receiveShadow = true;
    this.scene.add(catcher);
    this.addNeon();
    this.figs = new Map();
    this.anims = new Set();
    this.raycaster = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FLOOR);
    this.onFrame = null;
    this.alive = true;
    this.t = 0;
    let last = performance.now();
    const loop = (now) => {
      if (!this.alive) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.step(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  destroy() {
    this.alive = false;
    this.renderer.dispose();
  }

  // animierte Neonbänder und Sockelringe direkt auf dem Tisch
  addNeon() {
    this.strips = [];
    this.rings = [];
    const rows = [[262, 'a'], [540, 'b']];
    rows.forEach(([ry, key], ri) => {
      for (const side of [-1, 1]) {
        const mat = stripMaterial(ROW_COLORS[key], side * (ri ? -1 : 1), Math.random());
        const m = new THREE.Mesh(new THREE.PlaneGeometry(13.04, 0.09), mat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(0, FLOOR + 0.03, (ry + side * 101 - 400) / 100);
        m.userData.row = key;
        this.scene.add(m);
        this.strips.push(m);
      }
      for (let i = 0; i < 8; i++) {
        const geo = new THREE.RingGeometry(0.86, 0.92, 6, 1);
        const mat = new THREE.MeshBasicMaterial({ color: ROW_COLORS[key], transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
        const m = new THREE.Mesh(geo, mat);
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = Math.PI / 6;
        m.position.set((888 + (i - 3.5) * 170 - 888) / 100, FLOOR + 0.035, (ry - 400) / 100);
        m.userData = { row: key, i, hot: 0 };
        this.scene.add(m);
        this.rings.push(m);
      }
    });
  }

  hotSlot(row, i) {
    for (const r of this.rings) r.userData.hot = r.userData.row === row && r.userData.i === i ? 1 : 0;
  }

  resize(scale) {
    const r = Math.min(2, (window.devicePixelRatio || 1) * scale);
    this.renderer.setPixelRatio(r);
    this.renderer.setSize(W, H, false);
  }

  setMood(combat) {
    this.rimLight.color.set(combat ? 0xff5a40 : 0x8ec5ff);
    const c = new THREE.Color(combat ? ROW_COLORS.aCombat : ROW_COLORS.a);
    for (const m of this.strips) if (m.userData.row === 'a') m.material.uniforms.uColor.value.copy(c);
    for (const m of this.rings) if (m.userData.row === 'a') m.material.color.copy(c);
    this.combat = combat;
  }

  // ---------- Figuren ----------
  has(uid) {
    return this.figs.has(uid);
  }

  add(uid, unit, x, y, opts = {}) {
    const g = new THREE.Group();
    g.position.copy(toWorld(x, y, opts.drop ? 2.2 : 0));
    this.scene.add(g);
    const f = {
      uid, id: unit.id, group: g, model: null, mats: [], height: 1.3, target: toWorld(x, y), lift: 0,
      holo: false, golden: false, kw: {}, extras: {}, scale: opts.drop ? 0.6 : 1, bob: Math.random() * 6,
      busy: 0, gone: false,
    };
    this.figs.set(uid, f);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.95, 6), new THREE.MeshBasicMaterial({
      color: new THREE.Color(TRIBES[UNIT_BY_ID[unit.id].tribe].color), transparent: true, opacity: 0.2,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.rotation.x = -Math.PI / 2;
    glow.rotation.z = Math.PI / 6;
    glow.position.y = 0.03;
    f.glow = glow;
    g.add(glow);
    // Platzhalter, bis das Modell geladen ist
    const ph = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshBasicMaterial({ map: texFor(unit.id), transparent: true }));
    ph.position.y = 0.62;
    f.placeholder = ph;
    g.add(ph);
    loadTemplate(unit.id).then((tpl) => {
      if (!tpl || f.gone) return;
      const m = tpl.clone(true);
      const body = m.getObjectByName('Figure');
      if (body) {
        body.scale.multiplyScalar(FIG_SCALE);
        body.position.y -= 0.12 * (FIG_SCALE - 1);
      }
      const tribeCol = TRIBES[UNIT_BY_ID[unit.id].tribe].color;
      m.traverse((o) => {
        if (o.isMesh) {
          o.material = o.material.clone();
          o.material.userData.e0 = o.material.emissive ? o.material.emissive.clone() : null;
          o.material.userData.ei0 = o.material.emissiveIntensity ?? 1;
          if (!o.name.startsWith('Plinth')) addRim(o.material, tribeCol, 0.6);
          f.mats.push(o.material);
        }
      });
      f.height = (tpl.userData.height || 1.3) * FIG_SCALE;
      g.remove(ph);
      g.add(m);
      f.model = m;
      this.applyLook(f);
    });
    this.setHologram(uid, !!opts.holo);
    this.setGolden(uid, !!unit.golden);
    this.setKeywords(uid, unit.kw || {});
    if (opts.drop) this.dropIn(uid);
    return f;
  }

  applyLook(f) {
    for (const m of f.mats) {
      const e0 = m.userData.e0;
      if (!m.emissive) continue;
      m.emissive.copy(e0 || new THREE.Color(0, 0, 0));
      m.emissiveIntensity = m.userData.ei0;
      m.transparent = false;
      m.opacity = 1;
      if (m.userData.rim) {
        m.userData.rim.value.set(f.holo ? 0x6fe6ff : TRIBES[UNIT_BY_ID[f.id].tribe].color);
        m.userData.rimStrength.value = f.holo ? 1.2 : 0.6;
      }
      if (f.holo) {
        m.transparent = true;
        m.opacity = 0.92;
        m.emissive.setRGB(0.1, 0.45, 0.7);
        m.emissiveIntensity = 0.22;
      } else if (f.kw.reborn) {
        m.emissive.setRGB(0.25, 0.35, 0.7);
        m.emissiveIntensity = 0.35;
      }
      m.needsUpdate = true;
    }
    if (f.placeholder) f.placeholder.material.opacity = f.holo ? 0.75 : 1;
  }

  setHologram(uid, on) {
    const f = this.figs.get(uid);
    if (!f || f.holo === on) return;
    f.holo = on;
    this.applyLook(f);
  }

  setGolden(uid, on) {
    const f = this.figs.get(uid);
    if (!f || f.golden === on) return;
    f.golden = on;
    if (on && !f.extras.gold) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.045, 8, 6), new THREE.MeshStandardMaterial({
        color: 0xffc860, metalness: 1, roughness: 0.25, emissive: 0xff9a20, emissiveIntensity: 0.9,
      }));
      ring.rotation.x = Math.PI / 2;
      ring.rotation.z = Math.PI / 6;
      ring.position.y = 0.13;
      f.extras.gold = ring;
      f.group.add(ring);
    } else if (!on && f.extras.gold) {
      f.group.remove(f.extras.gold);
      delete f.extras.gold;
    }
  }

  setKeywords(uid, kw) {
    const f = this.figs.get(uid);
    if (!f) return;
    const changed = ['shield', 'taunt', 'venom', 'reborn'].some((k) => !!kw[k] !== !!f.kw[k]);
    f.kw = { ...kw };
    if (!changed) return;
    // Schutzfeld-Kuppel
    if (kw.shield && !f.extras.shield) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), shieldMat);
      s.scale.set(0.82, 0.95, 0.82);
      s.position.y = 0.62;
      f.extras.shield = s;
      f.group.add(s);
    } else if (!kw.shield && f.extras.shield) {
      f.group.remove(f.extras.shield);
      delete f.extras.shield;
    }
    // Bollwerk: Messing-Sechseckwall um den Sockel
    if (kw.taunt && !f.extras.taunt) {
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.9, 0.3, 6, 1, true), new THREE.MeshStandardMaterial({
        color: 0xb8823a, metalness: 1, roughness: 0.35, emissive: 0xff7a1a, emissiveIntensity: 0.25, side: THREE.DoubleSide,
      }));
      wall.position.y = 0.15;
      wall.castShadow = true;
      f.extras.taunt = wall;
      f.group.add(wall);
    } else if (!kw.taunt && f.extras.taunt) {
      f.group.remove(f.extras.taunt);
      delete f.extras.taunt;
    }
    // Toxin: grüner Glutring
    if (kw.venom && !f.extras.venom) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.05, 8, 24), new THREE.MeshBasicMaterial({ color: 0x8dff5c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
      r.rotation.x = Math.PI / 2;
      r.position.y = 0.16;
      f.extras.venom = r;
      f.group.add(r);
    } else if (!kw.venom && f.extras.venom) {
      f.group.remove(f.extras.venom);
      delete f.extras.venom;
    }
    this.applyLook(f);
  }

  update(uid, unit) {
    this.setGolden(uid, !!unit.golden);
    this.setKeywords(uid, unit.kw || {});
  }

  setTarget(uid, x, y, lift = 0, instant = false) {
    const f = this.figs.get(uid);
    if (!f) return;
    f.target = toWorld(x, y);
    f.lift = lift;
    if (instant) {
      f.group.position.copy(f.target);
      f.group.position.y += lift;
    }
  }

  remove(uid, mode = 'fade') {
    const f = this.figs.get(uid);
    if (!f) return Promise.resolve();
    this.figs.delete(uid);
    f.gone = true;
    const g = f.group;
    const p0 = g.position.clone();
    const dur = mode === 'die' ? 520 : 320;
    return this.anim(dur, (k) => {
      if (mode === 'die') {
        g.rotation.x = -ease(k) * 1.3;
        g.position.y = p0.y - k * 0.35;
      } else if (mode === 'up') {
        g.position.y = p0.y + k * 1.2;
      } else if (mode === 'sink') {
        g.position.y = p0.y - k * 0.6;
      }
      const s = mode === 'die' ? 1 - k * 0.2 : 1 - k * 0.5;
      g.scale.setScalar(Math.max(0.01, s));
      for (const m of f.mats) {
        m.transparent = true;
        m.opacity = 1 - k;
      }
      if (f.placeholder) f.placeholder.material.opacity = 1 - k;
    }).then(() => this.scene.remove(g));
  }

  // ---------- Bildschirm ----------
  screen(uid) {
    const f = this.figs.get(uid);
    if (!f) return null;
    const base = f.group.position.clone();
    const top = base.clone();
    top.y += f.height * f.group.scale.y;
    const a = base.project(this.camera);
    const b = top.project(this.camera);
    return { x: (a.x + 1) * 0.5 * W, y: (1 - a.y) * 0.5 * H, top: (1 - b.y) * 0.5 * H };
  }

  project(x, y, h = 0) {
    const v = toWorld(x, y, h).project(this.camera);
    return { x: (v.x + 1) * 0.5 * W, y: (1 - v.y) * 0.5 * H };
  }

  // Bühnenpunkt -> Tischpunkt
  pick(sx, sy) {
    const ndc = new THREE.Vector2((sx / W) * 2 - 1, -((sy / H) * 2 - 1));
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.plane, hit)) return null;
    return toTable(hit);
  }

  // ---------- Animationen ----------
  anim(dur, fn) {
    return new Promise((resolve) => {
      const a = { t: 0, dur: dur / 1000, fn, resolve, done: false };
      this.anims.add(a);
      // falls der Tab im Hintergrund keine Frames liefert
      setTimeout(() => {
        if (!a.done) {
          a.done = true;
          fn(1);
          this.anims.delete(a);
          resolve();
        }
      }, dur + 250);
    });
  }

  dropIn(uid) {
    const f = this.figs.get(uid);
    if (!f) return Promise.resolve();
    f.busy++;
    const g = f.group;
    const from = g.position.clone();
    return this.anim(420, (k) => {
      const e = k * k;
      g.position.lerpVectors(from, f.target, e);
      g.position.y = from.y + (f.target.y - from.y) * e;
      const s = 0.6 + 0.4 * Math.min(1, k * 1.4);
      g.scale.setScalar(k > 0.85 ? 1 + Math.sin((k - 0.85) / 0.15 * Math.PI) * 0.12 : s);
    }).then(() => {
      g.scale.setScalar(1);
      f.busy--;
    });
  }

  pop(uid) {
    const f = this.figs.get(uid);
    if (!f) return Promise.resolve();
    f.busy++;
    const g = f.group;
    return this.anim(380, (k) => {
      g.scale.setScalar(k < 1 ? Math.min(1.15, k * 1.4) - Math.max(0, k - 0.7) * 0.5 : 1);
    }).then(() => {
      g.scale.setScalar(1);
      f.busy--;
    });
  }

  pulse(uid, color = 0xffd27a, strength = 1.2, dur = 420) {
    const f = this.figs.get(uid);
    if (!f) return Promise.resolve();
    const c = new THREE.Color(color);
    return this.anim(dur, (k) => {
      const v = Math.sin(k * Math.PI) * strength;
      for (const m of f.mats) {
        if (!m.emissive) continue;
        m.emissive.copy(m.userData.e0 || new THREE.Color(0, 0, 0)).lerp(c, Math.min(1, v));
        m.emissiveIntensity = (m.userData.ei0 || 1) + v;
      }
      f.group.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.08);
    }).then(() => this.applyLook(f));
  }

  async lunge(uid, toUid, dur = 380) {
    const f = this.figs.get(uid);
    const t = this.figs.get(toUid);
    if (!f || !t) return;
    f.busy++;
    const g = f.group;
    const from = g.position.clone();
    const to = t.group.position.clone();
    const dir = to.clone().sub(from);
    const hitPos = from.clone().add(dir.multiplyScalar(0.78));
    const yaw = Math.atan2(to.x - from.x, to.z - from.z);
    await this.anim(dur, (k) => {
      const e = ease(k);
      const back = k < 0.3 ? -Math.sin(k / 0.3 * Math.PI) * 0.12 : 0;
      g.position.lerpVectors(from, hitPos, Math.max(0, e + back));
      g.position.y = from.y + Math.sin(Math.min(1, k) * Math.PI) * 0.9;
      g.rotation.y = yaw * Math.min(1, k * 2) * 0.6;
      g.rotation.x = Math.sin(k * Math.PI) * 0.25 * Math.sign(to.z - from.z);
    });
    f.returnFrom = hitPos;
    f.busy--;
  }

  async lungeBack(uid, dur = 260) {
    const f = this.figs.get(uid);
    if (!f || !f.returnFrom) return;
    f.busy++;
    const g = f.group;
    const from = f.returnFrom.clone();
    const ry = g.rotation.y;
    await this.anim(dur, (k) => {
      const e = ease(k);
      g.position.lerpVectors(from, f.target, e);
      g.rotation.y = ry * (1 - e);
      g.rotation.x = 0;
    });
    f.returnFrom = null;
    f.busy--;
  }

  shake(uid) {
    const f = this.figs.get(uid);
    if (!f) return;
    const g = f.group;
    this.anim(260, (k) => {
      g.rotation.z = Math.sin(k * Math.PI * 5) * 0.12 * (1 - k);
    });
  }

  // ---------- Schleife ----------
  step(dt) {
    this.t += dt;
    shieldMat.uniforms.uTime.value = this.t;
    for (const m of this.strips) m.material.uniforms.uTime.value = this.t * (this.combat ? 2.2 : 1);
    for (const r of this.rings) {
      const u = r.userData;
      r.material.opacity = u.hot ? 0.95 : 0.22 + 0.22 * Math.sin(this.t * 2.2 - u.i * 0.55 + (u.row === 'a' ? 0 : 1.7));
    }
    for (const a of [...this.anims]) {
      if (a.done) continue;
      a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      a.fn(k);
      if (k >= 1) {
        a.done = true;
        this.anims.delete(a);
        a.resolve();
      }
    }
    for (const f of this.figs.values()) {
      if (f.busy) continue;
      const g = f.group;
      const tgt = f.target.clone();
      tgt.y += f.lift + (f.holo ? 0.12 + Math.sin(this.t * 1.6 + f.bob) * 0.06 : 0);
      const k = 1 - Math.pow(0.0001, dt);
      g.position.lerp(tgt, f.lift > 0 ? 0.55 : k);
      g.rotation.y += (0 - g.rotation.y) * k;
      g.rotation.x += (0 - g.rotation.x) * k;
      if (f.holo) {
        for (const m of f.mats) m.opacity = 0.86 + Math.sin(this.t * 9 + f.bob) * 0.06;
        g.rotation.y = Math.sin(this.t * 0.7 + f.bob) * 0.25;
      }
      if (f.extras.shield) f.extras.shield.rotation.y = this.t * 0.4;
      if (f.extras.venom) f.extras.venom.material.opacity = 0.6 + Math.sin(this.t * 4 + f.bob) * 0.3;
    }
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  }
}

// ---------- Einzelansicht einer Figur (Detail-Overlay) ----------
export class FigureViewer {
  constructor(canvas, unit, scale = 1) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    const w = canvas.clientWidth || 420;
    const h = canvas.clientHeight || 520;
    this.renderer.setPixelRatio(Math.min(2, (window.devicePixelRatio || 1) * scale));
    this.renderer.setSize(w, h, false);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(24, w / h, 0.5, 50);
    this.camera.position.set(0, 1.6, 5.2);
    this.camera.lookAt(0, 0.75, 0);
    this.scene.add(new THREE.HemisphereLight(0xffe4c8, 0x201820, 1.3));
    const key = new THREE.DirectionalLight(0xffdcb0, 3);
    key.position.set(-3, 5, 4);
    this.scene.add(key);
    const col = new THREE.Color(TRIBES[UNIT_BY_ID[unit.id].tribe].color);
    const rim = new THREE.DirectionalLight(col, 3.5);
    rim.position.set(3, 3, -4);
    this.scene.add(rim);
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.rot = -0.4;
    this.vel = 0.25;
    this.alive = true;
    loadTemplate(unit.id).then((tpl) => {
      if (!tpl || !this.alive) return;
      const m = tpl.clone(true);
      const s = 1.55 / (tpl.userData.height || 1.3);
      m.scale.setScalar(s);
      this.pivot.add(m);
    });
    let last = performance.now();
    const loop = (now) => {
      if (!this.alive) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!this.dragging) this.rot += this.vel * dt;
      this.pivot.rotation.y = this.rot;
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lx = e.clientX;
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lx;
      this.lx = e.clientX;
      this.rot += dx * 0.012;
      this.vel = Math.max(-2, Math.min(2, dx * 0.05)) || this.vel;
    });
    canvas.addEventListener('pointerup', () => { this.dragging = false; });
  }

  destroy() {
    this.alive = false;
    this.renderer.dispose();
  }
}

export function preload(ids) {
  for (const id of ids) loadTemplate(id);
}

export const sleepMs = sleep;
