/* Medidas del estadio y utilidades compartidas (metros; x = largo, y = ancho, z = altura). */
export const HL = 52.5, HW = 34;                    // media cancha: 105 x 68
export const GOAL_HALF = 3.66, GOAL_H = 2.44, GOAL_D = 2.0;
export const BOX_HALF = GOAL_HALF + 16.5, AREA_HALF = GOAL_HALF + 5.5;
export const BALL_R = 0.14;                         // un poco más grande que la real (0.11) para que se lea
export const BOARD_X = 56.6, BOARD_Y = 37, BOARD_H = 1.0;
export const GRAV = 9.8;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
