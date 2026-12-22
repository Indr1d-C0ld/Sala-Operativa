import { defaultPalette } from "./palette.js";

/**
 * Raddoppia un'immagine indicizzata quadrata disegnando i mezzi toni che la risoluzione doppia
 * permette: i bordi seguono le diagonali (EPX), le superfici si arrotondano con i colori vicini, e
 * ogni pixel torna al colore più simile fra i 256 della palette.
 */
export function refine2x(src: Uint8Array, n: number): Uint8Array {
  const pal = defaultPalette();
  const at = (x: number, y: number) => src[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))]!;
  const out = new Uint8Array(4 * n * n);
  const noti = new Map<number, number>();
  const vicino = (r: number, g: number, b: number): number => {
    const chiave = ((r >> 1) << 14) | ((g >> 1) << 7) | (b >> 1);
    let best = noti.get(chiave);
    if (best !== undefined) return best;
    best = 0;
    let min = Infinity;
    for (let k = 0; k < 256; k++) {
      const d = 0.3 * (pal[k * 3]! - r) ** 2 + 0.59 * (pal[k * 3 + 1]! - g) ** 2 + 0.11 * (pal[k * 3 + 2]! - b) ** 2;
      if (d < min) { min = d; best = k; }
    }
    noti.set(chiave, best);
    return best;
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const c = at(x, y), su = at(x, y - 1), giu = at(x, y + 1), sx = at(x - 1, y), dx = at(x + 1, y);
      for (let q = 0; q < 4; q++) {
        const destra = q & 1, basso = q >> 1;
        const oriz = destra ? dx : sx, vert = basso ? giu : su;
        // EPX: se i due vicini sono uguali e i loro opposti no, l'angolo prende il loro colore
        const e = oriz === vert && oriz !== (destra ? sx : dx) && vert !== (basso ? su : giu) ? oriz : c;
        const diag = at(x + (destra ? 1 : -1), y + (basso ? 1 : -1));
        const mix = [0, 1, 2].map((k) => {
          const v = (i: number) => pal[i * 3 + k]!;
          return Math.round(0.45 * v(e) + 0.55 * (0.5625 * v(c) + 0.1875 * (v(oriz) + v(vert)) + 0.0625 * v(diag)));
        });
        out[(2 * y + basso) * 2 * n + 2 * x + destra] = vicino(mix[0]!, mix[1]!, mix[2]!);
      }
    }
  }
  return out;
}
