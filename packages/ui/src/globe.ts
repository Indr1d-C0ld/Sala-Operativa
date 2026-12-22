import { RAMP } from "./palette.js";
import type { MapRaster } from "./map.js";

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const GRADI = Math.PI / 180;
const miller = (lat: number): number => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat));

/** Limite nord della carta, in gradi (tools/build_map.py). */
const LAT_N = 84;

/**
 * Il globo visto dallo spazio, in proiezione ortografica, ricavato dal rilievo della carta: sole in
 * alto a sinistra, notte sfumata a dithering e un velo d'atmosfera sul bordo. `lon` e `lat` (gradi)
 * sono il punto al centro; la tessera `evidenza`, se c'è, è segnata in ambra.
 *
 * Restituisce un'immagine quadrata di lato 2·(r + 6), con 0 dove si vede lo sfondo.
 */
export function renderGlobe(map: MapRaster, r: number, lon: number, lat: number, evidenza = -1): { size: number; pixels: Uint8Array } {
  const m = r + 6, size = 2 * m;
  const out = new Uint8Array(size * size);
  const { relief, width: w, height: h, pixels } = map;
  if (!relief) return { size, pixels: out };
  const scala = w / (2 * Math.PI), alto = miller(LAT_N * GRADI);
  const sinB = Math.sin(lat * GRADI), cosB = Math.cos(lat * GRADI);
  const [lx, ly, lz] = [-0.52, 0.42, 0.74];            // direzione del sole
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5 - m) / r, y = (m - py - 0.5) / r;
      const d2 = x * x + y * y;
      const soglia = BAYER4[(py & 3) * 4 + (px & 3)]! / 16;
      const sole = x * lx + y * ly;
      if (d2 > 1) {
        // atmosfera: solo dalla parte del giorno, sempre più rada
        const fuori = (Math.sqrt(d2) - 1) * r / 6;
        if (fuori < 1 && (1 - fuori) * Math.min(1, 0.35 + 0.9 * sole) > soglia + 0.06) out[py * size + px] = RAMP.sea + Math.round(12 - 6 * fuori);
        continue;
      }
      const z = Math.sqrt(1 - d2);
      const la = Math.asin(Math.min(1, Math.max(-1, z * sinB + y * cosB)));
      const lo = lon * GRADI + Math.atan2(x, z * cosB - y * sinB);
      const mx = (((Math.floor((lo + Math.PI) * scala) % w) + w) % w);
      const my = Math.floor((alto - miller(la)) * scala);
      let c: number;
      if (my < h * 0.03) {
        // banchisa: oltre il bordo della carta e un po' più giù, con il margine frastagliato
        const margine = 85.5 + 0.9 * Math.sin(lo * 2 + 1) + 0.5 * Math.sin(lo * 3) + 0.3 * Math.sin(lo * 7 + 2);
        const terra = my >= 0 && pixels[my * w + mx]! > 0;
        c = terra ? relief[my * w + mx]! : la / GRADI > margine ? RAMP.ice + 11 + ((px * 7 + py * 3) % 5 ? 0 : 1) : RAMP.sea + 4;
      }
      else if (my >= h) c = la < -68 * GRADI ? RAMP.ice + 13 : RAMP.sea + 3;
      else {
        const p = my * w + mx;
        c = relief[p]!;
        const t = pixels[p]! - 1;
        if (t >= 0 && t === evidenza) {
          const bordo = [p - 1, p + 1, p - w, p + w].some((q) => (pixels[q] ?? 0) - 1 !== t);
          c = bordo ? RAMP.amber + 15 : ((px + py) & 1 ? RAMP.amber + 11 : c);
        }
      }
      const luce = sole + z * lz;
      // dal pieno giorno (+1 tono) alla notte; il mare riflette il sole in una macchia chiara
      let tono = luce > 0.75 ? (luce - 0.75) * 5 : (luce - 0.75) * 13;
      const mare = c >= RAMP.sea && c < RAMP.sea + 16;
      if (mare && luce > 0.93) tono += (luce - 0.93) * 55;
      const orlo = 1 - z;
      // l'aria vista di taglio schiarisce l'orlo illuminato
      const velo = (orlo - 0.62) / 0.38 * Math.min(1, 0.35 + 1.1 * sole);
      if (velo > soglia * 0.9 + 0.08) { c = RAMP.sea + 7; tono = velo * 6; }
      const base = c & ~15;
      const v = Math.min(15, Math.max(1, (c & 15) + Math.floor(tono + soglia)));
      out[py * size + px] = base + v;
    }
  }
  return { size, pixels: out };
}
