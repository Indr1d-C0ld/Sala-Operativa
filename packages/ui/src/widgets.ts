import { CELL_H, CELL_W, type BitmapFont } from "./font.js";
import type { Framebuffer } from "./framebuffer.js";
import { RAMP } from "./palette.js";
import { colsIn, ellipsize } from "./text.js";

/** Tema dei colori d'interfaccia: testo verde terminale su fondo scuro, finestre d'acciaio. */
export interface Theme {
  text: number;
  textDim: number;
  textHighlight: number;
  background: number;
  windowFace: number;
  windowLight: number;
  windowDark: number;
  titleBar: number;
  titleText: number;
  selection: number;
}

export const DEFAULT_THEME: Theme = {
  text: RAMP.green + 12,
  textDim: RAMP.green + 7,
  textHighlight: RAMP.amber + 14,
  background: RAMP.black,
  windowFace: RAMP.steel + 4,
  windowLight: RAMP.steel + 10,
  windowDark: RAMP.steel + 0,
  titleBar: RAMP.blue + 8,
  titleText: RAMP.grey + 15,
  selection: RAMP.green + 4,
};

/** Lastra d'acciaio sfumata con il bordo in rilievo: barre, bottoni, cornici. */
export function drawPlate(fb: Framebuffer, x: number, y: number, w: number, h: number, premuto = false): void {
  if (premuto) fb.gradient(x, y, w, h, RAMP.green + 2, RAMP.green + 5);
  else fb.gradient(x, y, w, h, RAMP.steel + 6, RAMP.steel + 3);
  fb.bevel(x, y, w, h, RAMP.steel + (premuto ? 8 : 11), RAMP.steel + 1, premuto);
}

/** Testa di vite 3×3, per gli angoli delle cornici. */
function vite(fb: Framebuffer, x: number, y: number): void {
  fb.fillRect(x, y, 3, 3, RAMP.steel + 8);
  fb.plot(x, y, RAMP.steel + 13);
  fb.plot(x + 1, y + 1, RAMP.steel + 2);
  fb.plot(x + 2, y + 2, RAMP.steel + 3);
}

/**
 * Finestra con ombra portata, cornice d'acciaio e barra del titolo sfumata; restituisce l'area
 * interna, un vetro scuro con le righe di scansione appena visibili.
 */
export function drawWindow(
  fb: Framebuffer, font: BitmapFont, theme: Theme,
  x: number, y: number, w: number, h: number, title: string,
): { x: number; y: number; w: number; h: number } {
  fb.shadow(x + w, y + 5, 5, h);
  fb.shadow(x + 5, y + h, w - 5, 5);
  fb.gradient(x, y, w, h, theme.windowFace + 2, theme.windowFace - 2);
  fb.bevel(x, y, w, h, theme.windowLight + 2, theme.windowDark);
  fb.gradient(x + 2, y + 2, w - 4, CELL_H + 2, theme.titleBar, theme.titleBar - 6);
  fb.hline(x + 2, y + 2, w - 4, theme.titleBar + 4);
  const testo = ellipsize(title, colsIn(w - 12));
  font.draw(fb, testo, x + 7, y + 4, theme.background);
  const fine = font.draw(fb, testo, x + 6, y + 3, theme.titleText);
  // a destra del titolo, tre righe incise e le viti
  if (x + w - 16 - fine > 24) for (let k = 0; k < 3; k++) {
    fb.hline(fine + 8, y + 7 + k * 4, x + w - 18 - fine - 8, theme.titleBar - 7);
    fb.hline(fine + 8, y + 8 + k * 4, x + w - 18 - fine - 8, theme.titleBar + 1);
  }
  if (x + w - 12 > fine) {
    vite(fb, x + w - 9, y + 4);
    vite(fb, x + w - 9, y + CELL_H - 1);
  }
  const inner = { x: x + 4, y: y + CELL_H + 6, w: w - 8, h: h - CELL_H - 10 };
  for (let k = 0; k < inner.h; k++) fb.hline(inner.x, inner.y + k, inner.w, k & 1 ? theme.background : RAMP.steel);
  fb.bevel(inner.x - 1, inner.y - 1, inner.w + 2, inner.h + 2, theme.windowLight, theme.windowDark, true);
  return inner;
}

/** Elenco scorrevole a righe di testo, con la riga selezionata evidenziata. */
export function drawList(
  fb: Framebuffer, font: BitmapFont, theme: Theme,
  area: { x: number; y: number; w: number; h: number }, rows: string[], selected: number, top: number,
): void {
  const visible = Math.floor(area.h / CELL_H);
  const cols = Math.floor(area.w / CELL_W);
  fb.setClip(area.x, area.y, area.w, area.h);
  for (let r = 0; r < visible && top + r < rows.length; r++) {
    const i = top + r;
    const y = area.y + r * CELL_H;
    if (i === selected) fb.fillRect(area.x, y, area.w, CELL_H, theme.selection);
    font.draw(fb, ellipsize(rows[i]!, cols), area.x, y, i === selected ? theme.textHighlight : theme.text);
  }
  fb.resetClip();
}

/** Barra orizzontale a dithering per un valore 0..1 (es. un'ansia). */
export function drawGauge(fb: Framebuffer, x: number, y: number, w: number, value: number, a: number, b: number): void {
  const filled = Math.round(Math.min(Math.max(value, 0), 1) * w);
  const h = CELL_H - 4;
  fb.fillRect(x, y, w, h, RAMP.steel + 1);
  // tacche da 4 pixel, più chiare in alto, come un indicatore a led
  for (let k = 0; k < filled; k++) if (k % 4 !== 3) for (let j = 1; j < h - 1; j++) fb.plot(x + k, y + j, j < 3 ? b + 2 : j < h - 3 ? b : a);
  fb.bevel(x - 1, y, w + 2, h, RAMP.steel + 8, RAMP.steel, true);
}
