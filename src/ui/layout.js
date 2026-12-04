// Bühnenmaße. Passen zu tools/blender/board.py.
export const W = 1600;
export const H = 1000;
export const CX = 888;
export const ROW_A = 262;
export const ROW_B = 540;
export const FRONT = 401;
export const SLOT = 170;
export const KEEPER = [888, 84];
export const HERO = [888, 718];
export const POWER = [1015, 728];
export const FIGHT = [1430, 728];
export const MEDAL = [700, 84];
export const REROLL = [1075, 84];
export const FREEZE = [1170, 84];
export const GOLD = [690, 728];
export const HAND_Y = 884;
export const HAND_X0 = 318;
export const HAND_X1 = 1458;
export const TOKEN_W = 150;
export const TOKEN_H = 173;
export const CARD_W = 150;
export const CARD_H = 204;

export const slotX = (i) => CX + (i - 3.5) * SLOT;

// Diener rasten auf den Sechseck-Sockeln ein, möglichst mittig.
export function rowXs(n) {
  const start = Math.floor((8 - n) / 2);
  return Array.from({ length: n }, (_, k) => slotX(start + k));
}

export function handXs(n) {
  if (!n) return [];
  const span = HAND_X1 - HAND_X0 - CARD_W;
  const step = n > 1 ? Math.min(CARD_W + 10, span / (n - 1)) : 0;
  const total = step * (n - 1);
  return Array.from({ length: n }, (_, k) => CX - total / 2 + k * step);
}

// Einfügeposition beim Ziehen auf das Brett
export function insertIndex(x, n) {
  const xs = rowXs(n + 1);
  let best = 0;
  let bd = Infinity;
  xs.forEach((sx, i) => {
    const d = Math.abs(sx - x);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];

// ---------- 3D-Tisch ----------
// Der Tisch ist um die Bühnenmitte gekippt: perspective(PERSP) rotateX(TILT) scale(TSCALE).
export const TILT = 16;
export const PERSP = 2100;
export const TSCALE = 0.96;
const RAD = (TILT * Math.PI) / 180;
const COS = Math.cos(RAD);
const SIN = Math.sin(RAD);

// Tischkoordinaten -> flache Bühnenkoordinaten
export function project(x, y, z = 0) {
  const dx = (x - 800) * TSCALE;
  const dy = (y - 500) * TSCALE;
  const yr = dy * COS - z * SIN;
  const zr = dy * SIN + z * COS;
  const f = PERSP / (PERSP - zr);
  return { x: 800 + dx * f, y: 500 + yr * f, f };
}

// flache Bühnenkoordinaten -> Punkt auf dem Tisch
export function unproject(sx, sy) {
  const u = sx - 800;
  const v = sy - 500;
  const dy = (v * PERSP) / (PERSP * COS + v * SIN);
  const f = PERSP / (PERSP - dy * SIN);
  const dx = u / f;
  return { x: 800 + dx / TSCALE, y: 500 + dy / TSCALE };
}
