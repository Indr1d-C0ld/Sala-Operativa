/**
 * Carta del mondo: caricamento, vista ingrandita (Z, rotella, trascinamento), colori dei paesi e
 * paese sotto un punto dello schermo.
 */
import { occupationOf, relationLevel, warOf, type Report } from "@melchior/core";
import {
  RAMP, WIDTH, drawMap, renderGlobe, tileAt, windowToMap, type MapEmphasis, type MapRaster, type MapStyle, type MapWindow,
} from "@melchior/ui";
import { classicRules } from "@melchior/data";
import { MAP_Y, type Rett } from "./layout.js";
import { S, fb, scelto } from "./stato.js";

export const MAP_STYLE: MapStyle = {
  seaA: RAMP.sea + 2, seaB: RAMP.sea + 3, neutral: RAMP.grey + 7, coast: RAMP.sea + 1, border: RAMP.grey + 3,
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
  centro: [0, 0] as [number, number],      // centro della vista, in pixel della carta ingrandita
  trascina: null as { centro: [number, number] } | null,
};
type TileStats = { n: number; cx: number; sx: number; hx: Float64Array; hy: Float64Array }[];
/** Statistiche delle tessere della carta ingrandita (per centrare la vista) e della carta del mondo (per le icone). */
let tileStats: TileStats = [];
let tileStatsCarta: TileStats = [];

/**
 * Per ogni tessera gli istogrammi delle colonne e delle righe (per la mediana) e la direzione
 * media in x, perché la carta si ripete (Russia, Figi). Ogni pixel pesa per la superficie vera
 * che copre: nella proiezione di Miller le terre del nord sono ingrandite (l'Alaska).
 */
function statistiche(meta: Omit<MapRaster, "pixels">, pixels: Uint8Array): TileStats {
  const w = meta.width, h = meta.height;
  const scale = w / (2 * Math.PI);
  const yTop = 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * (84 * Math.PI) / 180));
  const rowWeight = Array.from({ length: h }, (_, y) => {
    const lat = 2.5 * Math.atan(Math.exp((yTop - (y + 0.5) / scale) / 1.25)) - 0.625 * Math.PI;
    return Math.cos(lat) * Math.cos(0.8 * lat);
  });
  const stats: TileStats = meta.tiles.map(() => ({ n: 0, cx: 0, sx: 0, hx: new Float64Array(w), hy: new Float64Array(h) }));
  for (let p = 0; p < pixels.length; p++) {
    const t = pixels[p]!;
    if (!t) continue;
    const s = stats[t - 1];
    if (!s) continue;
    const x = p % w, y = Math.floor(p / w);
    const a = (x / w) * 2 * Math.PI;
    const k = rowWeight[y]!;
    s.n += k;
    s.cx += k * Math.cos(a);
    s.sx += k * Math.sin(a);
    s.hx[x]! += k;
    s.hy[y]! += k;
  }
  return stats;
}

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
  tileStatsCarta = statistiche(meta, pixels);
}

// Vista ingrandita: finestra sulla carta ingrandita (tools/build_map.py 2560), caricata la prima volta che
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
    tileStats = statistiche(meta, pixels);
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
 * Centro di un paese nella carta ingrandita: la mediana dei pixel delle tessere che governa, così le
 * terre lontane (l'Alaska per gli Stati Uniti) non spostano il centro fuori dal paese. In x la
 * mediana parte dal punto opposto alla direzione media, perché la carta si ripete.
 */
function countryCenter(i: number, map: MapRaster | null = M.dettaglio, stats: TileStats = tileStats): [number, number] | null {
  if (!map) return null;
  const { width: w, height: h } = map;
  const hx = new Float64Array(w), hy = new Float64Array(h);
  let n = 0, cx = 0, sx = 0;
  M.owners.forEach((o, t) => {
    const s = stats[t];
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

/** Carta e finestra da disegnare: il mondo, o la finestra sulla carta ingrandita attorno a `centro`. */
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

/** Chi governa davvero un paese: un territorio annesso passa al conquistatore; ◇ uno occupato resta sé stesso. */
export function ruler(i: number): number {
  const sim = S.sim;
  if (!sim || i < 0) return i;
  let o = i;
  for (let k = 0; k < 4; k++) {
    const c = sim.world.countries[o];
    if (!c || c.econPower || c.controlledBy < 0 || c.controlledBy === o || occupationOf(sim.world, o)) break;
    o = c.controlledBy;
  }
  return o;
}

function countryEmphasis(i: number): MapEmphasis {
  if (scelto() === i) return "scelto";
  return i === S.hovered ? "sopra" : "normale";
}

/** ◇ Colori dei rapporti con noi, dal livello 1 (inimicizia) a 7 (armonia di interessi). */
export const RAPPORTI = [RAMP.red + 12, RAMP.red + 8, RAMP.amber + 10, RAMP.grey + 10, RAMP.cyan + 8, RAMP.green + 8, RAMP.green + 12];
let livelli: { sim: unknown; giorno: number; notizie: number; v: number[] } | null = null;
/** ◇ Livello di relazione del paese `i` con il giocatore (1–7), calcolato una volta per tutti i paesi. */
export function rapporto(i: number): number {
  const sim = S.sim!;
  if (!livelli || livelli.sim !== sim || livelli.giorno !== sim.day || livelli.notizie !== sim.reports.length) {
    livelli = {
      sim, giorno: sim.day, notizie: sim.reports.length,
      v: sim.world.countries.map((c, k) => (c.econPower && k !== sim.player ? relationLevel(sim.world, classicRules, sim.player, k, 0) : 0)),
    };
  }
  return livelli.v[i] ?? 0;
}

function countryColor(i: number): number {
  const sim = S.sim;
  if (!sim) return MAP_STYLE.neutral;
  const sel = scelto();
  const war = warOf(sim.world, i);
  // con i colori dei rapporti il rosso vuol dire ostile: le guerre restano segnate dalle icone
  if (war && sel !== i && i !== S.hovered && S.colorMode !== 3) return war.theater === i ? RAMP.red + 13 : RAMP.red + 9;
  // con i colori dei rapporti il verde vuol dire amico: il paese scelto si riconosce dal bordo
  if (sel === i && S.colorMode !== 3) return RAMP.green + 10;
  if (i === S.hovered) return RAMP.grey + 11;
  const w = sim.world;
  // ◇ un paese occupato ha il colore di chi lo occupa; il confine e l'icona lo distinguono
  const o = w.countries[i]!.econPower ? undefined : occupationOf(w, i);
  if (o) return countryColor(o.occupier);
  const c = w.countries[i]!;
  if (S.colorMode === 0) return IDEOLOGY_COLOR[c.ideology] ?? MAP_STYLE.neutral;
  if (S.colorMode === 1) return c.team ? CYCLE[(c.team - 1) % CYCLE.length]! : RAMP.grey + 9;
  if (S.colorMode === 3) return i === sim.player ? RAMP.blue + 13 : RAPPORTI[rapporto(i) - 1] ?? MAP_STYLE.neutral;
  const r = w.regions.findIndex((r) => r.members.some((m) => m.core && m.country === i));
  return r >= 0 ? CYCLE[r % CYCLE.length]! : MAP_STYLE.neutral;
}

/** Disegna la carta; restituisce false se non è ancora caricata. */
export function disegnaCarta(): boolean {
  const v = mapView();
  if (!v) return false;
  // finché colori, evidenza e vista sono gli stessi si ricopia l'ultimo disegno
  const owners = M.owners.map(ruler);
  const chiave = JSON.stringify([owners.map((o) => (o < 0 ? o : [o, countryColor(o), countryEmphasis(o)])), MAP_STYLE.view, v.win, v.map.width]);
  const da = MAP_Y * WIDTH, a = da + M.carta!.height * WIDTH;
  if (chiave !== disegno.chiave) {
    drawMap(fb, v.map, 0, MAP_Y, owners, countryColor, MAP_STYLE, countryEmphasis, v.win);
    disegno.chiave = chiave;
    disegno.pixel = fb.pixels.slice(da, a);
  } else fb.pixels.set(disegno.pixel, da);
  return true;
}
const disegno = { chiave: "", pixel: new Uint8Array(0) };

/** La carta del mondo ingrandita attorno al paese `i` (più i piccoli, meno i grandi), dentro un riquadro; false se non c'è. */
export function disegnaCartina(r: Rett, i: number): boolean {
  const carta = M.carta;
  const c = countryCenter(i, carta, tileStatsCarta);
  if (!carta || !c) return false;
  const superficie = M.owners.reduce((n, o, t) => n + (ruler(o) === i ? tileStatsCarta[t]?.n ?? 0 : 0), 0);
  const scale = superficie > 4000 ? 1 : superficie > 400 ? 2 : superficie > 60 ? 3 : 4;
  const h = Math.ceil(r.h / scale);
  const y = Math.round(Math.min(Math.max(c[1] - h / 2, 0), carta.height - h));
  fb.setClip(r.x, r.y, r.w, r.h);
  drawMap(fb, carta, r.x, r.y, M.owners.map(ruler), countryColor, MAP_STYLE, countryEmphasis, { x: Math.round(c[0] - r.w / scale / 2), y, w: r.w, h: r.h, scale });
  fb.resetClip();
  return true;
}

/** Longitudine e latitudine che il globo della schermata iniziale mostra al centro, per paese. */
const VISTA_GLOBO: Record<string, [number, number]> = { US: [-88, 28], IT: [12, 34], UK: [-6, 40], CH: [104, 26], RS: [72, 44] };
const globi = new Map<string, ReturnType<typeof renderGlobe>>();
/** Il globo girato su un paese giocabile, con il paese in evidenza; null finché la carta non c'è. */
export function globo(paese: string): ReturnType<typeof renderGlobe> | null {
  if (!M.carta?.relief) return null;
  let g = globi.get(paese);
  if (!g) {
    const [lon, lat] = VISTA_GLOBO[paese] ?? [0, 20];
    globi.set(paese, (g = renderGlobe(M.carta, 190, lon, lat, M.carta.tiles.indexOf(paese))));
  }
  return g;
}

/** Il paese (chi lo governa) sotto un punto dello schermo, o -1. */
export function paeseSotto(x: number, y: number): number {
  const v = mapView();
  if (!v || !M.carta || y < MAP_Y || y >= MAP_Y + M.carta.height) return -1;
  const t = tileAt(v.map, x, y - MAP_Y, v.win);
  return t >= 0 ? ruler(M.owners[t] ?? -1) : -1;
}

// ---------------------------------------------------------------------------------------------
// Tensione sulla carta: icone in pixel-art disegnate da codice sopra i paesi
// ---------------------------------------------------------------------------------------------
type Icona = "guerra" | "truppe" | "cia" | "occupato";

/** Sprite delle icone: una lettera per colore (`COLORE_SPRITE`), "." trasparente. */
const SPRITE: Record<Icona, string[]> = {
  // ◇ un lucchetto: paese occupato
  occupato: [
    "...kkkkkkk...",
    "..kwwsssmmk..",
    ".kwskkkkksmk.",
    ".kwk.....kmk.",
    ".kwk.....kmk.",
    "kkkkkkkkkkkkk",
    "kYYYYYyyyyyok",
    "kYyyyykkyyyok",
    "kYyyykkkkyyok",
    "kyyyyykkyyook",
    "kyyyyykkyyook",
    "kyyyyyyyyyook",
    "kooooooooooOk",
    "kkkkkkkkkkkkk",
  ],
  // un'esplosione: la guerra
  guerra: [
    "......kk.......",
    "..kk..krk..kk..",
    "..krk.krrkkrk..",
    "...krrkrrrrk...",
    "...krooroorkkk.",
    ".kkkroyyyorrrk.",
    "krrroyyYyyork..",
    ".kkroyYWYyorrk.",
    "..kroyyYyyorrrk",
    ".krrroyyyorkkk.",
    "krrkkrooorrk...",
    ".kk.krrrkrrrk..",
    "...krrkrk.kkk..",
    "...kkk.krk.....",
    "........k......",
  ],
  // un carro armato: truppe al confine
  truppe: [
    "......kkkkk......",
    ".....kGGGggkkkkkk",
    ".....kGggggdddddk",
    "....kkggggdkkkkkk",
    "..kkGGGGGGGGkk...",
    ".kGGgggggggggdkk.",
    "kGgggggggggggggdk",
    "kddddddddddddddDk",
    "kkkkkkkkkkkkkkkkk",
    "kmsmksmskmsmksmsk",
    ".kmkkkmkkkmkkkmk.",
    "..kkkkkkkkkkkkk..",
  ],
  // triangolo d'avviso: i servizi segreti segnalano un attacco o un complotto
  cia: [
    ".......k.......",
    "......kYk......",
    "......kYk......",
    ".....kYyyk.....",
    ".....kYyyk.....",
    "....kYykyyk....",
    "....kYkkkyk....",
    "...kYykkkyyk...",
    "...kYyykyyyk...",
    "..kYyyykyyyok..",
    "..kYyyyyyyyok..",
    ".kYyyyykyyyyok.",
    ".kYyyyykyyyyok.",
    "kyoooooooooooOk",
    "kkkkkkkkkkkkkkk",
  ],
};
const COLORE_SPRITE: Record<string, number> = {
  k: RAMP.steel, r: RAMP.red + 12, o: RAMP.amber + 10, O: RAMP.amber + 7, y: RAMP.amber + 13, Y: RAMP.sand + 14, W: RAMP.ice + 15,
  G: RAMP.olive + 13, g: RAMP.olive + 10, d: RAMP.olive + 7, D: RAMP.olive + 4, w: RAMP.steel + 14, s: RAMP.steel + 11, m: RAMP.steel + 7,
};
/** Le notizie degli ultimi giorni che mettono un'icona sulla carta. */
const GIORNI_TENSIONE = 30;

/** Centri dei paesi sulle due carte, per giorno di gioco (le annessioni li spostano). */
const centri = { giorno: -1, sim: null as unknown, carta: new Map<number, [number, number] | null>(), dettaglio: new Map<number, [number, number] | null>() };

/** Punto dello schermo al centro di un paese nella vista attuale, o null se non si vede. */
function posizioneSulloSchermo(i: number): [number, number] | null {
  const sim = S.sim;
  const v = mapView();
  if (!sim || !v || !M.carta) return null;
  if (centri.giorno !== sim.day || centri.sim !== sim) {
    centri.giorno = sim.day;
    centri.sim = sim;
    centri.carta.clear();
    centri.dettaglio.clear();
  }
  const cache = v.win ? centri.dettaglio : centri.carta;
  if (!cache.has(i)) cache.set(i, v.win ? countryCenter(i, M.dettaglio, tileStats) : countryCenter(i, M.carta, tileStatsCarta));
  const c = cache.get(i);
  if (!c) return null;
  if (!v.win) return [Math.floor(c[0]), MAP_Y + Math.floor(c[1])];
  const w = v.map.width;
  const sx = ((((c[0] - v.win.x) % w) + w) % w) * v.win.scale;
  const sy = (c[1] - v.win.y) * v.win.scale;
  if (sx < 0 || sx >= WIDTH || sy < 0 || sy >= v.win.h) return null;
  return [Math.floor(sx), MAP_Y + Math.floor(sy)];
}

/**
 * Le icone per paese: guerre (sul paese teatro), truppe al confine e manovre degli ultimi 30
 * giorni (se lì non c'è già una guerra), avvisi CIA degli ultimi 30 giorni (sul bersaglio).
 */
export function tensioni(): Map<number, Icona[]> {
  const out = new Map<number, Icona[]>();
  const sim = S.sim;
  if (!sim) return out;
  const add = (i: number | undefined, k: Icona) => {
    if (i === undefined || i < 0) return;
    const xs = out.get(i) ?? [];
    if (!xs.includes(k)) xs.push(k);
    out.set(i, xs);
  };
  for (const war of sim.world.wars) add(war.theater, "guerra");
  for (const o of sim.world.occupations ?? []) add(o.country, "occupato");
  const da = sim.day - GIORNI_TENSIONE;
  const reports: readonly Report[] = sim.reports;
  for (let k = reports.length - 1; k >= 0; k--) {
    const r = reports[k]!;
    if (r.day < da) break;
    if ((r.key === "troopsApproaching" || r.key === "militaryExercises") && r.country !== undefined && !warOf(sim.world, r.country)) add(r.country, "truppe");
    else if (r.key === "ciaWarning") add(r.country, "cia");
  }
  // ordine fisso: guerra, truppe, CIA, occupazione
  const ordine: Icona[] = ["guerra", "truppe", "cia", "occupato"];
  for (const xs of out.values()) xs.sort((a, b) => ordine.indexOf(a) - ordine.indexOf(b));
  return out;
}

function disegnaSprite(righe: string[], x: number, y: number): void {
  righe.forEach((riga, dy) => {
    for (let dx = 0; dx < riga.length; dx++) {
      const c = COLORE_SPRITE[riga[dx]!];
      if (c !== undefined) fb.plot(x + dx, y + dy, c);
    }
  });
}

/** Disegna le icone della tensione sopra la carta (anche ingrandita). */
export function disegnaTensioni(): void {
  const carta = M.carta;
  if (!carta || !S.sim) return;
  fb.setClip(0, MAP_Y, WIDTH, carta.height);
  for (const [i, icone] of tensioni()) {
    const p = posizioneSulloSchermo(i);
    if (!p) continue;
    const larghezza = icone.reduce((n, k) => n + SPRITE[k][0]!.length + 1, -1);
    let x = p[0] - Math.floor(larghezza / 2);
    for (const k of icone) {
      const sp = SPRITE[k];
      disegnaSprite(sp, x, p[1] - Math.floor(sp.length / 2));
      x += sp[0]!.length + 1;
    }
  }
  fb.resetClip();
}
