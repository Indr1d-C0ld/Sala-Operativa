/**
 * Carta del mondo: caricamento, vista ingrandita (Z, rotella, trascinamento), colori dei paesi e
 * paese sotto un punto dello schermo.
 */
import { warOf } from "@melchior/core";
import {
  RAMP, WIDTH, drawMap, tileAt, windowToMap, type MapEmphasis, type MapRaster, type MapStyle, type MapWindow,
} from "@melchior/ui";
import { MAP_Y } from "./layout.js";
import { S, fb, scelto } from "./stato.js";

export const MAP_STYLE: MapStyle = {
  seaA: RAMP.blue + 2, seaB: RAMP.blue + 4, neutral: RAMP.grey + 7, coast: RAMP.blue + 0, border: RAMP.grey + 3,
  highlight: RAMP.grey + 15,
  view: "politica",                // V passa alla vista fisica (rilievo PixelLab velato)
};
// colori originali per le ideologie (lettere delle regole)
const IDEOLOGY_COLOR: Record<string, number> = {
  A: RAMP.blue + 12, B: RAMP.red + 11, C: RAMP.violet + 12, D: RAMP.brown + 5, E: RAMP.olive + 12, F: RAMP.green + 8,
  G: RAMP.cyan + 12, H: RAMP.violet + 8, J: RAMP.amber + 11, K: RAMP.amber + 14, L: RAMP.brown + 10, M: RAMP.olive + 8,
};
const CYCLE = [RAMP.red + 11, RAMP.blue + 12, RAMP.amber + 12, RAMP.olive + 11, RAMP.violet + 11, RAMP.cyan + 11,
  RAMP.brown + 11, RAMP.green + 9, RAMP.red + 7, RAMP.blue + 8, RAMP.amber + 8, RAMP.violet + 7];

export const M = {
  carta: null as MapRaster | null,
  owners: [] as number[],          // per ogni tessera della carta, il paese dello scenario
  zoom: 0,
  dettaglio: null as MapRaster | null,
  dettaglioInCarica: false,
  centro: [0, 0] as [number, number],      // centro della vista, in pixel della carta 4×
  trascina: null as { centro: [number, number] } | null,
};
let tileStats: { n: number; cx: number; sx: number; hx: Float64Array; hy: Float64Array }[] = [];

export async function loadMap(): Promise<void> {
  const base = `${import.meta.env.BASE_URL}mappa/`;
  const [meta, bin, rilievo] = await Promise.all([
    fetch(`${base}carta.json`).then((r) => r.json() as Promise<Omit<MapRaster, "pixels">>),
    fetch(`${base}carta.bin`).then((r) => r.arrayBuffer()),
    // rilievo pixel-art (tools/build_relief.py): se manca si torna alla carta a campiture piene
    fetch(`${base}rilievo.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null),
  ]);
  const pixels = new Uint8Array(bin);
  const relief = rilievo && rilievo.byteLength === pixels.length ? new Uint8Array(rilievo) : undefined;
  M.carta = relief ? { ...meta, pixels, relief } : { ...meta, pixels };
}

// Vista ingrandita: finestra sulla carta 4× (tools/build_map.py 2560), caricata la prima volta che
// serve. Livello 1 "regione" a 1:1, livello 2 "paese" con i pixel raddoppiati.
async function loadDetail(ridisegna: () => void): Promise<void> {
  if (M.dettaglio || M.dettaglioInCarica) return;
  M.dettaglioInCarica = true;
  S.notice = S.testi.caricamentoCarta;
  ridisegna();
  const base = `${import.meta.env.BASE_URL}mappa/`;
  try {
    const [meta, bin, rilievo] = await Promise.all([
      fetch(`${base}carta_2560.json`).then((r) => r.json() as Promise<Omit<MapRaster, "pixels">>),
      fetch(`${base}carta_2560.bin`).then((r) => r.arrayBuffer()),
      fetch(`${base}rilievo_2560.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null),
    ]);
    const pixels = new Uint8Array(bin);
    const relief = rilievo && rilievo.byteLength === pixels.length ? new Uint8Array(rilievo) : undefined;
    // per ogni tessera gli istogrammi delle colonne e delle righe (per la mediana) e la direzione
    // media in x, perché la carta si ripete (Russia, Figi). Ogni pixel pesa per la superficie vera
    // che copre: nella proiezione di Miller le terre del nord sono ingrandite (l'Alaska).
    const w = meta.width, h = meta.height;
    const scale = w / (2 * Math.PI);
    const yTop = 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * (84 * Math.PI) / 180));
    const rowWeight = Array.from({ length: h }, (_, y) => {
      const lat = 2.5 * Math.atan(Math.exp((yTop - (y + 0.5) / scale) / 1.25)) - 0.625 * Math.PI;
      return Math.cos(lat) * Math.cos(0.8 * lat);
    });
    tileStats = meta.tiles.map(() => ({ n: 0, cx: 0, sx: 0, hx: new Float64Array(w), hy: new Float64Array(h) }));
    for (let p = 0; p < pixels.length; p++) {
      const t = pixels[p]!;
      if (!t) continue;
      const s = tileStats[t - 1]!;
      const x = p % w, y = Math.floor(p / w);
      const a = (x / w) * 2 * Math.PI;
      const k = rowWeight[y]!;
      s.n += k;
      s.cx += k * Math.cos(a);
      s.sx += k * Math.sin(a);
      s.hx[x]! += k;
      s.hy[y]! += k;
    }
    M.dettaglio = relief ? { ...meta, pixels, relief } : { ...meta, pixels };
    centerOn(scelto());
  } catch {
    M.zoom = 0;
  }
  M.dettaglioInCarica = false;
  if (S.notice === S.testi.caricamentoCarta) S.notice = "";
  ridisegna();
}

/**
 * Centro di un paese nella carta 4×: la mediana dei pixel delle tessere che governa, così le
 * terre lontane (l'Alaska per gli Stati Uniti) non spostano il centro fuori dal paese. In x la
 * mediana parte dal punto opposto alla direzione media, perché la carta si ripete.
 */
function countryCenter(i: number): [number, number] | null {
  if (!M.dettaglio) return null;
  const { width: w, height: h } = M.dettaglio;
  const hx = new Float64Array(w), hy = new Float64Array(h);
  let n = 0, cx = 0, sx = 0;
  M.owners.forEach((o, t) => {
    const s = tileStats[t];
    if (!s || s.n <= 0 || ruler(o) !== i) return;
    n += s.n; cx += s.cx; sx += s.sx;
    for (let k = 0; k < w; k++) hx[k]! += s.hx[k]!;
    for (let k = 0; k < h; k++) hy[k]! += s.hy[k]!;
  });
  if (n <= 0) return null;
  const median = (hist: Float64Array, start: number) => {
    let acc = 0;
    for (let k = 0; k < hist.length; k++) {
      const j = (start + k) % hist.length;
      acc += hist[j]!;
      if (acc * 2 >= n) return j + 0.5;
    }
    return start;
  };
  const opposite = Math.round(((Math.atan2(sx, cx) / (2 * Math.PI)) * w + w * 1.5)) % w;
  return [median(hx, opposite), median(hy, 0)];
}

export function centerOn(i: number | undefined): void {
  const c = i === undefined ? null : countryCenter(i);
  if (c) M.centro = c;
}

/** Carta e finestra da disegnare: il mondo, o la finestra sulla carta 4× attorno a `centro`. */
export function mapView(): { map: MapRaster; win?: MapWindow } | null {
  const { carta, dettaglio, zoom, centro } = M;
  if (!carta) return null;
  if (zoom === 0 || !dettaglio) return { map: carta };
  const vw = WIDTH / zoom, vh = Math.ceil(carta.height / zoom);
  const x = Math.round(centro[0] - vw / 2);
  const y = Math.round(Math.min(Math.max(centro[1] - vh / 2, 0), dettaglio.height - vh));
  return { map: dettaglio, win: { x, y, w: WIDTH, h: carta.height, scale: zoom } };
}

/** Cambia livello di ingrandimento; `at` è un punto della carta sullo schermo da mettere al centro. */
export function setZoom(z: number, ridisegna: () => void, at?: [number, number]): void {
  const { carta, dettaglio } = M;
  z = Math.min(Math.max(z, 0), 2);
  if (z === M.zoom) return;
  if (at && carta) {
    const v = mapView();
    if (v?.win && dettaglio) {
      const m = windowToMap(dettaglio, v.win, at[0], at[1]);
      if (m) M.centro = [m[0] + 0.5, m[1] + 0.5];
    } else if (z > 0) {
      const k = (dettaglio?.width ?? carta.width * 4) / carta.width;
      M.centro = [(at[0] + 0.5) * k, (at[1] + 0.5) * k];
    }
  } else if (z > M.zoom) centerOn(scelto());
  M.zoom = z;
  if (M.zoom > 0 && !M.dettaglio) void loadDetail(ridisegna);
}

/** Sposta la vista ingrandita trascinando (in orizzontale la carta si ripete). */
export function trascina(dx: number, dy: number, fine: boolean): boolean {
  const d = M.dettaglio;
  if (M.zoom === 0 || !d) return false;
  M.trascina ??= { centro: [...M.centro] };
  const w = d.width;
  M.centro = [(((M.trascina.centro[0] - dx / M.zoom) % w) + w) % w,
    Math.min(Math.max(M.trascina.centro[1] - dy / M.zoom, 0), d.height)];
  if (fine) M.trascina = null;
  return true;
}

/** Chi governa davvero un paese: un territorio annesso passa al conquistatore. */
export function ruler(i: number): number {
  const sim = S.sim;
  if (!sim || i < 0) return i;
  let o = i;
  for (let k = 0; k < 4; k++) {
    const c = sim.world.countries[o];
    if (!c || c.econPower || c.controlledBy < 0 || c.controlledBy === o) break;
    o = c.controlledBy;
  }
  return o;
}

function countryEmphasis(i: number): MapEmphasis {
  if (scelto() === i) return "scelto";
  return i === S.hovered ? "sopra" : "normale";
}

function countryColor(i: number): number {
  const sim = S.sim;
  if (!sim) return MAP_STYLE.neutral;
  const sel = scelto();
  const war = warOf(sim.world, i);
  if (war && sel !== i && i !== S.hovered) return war.theater === i ? RAMP.red + 13 : RAMP.red + 9;
  if (sel === i) return RAMP.green + 15;
  if (i === S.hovered) return RAMP.grey + 15;
  const w = sim.world;
  const c = w.countries[i]!;
  if (S.colorMode === 0) return IDEOLOGY_COLOR[c.ideology] ?? MAP_STYLE.neutral;
  if (S.colorMode === 1) return c.team ? CYCLE[(c.team - 1) % CYCLE.length]! : RAMP.grey + 9;
  const r = w.regions.findIndex((r) => r.members.some((m) => m.core && m.country === i));
  return r >= 0 ? CYCLE[r % CYCLE.length]! : MAP_STYLE.neutral;
}

/** Disegna la carta; restituisce false se non è ancora caricata. */
export function disegnaCarta(): boolean {
  const v = mapView();
  if (!v) return false;
  drawMap(fb, v.map, 0, MAP_Y, M.owners.map(ruler), countryColor, MAP_STYLE, countryEmphasis, v.win);
  return true;
}

/** Il paese (chi lo governa) sotto un punto dello schermo, o -1. */
export function paeseSotto(x: number, y: number): number {
  const v = mapView();
  if (!v || !M.carta || y < MAP_Y || y >= MAP_Y + M.carta.height) return -1;
  const t = tileAt(v.map, x, y - MAP_Y, v.win);
  return t >= 0 ? ruler(M.owners[t] ?? -1) : -1;
}
