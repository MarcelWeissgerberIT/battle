// Bühnenmaße. Passen zu tools/blender/board.py.
export const W = 1600;
export const H = 1000;
export const CX = 888;
export const ROW_A = 262;
export const ROW_B = 540;
export const FRONT = 401;
export const SLOT = 170;
export const KEEPER = [888, 84];
export const HERO = [888, 735];
export const POWER = [1015, 745];
export const FIGHT = [1430, 745];
export const MEDAL = [700, 84];
export const REROLL = [1075, 84];
export const FREEZE = [1170, 84];
export const GOLD = [690, 745];
export const HAND_Y = 915;
export const HAND_X0 = 318;
export const HAND_X1 = 1458;
export const TOKEN_W = 150;
export const TOKEN_H = 173;
export const CARD_W = 124;
export const CARD_H = 168;

export const slotX = (i) => CX + (i - 3.5) * SLOT;

// Diener rasten auf den Sechseck-Sockeln ein, möglichst mittig.
export function rowXs(n) {
  const start = Math.floor((8 - n) / 2);
  return Array.from({ length: n }, (_, k) => slotX(start + k));
}

export function handXs(n) {
  if (!n) return [];
  const span = HAND_X1 - HAND_X0 - CARD_W;
  const step = n > 1 ? Math.min(CARD_W + 6, span / (n - 1)) : 0;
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
