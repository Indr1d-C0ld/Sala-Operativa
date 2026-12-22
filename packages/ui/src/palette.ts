/**
 * Palette a 256 colori del gioco, in stile SVGA anni '90 ma originale: sedici rampe da 16 toni.
 * I nomi indicano l'indice del primo colore di ogni rampa. Le stesse rampe stanno in
 * tools/palette.py, per gli script che preparano le immagini (un test le confronta).
 */
export const RAMP = {
  black: 0,
  ice: 0,         // neve e ghiaccio: il primo tono è il nero dello sfondo
  grey: 16,       // 16 grigi, dal nero al bianco
  green: 32,      // verde terminale
  amber: 48,
  red: 64,
  blue: 80,
  cyan: 96,
  brown: 112,
  olive: 128,
  violet: 144,
  sea: 160,       // fondali, dall'abisso alla costa
  forest: 176,
  sand: 192,
  rock: 208,
  skin: 224,      // incarnati dei ritratti
  steel: 240,     // cornici e pannelli
} as const;

type Rgb = [number, number, number];

/** Rampa lineare fra due colori. */
function ramp(from: Rgb, to: Rgb): Rgb[] {
  return Array.from({ length: 16 }, (_, k) => {
    const t = k / 15;
    return [0, 1, 2].map((c) => Math.round(from[c]! + (to[c]! - from[c]!) * t)) as Rgb;
  });
}

/** Rampa che cambia tinta passando per quattro colori: ombra, mezz'ombra, mezza luce, luce. */
function tinta(...q: [Rgb, Rgb, Rgb, Rgb]): Rgb[] {
  return Array.from({ length: 16 }, (_, k) => {
    const a = q[Math.floor(k / 5)]!, b = q[Math.min(Math.floor(k / 5) + 1, 3)]!;
    return [0, 1, 2].map((c) => Math.round(a[c]! + ((b[c]! - a[c]!) * (k % 5)) / 5)) as Rgb;
  });
}

/** Palette RGB: 256 triple. */
export function defaultPalette(): Uint8Array {
  const p = new Uint8Array(256 * 3);
  const put = (start: number, colors: Rgb[]) => colors.forEach((c, k) => p.set(c, (start + k) * 3));
  put(RAMP.ice, tinta([0, 0, 0], [74, 98, 140], [172, 198, 222], [250, 253, 255]));
  put(RAMP.grey, ramp([0, 0, 0], [255, 255, 255]));
  put(RAMP.green, ramp([0, 24, 0], [140, 255, 120]));
  put(RAMP.amber, ramp([28, 14, 0], [255, 200, 60]));
  put(RAMP.red, ramp([30, 0, 0], [255, 80, 60]));
  put(RAMP.blue, ramp([0, 6, 30], [90, 140, 255]));
  put(RAMP.cyan, ramp([0, 24, 28], [120, 255, 255]));
  put(RAMP.brown, ramp([24, 14, 6], [220, 180, 120]));
  put(RAMP.olive, ramp([16, 20, 4], [190, 210, 90]));
  put(RAMP.violet, ramp([16, 0, 24], [210, 120, 255]));
  put(RAMP.sea, tinta([3, 8, 28], [10, 38, 82], [26, 92, 134], [118, 206, 204]));
  put(RAMP.forest, tinta([8, 20, 16], [24, 62, 34], [70, 118, 48], [172, 198, 104]));
  put(RAMP.sand, tinta([44, 26, 18], [130, 84, 46], [210, 162, 92], [252, 234, 178]));
  put(RAMP.rock, tinta([22, 18, 26], [82, 70, 72], [150, 136, 122], [234, 228, 214]));
  put(RAMP.skin, tinta([38, 16, 18], [122, 66, 48], [206, 142, 104], [254, 224, 192]));
  put(RAMP.steel, tinta([8, 12, 20], [36, 48, 66], [96, 116, 138], [216, 230, 240]));
  return p;
}
