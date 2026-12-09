/** Dados compartilhados da seção de campanhas, "corrida na trincheira" (seção e cena 3D). */

export const DEATH_STAR_URL = '/death_star_-_star_wars.glb';

/** Distância percorrida na trincheira a cada missão. */
export const SEG = 70;

/** Fração da missão em que a nave já cruzou o portal e o tempo desacelera. */
export const CROSS = 0.35;

/** Estado que a seção escreve e a cena lê a cada quadro, sem re-render do React. */
export interface TrenchState {
  /** 0–1 mergulho; i+1 … i+2 é a missão i; n+1 … n+2 é o torpedo e a explosão. */
  u: number;
  px: number;
  py: number;
}

/** Fração da missão gasta na arrancada entre um portal e o próximo. */
const RUSH = 0.48;

const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * Avanço dentro de uma missão: acelera e freia em curva suave até o portal e depois segue
 * devagar (tempo lento). Sem tranco: a velocidade no começo e no fim da arrancada é a mesma
 * do trecho lento.
 */
export const ease = (f: number) => 0.74 * smoother(Math.min(f / RUSH, 1)) + 0.26 * f;

/** Distância total percorrida na trincheira para um dado `u`. */
export function travelOf(u: number, n: number) {
  if (u < 1) return (u - 1) * SEG * 0.5;
  if (u >= n + 1) return SEG * n + (u - n - 1) * 24;
  const k = Math.floor(u);
  return SEG * (k - 1 + ease(u - k));
}

/** Fração da missão em que o scroll estaciona (painel aberto). */
export const STOP = 0.62;

/** Onde fica o portal da missão i: na parada ele está 9 à frente da câmera, emoldurando a nave, que o atravessa devagar. */
export const gateTravel = (i: number) => SEG * (i + ease(STOP)) + 9;

/** Onde fica o duto de exaustão, logo depois da última missão. */
export const portTravel = (n: number) => SEG * n + 30;
