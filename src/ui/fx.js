// Partikel auf einer Leinwand über der Bühne: Glut, Funken, Splitter, Münzen.
import { H, W } from './layout.js';

export class Fx {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.p = [];
    this.ambient = true;
    this.ambientColor = [255, 140, 60];
    this.last = performance.now();
    this.shakeT = 0;
    this.onShake = null;
    this.alive = true;
    const loop = (t) => {
      if (!this.alive) return;
      this.step(Math.min(0.05, (t - this.last) / 1000));
      this.last = t;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  stop() {
    this.alive = false;
  }

  resize(scale) {
    const r = Math.min(2, (window.devicePixelRatio || 1) * scale);
    this.c.width = Math.round(W * r);
    this.c.height = Math.round(H * r);
    this.g.setTransform(r, 0, 0, r, 0, 0);
  }

  add(o) {
    if (this.p.length < 600) this.p.push(o);
  }

  burst(x, y, color = [255, 150, 60], n = 24, speed = 260, size = 3, life = 0.7) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 300, life, t: 0, size: size * (0.5 + Math.random()), color, kind: 'spark' });
    }
  }

  shards(x, y, color = [255, 210, 110], n = 18) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 120 + Math.random() * 260;
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: 500, life: 0.8, t: 0, size: 4 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, color, kind: 'shard' });
    }
  }

  ring(x, y, color = [255, 200, 100], r0 = 20, r1 = 120, life = 0.5, width = 6) {
    this.add({ x, y, r0, r1, life, t: 0, color, width, kind: 'ring' });
  }

  coins(x0, y0, x1, y1, n = 6) {
    for (let i = 0; i < n; i++) {
      this.add({ x: x0, y: y0, x0, y0, x1, y1, life: 0.55 + i * 0.05, t: -i * 0.04, kind: 'coin', size: 9 });
    }
  }

  beam(x0, y0, x1, y1, color = [255, 120, 40], life = 0.35) {
    this.add({ x0, y0, x1, y1, life, t: 0, color, kind: 'beam' });
  }

  shake(power = 8, dur = 0.3) {
    this.shakeT = dur;
    this.shakeP = power;
  }

  step(dt) {
    const g = this.g;
    g.clearRect(0, 0, W, H);
    if (this.ambient && Math.random() < dt * 22) {
      const [r, gg, b] = this.ambientColor;
      this.add({ x: 180 + Math.random() * (W - 180), y: H + 10, vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 50, g: 0, life: 6 + Math.random() * 5, t: 0, size: 1 + Math.random() * 2.2, color: [r, gg, b], kind: 'ember', ph: Math.random() * 6 });
    }
    g.globalCompositeOperation = 'lighter';
    const keep = [];
    for (const p of this.p) {
      p.t += dt;
      if (p.t < 0) {
        keep.push(p);
        continue;
      }
      const k = p.t / p.life;
      if (k >= 1) continue;
      keep.push(p);
      if (p.kind === 'spark' || p.kind === 'ember' || p.kind === 'shard') {
        p.vy += (p.g || 0) * dt;
        p.x += p.vx * dt + (p.kind === 'ember' ? Math.sin(p.t * 2 + p.ph) * 0.4 : 0);
        p.y += p.vy * dt;
      }
      const [r, gg, b] = p.color || [255, 200, 90];
      if (p.kind === 'spark' || p.kind === 'ember') {
        const a = p.kind === 'ember' ? Math.sin(Math.PI * k) * 0.8 : 1 - k;
        g.fillStyle = `rgba(${r},${gg},${b},${a})`;
        g.beginPath();
        g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        g.fill();
      } else if (p.kind === 'shard') {
        p.rot += p.vr * dt;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.fillStyle = `rgba(${r},${gg},${b},${1 - k})`;
        g.beginPath();
        g.moveTo(-p.size, 0);
        g.lineTo(0, -p.size * 0.6);
        g.lineTo(p.size, 0);
        g.lineTo(0, p.size * 0.4);
        g.fill();
        g.restore();
      } else if (p.kind === 'ring') {
        const rr = p.r0 + (p.r1 - p.r0) * Math.sqrt(k);
        g.strokeStyle = `rgba(${r},${gg},${b},${1 - k})`;
        g.lineWidth = p.width * (1 - k) + 1;
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 2 + (i * Math.PI) / 3;
          const px = p.x + rr * Math.cos(a);
          const py = p.y + rr * Math.sin(a);
          if (i) g.lineTo(px, py);
          else g.moveTo(px, py);
        }
        g.closePath();
        g.stroke();
      } else if (p.kind === 'coin') {
        const e = k * k * (3 - 2 * k);
        const x = p.x0 + (p.x1 - p.x0) * e;
        const y = p.y0 + (p.y1 - p.y0) * e - Math.sin(Math.PI * k) * 90;
        g.fillStyle = `rgba(255,200,80,${1 - k * 0.5})`;
        g.beginPath();
        g.ellipse(x, y, p.size, p.size * (0.4 + 0.6 * Math.abs(Math.cos(p.t * 14))), 0, 0, Math.PI * 2);
        g.fill();
      } else if (p.kind === 'beam') {
        g.strokeStyle = `rgba(${r},${gg},${b},${1 - k})`;
        g.lineWidth = 10 * (1 - k) + 2;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(p.x0, p.y0);
        g.lineTo(p.x1, p.y1);
        g.stroke();
      }
    }
    this.p = keep;
    g.globalCompositeOperation = 'source-over';
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const s = this.shakeT > 0 ? this.shakeP * (this.shakeT / 0.3) : 0;
      this.onShake?.((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
  }
}
